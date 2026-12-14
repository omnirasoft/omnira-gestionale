/**
 * Primo contatto su WhatsApp: il messaggio si prepara qui e si apre nel WhatsApp di chi lo manda
 * (link wa.me), che lo rilegge e lo invia. Nessun invio automatico: WhatsApp non consente messaggi
 * a freddo dalle API senza consenso, e un messaggio personale è quello che le persone leggono.
 */
import type { Comparison } from "./compare";
import type { SiteCheck } from "./site-check";

/** Numero in formato internazionale senza "+", e se è un cellulare (i fissi di solito non hanno WhatsApp) */
export function waNumber(phone: string | null | undefined): { intl: string; mobile: boolean } | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else d = `39${d}`; // numeri italiani scritti senza prefisso
  if (d.length < 9 || d.length > 15) return null;
  // in Italia i cellulari iniziano con 3, i fissi con 0
  const mobile = d.startsWith("39") ? d[2] === "3" : true;
  return { intl: d, mobile };
}

export function waUrl(intl: string, text: string) {
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

type P = {
  name: string;
  website: string | null;
  site: unknown;
  comparison?: unknown;
};

/** Una frase concreta su quello che abbiamo visto online, la parte che rende il messaggio non "di massa" */
export function hookFor(p: P): string {
  const c = p.comparison as Comparison | null | undefined;
  const k = c?.keywords.find((x) => x.position == null || x.position > 1);
  if (k && c) {
    const others = c.competitors.filter((x) => k.top.includes(x.place_id));
    const withSite = others.filter((x) => x.website).length;
    const where = k.position == null ? `non comparite tra i primi ${k.total} risultati` : `comparite al ${k.position}° posto`;
    const rivals = others.length && withSite ? `, mentre ${withSite === others.length ? "i concorrenti che vi stanno davanti hanno tutti" : `${withSite} dei concorrenti che vi stanno davanti hanno`} un sito` : "";
    return `cercando «${k.keyword}» su Google Maps ho visto che ${where}${rivals}`;
  }
  const s = p.site as SiteCheck | null;
  if (!p.website) return `cercando ${p.name} su Google ho visto che la vostra scheda non ha un sito collegato: chi vi trova non può vedere servizi, foto o prezzi, e spesso sceglie chi glieli mostra`;
  if (s && !s.reachable) return `ho provato ad aprire il vostro sito, ma in questo momento non si apre: chi vi cerca su Google trova una pagina che non funziona`;
  if (s && !s.mobile) return `ho visto che il vostro sito sul telefono non si legge bene, ed è proprio da lì che arriva la maggior parte delle ricerche`;
  if (s && !s.https) return `ho visto che il vostro sito non è sicuro (manca https) e il browser lo segnala a chi lo apre`;
  if (s?.copyrightYear && s.copyrightYear <= new Date().getFullYear() - 3) return `ho visto che il vostro sito sembra fermo dal ${s.copyrightYear}`;
  return `ho dato un'occhiata alla vostra presenza online e ci sono un paio di cose che si potrebbero migliorare`;
}

/**
 * Testo base: si può cambiare e salvare. Si riempiono da soli {nome}, {azienda}, {attività},
 * {gancio} / {Gancio} (con la maiuscola) e {demo}.
 */
export const WA_BASE = `Buongiorno, sono {nome}, co-fondatore di {azienda}.

{Gancio}.

Da 18 anni realizziamo siti e software per attività come la vostra. Oggi, lavorando con l'intelligenza artificiale, abbiamo ridotto i tempi di sviluppo e possiamo farvi uno sconto fino al 50% rispetto ai prezzi che trovate su omnirasoft.it.

{demo}

Se non vi interessa, basta rispondere «no grazie» e non vi scriverò più.

{nome} – {azienda}`;

export function waText(base: string, p: P, me: { name: string; company: string }, demoUrl?: string) {
  const g = hookFor(p);
  const url = demoUrl?.trim() ? (/^https?:\/\//i.test(demoUrl.trim()) ? demoUrl.trim() : `https://${demoUrl.trim()}`) : "";
  const demo = url
    ? `Vi ho preparato una demo di come potrebbe essere il vostro sito, la trovate qui:\n${url}\n\nSe vi piace, sono disponibile per una prima telefonata o per passare da voi: ditemi voi quando vi è più comodo.`
    : `Vi ho preparato una piccola demo di come potrebbe essere il vostro sito, con i vostri dati di Google. Ve la mando qui? Sono disponibile anche per una prima telefonata o per passare da voi.`;
  return base
    .replaceAll("{attività}", p.name)
    .replaceAll("{Gancio}", g.charAt(0).toUpperCase() + g.slice(1))
    .replaceAll("{gancio}", g)
    .replaceAll("{demo}", demo)
    .replaceAll("{nome}", me.name)
    .replaceAll("{azienda}", me.company)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
