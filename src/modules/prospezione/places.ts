import "server-only";

/** Ricerca aziende tramite la Places API (New) di Google: solo campi base, niente foto né recensioni */

export type Place = {
  place_id: string;
  name: string;
  category: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  website: string | null;
  maps_url: string | null;
  rating: number | null;
  reviews: number | null;
  business_status: string | null;
};

const FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.rating",
  "places.userRatingCount",
  "places.businessStatus",
  "places.primaryTypeDisplayName",
  "places.types",
  "nextPageToken",
].join(",");

type ApiPlace = {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
  nationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  primaryTypeDisplayName?: { text: string };
  types?: string[];
};

export class PlacesError extends Error {}

export function placesConfigured() {
  return !!process.env.GOOGLE_PLACES_API_KEY;
}

/** Tipi di Google che indicano un luogo geografico (comune, provincia, via…) e non un'attività */
const GEO = new Set(["political", "locality", "sublocality", "administrative_area_level_1", "administrative_area_level_2", "administrative_area_level_3", "country", "postal_code", "route", "neighborhood", "colloquial_area", "natural_feature", "geocode"]);

/** È un'attività vera? Google a volte restituisce il comune stesso (es. "Longobucco") */
export function isBusiness(p: ApiPlace) {
  return !(p.types ?? []).some((t) => GEO.has(t));
}

/** "Longobucco (CS)" → "Longobucco CS": la parentesi a Google non serve */
export function placeQuery(sector: string, area: string) {
  const a = area.replace(/\s*\(([A-Z]{2})\)\s*$/, " $1").trim();
  return `${sector.trim()} a ${a}`;
}

export function toPlace(p: ApiPlace): Place {
  const comp = (t: string) => p.addressComponents?.find((c) => c.types?.includes(t));
  return {
    place_id: p.id,
    name: p.displayName?.text ?? "Senza nome",
    category: p.primaryTypeDisplayName?.text ?? null,
    address: p.formattedAddress ?? null,
    city: comp("locality")?.longText ?? comp("administrative_area_level_3")?.longText ?? null,
    phone: p.nationalPhoneNumber ?? null,
    website: p.websiteUri ?? null,
    maps_url: p.googleMapsUri ?? null,
    rating: p.rating ?? null,
    reviews: p.userRatingCount ?? null,
    business_status: p.businessStatus ?? null,
  };
}

/** Una chiamata a Google, ripetuta una volta se la rete o Google non rispondono */
async function callSearch(key: string, body: object) {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(`${process.env.GOOGLE_PLACES_BASE_URL ?? "https://places.googleapis.com"}/v1/places:searchText`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
        cache: "no-store",
      });
    } catch (e) {
      last = e;
      console.error("[prospezione] chiamata a Google Places non riuscita", attempt + 1, e);
    }
  }
  const timeout = last instanceof Error && /timeout|abort/i.test(`${last.name} ${last.message}`);
  throw new PlacesError(timeout ? "Google non ha risposto in tempo: riprova tra poco" : "Non riesco a raggiungere Google: riprova tra poco");
}

/** Fino a `max` risultati (Google ne dà 20 per pagina, al massimo 60) */
export async function searchPlaces(query: string, max = 40): Promise<Place[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new PlacesError("Manca la chiave GOOGLE_PLACES_API_KEY nelle variabili d'ambiente di Vercel");
  const out: Place[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 3 && out.length < max; page++) {
    let res: Response;
    try {
      res = await callSearch(key, { textQuery: query, languageCode: "it", regionCode: "IT", pageSize: 20, ...(pageToken ? { pageToken } : {}) });
    } catch (e) {
      // le pagine successive alla prima sono un di più: se falliscono tengo quello che ho già
      if (page > 0) break;
      throw e;
    }
    const data = (await res.json().catch(() => ({}))) as { places?: ApiPlace[]; nextPageToken?: string; error?: { message?: string; status?: string } };
    if (!res.ok) {
      const msg = data.error?.message ?? `errore ${res.status}`;
      console.error("[prospezione] Google Places ha risposto con un errore", res.status, msg);
      if (page > 0) break;
      if (res.status === 403 || /API key|not been used|disabled/i.test(msg)) throw new PlacesError(`Google rifiuta la chiave: controlla che la "Places API (New)" sia attiva e la fatturazione impostata (${msg})`);
      if (res.status === 429) throw new PlacesError("Troppe ricerche in poco tempo: Google chiede di aspettare un minuto");
      throw new PlacesError(`Google Places: ${msg}`);
    }
    out.push(...(data.places ?? []).filter(isBusiness).map(toPlace));
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return out.slice(0, max);
}

/** Rilegge un'azienda già trovata (per tenere aggiornati i dati di Google oltre i 30 giorni) */
export async function getPlace(placeId: string): Promise<Place | null> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return null;
  const res = await fetch(`${process.env.GOOGLE_PLACES_BASE_URL ?? "https://places.googleapis.com"}/v1/places/${encodeURIComponent(placeId)}?languageCode=it&regionCode=IT`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS.replace(/places\./g, "").replace(",nextPageToken", "") },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  return toPlace((await res.json()) as ApiPlace);
}
