import "server-only";
import type { MessageTemplate } from "./templates";
import { createClient } from "@/lib/supabase/server";
import { placesConfigured } from "./places";

const LIST =
  "id, search_id, place_id, name, category, address, city, phone, website, email, maps_url, rating, reviews, business_status, site, site_checked_at, score, reasons, status, messages, messages_at, channel, contacted_at, followup_on, lead_id, owner_id, notes, created_at, updated_at, owner:profiles!prospects_owner_id_fkey(id, full_name)";

export async function listProspects() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("prospects").select(LIST).order("score", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(3000);
  if (error) throw new Error(error.message);
  return data;
}
export type ProspectItem = Awaited<ReturnType<typeof listProspects>>[number];

export async function listSearches() {
  const supabase = await createClient();
  const { data } = await supabase.from("prospect_searches").select("*").order("created_at", { ascending: false }).limit(30);
  return data ?? [];
}
export type SearchItem = Awaited<ReturnType<typeof listSearches>>[number];

export function prospectingConfig() {
  return { places: placesConfigured(), ai: !!process.env.ANTHROPIC_API_KEY && process.env.PROSPECTING_AI === "true" };
}

export async function getProspect(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("prospects").select(`${LIST}, comparison, demo_url, contact_name, search:prospect_searches(sector)`).eq("id", id).maybeSingle();
  return data;
}

/** Indirizzo da usare come mittente nelle email (Impostazioni → Azienda), altrimenti info@omnirasoft.it */
export async function senderInfo() {
  const supabase = await createClient();
  const { data } = await supabase.from("company_settings").select("email, legal_name, phone").eq("id", 1).maybeSingle();
  return { email: data?.email || "info@omnirasoft.it", company: data?.legal_name || "Omnira Soft", phone: data?.phone ?? null };
}

/** Dati per la pagina di confronto: l'azienda, il confronto salvato e il settore della ricerca che l'ha trovata */
export async function getComparison(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("prospects")
    .select("id, name, category, city, website, comparison, compared_at, search:prospect_searches(sector)")
    .eq("id", id)
    .maybeSingle();
  return data;
}

/** Modelli dei messaggi, per canale; prima i predefiniti */
export async function listTemplates() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("message_templates")
    .select("id, name, channel, tone, subject, body, is_default, created_by, updated_at")
    .order("channel")
    .order("is_default", { ascending: false })
    .order("name");
  return (data ?? []) as MessageTemplate[];
}

/** Nomi delle persone (per "creato da" nei modelli) */
export async function profileNames() {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name");
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name])) as Record<string, string>;
}
