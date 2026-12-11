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

export function tagsOf(p: ProspectItem) {
  const site = p.site as SiteCheck | null;
  const t: { label: string; bad: boolean }[] = [];
  if (p.business_status && p.business_status !== "OPERATIONAL") t.push({ label: "Chiusa", bad: true });
  if (!p.website) t.push({ label: "Senza sito su Google Business", bad: true });
  else if (site) {
    if (!site.reachable) t.push({ label: "Sito rotto", bad: true });
    else {
      if (!site.mobile) t.push({ label: "Non mobile", bad: true });
      if (!site.https) t.push({ label: "Non sicuro", bad: true });
      if (site.copyrightYear && site.copyrightYear <= new Date().getFullYear() - 3) t.push({ label: `Fermo dal ${site.copyrightYear}`, bad: true });
      if (site.builder) t.push({ label: site.builder, bad: /Wix|Jimdo|GoDaddy|Italiaonline/.test(site.builder) });
      else if (site.cms) t.push({ label: site.cms, bad: false });
      if (site.ecommerce) t.push({ label: "E-commerce", bad: false });
      if (site.booking) t.push({ label: "Prenotazioni", bad: false });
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
