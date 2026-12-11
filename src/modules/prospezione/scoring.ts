import type { SiteCheck } from "./site-check";

/** Categorie in cui un e-commerce o le prenotazioni online fanno davvero la differenza */
const SHOP = /negozio|abbigliamento|calzature|gioielleria|ferramenta|enoteca|vini|cantina|alimentari|gastronomia|panificio|pasticceria|fiorist|arredament|mobili|elettronica|ottica|profumeria|libreria|giocattoli|articoli|store|shop|boutique|vivaio|agricol|frantoio|caseificio|macelleria|bottega|erboristeria/i;
const BOOKING = /ristorante|pizzeria|trattoria|osteria|agriturismo|hotel|albergo|b&b|bed and breakfast|parrucchier|barbier|estetic|centro benessere|spa|palestra|fisioterap|dentist|odontoiatr|medico|studio medico|veterinari|nutrizionist|psicolog|osteopat|autoscuola|officina|carrozzeria|gommista|lavaggio|tatuaggi|scuola|corsi/i;

export type Scored = { score: number; reasons: string[]; tags: string[] };

/**
 * Quanto è promettente un'azienda per Omnira Soft (1 = poco, 5 = molto) e perché.
 * Più problemi visibili ha la sua presenza online, più è probabile che le serva una mano.
 */
export function scoreProspect(p: { category?: string | null; rating?: number | null; reviews?: number | null; website?: string | null; business_status?: string | null; site_source?: string | null; site_guessed_at?: string | null }, site: SiteCheck | null, year = new Date().getFullYear()): Scored {
  const reasons: string[] = [];
  const tags: string[] = [];
  let pts = 0;
  const cat = p.category ?? "";

  if (p.business_status && p.business_status !== "OPERATIONAL") {
    return { score: 1, reasons: ["Su Google risulta chiusa o sospesa"], tags: ["Chiusa"] };
  }
  if (!p.website && p.site_source === "nessuno") {
    pts += 5;
    reasons.push("Non ha un sito (verificato): online c'è solo la scheda Google");
    tags.push("Senza sito");
  } else if (!p.website) {
    // Google non lo indica, ma potrebbe averlo lo stesso: non lo diamo per certo finché non è verificato
    pts += 3;
    reasons.push(
      p.site_guessed_at
        ? "Su Google non c'è un sito e non l'abbiamo trovato dal nome: verifica prima di proporlo"
        : "Su Google non c'è un sito: da verificare",
    );
    tags.push(p.site_guessed_at ? "Nessun sito trovato" : "Nessun sito su Google");
  } else if (site && !site.reachable) {
    pts += 4;
    reasons.push(`Il sito non funziona (${(site.error ?? "non raggiungibile").toLowerCase()})`);
    tags.push("Sito rotto");
  } else if (site) {
    if (!site.mobile) {
      pts += 2;
      reasons.push("Il sito non è fatto per il telefono");
      tags.push("Non mobile");
    }
    if (!site.https) {
      pts += 1;
      reasons.push("Il sito non è sicuro (manca https): il browser lo segnala ai visitatori");
      tags.push("Non sicuro");
    }
    if (site.copyrightYear && site.copyrightYear <= year - 3) {
      pts += 1;
      reasons.push(`Il sito sembra fermo dal ${site.copyrightYear}`);
      tags.push(`Fermo dal ${site.copyrightYear}`);
    }
    if (site.ms && site.ms > 3500) {
      pts += 1;
      reasons.push(`Il sito è lento (${(site.ms / 1000).toFixed(1).replace(".", ",")} s solo per rispondere)`);
      tags.push("Lento");
    }
    if (site.builder && /Wix|Jimdo|GoDaddy|Italiaonline/.test(site.builder)) {
      pts += 1;
      reasons.push(`Fatto con ${site.builder}: limitato e poco personalizzabile`);
      tags.push(site.builder);
    }
    if (SHOP.test(cat) && !site.ecommerce) {
      pts += 1;
      reasons.push("Vende prodotti ma non ha un negozio online");
      tags.push("Senza e-commerce");
    }
    if (BOOKING.test(cat) && !site.booking) {
      pts += 1;
      reasons.push("Lavora su appuntamento ma non ha prenotazioni online");
      tags.push("Senza prenotazioni");
    }
    if (!site.cookieBanner && site.analytics) {
      reasons.push("Usa strumenti di tracciamento senza un banner cookie riconoscibile");
      tags.push("Cookie");
    }
    if (!site.description) tags.push("SEO debole");
  }

  const problems = reasons.length;
  // segnali che l'azienda è attiva e ha clienti: vale la pena investire
  if ((p.reviews ?? 0) >= 50) {
    pts += 1;
    reasons.push(`Attività avviata: ${p.reviews} recensioni su Google${p.rating ? ` (${String(p.rating).replace(".", ",")}★)` : ""}`);
  } else if ((p.reviews ?? 0) < 5 && p.website) {
    pts -= 1;
  }

  const score = Math.max(1, Math.min(5, pts <= 0 ? 1 : pts >= 6 ? 5 : Math.ceil(pts * 0.8)));
  if (!problems) reasons.unshift("Presenza online già curata: meno urgente");
  return { score, reasons, tags };
}
