"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { type ActionResult, fromDbError } from "@/lib/action-result";
import type { Json, ProspectStatus } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { generateMessages } from "./messages";
import { type Place, PlacesError, getPlace, searchPlaces } from "./places";
import { scoreProspect } from "./scoring";
import { type SiteCheck, checkSite } from "./site-check";
import { guessWebsite } from "./site-guess";

const EDITORS = ["admin", "project_manager", "commerciale"] as const;
const PATH = "/prospezione";

/**
 * Analizza i siti in parallelo (6 alla volta) entro un tempo massimo, così la richiesta non scade.
 * Se Google non indica un sito, prima prova a trovarlo dal nome (una volta sola, o di nuovo se `guessAgain`).
 */
async function analyzeMany(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[], budgetMs: number, guessAgain = false) {
  const deadline = Date.now() + budgetMs;
  const { data: rows } = await supabase
    .from("prospects")
    .select("id, name, city, phone, website, email, category, rating, reviews, business_status, site_source, site_guessed_at")
    .in("id", ids);
  const queue = [...(rows ?? [])];
  let done = 0;
  async function worker() {
    while (queue.length && Date.now() < deadline - 12_000) {
      const p = queue.shift()!;
      const patch: Record<string, unknown> = {};
      if (!p.website && p.site_source !== "nessuno" && (!p.site_guessed_at || guessAgain)) {
        const found = await guessWebsite(p);
        p.site_guessed_at = new Date().toISOString();
        patch.site_guessed_at = p.site_guessed_at;
        if (found) {
          p.website = found;
          p.site_source = "trovato" as const;
          Object.assign(patch, { website: found, site_source: "trovato" });
        }
      }
      const site = p.website ? await checkSite(p.website) : null;
      const s = scoreProspect(p, site);
      await supabase
        .from("prospects")
        .update({
          ...patch,
          site: site as unknown as Json,
          site_checked_at: new Date().toISOString(),
          score: s.score,
          reasons: s.reasons,
          ...(!p.email && site?.emails[0] ? { email: site.emails[0] } : {}),
        })
        .eq("id", p.id);
      done++;
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return { done, left: queue.length };
}

/** Dati di Google da salvare su un'azienda già nota: non cancella un sito trovato o inserito da noi */
function googlePatch(p: Place, current: { site_source: string | null }) {
  const now = new Date().toISOString();
  if (p.website) return { ...p, site_source: "google" as const, google_fetched_at: now };
  const rest: Partial<Place> = { ...p };
  delete rest.website;
  return current.site_source === "google" ? { ...rest, website: null, site_source: null, google_fetched_at: now } : { ...rest, google_fetched_at: now };
}

const searchSchema = z.object({
  sector: z.string().trim().min(2, "Scrivi il tipo di attività").max(120),
  area: z.string().trim().min(2, "Scrivi la zona").max(120),
  max: z.coerce.number().int().min(10).max(60).default(40),
});

export async function runSearchAction(input: z.input<typeof searchSchema>): Promise<ActionResult<{ found: number; added: number; analyzed: number; left: number; searchId: string }>> {
  const user = await requireRole([...EDITORS]);
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dati non validi" };
  const { sector, area, max } = parsed.data;
  let places;
  try {
    places = await searchPlaces(`${sector} ${area}`, max);
  } catch (e) {
    return { ok: false, error: e instanceof PlacesError ? e.message : "Ricerca non riuscita: riprova tra poco" };
  }
  const supabase = await createClient();
  const { data: search, error } = await supabase.from("prospect_searches").insert({ sector, area, found: places.length }).select("id").single();
  if (error || !search) return fromDbError(error ?? { message: "insert" }) as ActionResult<never>;

  // aziende già viste: aggiorno solo i dati di Google, senza toccare stato e note
  const { data: existing } = await supabase.from("prospects").select("id, place_id, site_source").in("place_id", places.map((p) => p.place_id));
  const known = new Map((existing ?? []).map((e) => [e.place_id, e]));
  const fresh = places.filter((p) => !known.has(p.place_id));
  for (const p of places.filter((p) => known.has(p.place_id))) {
    const cur = known.get(p.place_id)!;
    await supabase.from("prospects").update(googlePatch(p, cur)).eq("id", cur.id);
  }
  let newIds: string[] = [];
  if (fresh.length) {
    const ins = await supabase
      .from("prospects")
      .insert(fresh.map((p) => ({ ...p, site_source: p.website ? ("google" as const) : null, search_id: search.id, owner_id: user.id })))
      .select("id");
    if (ins.error) return fromDbError(ins.error) as ActionResult<never>;
    newIds = (ins.data ?? []).map((r) => r.id);
  }
  await supabase.from("prospect_searches").update({ added: newIds.length }).eq("id", search.id);
  const { done, left } = await analyzeMany(supabase, newIds, 42_000);
  revalidatePath(PATH);
  return {
    ok: true,
    data: { found: places.length, added: newIds.length, analyzed: done, left, searchId: search.id },
    message: `${places.length} trovate, ${newIds.length} nuove${left ? ` (${left} siti ancora da analizzare)` : ""}`,
  };
}

/** Continua l'analisi dei siti rimasti indietro */
export async function analyzePendingAction(): Promise<ActionResult<{ analyzed: number; left: number }>> {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  const { data } = await supabase.from("prospects").select("id").is("site_checked_at", null).limit(80);
  const ids = (data ?? []).map((r) => r.id);
  if (!ids.length) return { ok: true, data: { analyzed: 0, left: 0 }, message: "Tutti i siti sono già analizzati" };
  const r = await analyzeMany(supabase, ids, 45_000);
  revalidatePath(PATH);
  return { ok: true, data: { analyzed: r.done, left: r.left }, message: `${r.done} siti analizzati${r.left ? `, ${r.left} ancora in coda` : ""}` };
}

export async function reanalyzeAction(id: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  await analyzeMany(supabase, [z.guid().parse(id)], 25_000);
  revalidatePath(PATH);
  return { ok: true, message: "Sito analizzato di nuovo" };
}

/** Riprova a trovare il sito dal nome */
export async function guessSiteAction(id: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  const pid = z.guid().parse(id);
  await analyzeMany(supabase, [pid], 30_000, true);
  const { data } = await supabase.from("prospects").select("website, site_source").eq("id", pid).single();
  revalidatePath(PATH);
  return data?.site_source === "trovato" ? { ok: true, message: "Sito trovato e analizzato" } : { ok: false, error: "Non l'ho trovato: se lo conosci, inseriscilo a mano" };
}

/** Sito inserito a mano (vuoto = lo tolgo e torna "da verificare") */
export async function setWebsiteAction(id: string, url: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const pid = z.guid().parse(id);
  let v = url.trim();
  if (v && !/^https?:\/\//i.test(v)) v = `https://${v}`;
  if (v) {
    try {
      const u = new URL(v);
      if (!u.hostname.includes(".")) throw new Error();
      v = u.toString();
    } catch {
      return { ok: false, error: "Indirizzo del sito non valido" };
    }
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("prospects")
    .update(v ? { website: v, site_source: "manuale" } : { website: null, site_source: null, site: null })
    .eq("id", pid);
  if (error) return fromDbError(error);
  await analyzeMany(supabase, [pid], 25_000);
  revalidatePath(PATH);
  return { ok: true, message: v ? "Sito salvato e analizzato" : "Sito tolto" };
}

/** Confermo a mano che l'azienda non ha un sito (o annullo la conferma) */
export async function confirmNoSiteAction(id: string, none: boolean): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const pid = z.guid().parse(id);
  const supabase = await createClient();
  const { error } = await supabase.from("prospects").update({ site_source: none ? "nessuno" : null }).eq("id", pid).is("website", null);
  if (error) return fromDbError(error);
  await analyzeMany(supabase, [pid], 15_000);
  revalidatePath(PATH);
  return { ok: true, message: none ? "Segnata come senza sito" : "Conferma tolta" };
}

export async function generateMessagesAction(id: string): Promise<ActionResult> {
  const user = await requireRole([...EDITORS]);
  const supabase = await createClient();
  const [{ data: p }, { data: company }] = await Promise.all([
    supabase.from("prospects").select("*").eq("id", z.guid().parse(id)).single(),
    supabase.from("company_settings").select("legal_name, phone").eq("id", 1).single(),
  ]);
  if (!p) return { ok: false, error: "Azienda non trovata" };
  const msgs = await generateMessages(
    { name: p.name, category: p.category, city: p.city, website: p.website, reasons: p.reasons, site: p.site as unknown as SiteCheck | null },
    { name: user.full_name, company: company?.legal_name || "Omnira Soft", phone: company?.phone },
  );
  const { error } = await supabase.from("prospects").update({ messages: msgs as unknown as Json, messages_at: new Date().toISOString() }).eq("id", p.id);
  if (error) return fromDbError(error);
  revalidatePath(PATH);
  return { ok: true, message: msgs.ai ? "Messaggi scritti dall'AI" : "Messaggi pronti" };
}

const STATUS = z.enum(["da_valutare", "da_contattare", "contattato", "interessato", "non_interessato", "scartato"]);

export async function setStatusAction(ids: string[], status: ProspectStatus): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  const list = z.array(z.guid()).min(1).max(500).parse(ids);
  const { error } = await supabase.from("prospects").update({ status: STATUS.parse(status) }).in("id", list);
  if (error) return fromDbError(error);
  revalidatePath(PATH);
  return { ok: true, message: list.length > 1 ? `${list.length} aziende aggiornate` : undefined };
}

export async function saveNotesAction(id: string, notes: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("prospects")
    .update({ notes: z.string().max(4000).parse(notes).trim() || null })
    .eq("id", z.guid().parse(id));
  if (error) return fromDbError(error);
  revalidatePath(PATH);
  return { ok: true, message: "Note salvate" };
}

const CHANNEL_LABEL = { telefono: "Telefonata", linkedin: "Messaggio LinkedIn", email: "Email", di_persona: "Visita" } as const;

/**
 * "Ho contattato": diventa (o aggiorna) un lead con fonte Prospezione, registra il contatto
 * tra le attività del lead e fissa il richiamo.
 */
export async function markContactedAction(id: string, input: { channel: keyof typeof CHANNEL_LABEL; followupDays: number; outcome?: string }): Promise<ActionResult<{ leadId: string }>> {
  const user = await requireRole([...EDITORS]);
  const supabase = await createClient();
  const channel = z.enum(["telefono", "linkedin", "email", "di_persona"]).parse(input.channel);
  const days = z.number().int().min(1).max(60).parse(input.followupDays);
  const outcome = z.string().max(1000).optional().parse(input.outcome)?.trim();
  const { data: p } = await supabase.from("prospects").select("*").eq("id", z.guid().parse(id)).single();
  if (!p) return { ok: false, error: "Azienda non trovata" };

  let leadId = p.lead_id;
  if (!leadId) {
    const { data: first } = await supabase.from("leads").select("position").eq("stage", "nuovo").is("deleted_at", null).order("position").limit(1).maybeSingle();
    const site = p.site as { emails?: string[] } | null;
    const { data: lead, error } = await supabase
      .from("leads")
      .insert({
        title: p.name,
        company_name: p.name,
        phone: p.phone,
        email: p.email ?? site?.emails?.[0] ?? null,
        source: "prospezione",
        stage: "nuovo",
        owner_id: user.id,
        position: (first?.position ?? 1000) - 1,
        notes: [p.category && `${p.category}${p.city ? ` · ${p.city}` : ""}`, p.website && `Sito: ${p.website}`, p.reasons.length && `Perché contattarli:\n- ${p.reasons.join("\n- ")}`]
          .filter(Boolean)
          .join("\n\n"),
      })
      .select("id")
      .single();
    if (error || !lead) return fromDbError(error ?? { message: "insert" }) as ActionResult<never>;
    leadId = lead.id;
  }
  await supabase.from("activities").insert({
    type: channel === "telefono" ? "chiamata" : channel === "email" ? "email" : channel === "di_persona" ? "riunione" : "nota",
    subject: `${CHANNEL_LABEL[channel]} di primo contatto`,
    body: outcome || null,
    lead_id: leadId,
    done_at: new Date().toISOString(),
  });
  const followup = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  const { error } = await supabase
    .from("prospects")
    .update({ status: "contattato", channel, contacted_at: new Date().toISOString(), followup_on: followup, lead_id: leadId, owner_id: p.owner_id ?? user.id })
    .eq("id", p.id);
  if (error) return fromDbError(error) as ActionResult<never>;
  revalidatePath(PATH);
  revalidatePath("/lead");
  return { ok: true, data: { leadId }, message: "Segnato come contattato: ora è anche tra i Lead" };
}

export async function deleteProspectsAction(ids: string[]): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  const list = z.array(z.guid()).min(1).max(500).parse(ids);
  const { error } = await supabase.from("prospects").delete().in("id", list);
  if (error) return fromDbError(error);
  revalidatePath(PATH);
  return { ok: true, message: list.length > 1 ? `${list.length} aziende eliminate` : "Azienda eliminata" };
}

export async function setEmailAction(id: string, email: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const v = email.trim();
  if (v && !z.email().safeParse(v).success) return { ok: false, error: "Email non valida" };
  const supabase = await createClient();
  const { error } = await supabase.from("prospects").update({ email: v || null }).eq("id", z.guid().parse(id));
  if (error) return fromDbError(error);
  revalidatePath(PATH);
  return { ok: true, message: "Email salvata" };
}

/** Dopo un'email a più aziende: le segna tutte come contattate (e diventano lead) */
export async function markManyContactedAction(ids: string[], followupDays: number): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const list = z.array(z.guid()).min(1).max(200).parse(ids);
  let ok = 0;
  for (const id of list) {
    const r = await markContactedAction(id, { channel: "email", followupDays });
    if (r.ok) ok++;
  }
  revalidatePath(PATH);
  return { ok: true, message: `${ok} aziende segnate come contattate` };
}

/** Rilegge da Google le aziende tenute da più di 25 giorni (al massimo 20 per volta) */
export async function refreshStaleProspects() {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  const limit = new Date(Date.now() - 25 * 864e5).toISOString();
  const { data } = await supabase.from("prospects").select("id, place_id, site_source").neq("status", "scartato").lt("google_fetched_at", limit).limit(20);
  for (const r of data ?? []) {
    const p = await getPlace(r.place_id).catch(() => null);
    if (p) await supabase.from("prospects").update(googlePatch(p, r)).eq("id", r.id);
  }
}
