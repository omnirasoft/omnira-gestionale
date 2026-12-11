/**
 * Analisi rapida del sito di un'azienda: cosa si capisce dall'HTML della home in pochi secondi.
 * Niente servizi esterni: una sola richiesta alla pagina, poi controlli sul testo.
 */

export type SiteCheck = {
  url: string;
  reachable: boolean;
  status?: number;
  error?: string;
  https: boolean;
  finalUrl?: string;
  ms?: number;
  kb?: number;
  mobile: boolean; // ha il meta viewport
  title?: string;
  description: boolean;
  copyrightYear?: number;
  cms?: string;
  builder?: string;
  ecommerce: boolean;
  booking: boolean;
  form: boolean;
  whatsapp: boolean;
  analytics: boolean;
  cookieBanner: boolean;
  socials: string[];
  emails: string[];
};

const CMS: [RegExp, string][] = [
  [/wp-content|wp-includes|wordpress/i, "WordPress"],
  [/joomla/i, "Joomla"],
  [/drupal/i, "Drupal"],
  [/prestashop/i, "PrestaShop"],
  [/magento|mage\/cookies/i, "Magento"],
];
const BUILDERS: [RegExp, string][] = [
  [/wix\.com|wixstatic|_wixCssImports/i, "Wix"],
  [/squarespace/i, "Squarespace"],
  [/cdn\.shopify|shopify\.com/i, "Shopify"],
  [/jimdo/i, "Jimdo"],
  [/webflow/i, "Webflow"],
  [/godaddy|website-builder/i, "GoDaddy"],
  [/sitonline|paginegialle\.it\/sito|italiaonline/i, "Italiaonline"],
  [/_next\/static|__next/i, "Next.js"],
];

export function analyzeHtml(html: string, url: string): Omit<SiteCheck, "reachable" | "https" | "url" | "status" | "ms" | "kb" | "finalUrl" | "error"> {
  const head = html.slice(0, 200_000);
  const lower = head.toLowerCase();
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1]?.replace(/\s+/g, " ").trim().slice(0, 140);
  // anno del copyright più recente scritto in pagina (© 2017, Copyright 2019 …)
  const years = [...head.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map((m) => Number(m[1]));
  const socials = ["facebook.com", "instagram.com", "linkedin.com", "tiktok.com", "youtube.com"].filter((s) => lower.includes(s)).map((s) => s.split(".")[0]);
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const emails = [...new Set([...head.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)].map((m) => m[0].toLowerCase()))]
    .filter((e) => !/\.(png|jpg|jpeg|gif|svg|webp)$/.test(e) && !/sentry|example|wixpress|domain\.com/.test(e))
    .sort((a, b) => Number(b.endsWith(host)) - Number(a.endsWith(host)))
    .slice(0, 3);
  return {
    mobile: /<meta[^>]+name=["']?viewport/i.test(head),
    title,
    description: /<meta[^>]+name=["']?description["']?[^>]+content=["'][^"']{20,}/i.test(head),
    copyrightYear: years.length ? Math.max(...years) : undefined,
    cms: CMS.find(([re]) => re.test(head))?.[1],
    builder: BUILDERS.find(([re]) => re.test(head))?.[1],
    ecommerce: /woocommerce|add[-_]to[-_]cart|aggiungi al carrello|\/carrello|\/cart\b|cdn\.shopify|prestashop|checkout/i.test(head),
    booking: /prenota(?:zion|\s*ora|\s*online|\s*un)|booking|calendly|fresha|treatwell|thefork|quandoo|appuntamento online|book now/i.test(head),
    form: /<form[\s>]/i.test(head),
    whatsapp: /wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i.test(head),
    analytics: /googletagmanager|google-analytics|gtag\(|fbq\(|matomo|plausible/i.test(head),
    cookieBanner: /cookiebot|iubenda|cookieyes|complianz|cookie-law|onetrust|cookie_notice|cookie-consent/i.test(head),
    socials,
    emails,
  };
}

/** Scarica la home (max ~6 secondi) e la analizza */
export async function checkSite(rawUrl: string, timeoutMs = 6000): Promise<SiteCheck> {
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `http://${rawUrl}`;
  const base: SiteCheck = {
    url,
    reachable: false,
    https: url.startsWith("https://"),
    mobile: false,
    description: false,
    ecommerce: false,
    booking: false,
    form: false,
    whatsapp: false,
    analytics: false,
    cookieBanner: false,
    socials: [],
    emails: [],
  };
  // solo siti pubblici: niente indirizzi interni o IP privati
  try {
    const h = new URL(url).hostname;
    if (/^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(h) || !h.includes(".")) {
      return { ...base, error: "Indirizzo non valido" };
    }
  } catch {
    return { ...base, error: "Indirizzo non valido" };
  }
  const started = Date.now();
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; OmniraProspezione/1.0; +https://omnirasoft.it)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "it-IT,it;q=0.9",
      },
    });
    const ms = Date.now() - started;
    const finalUrl = res.url || url;
    const type = res.headers.get("content-type") ?? "";
    const reader = res.body?.getReader();
    let html = "";
    let bytes = 0;
    if (reader && /html|text/i.test(type || "text/html")) {
      const dec = new TextDecoder();
      // al massimo 600 KB: basta e avanza per la home
      while (bytes < 600_000) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        html += dec.decode(value, { stream: true });
      }
      reader.cancel().catch(() => {});
    }
    return {
      ...base,
      ...analyzeHtml(html, finalUrl),
      reachable: res.ok,
      status: res.status,
      finalUrl,
      https: finalUrl.startsWith("https://"),
      ms,
      kb: Math.round(bytes / 1024),
      error: res.ok ? undefined : `Risponde con errore ${res.status}`,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ...base,
      error: /timeout|aborted/i.test(msg) ? "Troppo lento: non risponde in 6 secondi" : /ENOTFOUND|getaddrinfo/i.test(msg) ? "Il dominio non esiste più" : /certificate|SSL|TLS/i.test(msg) ? "Certificato di sicurezza non valido" : "Non raggiungibile",
    };
  }
}
