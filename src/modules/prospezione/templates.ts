/**
 * Modelli dei messaggi di primo contatto: testi scritti da voi con segnaposto tra graffe,
 * che il gestionale riempie con i dati dell'azienda scelta (nome, città, recensioni, cosa manca online…).
 */
import { CATEGORY_GROUPS } from "./categories";
import type { SiteCheck } from "./site-check";

export type TemplateChannel = "whatsapp" | "email" | "telefono" | "linkedin";
export type TemplateTone = "tu" | "voi";

export type MessageTemplate = {
  id: string;
  name: string;
  channel: TemplateChannel;
  tone: TemplateTone;
  subject: string | null;
  body: string;
  is_default: boolean;
  created_by: string | null;
  updated_at: string;
};

export const CHANNELS: { value: TemplateChannel; label: string }[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "telefono", label: "Telefonata" },
  { value: "linkedin", label: "LinkedIn" },
];

/** I segnaposto, con la spiegazione che compare nell'editor */
export const PLACEHOLDERS: { key: string; help: string }[] = [
  { key: "contatto", help: "il nome del referente scritto nella scheda (es. Valentina); se manca resta solo «Buongiorno,»" },
  { key: "attività", help: "il nome dell'attività (es. La Vecchia Stazione)" },
  { key: "città", help: "il comune (es. Terni)" },
  { key: "settore", help: "il settore con l'articolo, dalla ricerca fatta (es. «della ristorazione»)" },
  { key: "gancio", help: "cosa abbiamo visto online: «non hai un sito web, anche se hai quasi 400 recensioni con una media molto alta», «il sito dal telefono non si legge bene»…" },
  { key: "proposta", help: "«la realizzazione del tuo sito» se non ce l'ha, «il rifacimento del tuo sito» se ce l'ha" },
  { key: "recensioni", help: "quante recensioni ha su Google, arrotondate (es. quasi 400)" },
  { key: "voto", help: "il voto medio su Google (es. 4,7)" },
  { key: "sito", help: "l'indirizzo del suo sito, se c'è" },
  { key: "demo", help: "il link alla demo salvato nella scheda" },
  { key: "nome", help: "il tuo nome e cognome" },
  { key: "nome_breve", help: "il tuo nome" },
  { key: "azienda", help: "la vostra azienda (Omnira Soft)" },
  { key: "telefono", help: "il telefono dell'azienda dalle impostazioni" },
];

/** Settore con l'articolo, dal gruppo della categoria cercata */
const SECTOR_PHRASE: Record<string, string> = {
  Ristorazione: "della ristorazione",
  "Ospitalità e turismo": "dell'ospitalità e del turismo",
  "Bellezza e benessere": "della bellezza e del benessere",
  Salute: "della salute",
  Negozi: "del commercio",
  "Auto e moto": "dell'auto e della moto",
  "Casa ed edilizia": "della casa e dell'edilizia",
  Professionisti: "degli studi professionali",
  "Servizi alle imprese": "dei servizi alle imprese",
  "Produzione e agricoltura": "della produzione e dell'agricoltura",
  "Istruzione e tempo libero": "dell'istruzione e del tempo libero",
};

export function sectorPhrase(sector?: string | null, category?: string | null) {
  const norm = (s: string) => s.trim().toLowerCase();
  // prima la categoria di Google (più precisa), poi il tipo di attività cercato
  for (const s of [category, sector]) {
    if (!s) continue;
    const g = CATEGORY_GROUPS.find((x) => x.items.some((i) => norm(i) === norm(s) || norm(s).startsWith(norm(i).replace(/i$|e$/, ""))));
    if (g && SECTOR_PHRASE[g.group]) return SECTOR_PHRASE[g.group];
  }
  return sector ? `dei ${norm(sector)}` : "delle attività come la tua";
}

/** 396 → "quasi 400", 312 → "oltre 300", 46 → "46" */
export function approxReviews(n: number) {
  if (n < 100) return String(n);
  const step = n < 1000 ? 100 : 500;
  const up = Math.ceil(n / step) * step;
  if (up !== n && up - n <= up * 0.08) return `quasi ${up.toLocaleString("it-IT")}`;
  const down = Math.floor(n / step) * step;
  return down === n ? n.toLocaleString("it-IT") : `oltre ${down.toLocaleString("it-IT")}`;
}

