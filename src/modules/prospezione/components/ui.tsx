"use client";

import * as React from "react";
import { Check, ClipboardCopy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Tone } from "@/lib/areas";
import type { ProspectStatus } from "@/lib/database.types";
import { cn } from "@/lib/utils";
import type { ProspectItem } from "../queries";
import type { SiteCheck } from "../site-check";

export const STATUS: Record<ProspectStatus, { label: string; tone: Tone }> = {
  da_valutare: { label: "Da valutare", tone: "neutral" },
  da_contattare: { label: "Da contattare", tone: "warning" },
  contattato: { label: "Contattato", tone: "primary" },
  interessato: { label: "Interessato", tone: "success" },
  non_interessato: { label: "Non interessato", tone: "neutral" },
  scartato: { label: "Scartato", tone: "neutral" },
};

export function ScorePill({ score }: { score: number | null }) {
  if (!score) return <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-[11px] text-muted-foreground">…</span>;
  return (
    <span
      title={`Interesse ${score} su 5`}
      className={cn(
        "flex size-9 shrink-0 flex-col items-center justify-center rounded-lg text-[15px] leading-none font-bold tabular",
        score >= 5 ? "bg-sales text-on-warning" : score === 4 ? "bg-sales/60 text-sales-ink" : score === 3 ? "bg-sales/25 text-sales-ink" : "bg-muted text-muted-foreground",
      )}
    >
      {score}
    </span>
  );
}

export type TagTone = "bad" | "warn" | "info" | "ok";

export const TAG_CLASS: Record<TagTone, string> = {
  bad: "bg-destructive/10 text-destructive",
  warn: "bg-warning/25 text-sales-ink",
  info: "bg-primary/10 text-primary",
  ok: "bg-success/12 text-success",
};

/** Da dove viene il sito (o perché non c'è): la prima etichetta di ogni azienda */
export function siteSourceOf(p: Pick<ProspectItem, "website" | "site_source" | "site_guessed_at">): { key: SiteFilter; label: string; tone: TagTone; hint: string } {
  if (p.website) {
    if (p.site_source === "trovato") return { key: "trovato", label: "Sito trovato da noi", tone: "info", hint: "Google non lo indica: l'abbiamo trovato dal nome e la pagina riporta nome e città o telefono" };
    if (p.site_source === "manuale") return { key: "manuale", label: "Sito inserito a mano", tone: "info", hint: "Indirizzo inserito da voi" };
    return { key: "google", label: "Sito su Google", tone: "ok", hint: "Indicato nella scheda Google dell'azienda" };
  }
  if (p.site_source === "nessuno") return { key: "nessuno", label: "Senza sito (verificato)", tone: "bad", hint: "Avete confermato che non ha un sito" };
  if (p.site_guessed_at) return { key: "da_verificare", label: "Nessun sito trovato", tone: "warn", hint: "Non è su Google e non l'abbiamo trovato dal nome: potrebbe comunque averlo, verificate" };
  return { key: "da_verificare", label: "Nessun sito su Google", tone: "warn", hint: "Google non indica un sito: ancora da cercare" };
}

export type SiteFilter = "google" | "trovato" | "manuale" | "nessuno" | "da_verificare";

export const SITE_FILTERS: { value: SiteFilter | ""; label: string }[] = [
  { value: "", label: "Tutti i siti" },
  { value: "nessuno", label: "Senza sito (verificato)" },
  { value: "da_verificare", label: "Sito da verificare" },
  { value: "trovato", label: "Sito trovato da noi" },
  { value: "manuale", label: "Sito inserito a mano" },
  { value: "google", label: "Sito su Google" },
];

export function tagsOf(p: ProspectItem) {
  const site = p.site as SiteCheck | null;
  const t: { label: string; tone: TagTone; hint?: string }[] = [];
  if (p.business_status && p.business_status !== "OPERATIONAL") t.push({ label: "Chiusa", tone: "bad" });
  const src = siteSourceOf(p);
  t.push({ label: src.label, tone: src.tone, hint: src.hint });
  if (p.website && site) {
    if (!site.reachable) t.push({ label: "Sito rotto", tone: "bad" });
    else {
      if (!site.mobile) t.push({ label: "Non mobile", tone: "bad" });
      if (!site.https) t.push({ label: "Non sicuro", tone: "bad" });
      if (site.copyrightYear && site.copyrightYear <= new Date().getFullYear() - 3) t.push({ label: `Fermo dal ${site.copyrightYear}`, tone: "bad" });
      if (site.builder) t.push({ label: site.builder, tone: /Wix|Jimdo|GoDaddy|Italiaonline/.test(site.builder) ? "bad" : "ok" });
      else if (site.cms) t.push({ label: site.cms, tone: "ok" });
      if (site.ecommerce) t.push({ label: "E-commerce", tone: "ok" });
      if (site.booking) t.push({ label: "Prenotazioni", tone: "ok" });
    }
  }
  return t;
}

export function Check2({ ok, label, detail }: { ok: boolean | null; label: string; detail?: string }) {
  return (
    <li className="flex items-center gap-2 text-[12.5px]">
      {ok === null ? <span className="size-4 text-center text-muted-foreground">–</span> : ok ? <Check className="size-4 text-success" /> : <X className="size-4 text-destructive" />}
      <span className={cn(ok === null && "text-muted-foreground")}>{label}</span>
      {detail && <span className="ml-auto truncate text-muted-foreground">{detail}</span>}
    </li>
  );
}

export function CopyButton({ text, label = "Copia" }: { text: string; label?: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check /> : <ClipboardCopy />} {done ? "Copiato" : label}
    </Button>
  );
}
