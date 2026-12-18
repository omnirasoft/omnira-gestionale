/**
 * Primo contatto su WhatsApp: il messaggio si prepara qui e si apre nel WhatsApp di chi lo manda
 * (link wa.me), che lo rilegge e lo invia. Nessun invio automatico: WhatsApp non consente messaggi
 * a freddo dalle API senza consenso, e un messaggio personale è quello che le persone leggono.
 */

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
