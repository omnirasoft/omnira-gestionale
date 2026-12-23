import "server-only";
import { createClient } from "@/lib/supabase/server";
import { quoteTotals } from "@/modules/preventivi/totals";
import type { SiteCheck } from "./site-check";

/**
 * Analisi di mercato sui vostri dati: per settore, comune o canale, quante aziende avete trovato,
 * com'è messa la loro presenza online e come rispondono ai vostri contatti (fino ai preventivi accettati).
 */

export type GroupBy = "settore" | "comune" | "canale";

export type Group = {
  key: string;
  found: number;
  noSite: number;
  withSite: number;
  siteIssues: number;
  reviewsMedian: number | null;
  ratingAvg: number | null;
  scoreAvg: number | null;
  contacted: number;
  interested: number;
  notInterested: number;
  won: number;
  wonCents: number;
};

export type Analysis = {
  groups: Group[];
  totals: Group;
  quotesLinked: number;
};

const CHANNEL: Record<string, string> = { whatsapp: "WhatsApp", email: "Email", telefono: "Telefonata", linkedin: "LinkedIn", di_persona: "Di persona" };
const ADVANCED = new Set(["call", "analisi", "preventivo", "vinto"]);

const median = (a: number[]) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Il sito ha problemi che si possono proporre di risolvere */
function siteHasIssues(s: SiteCheck | null) {
  if (!s) return false;
  if (!s.reachable || !s.mobile || !s.https) return true;
  return !!s.copyrightYear && s.copyrightYear <= new Date().getFullYear() - 3;
}

export async function marketAnalysis(by: GroupBy): Promise<Analysis> {
  const supabase = await createClient();
  const [{ data: prospects }, { data: quotes }] = await Promise.all([
    supabase
      .from("prospects")
      .select("id, status, category, city, website, site, rating, reviews, score, channel, contacted_at, lead_id, search:prospect_searches(sector), lead:leads(stage, client_id)"),
    supabase
      .from("quotes")
      .select("id, lead_id, client_id, status, discount_cents, vat_rate, items:quote_items(quantity, unit_price_cents, frequency)")
      .eq("status", "accettato")
      .is("deleted_at", null),
  ]);

  // preventivi accettati collegati a un lead della prospezione (direttamente o tramite il cliente nato dal lead)
  const byLead = new Map<string, number>();
  const byClient = new Map<string, number>();
  for (const q of quotes ?? []) {
    const total = quoteTotals(q.items ?? [], q.discount_cents, q.vat_rate).net;
    if (q.lead_id) byLead.set(q.lead_id, (byLead.get(q.lead_id) ?? 0) + total);
    else if (q.client_id) byClient.set(q.client_id, (byClient.get(q.client_id) ?? 0) + total);
  }

  type Acc = Group & { _reviews: number[]; _ratings: number[]; _scores: number[] };
  const groups = new Map<string, Acc>();
  const blank = (key: string): Acc => ({ key, found: 0, noSite: 0, withSite: 0, siteIssues: 0, reviewsMedian: null, ratingAvg: null, scoreAvg: null, contacted: 0, interested: 0, notInterested: 0, won: 0, wonCents: 0, _reviews: [], _ratings: [], _scores: [] });
  const all = blank("Totale");
  let quotesLinked = 0;

  for (const p of prospects ?? []) {
    const search = p.search as { sector: string } | null;
    const lead = p.lead as { stage: string; client_id: string | null } | null;
    const contacted = !!p.contacted_at || ["contattato", "interessato", "non_interessato"].includes(p.status);
    const key =
      by === "comune"
        ? p.city ?? "Senza comune"
        : by === "canale"
          ? contacted
            ? CHANNEL[p.channel ?? ""] ?? "Non indicato"
            : null
          : cap((search?.sector ?? p.category ?? "Altro").trim().toLowerCase());
    if (!key) continue;
    const g = groups.get(key) ?? blank(key);
    groups.set(key, g);
    const value = (p.lead_id && byLead.get(p.lead_id)) || (lead?.client_id && byClient.get(lead.client_id)) || 0;
    if (value) quotesLinked++;
    for (const t of [g, all]) {
      t.found++;
      if (p.website) {
        t.withSite++;
        if (siteHasIssues(p.site as SiteCheck | null)) t.siteIssues++;
      } else t.noSite++;
      if (p.reviews != null) t._reviews.push(p.reviews);
      if (p.rating != null) t._ratings.push(Number(p.rating));
      if (p.score != null) t._scores.push(p.score);
      if (contacted) {
        t.contacted++;
        if (p.status === "interessato" || (lead && ADVANCED.has(lead.stage))) t.interested++;
        if (p.status === "non_interessato") t.notInterested++;
        if (lead?.stage === "vinto" || value) t.won++;
        t.wonCents += value;
      }
    }
  }

  const finish = (g: Acc): Group => {
    const { _reviews, _ratings, _scores, ...rest } = g;
    return { ...rest, reviewsMedian: median(_reviews), ratingAvg: avg(_ratings), scoreAvg: avg(_scores) };
  };
  return {
    groups: [...groups.values()].map(finish).sort((a, b) => b.found - a.found),
    totals: finish(all),
    quotesLinked,
  };
}

/** Le frasi in cima alla pagina: solo dove i numeri bastano a dire qualcosa */
export function highlights(groups: Group[], by: GroupBy) {
  const out: string[] = [];
  const what = by === "comune" ? "comune" : by === "canale" ? "canale" : "settore";
  const enough = groups.filter((g) => g.found >= 5);
  if (by !== "canale" && enough.length >= 2) {
    const best = [...enough].sort((a, b) => b.noSite / b.found - a.noSite / a.found)[0];
    out.push(`Il ${what} con più aziende senza sito è «${best.key}»: ${Math.round((best.noSite / best.found) * 100)}% su ${best.found} trovate.`);
    const busy = [...enough].filter((g) => g.reviewsMedian != null).sort((a, b) => (b.reviewsMedian ?? 0) - (a.reviewsMedian ?? 0))[0];
    if (busy) out.push(`Le attività con più clienti (recensioni) sono in «${busy.key}»: in media ${busy.reviewsMedian} recensioni a testa.`);
  }
  const responsive = groups.filter((g) => g.contacted >= 5);
  if (responsive.length >= 2) {
    const best = [...responsive].sort((a, b) => b.interested / b.contacted - a.interested / a.contacted)[0];
    out.push(`Il ${what} che risponde meglio ai vostri contatti è «${best.key}»: ${Math.round((best.interested / best.contacted) * 100)}% di interessati su ${best.contacted} contattate.`);
  } else {
    out.push("Per capire chi risponde meglio servono almeno 5 contatti per gruppo: i tassi di risposta qui sotto sono indicativi finché i numeri sono piccoli.");
  }
  const money = groups.filter((g) => g.wonCents > 0).sort((a, b) => b.wonCents - a.wonCents)[0];
  if (money) out.push(`Il valore più alto di preventivi accettati viene da «${money.key}».`);
  return out;
}
