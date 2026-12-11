import "server-only";
import type { SiteCheck } from "./site-check";

export type Messages = {
  telefono: string;
  linkedin: string;
  email: { oggetto: string; testo: string };
  ai: boolean;
};

type P = { name: string; category: string | null; city: string | null; website: string | null; reasons: string[]; site: SiteCheck | null };
type Me = { name: string; company: string; phone?: string | null };

/** Proposta concreta in base al problema principale */
function offer(p: P) {
  const r = p.reasons.join(" ").toLowerCase();
  if (!p.website) return { hook: "ho visto che su Google avete la scheda ma non un sito", what: "un sito semplice e veloce, che vi faccia trovare e contattare anche da chi non vi conosce" };
  if (r.includes("non funziona")) return { hook: "ho provato ad aprire il vostro sito e in questo momento non funziona", what: "rimetterlo in piedi in pochi giorni, così chi vi cerca su Google non trova una pagina di errore" };
  if (r.includes("negozio online")) return { hook: "ho visto che non avete ancora un negozio online", what: "un e-commerce collegato al vostro magazzino, per vendere anche fuori zona" };
  if (r.includes("prenotazioni online")) return { hook: "ho visto che per prenotare bisogna ancora chiamare", what: "le prenotazioni online sul vostro sito, con promemoria automatici ai clienti" };
  if (r.includes("telefono")) return { hook: "ho aperto il vostro sito dal telefono e si vede male", what: "rifarlo pensato per il telefono, che è da dove arriva la maggior parte delle visite" };
  if (r.includes("fermo dal") || r.includes("lento")) return { hook: "ho dato un'occhiata al vostro sito e sembra un po' datato", what: "rinnovarlo e renderlo più veloce, senza stravolgere quello che funziona" };
  return { hook: "seguiamo diverse attività della zona", what: "automatizzare il lavoro ripetitivo (preventivi, fatture, prenotazioni) con strumenti su misura" };
}

/** Messaggi pronti senza AI: brevi, specifici, con una sola domanda finale */
export function templateMessages(p: P, me: Me): Messages {
  const o = offer(p);
  const where = p.city ? ` di ${p.city}` : "";
  const first = me.name.split(" ")[0];
  return {
    ai: false,
    telefono: [
      `• Presentati: «Buongiorno, sono ${first} di ${me.company}, sviluppiamo siti e software per le attività${where}.»`,
      `• Il motivo: «Vi chiamo perché ${o.hook}.»`,
      `• La proposta in una frase: «Potremmo aiutarvi con ${o.what}.»`,
      "• Domanda: «È un tema su cui state ragionando, o non è il momento?»",
      "• Se sì: proponi 15 minuti di videochiamata o un passaggio in sede. Se no: chiedi se puoi richiamare fra qualche mese.",
      "• Chiedi sempre con chi parlare: il titolare o chi segue il sito.",
    ].join("\n"),
    linkedin: `Buongiorno, sono ${first} di ${me.company}. ${o.hook.charAt(0).toUpperCase() + o.hook.slice(1)}: potremmo aiutarvi con ${o.what}. Se vi interessa, ne parliamo 15 minuti?`,
    email: {
      oggetto: `${p.name}: una proposta concreta`,
      testo: `Buongiorno,\n\nsono ${first} di ${me.company}, una software house${where ? " della zona" : ""} che lavora con piccole e medie attività.\n\n${o.hook.charAt(0).toUpperCase() + o.hook.slice(1)}: potremmo aiutarvi con ${o.what}.\n\nSe vi interessa, vi mostro in 15 minuti come lo faremmo e quanto costerebbe. Se invece non è il momento, nessun problema: rispondete pure "no grazie" e non vi scriverò più.\n\nBuona giornata,\n${me.name}\n${me.company}${me.phone ? ` · ${me.phone}` : ""}`,
    },
  };
}

/** Con la chiave Anthropic: messaggi scritti dall'AI sui dati dell'azienda; altrimenti i modelli sopra */
export async function generateMessages(p: P, me: Me): Promise<Messages> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || process.env.PROSPECTING_AI !== "true") return templateMessages(p, me);
  try {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey: key });
    const facts = {
      azienda: p.name,
      categoria: p.category,
      citta: p.city,
      sito: p.website,
      problemi_visti: p.reasons,
      dettagli_sito: p.site
        ? { telefono_ok: p.site.mobile, https: p.site.https, anno: p.site.copyrightYear, piattaforma: p.site.builder ?? p.site.cms, ecommerce: p.site.ecommerce, prenotazioni: p.site.booking }
        : null,
    };
    const res = await client.messages.create({
      model: process.env.ASSISTANT_MODEL || "claude-sonnet-5-5",
      max_tokens: 1200,
      system: `Scrivi messaggi di primo contatto per ${me.company}, software house italiana (siti, e-commerce, gestionali, app, automazioni). Mittente: ${me.name}.
Regole: italiano semplice, dare del voi, niente frasi fatte né superlativi, citare UN problema concreto osservato, una sola proposta, una sola domanda finale. Mai inventare dati non forniti. Email massimo 90 parole con frase finale che permette di dire "no grazie". LinkedIn massimo 300 caratteri. Telefono: scaletta a punti di 5-6 righe.
Rispondi SOLO con JSON: {"telefono": "...", "linkedin": "...", "email": {"oggetto": "...", "testo": "..."}}`,
      messages: [{ role: "user", content: JSON.stringify(facts) }],
    });
    const text = res.content.map((c) => (c.type === "text" ? c.text : "")).join("");
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Omit<Messages, "ai">;
    if (!json.telefono || !json.linkedin || !json.email?.testo) throw new Error("risposta incompleta");
    return { ...json, ai: true };
  } catch {
    return templateMessages(p, me);
  }
}
