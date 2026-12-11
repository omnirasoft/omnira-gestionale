import "server-only";

/**
 * Cerca il sito di un'azienda quando Google non lo indica: prova gli indirizzi più probabili
 * costruiti dal nome (es. "Dott.ssa Joy Grifoni" → joygrifoni.it, joy-grifoni.it, …) e tiene
 * un sito solo se la pagina parla davvero di quell'azienda (nome + città o telefono).
 */

/** Parole che non fanno parte del "nome" vero e proprio */
const STOP = new Set(
  (
    "dott dottssa dottoressa dottor dottore dr dra prof professore professoressa avv avvocato ing ingegnere arch architetto geom rag " +
    "studio centro ambulatorio poliambulatorio clinica laboratorio istituto associazione associati societa soc " +
    "srl srls spa snc sas sapa coop cooperativa ditta impresa individuale ltd di del della dei degli delle da dal e ed il lo la i gli le l un una " +
    "and the of in a al alla ai presso via piazza " +
    "psicologo psicologa psicologi psicoterapeuta psicoterapia psicologia medico medici dentista dentisti odontoiatra odontoiatrico " +
    "nutrizionista fisioterapista fisioterapia osteopata veterinario veterinaria avvocati commercialista notaio " +
    "ristorante pizzeria trattoria osteria bar caffe pasticceria panificio forno gelateria hotel albergo bb agriturismo " +
    "parrucchiere parrucchiera parrucchieri barbiere barber shop estetica estetista centro benessere spa palestra " +
    "officina carrozzeria gommista autofficina elettrauto ferramenta negozio bottega boutique store srl"
  ).split(" "),
);

export function fold(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Le parole significative del nome, senza titoli, forme societarie, categoria e città */
export function nameTokens(name: string, city?: string | null) {
  const cityWords = new Set(fold(city ?? "").split(/[^a-z0-9]+/).filter(Boolean));
  return fold(name)
    .replace(/&/g, " ")
    .replace(/\b(dott|dr|avv|ing|arch|prof)\.(ssa)?/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOP.has(w) && !cityWords.has(w) && !/^\d+$/.test(w))
    .slice(0, 4);
}

// in prova locale i siti finti sono su http
const SCHEME = process.env.PROSPECT_GUESS_SCHEME === "http" ? "http" : "https";
const TLDS = process.env.PROSPECT_GUESS_TLDS?.split(",") ?? ["it", "com"];

const LEGAL = new Set("srl srls spa snc sas sapa s r l coop di e il lo la dott ssa dottssa dottoressa dottor dottore dr avv ing arch geom prof".split(" "));

/** Indirizzi da provare, dal più probabile; al massimo 12 */
export function candidateUrls(name: string, city?: string | null, category?: string | null): string[] {
  const t = nameTokens(name, city);
  if (!t.length) return [];
  const slugs = new Set<string>();
  const add = (s: string) => {
    if (s.length >= 4 && s.length <= 40) slugs.add(s);
  };
  // il nome com'è scritto (solo senza forma societaria e città): "Ferramenta Rossi" → ferramentarossi
  const cityWords = new Set(fold(city ?? "").split(/[^a-z0-9]+/).filter(Boolean));
  const raw = fold(name)
    .split(/\s+[-–|·]\s+/)[0]
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !LEGAL.has(w) && !cityWords.has(w));
  if (raw.length > t.length && raw.length <= 4) {
    add(raw.join(""));
    add(raw.join("-"));
  }
  add(t.join(""));
  add(t.join("-"));
  if (t.length > 2) {
    add(t.slice(0, 2).join(""));
    add(t.slice(0, 2).join("-"));
  }
  // professionisti: spesso il sito ha la professione o il titolo davanti
  const cat = fold(category ?? "").split(/[^a-z]+/)[0];
  if (t.length >= 2 && cat && cat.length >= 4) add(`${cat}${t.slice(0, 2).join("")}`);
  if (t.length >= 2) add(`dott${t.slice(0, 2).join("")}`);
  const urls: string[] = [];
  for (const s of slugs) for (const tld of TLDS) urls.push(`${SCHEME}://${s}.${tld}/`);
  return urls.slice(0, 14);
}

const PARKED = /dominio (è )?in vendita|domain (is )?for sale|buy this domain|questo dominio|this domain|parked|sedo\.com|dan\.com|afternic|hugedomains|register\.it\/domini|aruba\.it.{0,80}dominio|coming soon|sito in costruzione|under construction|default web site page|index of \//i;

async function fetchText(url: string, timeoutMs: number) {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OmniraProspezione/1.0; +https://omnirasoft.it)", Accept: "text/html", "Accept-Language": "it-IT,it;q=0.9" },
    });
    if (!res.ok || !/html|text/i.test(res.headers.get("content-type") ?? "text/html")) return null;
    const reader = res.body?.getReader();
    if (!reader) return null;
    const dec = new TextDecoder();
    let html = "";
    while (html.length < 300_000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
    }
    reader.cancel().catch(() => {});
    return { html, finalUrl: res.url || url };
  } catch {
    return null;
  }
}

/** La pagina parla di questa azienda? Tutte le parole del nome + città o telefono */
export function pageMatches(html: string, p: { name: string; city?: string | null; phone?: string | null }) {
  if (PARKED.test(html.slice(0, 20_000)) && html.length < 30_000) return false;
  const text = fold(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "));
  const tokens = nameTokens(p.name, p.city);
  if (!tokens.length || !tokens.every((t) => new RegExp(`\\b${t}\\b`).test(text))) return false;
  const digits = (p.phone ?? "").replace(/\D/g, "").replace(/^39(?=\d{9,})/, "");
  const phoneOk = digits.length >= 7 && html.replace(/[\s.\-/()+]/g, "").includes(digits.slice(-7));
  const cityOk = !!p.city && text.includes(fold(p.city));
  // con una sola parola nel nome (es. "Rossi") il rischio di omonimi è alto: serve il telefono
  return tokens.length === 1 ? phoneOk : phoneOk || cityOk;
}

/** Prova gli indirizzi in parallelo e restituisce il primo (in ordine di probabilità) che corrisponde */
export async function guessWebsite(p: { name: string; city?: string | null; phone?: string | null; category?: string | null }, timeoutMs = 5000): Promise<string | null> {
  const urls = candidateUrls(p.name, p.city, p.category);
  if (!urls.length) return null;
  const results = await Promise.all(urls.map((u) => fetchText(u, timeoutMs)));
  for (const r of results) {
    if (r && pageMatches(r.html, p)) {
      const u = new URL(r.finalUrl);
      return `${u.protocol}//${u.host}/`;
    }
  }
  return null;
}
