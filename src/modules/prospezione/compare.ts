/**
 * Confronto di un'azienda con i concorrenti della zona: per ogni parola chiave (es. "pizzeria Longobucco")
 * la posizione su Google Maps e chi compare prima, poi lo stato dei siti dei concorrenti.
 * Serve a mostrare al cliente, con dati concreti, dove perde visibilità rispetto agli altri.
 */
import type { SiteCheck } from "./site-check";

export type CompetitorSite = Pick<SiteCheck, "reachable" | "https" | "mobile" | "booking" | "ecommerce" | "copyrightYear" | "ms" | "builder" | "cms">;

export type Competitor = {
  place_id: string;
  name: string;
  category: string | null;
  city: string | null;
  rating: number | null;
  reviews: number | null;
  website: string | null;
  maps_url: string | null;
  /** posizione migliore tra le parole chiave (1 = primo) */
  best: number;
  site: CompetitorSite | null;
};

export type KeywordResult = {
  keyword: string;
  /** posizione dell'azienda (1 = prima), null se non compare tra i primi `total` */
  position: number | null;
  total: number;
  /** place_id dei primi 5 */
  top: string[];
};

export type Comparison = {
  keywords: KeywordResult[];
  me: Omit<Competitor, "best"> & { best: number | null };
  competitors: Competitor[];
  at: string;
};

export function pickSite(s: SiteCheck | null): CompetitorSite | null {
  if (!s) return null;
  return { reachable: s.reachable, https: s.https, mobile: s.mobile, booking: s.booking, ecommerce: s.ecommerce, copyrightYear: s.copyrightYear, ms: s.ms, builder: s.builder, cms: s.cms };
}

/** Parole chiave proposte: categoria e settore cercato, con il comune */
export function suggestKeywords(p: { category?: string | null; city?: string | null }, sector?: string | null) {
  const city = p.city?.trim();
  if (!city) return [];
  const out = new Set<string>();
  const add = (s?: string | null) => {
    const v = s?.trim().toLowerCase();
    if (v && v.length >= 3) out.add(`${v} ${city}`);
  };
  add(p.category);
  add(sector);
  return [...out].slice(0, 3);
}

/** Categorie dove contano le prenotazioni o il negozio online (stesse regole del punteggio) */
const BOOKING = /ristorante|pizzeria|trattoria|osteria|agriturismo|hotel|albergo|b&b|bed and breakfast|parrucchier|barbier|estetic|centro benessere|spa|palestra|fisioterap|dentist|odontoiatr|medico|studio medico|veterinari|nutrizionist|psicolog|osteopat|autoscuola|officina|carrozzeria|gommista|lavaggio|tatuaggi|scuola|corsi/i;

/** "3 concorrenti su 5", "1 concorrente su 5", "tutti i 5 concorrenti" */
const of = (k: number, n: number) => (k === n ? (n === 1 ? "l'unico concorrente" : `tutti i ${n} concorrenti`) : `${k} ${k === 1 ? "concorrente" : "concorrenti"} su ${n}`);

/**
 * I punti da far vedere al cliente, in ordine di forza, scritti per lui ("la vostra attività").
 * Solo fatti ricavati dai dati: niente promesse.
 */
export function talkingPoints(c: Comparison): string[] {
  const pts: string[] = [];
  const me = c.me;
  const comps = c.competitors;
  const withSite = comps.filter((x) => x.website);
  const n = comps.length;

  // posizioni (dei risultati conosco nel dettaglio solo i primi 5)
  const firsts = c.keywords.filter((k) => k.position === 1);
  if (firsts.length > 1) pts.push(`Su Google Maps siete primi per ${firsts.map((k) => `«${k.keyword}»`).join(", ").replace(/, ([^,]*)$/, " e $1")}: un sito curato serve a non perdere chi poi vi confronta con gli altri.`);
  for (const k of c.keywords) {
    if (firsts.length > 1 && k.position === 1) continue;
    const top = k.top.filter((id) => id !== me.place_id);
    const topComps = comps.filter((x) => top.includes(x.place_id));
    const topWithSite = topComps.filter((x) => x.website).length;
    const siteNote = topComps.length ? `; dei primi ${topComps.length} concorrenti, ${topWithSite === topComps.length ? "tutti hanno" : `${topWithSite} ${topWithSite === 1 ? "ha" : "hanno"}`} un sito` : "";
    if (k.position == null) {
      pts.push(`Chi cerca «${k.keyword}» su Google Maps non vi trova tra i primi ${k.total} risultati${siteNote}.`);
    } else if (k.position > 1) {
      pts.push(`Cercando «${k.keyword}» su Google Maps siete ${k.position}° su ${k.total}: prima di voi ${k.position === 2 ? "c'è 1 attività" : `ci sono ${k.position - 1} attività`}${siteNote}.`);
    } else {
      pts.push(`Cercando «${k.keyword}» su Google Maps siete primi: un sito curato serve a non perdere chi poi vi confronta con gli altri.`);
    }
  }

  // sito
  if (n) {
    if (!me.website) {
      pts.push(`${withSite.length ? `${of(withSite.length, n)} ${withSite.length === 1 ? "ha" : "hanno"} un sito; ` : ""}la vostra scheda Google non indica un sito, quindi chi vi trova non vede servizi, foto o prezzi fuori da Google.`);
    } else if (me.site && !me.site.reachable) {
      const ok = withSite.filter((x) => x.site?.reachable).length;
      pts.push(`Il vostro sito in questo momento non risponde${ok ? `, mentre ${of(ok, n)} ${ok === 1 ? "ha" : "hanno"} un sito funzionante` : ""}.`);
    } else if (me.site) {
      const mobileComps = comps.filter((x) => x.site?.reachable && x.site.mobile).length;
      const httpsComps = comps.filter((x) => x.site?.reachable && x.site.https).length;
      if (!me.site.mobile) pts.push(`Il vostro sito non è pensato per il telefono, da cui arriva la maggior parte delle ricerche locali${mobileComps ? `; ${of(mobileComps, n)} ce l'${mobileComps === 1 ? "ha" : "hanno"} adatto` : ""}.`);
      if (!me.site.https) pts.push(`Il vostro sito non è sicuro (manca https) e il browser lo segnala ai visitatori${httpsComps ? `; ${of(httpsComps, n)} ${httpsComps === 1 ? "ha" : "hanno"} un sito sicuro` : ""}.`);
      if (me.site.copyrightYear && me.site.copyrightYear <= new Date(c.at).getFullYear() - 3) pts.push(`Il vostro sito sembra fermo dal ${me.site.copyrightYear}.`);
    }
    // prenotazioni
    if (BOOKING.test(me.category ?? "")) {
      const bookComps = comps.filter((x) => x.site?.booking).length;
      if (bookComps && !me.site?.booking) pts.push(`${of(bookComps, n)} ${bookComps === 1 ? "permette" : "permettono"} di prenotare online; da voi no.`);
    }
    // recensioni
    const revs = comps.map((x) => x.reviews ?? 0);
    const avg = revs.length ? Math.round(revs.reduce((a, b) => a + b, 0) / revs.length) : 0;
    if (me.reviews != null && avg) {
      if (me.reviews >= avg) pts.push(`Avete ${me.reviews} recensioni su Google, più della media dei concorrenti (${avg}): una reputazione che un sito valorizzerebbe.`);
      else pts.push(`Avete ${me.reviews} recensioni su Google contro una media di ${avg} dei concorrenti.`);
    }
  }
  return pts;
}
