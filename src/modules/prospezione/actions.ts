"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { type ActionResult, fromDbError } from "@/lib/action-result";
import type { Json, ProspectStatus } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { type Comparison, type Competitor, type KeywordResult, pickSite } from "./compare";
import { generateMessages } from "./messages";
import { PlacesError, comuneOf, getPlace, placeQuery, searchPlaces } from "./places";
import { scoreProspect } from "./scoring";
import { type SiteCheck, checkSite } from "./site-check";

const EDITORS = ["admin", "project_manager", "commerciale"] as const;
const PATH = "/prospezione";

/** Analizza i siti in parallelo (6 alla volta) entro un tempo massimo, così la richiesta non scade */
async function analyzeMany(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[], budgetMs: number) {
  const deadline = Date.now() + budgetMs;
  const { data: rows } = await supabase.from("prospects").select("id, website, email, category, rating, reviews, business_status").in("id", ids);
  const queue = [...(rows ?? [])];
  let done = 0;
  async function worker() {
    while (queue.length && Date.now() < deadline - 6500) {
      const p = queue.shift()!;
      const site = p.website ? await checkSite(p.website) : null;
      const s = scoreProspect(p, site);
      await supabase
        .from("prospects")
        .update({ site: site as unknown as Json, site_checked_at: new Date().toISOString(), score: s.score, reasons: s.reasons, ...(!p.email && site?.emails[0] ? { email: site.emails[0] } : {}) })
        .eq("id", p.id);
      done++;
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return { done, left: queue.length };
}

const searchSchema = z.object({
  sector: z.string().trim().min(2, "Scrivi il tipo di attività").max(120),
  area: z.string().trim().min(2, "Scrivi la zona").max(120),
  max: z.coerce.number().int().min(10).max(60).default(40),
  nearby: z.boolean().default(false),
});

export async function runSearchAction(input: z.input<typeof searchSchema>): Promise<ActionResult<{ found: number; added: number; analyzed: number; left: number; searchId: string }>> {
  const user = await requireRole([...EDITORS]);
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dati non validi" };
  const { sector, area, max, nearby } = parsed.data;
  const stats = { excluded: 0 };
  let places;
  try {
    places = await searchPlaces(placeQuery(sector, area), max, { comune: nearby ? null : comuneOf(area), stats });
  } catch (e) {
    if (!(e instanceof PlacesError)) console.error("[prospezione] ricerca non riuscita", e);
    return { ok: false, error: e instanceof PlacesError ? e.message : "Ricerca non riuscita: riprova tra poco" };
  }
  const supabase = await createClient();
  const { data: search, error } = await supabase.from("prospect_searches").insert({ sector, area, found: places.length }).select("id").single();
  if (error || !search) return fromDbError(error ?? { message: "insert" }) as ActionResult<never>;

  // aziende già viste: aggiorno solo i dati di Google, senza toccare stato e note
  const { data: existing } = await supabase.from("prospects").select("id, place_id").in("place_id", places.map((p) => p.place_id));
  const known = new Map((existing ?? []).map((e) => [e.place_id, e.id]));
  const fresh = places.filter((p) => !known.has(p.place_id));
  for (const p of places.filter((p) => known.has(p.place_id))) {
    await supabase.from("prospects").update({ ...p, google_fetched_at: new Date().toISOString() }).eq("id", known.get(p.place_id)!);
  }
  let newIds: string[] = [];
  if (fresh.length) {
    const ins = await supabase
      .from("prospects")
      // se un collega sta cercando la stessa zona nello stesso momento, le aziende già salvate da lui si saltano
      .upsert(fresh.map((p) => ({ ...p, search_id: search.id, owner_id: user.id })), { onConflict: "place_id", ignoreDuplicates: true })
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
    message: `${places.length} ${places.length === 1 ? "trovata" : "trovate"}, ${newIds.length} ${newIds.length === 1 ? "nuova" : "nuove"}${stats.excluded ? ` · ${stats.excluded} di altri comuni ${stats.excluded === 1 ? "esclusa" : "escluse"}` : ""}${left ? ` (${left} siti ancora da analizzare)` : ""}`,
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
  await analyzeMany(supabase, [z.guid().parse(id)], 20_000);
  revalidatePath(PATH);
  return { ok: true, message: "Sito analizzato di nuovo" };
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

const CHANNEL_LABEL = { telefono: "Telefonata", linkedin: "Messaggio LinkedIn", email: "Email", di_persona: "Visita", whatsapp: "Messaggio WhatsApp" } as const;

/**
 * "Ho contattato": diventa (o aggiorna) un lead con fonte Prospezione, registra il contatto
 * tra le attività del lead e fissa il richiamo.
 */
export async function markContactedAction(id: string, input: { channel: keyof typeof CHANNEL_LABEL; followupDays: number; outcome?: string }): Promise<ActionResult<{ leadId: string }>> {
  const user = await requireRole([...EDITORS]);
  const supabase = await createClient();
  const channel = z.enum(["telefono", "linkedin", "email", "di_persona", "whatsapp"]).parse(input.channel);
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
  const { data } = await supabase.from("prospects").select("id, place_id").neq("status", "scartato").lt("google_fetched_at", limit).limit(20);
  for (const r of data ?? []) {
    const p = await getPlace(r.place_id).catch(() => null);
    if (p) await supabase.from("prospects").update({ ...p, google_fetched_at: new Date().toISOString() }).eq("id", r.id);
  }
}

const compareSchema = z.object({
  id: z.guid(),
  keywords: z.array(z.string().trim().min(3, "Parola chiave troppo corta").max(80)).min(1, "Scrivi almeno una parola chiave").max(4, "Al massimo 4 parole chiave"),
});

/**
 * Confronto con i concorrenti: per ogni parola chiave una ricerca su Google Maps (1 chiamata),
 * poi l'analisi dei siti dei concorrenti più visibili.
 */
export async function compareAction(input: z.input<typeof compareSchema>): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const parsed = compareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dati non validi" };
  const { id } = parsed.data;
  const keywords = [...new Set(parsed.data.keywords.map((k) => k.replace(/\s+/g, " ")))];
  const supabase = await createClient();
  const { data: me } = await supabase
    .from("prospects")
    .select("place_id, name, category, city, rating, reviews, website, maps_url, site")
    .eq("id", id)
    .single();
  if (!me) return { ok: false, error: "Azienda non trovata" };

  let results: Awaited<ReturnType<typeof searchPlaces>>[];
  try {
    results = await Promise.all(keywords.map((k) => searchPlaces(k, 20)));
  } catch (e) {
    if (!(e instanceof PlacesError)) console.error("[prospezione] confronto non riuscito", e);
    return { ok: false, error: e instanceof PlacesError ? e.message : "Confronto non riuscito: riprova tra poco" };
  }

  const kw: KeywordResult[] = keywords.map((k, i) => {
    const ids = results[i].map((r) => r.place_id);
    const pos = ids.indexOf(me.place_id);
    return { keyword: k, position: pos >= 0 ? pos + 1 : null, total: ids.length, top: ids.slice(0, 5) };
  });

  // concorrenti: chi compare nelle prime 5 posizioni di almeno una parola chiave, dal più visibile
  const byId = new Map<string, Competitor>();
  results.forEach((list) =>
    list.slice(0, 5).forEach((r, i) => {
      if (r.place_id === me.place_id || (r.business_status && r.business_status !== "OPERATIONAL")) return;
      const cur = byId.get(r.place_id);
      if (cur) cur.best = Math.min(cur.best, i + 1);
      else byId.set(r.place_id, { place_id: r.place_id, name: r.name, category: r.category, city: r.city, rating: r.rating, reviews: r.reviews, website: r.website, maps_url: r.maps_url, best: i + 1, site: null });
    }),
  );
  const competitors = [...byId.values()].sort((a, b) => a.best - b.best || (b.reviews ?? 0) - (a.reviews ?? 0)).slice(0, 8);

  // siti dei concorrenti: se li abbiamo già analizzati di recente li riuso, altrimenti li controllo ora
  const { data: known } = await supabase
    .from("prospects")
    .select("place_id, site, site_checked_at")
    .in("place_id", competitors.map((c) => c.place_id));
  const recent = new Map((known ?? []).filter((k) => k.site && k.site_checked_at && Date.now() - Date.parse(k.site_checked_at) < 7 * 86400_000).map((k) => [k.place_id, k.site as unknown as SiteCheck]));
  await Promise.all(
    competitors.map(async (c) => {
      if (!c.website) return;
      c.site = pickSite(recent.get(c.place_id) ?? (await checkSite(c.website)));
    }),
  );

  const comparison: Comparison = {
    keywords: kw,
    me: {
      place_id: me.place_id,
      name: me.name,
      category: me.category,
      city: me.city,
      rating: me.rating,
      reviews: me.reviews,
      website: me.website,
      maps_url: me.maps_url,
      best: kw.reduce<number | null>((b, k) => (k.position && (!b || k.position < b) ? k.position : b), null),
      site: pickSite(me.site as unknown as SiteCheck | null),
    },
    competitors,
    at: new Date().toISOString(),
  };
  const { error } = await supabase
    .from("prospects")
    .update({ comparison: comparison as unknown as Json, compared_at: comparison.at })
    .eq("id", id);
  if (error) return fromDbError(error);
  revalidatePath(`${PATH}/${id}`);
  return { ok: true, message: `Confronto pronto: ${competitors.length} concorrenti, ${keywords.length} ${keywords.length === 1 ? "parola chiave" : "parole chiave"}` };
}

/** Link alla demo preparata per questa azienda (vuoto = lo tolgo) */
export async function setDemoUrlAction(id: string, url: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const pid = z.guid().parse(id);
  let v = url.trim();
  if (v && !/^https?:\/\//i.test(v)) v = `https://${v}`;
  if (v) {
    try {
      const u = new URL(v);
      if (!u.hostname.includes(".") || v.length > 500) throw new Error();
      v = u.toString();
    } catch {
      return { ok: false, error: "Link della demo non valido" };
    }
  }
  const supabase = await createClient();
  const { error } = await supabase.from("prospects").update({ demo_url: v || null }).eq("id", pid);
  if (error) return fromDbError(error);
  revalidatePath(`${PATH}/${pid}`);
  return { ok: true, message: v ? "Link della demo salvato" : "Link della demo tolto" };
}

const templateSchema = z.object({
  id: z.guid().optional(),
  name: z.string().trim().min(1, "Dai un nome al modello").max(80),
  channel: z.enum(["whatsapp", "email", "telefono", "linkedin"]),
  tone: z.enum(["tu", "voi"]),
  subject: z.string().trim().max(200).optional().nullable(),
  body: z.string().trim().min(1, "Il testo è vuoto").max(4000, "Testo troppo lungo (massimo 4000 caratteri)"),
  is_default: z.boolean().default(false),
});

/** Crea o modifica un modello di messaggio */
export async function saveTemplateAction(input: z.input<typeof templateSchema>): Promise<ActionResult<{ id: string }>> {
  await requireRole([...EDITORS]);
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dati non validi" };
  const { id, ...v } = parsed.data;
  const row = { ...v, subject: v.channel === "email" ? v.subject || null : null };
  const supabase = await createClient();
  // un solo predefinito per canale
  if (row.is_default) {
    let q = supabase.from("message_templates").update({ is_default: false }).eq("channel", row.channel).eq("is_default", true);
    if (id) q = q.neq("id", id);
    const { error } = await q;
    if (error) return fromDbError(error);
  }
  const res = id
    ? await supabase.from("message_templates").update(row).eq("id", id).select("id").single()
    : await supabase.from("message_templates").insert(row).select("id").single();
  if (res.error) return fromDbError(res.error);
  revalidatePath(PATH, "layout");
  return { ok: true, message: id ? "Modello salvato" : "Modello creato", data: { id: res.data.id } };
}

export async function deleteTemplateAction(id: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const supabase = await createClient();
  const { error } = await supabase.from("message_templates").delete().eq("id", z.guid().parse(id));
  if (error) return fromDbError(error);
  revalidatePath(PATH, "layout");
  return { ok: true, message: "Modello eliminato" };
}

/** Nome del referente da salutare (es. "Valentina") */
export async function setContactNameAction(id: string, name: string): Promise<ActionResult> {
  await requireRole([...EDITORS]);
  const v = name.trim().slice(0, 80);
  const supabase = await createClient();
  const { error } = await supabase.from("prospects").update({ contact_name: v || null }).eq("id", z.guid().parse(id));
  if (error) return fromDbError(error);
  revalidatePath(`${PATH}/${id}`);
  return { ok: true, message: v ? "Referente salvato" : "Referente tolto" };
}
