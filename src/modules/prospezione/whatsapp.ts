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
    const pos = k.position == null ? `${p.name} non compare tra i primi ${k.total} risultati` : `${p.name} è ${k.position}° su ${k.total}`;
    return `cercando «${k.keyword}» su Google Maps ${pos}${others.length && withSite ? `, mentre ${withSite === others.length ? "tutti i primi" : `${withSite} dei primi ${others.length}`} concorrenti hanno un sito` : ""}`;
  }
  const s = p.site as SiteCheck | null;
  if (!p.website) return `ho notato che la scheda Google di ${p.name} non indica un sito, quindi chi vi cerca non vede servizi, foto o prezzi fuori da Google`;
  if (s && !s.reachable) return `ho provato ad aprire il sito di ${p.name} ma in questo momento non si apre`;
  if (s && !s.mobile) return `ho visto che il sito di ${p.name} sul telefono non si legge bene, ed è da lì che arriva la maggior parte delle ricerche`;
  if (s && !s.https) return `ho visto che il sito di ${p.name} non è sicuro (manca https) e il browser lo segnala ai visitatori`;
  if (s?.copyrightYear && s.copyrightYear <= new Date().getFullYear() - 3) return `ho visto che il sito di ${p.name} sembra fermo dal ${s.copyrightYear}`;
  return `ho dato un'occhiata alla presenza online di ${p.name} e ci sono un paio di cose che si potrebbero migliorare`;
}

/** Testo base: si può cambiare e salvare; {attività}, {gancio}, {demo}, {nome}, {azienda} si riempiono da soli */
export const WA_BASE = `Buongiorno, sono {nome}, co-fondatore di {azienda}.

Vi scrivo perché {gancio}.

Ho 18 anni di esperienza nel settore e oggi, grazie all'intelligenza artificiale, realizziamo siti e software con costi fino al 50% più bassi.

{demo}

Se preferite non ricevere messaggi, basta scrivermelo.

{nome} – {azienda}`;

export function waText(base: string, p: P, me: { name: string; company: string }, demoUrl?: string) {
  const g = hookFor(p);
  const url = demoUrl?.trim() ? (/^https?:\/\//i.test(demoUrl.trim()) ? demoUrl.trim() : `https://${demoUrl.trim()}`) : "";
  const demo = url
    ? `Vi ho preparato una demo di come potrebbe essere il vostro sito: ${url}`
    : `Vi ho preparato una demo con i vostri dati da Google: posso mandarvela qui?`;
  return base
    .replaceAll("{attività}", p.name)
    .replaceAll("{gancio}", g)
    .replaceAll("{demo}", demo)
    .replaceAll("{nome}", me.name)
    .replaceAll("{azienda}", me.company)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
