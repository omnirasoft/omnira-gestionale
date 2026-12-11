/** Link per aprire una mail già scritta: in Gmail con un account scelto, oppure nel programma di posta */

export type Draft = { to?: string[]; bcc?: string[]; subject: string; body: string };

/** Gmail apre la bozza con l'account indicato (se è collegato nel browser) */
export function gmailUrl(from: string, d: Draft) {
  const p = new URLSearchParams({ view: "cm", fs: "1", authuser: from, su: d.subject, body: d.body });
  if (d.to?.length) p.set("to", d.to.join(","));
  if (d.bcc?.length) p.set("bcc", d.bcc.join(","));
  return `https://mail.google.com/mail/?${p.toString()}`;
}

/** Programma di posta del computer (Outlook, Mail…): il mittente si sceglie lì */
export function mailtoUrl(d: Draft) {
  const p: string[] = [`subject=${encodeURIComponent(d.subject)}`, `body=${encodeURIComponent(d.body)}`];
  if (d.bcc?.length) p.unshift(`bcc=${encodeURIComponent(d.bcc.join(","))}`);
  return `mailto:${(d.to ?? []).join(",")}?${p.join("&")}`;
}

/** Testo comune per più aziende insieme (senza dettagli di una sola) */
export function groupDraft(me: { name: string; company: string; phone: string | null }): Omit<Draft, "bcc"> {
  const first = me.name.split(" ")[0];
  return {
    subject: `${me.company}: siti e software per la vostra attività`,
    body: `Buongiorno,

sono ${first} di ${me.company}, una software house che lavora con piccole e medie attività della zona.

Ci occupiamo di siti veloci e pensati per il telefono, negozi online, prenotazioni online e strumenti su misura per risparmiare tempo nel lavoro di tutti i giorni.

Se vi interessa, vi mostriamo in 15 minuti cosa potremmo fare per voi e quanto costerebbe. Se invece non è il momento, nessun problema: rispondete pure "no grazie" e non vi scriveremo più.

Buona giornata,
${me.name}
${me.company}${me.phone ? ` · ${me.phone}` : ""}`,
  };
}