export type TemplateSubject = {
  name: string;
  city: string | null;
  category: string | null;
  sector?: string | null;
  website: string | null;
  site: unknown;
  rating: number | null;
  reviews: number | null;
  contact_name?: string | null;
  demo_url?: string | null;
};

export type Sender = { name: string; company: string; phone?: string | null };

/** La frase su cosa abbiamo visto online, al "tu" o al "voi" */
export function hook(p: TemplateSubject, tone: TemplateTone) {
  const tu = tone === "tu";
  const s = p.site as SiteCheck | null;
  if (!p.website) {
    let r = "";
    if ((p.reviews ?? 0) >= 20) {
      r = `, anche se ${tu ? "hai" : "avete"} ${approxReviews(p.reviews!)} recensioni`;
      if ((p.rating ?? 0) >= 4.5) r += " con una media molto alta";
      else if ((p.rating ?? 0) >= 4) r += " con una buona media";
    }
    return `${tu ? "non hai" : "non avete"} un sito web${r}`;
  }
  if (s && !s.reachable) return "il sito in questo momento non si apre";
  if (s && !s.mobile) return "il sito dal telefono non si legge bene, ed è proprio da lì che arriva la maggior parte delle ricerche";
  if (s && !s.https) return "il sito non è sicuro (manca https) e il browser lo segnala a chi lo apre";
  if (s?.copyrightYear && s.copyrightYear <= new Date().getFullYear() - 3) return `il sito sembra fermo dal ${s.copyrightYear}`;
  return "ci sono un paio di cose della presenza online che si potrebbero migliorare";
}

function withScheme(u: string) {
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

/** Riempie i segnaposto; quelli senza dato spariscono con le parole che li introducono ("a {città}", "Buongiorno {contatto},") */
export function render(t: Pick<MessageTemplate, "tone" | "subject" | "body">, p: TemplateSubject, me: Sender) {
  const tu = t.tone === "tu";
  const values: Record<string, string> = {
    contatto: p.contact_name?.trim() ?? "",
    attività: p.name,
    città: p.city ?? "",
    settore: sectorPhrase(p.sector, p.category),
    gancio: hook(p, t.tone),
    proposta: p.website ? (tu ? "il rifacimento del tuo sito" : "il rifacimento del vostro sito") : tu ? "la realizzazione del tuo sito" : "la realizzazione del vostro sito",
    recensioni: p.reviews != null ? approxReviews(p.reviews) : "",
    voto: p.rating != null ? String(p.rating).replace(".", ",") : "",
    sito: p.website ?? "",
    demo: p.demo_url ? withScheme(p.demo_url) : "",
    nome: me.name,
    nome_breve: me.name.split(" ")[0] ?? me.name,
    azienda: me.company,
    telefono: me.phone ?? "",
  };
  const fill = (text: string) =>
    text
      // segnaposto vuoti: tolgo anche la preposizione o lo spazio prima
      .replace(/(?:\s(?:a|di|da|in|per|su)\s|\s)?\{([a-zà-ù_]+)\}/gi, (m, k: string) => {
        const v = values[k.toLowerCase()];
        if (v === undefined) return m; // segnaposto sconosciuto: lo lascio, si vede nell'anteprima
        if (v) return m.replace(`{${k}}`, v);
        return "";
      })
      .replace(/ +([,.;:!?])/g, "$1")
      .replace(/ · *$/gm, "")
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  return { subject: t.subject ? fill(t.subject) : "", body: fill(t.body) };
}

/** Segnaposto scritti male (es. {citta} senza accento): li segnalo nell'editor */
export function unknownPlaceholders(text: string) {
  const known = new Set(PLACEHOLDERS.map((p) => p.key));
  return [...new Set([...text.matchAll(/\{([^{}\s]+)\}/g)].map((m) => m[1]).filter((k) => !known.has(k.toLowerCase())))];
}

/** Esempio per l'anteprima nell'editor */
export const SAMPLE: TemplateSubject = {
  name: "La Vecchia Stazione",
  city: "Terni",
  category: "Ristorante",
  sector: "ristoranti",
  website: null,
  site: null,
  rating: 4.7,
  reviews: 396,
  contact_name: "Valentina",
  demo_url: null,
};
