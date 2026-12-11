"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  ExternalLink,
  Globe,
  UserSearch,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/app/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Tone } from "@/lib/areas";
import type { ProspectStatus } from "@/lib/database.types";
import { cn, formatDate } from "@/lib/utils";
import {
  analyzePendingAction,
  deleteProspectsAction,
  generateMessagesAction,
  markContactedAction,
  reanalyzeAction,
  runSearchAction,
  saveNotesAction,
  setStatusAction,
} from "../actions";
import type { ProspectItem, SearchItem } from "../queries";
import type { SiteCheck } from "../site-check";

const STATUS: Record<ProspectStatus, { label: string; tone: Tone }> = {
  da_valutare: { label: "Da valutare", tone: "neutral" },
  da_contattare: { label: "Da contattare", tone: "warning" },
  contattato: { label: "Contattato", tone: "primary" },
  interessato: { label: "Interessato", tone: "success" },
  non_interessato: { label: "Non interessato", tone: "neutral" },
  scartato: { label: "Scartato", tone: "neutral" },
};
const TABS: { v: ProspectStatus | "tutti"; label: string }[] = [
  { v: "da_valutare", label: "Da valutare" },
  { v: "da_contattare", label: "Da contattare" },
  { v: "contattato", label: "Contattati" },
  { v: "interessato", label: "Interessati" },
  { v: "non_interessato", label: "Non interessati" },
  { v: "scartato", label: "Scartati" },
  { v: "tutti", label: "Tutti" },
];
const SECTORS = ["ristoranti", "pizzerie", "parrucchieri", "centri estetici", "studi dentistici", "studi commercialisti", "negozi di abbigliamento", "ferramenta", "officine auto", "agriturismi", "palestre", "enoteche", "studi di architettura", "imprese edili"];
const AREAS = ["Terni", "Narni", "Orvieto", "Spoleto", "Foligno", "Perugia", "Rieti", "Cosenza", "Rossano", "Longobucco"];

type Msgs = { telefono: string; linkedin: string; email: { oggetto: string; testo: string }; ai: boolean };

function ScorePill({ score }: { score: number | null }) {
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

function tagsOf(p: ProspectItem) {
  const site = p.site as SiteCheck | null;
  const t: { label: string; bad: boolean }[] = [];
  if (p.business_status && p.business_status !== "OPERATIONAL") t.push({ label: "Chiusa", bad: true });
  if (!p.website) t.push({ label: "Senza sito", bad: true });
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

export function ProspectingView({
  prospects,
  searches,
  config,
  canEdit,
  initialOpen,
}: {
  prospects: ProspectItem[];
  searches: SearchItem[];
  config: { places: boolean; ai: boolean };
  canEdit: boolean;
  initialOpen?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<ProspectStatus | "tutti">(initialOpen ? "tutti" : prospects.some((p) => p.status === "da_valutare") ? "da_valutare" : "tutti");
  const [searchId, setSearchId] = React.useState("");
  const [minScore, setMinScore] = React.useState(0);
  const [noSite, setNoSite] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [open, setOpenState] = React.useState<string | null>(initialOpen ?? null);
  const [pending, start] = React.useTransition();
  const setOpen = (id: string | null) => {
    setOpenState(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("aperto", id);
    else url.searchParams.delete("aperto");
    window.history.replaceState(null, "", url);
  };

  const counts = prospects.reduce<Record<string, number>>((m, p) => ((m[p.status] = (m[p.status] ?? 0) + 1), m), {});
  const unchecked = prospects.filter((p) => !p.site_checked_at).length;
  const shown = prospects.filter(
    (p) =>
      (tab === "tutti" || p.status === tab) &&
      (!searchId || p.search_id === searchId) &&
      (!minScore || (p.score ?? 0) >= minScore) &&
      (!noSite || !p.website) &&
      (!q.trim() || `${p.name} ${p.category ?? ""} ${p.city ?? ""} ${p.address ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const current = prospects.find((p) => p.id === open) ?? null;
  const toggle = (id: string) => setSelected((s) => (s.has(id) ? (s.delete(id), new Set(s)) : new Set(s).add(id)));

  const bulk = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      if (r.message) toast.success(r.message);
      setSelected(new Set());
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      {canEdit && <SearchBox configured={config.places} onDone={(id) => (setSearchId(id), setTab("da_valutare"))} />}
      {canEdit && unchecked > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-[13px]">
          <Loader2 className={cn("size-4 text-primary", pending && "animate-spin")} />
          <span>
            <b>{unchecked}</b> {unchecked === 1 ? "sito da analizzare" : "siti ancora da analizzare"}: il punteggio arriva dopo l&apos;analisi.
          </span>
          <Button size="sm" variant="outline" className="ml-auto" disabled={pending} onClick={() => bulk(() => analyzePendingAction())}>
            {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Analizza ora
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-md border bg-card p-0.5 [scrollbar-width:none] [&>*]:shrink-0" role="tablist" aria-label="Stato">
          {TABS.filter((t) => t.v === "tutti" || counts[t.v] || t.v === "da_valutare" || t.v === "da_contattare").map((t) => (
            <button
              key={t.v}
              type="button"
              role="tab"
              aria-selected={tab === t.v}
              onClick={() => (setTab(t.v), setSelected(new Set()))}
              className={cn("h-7 rounded px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground", tab === t.v && "bg-muted text-foreground")}
            >
              {t.label} <span className="tabular opacity-70">{t.v === "tutti" ? prospects.length : (counts[t.v] ?? 0)}</span>
            </button>
          ))}
        </div>
        {searches.length > 0 && (
          <select value={searchId} onChange={(e) => setSearchId(e.target.value)} aria-label="Ricerca" className="h-8 max-w-[16rem] rounded-md border bg-card px-2 text-[13px]">
            <option value="">Tutte le ricerche</option>
            {searches.map((s) => (
              <option key={s.id} value={s.id}>
                {s.sector} · {s.area} ({formatDate(s.created_at)})
              </option>
            ))}
          </select>
        )}
        <select value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} aria-label="Interesse minimo" className="h-8 rounded-md border bg-card px-2 text-[13px]">
          <option value={0}>Qualsiasi interesse</option>
          <option value={3}>Interesse 3+</option>
          <option value={4}>Interesse 4+</option>
          <option value={5}>Solo 5</option>
        </select>
        <label className="flex items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={noSite} onChange={(e) => setNoSite(e.target.checked)} className="size-4" /> Senza sito
        </label>
        <label className="relative ml-auto w-full sm:w-56">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca" aria-label="Cerca aziende" className="h-8 w-full rounded-md border bg-background pr-2 pl-8 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring/40" />
        </label>
      </div>

      {canEdit && selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[13px] shadow-md">
          <b>{selected.size} selezionate</b>
          <Button size="sm" className="bg-sales text-on-warning hover:bg-sales/90" disabled={pending} onClick={() => bulk(() => setStatusAction([...selected], "da_contattare"))}>
            <Check /> Da contattare
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk(() => setStatusAction([...selected], "scartato"))}>
            <X /> Scarta
          </Button>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => bulk(() => deleteProspectsAction([...selected]))}>
            <Trash2 /> Elimina
          </Button>
          <button type="button" className="ml-auto text-muted-foreground hover:text-foreground" onClick={() => setSelected(new Set())}>
            Annulla
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          area="sales"
          icon={Radar}
          title={prospects.length ? "Nessuna azienda con questi filtri" : "Nessuna ricerca ancora"}
          description={
            prospects.length
              ? "Cambia stato o filtri."
              : "Scrivi un tipo di attività e una zona: il gestionale trova le aziende su Google, analizza il loro sito e ti dice chi vale la pena contattare e perché."
          }
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((p) => {
            const st = STATUS[p.status];
            return (
              <li key={p.id} className={cn("group flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 shadow-xs transition-colors hover:border-sales/60", selected.has(p.id) && "border-sales bg-sales/5")}>
                {canEdit && <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Seleziona ${p.name}`} className="size-4 shrink-0" />}
                <button type="button" onClick={() => setOpen(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <ScorePill score={p.score} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-semibold">{p.name}</span>
                      {p.rating && (
                        <span className="flex shrink-0 items-center gap-0.5 text-[11.5px] text-muted-foreground">
                          <Star className="size-3 fill-sales text-sales" />
                          {String(p.rating).replace(".", ",")} ({p.reviews})
                        </span>
                      )}
                    </span>
                    <span className="truncate text-[12px] text-muted-foreground">
                      {[p.category, p.city].filter(Boolean).join(" · ")}
                      {p.reasons[0] ? ` — ${p.reasons[0]}` : ""}
                    </span>
                    <span className="flex flex-wrap gap-1">
                      {tagsOf(p).map((t) => (
                        <span key={t.label} className={cn("rounded px-1.5 py-px text-[10.5px] font-semibold", t.bad ? "bg-destructive/10 text-destructive" : "bg-success/12 text-success")}>
                          {t.label}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
                <span className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                  <Badge dot tone={st.tone}>
                    {st.label}
                  </Badge>
                  {p.status === "contattato" && p.followup_on && <span className="text-[11px] text-muted-foreground">richiamo {formatDate(p.followup_on)}</span>}
                </span>
                {canEdit && p.status === "da_valutare" && (
                  <span className="flex shrink-0 gap-1">
                    <Button size="icon-sm" variant="outline" title="Da contattare" aria-label={`Metti ${p.name} tra quelli da contattare`} disabled={pending} onClick={() => bulk(() => setStatusAction([p.id], "da_contattare"))}>
                      <Check />
                    </Button>
                    <Button size="icon-sm" variant="ghost" title="Scarta" aria-label={`Scarta ${p.name}`} disabled={pending} onClick={() => bulk(() => setStatusAction([p.id], "scartato"))}>
                      <X />
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[11.5px] text-muted-foreground">
        Dati delle aziende da Google Maps. Quelle che non diventano vostri contatti si cancellano da sole dopo 30 giorni, come richiedono i termini di Google. Il primo contatto fatelo voi, uno alla volta: le email promozionali in massa senza consenso sono vietate.
      </p>
      {current && <ProspectDialog key={current.id} p={current} canEdit={canEdit} aiOn={config.ai} onClose={() => setOpen(null)} />}
    </div>
  );
}

function SearchBox({ configured, onDone }: { configured: boolean; onDone: (searchId: string) => void }) {
  const router = useRouter();
  const [sector, setSector] = React.useState("");
  const [area, setArea] = React.useState("");
  const [max, setMax] = React.useState(40);
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const run = () =>
    start(async () => {
      setError(null);
      const r = await runSearchAction({ sector, area, max });
      if (!r.ok) {
        setError(r.error ?? "Errore");
        return void toast.error(r.error);
      }
      toast.success(r.message);
      if (r.data) onDone(r.data.searchId);
      router.refresh();
    });
  return (
    <section className="rounded-xl border border-sales/40 bg-sales/5 p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-[12.5px] font-medium">
          Che tipo di attività?
          <Input value={sector} onChange={(e) => setSector(e.target.value)} list="pr-sectors" placeholder="es. parrucchieri" maxLength={120} required disabled={pending} />
          <datalist id="pr-sectors">
            {SECTORS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-[12.5px] font-medium">
          Dove?
          <Input value={area} onChange={(e) => setArea(e.target.value)} list="pr-areas" placeholder="es. Terni" maxLength={120} required disabled={pending} />
          <datalist id="pr-areas">
            {AREAS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1 text-[12.5px] font-medium">
          Quante
          <select value={max} onChange={(e) => setMax(Number(e.target.value))} disabled={pending} className="h-9 rounded-md border bg-background px-2 text-[13.5px]">
            <option value={20}>20</option>
            <option value={40}>40</option>
            <option value={60}>60</option>
          </select>
        </label>
        <Button type="submit" className="bg-sales text-on-warning hover:bg-sales/90" disabled={pending || !configured}>
          {pending ? <Loader2 className="animate-spin" /> : <Radar />} {pending ? "Cerco e analizzo…" : "Trova aziende"}
        </Button>
      </form>
      {pending && <p className="mt-2 text-[12.5px] text-muted-foreground">Cerco su Google e controllo i siti uno per uno: può volerci fino a un minuto.</p>}
      {error && <p className="mt-2 text-[12.5px] text-destructive">{error}</p>}
      {!configured && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-warning bg-warning/10 px-3 py-2 text-[12.5px]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
          <span>
            La ricerca non è ancora attiva: serve una chiave di Google Maps Platform con la <b>Places API (New)</b> attiva, salvata su Vercel come variabile d&apos;ambiente{" "}
            <code className="rounded bg-muted px-1">GOOGLE_PLACES_API_KEY</code> (poi rifai il deploy).
          </span>
        </p>
      )}
    </section>
  );
}

function Check2({ ok, label, detail }: { ok: boolean | null; label: string; detail?: string }) {
  return (
    <li className="flex items-center gap-2 text-[12.5px]">
      {ok === null ? <span className="size-4 text-center text-muted-foreground">–</span> : ok ? <Check className="size-4 text-success" /> : <X className="size-4 text-destructive" />}
      <span className={cn(ok === null && "text-muted-foreground")}>{label}</span>
      {detail && <span className="ml-auto truncate text-muted-foreground">{detail}</span>}
    </li>
  );
}

function CopyButton({ text, label = "Copia" }: { text: string; label?: string }) {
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

function ProspectDialog({ p, canEdit, aiOn, onClose }: { p: ProspectItem; canEdit: boolean; aiOn: boolean; onClose: () => void }) {
  const router = useRouter();
  const site = p.site as SiteCheck | null;
  const msgs = p.messages as Msgs | null;
  const [msgTab, setMsgTab] = React.useState<"telefono" | "linkedin" | "email">(p.phone ? "telefono" : "email");
  const [channel, setChannel] = React.useState<"telefono" | "linkedin" | "email" | "di_persona">(p.phone ? "telefono" : "email");
  const [outcome, setOutcome] = React.useState("");
  const [days, setDays] = React.useState(6);
  const [notes, setNotes] = React.useState(p.notes ?? "");
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      if (r.message) toast.success(r.message);
      router.refresh();
    });
  const email = site?.emails?.[0];
  const st = STATUS[p.status];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3 pr-6">
            <ScorePill score={p.score} />
            <span className="min-w-0 flex-1">{p.name}</span>
            <Badge dot tone={st.tone}>
              {st.label}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {[p.category, p.address].filter(Boolean).join(" · ")}
            {p.rating ? ` · ${String(p.rating).replace(".", ",")}★ (${p.reviews} recensioni)` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          {p.phone && (
            <Button asChild size="sm" variant="outline">
              <a href={`tel:${p.phone.replace(/\s+/g, "")}`}>
                <Phone /> {p.phone}
              </a>
            </Button>
          )}
          {p.website && (
            <Button asChild size="sm" variant="outline">
              <a href={p.website} target="_blank" rel="noreferrer">
                <Globe /> Sito
              </a>
            </Button>
          )}
          {p.maps_url && (
            <Button asChild size="sm" variant="outline">
              <a href={p.maps_url} target="_blank" rel="noreferrer">
                <MapPin /> Google Maps
              </a>
            </Button>
          )}
          <Button asChild size="sm" variant="outline">
            <a href={`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(p.name)}`} target="_blank" rel="noreferrer">
              <UserSearch /> Cerca su LinkedIn
            </a>
          </Button>
          {p.lead_id && (
            <Button asChild size="sm" variant="outline">
              <Link href={`/lead?aperto=${p.lead_id}`}>
                <ExternalLink /> Apri il lead
              </Link>
            </Button>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-lg border p-3">
            <h3 className="mb-2 text-[13px] font-semibold">Perché contattarli</h3>
            <ul className="flex list-disc flex-col gap-1 pl-4 text-[13px]">
              {p.reasons.length ? p.reasons.map((r) => <li key={r}>{r}</li>) : <li className="text-muted-foreground">Analisi in corso…</li>}
            </ul>
          </section>
          <section className="rounded-lg border p-3">
            <div className="mb-2 flex items-center">
              <h3 className="text-[13px] font-semibold">Il sito</h3>
              {canEdit && p.website && (
                <Button size="sm" variant="ghost" className="ml-auto h-7" disabled={pending} onClick={() => run(() => reanalyzeAction(p.id))}>
                  <RefreshCw /> Rianalizza
                </Button>
              )}
            </div>
            {!p.website ? (
              <p className="text-[13px] text-muted-foreground">Nessun sito indicato su Google.</p>
            ) : !site ? (
              <p className="text-[13px] text-muted-foreground">Non ancora analizzato.</p>
            ) : !site.reachable ? (
              <p className="text-[13px] text-destructive">{site.error}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                <Check2 ok={site.mobile} label="Fatto per il telefono" />
                <Check2 ok={site.https} label="Sicuro (https)" />
                <Check2 ok={site.ms ? site.ms < 3500 : null} label="Veloce" detail={site.ms ? `${(site.ms / 1000).toFixed(1).replace(".", ",")} s` : undefined} />
                <Check2 ok={site.copyrightYear ? site.copyrightYear > new Date().getFullYear() - 3 : null} label="Aggiornato" detail={site.copyrightYear ? `© ${site.copyrightYear}` : "anno non indicato"} />
                <Check2 ok={site.ecommerce} label="Negozio online" />
                <Check2 ok={site.booking} label="Prenotazioni online" />
                <Check2 ok={site.form} label="Modulo contatti" />
                <Check2 ok={site.whatsapp} label="WhatsApp" />
                <Check2 ok={null} label="Piattaforma" detail={site.builder ?? site.cms ?? "su misura / non riconosciuta"} />
                {site.socials.length > 0 && <Check2 ok={null} label="Social" detail={site.socials.join(", ")} />}
                {site.emails.length > 0 && <Check2 ok={null} label="Email sul sito" detail={site.emails.join(", ")} />}
              </ul>
            )}
          </section>
        </div>

        {canEdit && (
          <section className="rounded-lg border border-sales/40 bg-sales/5 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="text-[13px] font-semibold">Primo contatto</h3>
              <div className="flex gap-1 rounded-md border bg-card p-0.5" role="tablist">
                {(["telefono", "linkedin", "email"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={msgTab === t}
                    onClick={() => setMsgTab(t)}
                    className={cn("h-7 rounded px-2.5 text-xs font-medium text-muted-foreground capitalize hover:text-foreground", msgTab === t && "bg-muted text-foreground")}
                  >
                    {t === "telefono" ? "Telefonata" : t === "linkedin" ? "LinkedIn" : "Email"}
                  </button>
                ))}
              </div>
              <Button size="sm" variant="outline" className="ml-auto" disabled={pending} onClick={() => run(() => generateMessagesAction(p.id))}>
                {pending ? <Loader2 className="animate-spin" /> : <Sparkles />} {msgs ? "Riscrivi" : "Prepara i messaggi"}
              </Button>
            </div>
            {!msgs ? (
              <p className="text-[12.5px] text-muted-foreground">
                Prepara una scaletta per la telefonata e i testi per LinkedIn ed email, basati sui problemi trovati{aiOn ? " (scritti dall'AI)" : ""}. Li rileggi e li correggi prima di usarli.
              </p>
            ) : msgTab === "email" ? (
              <div className="flex flex-col gap-2">
                <p className="text-[12.5px]">
                  <b>Oggetto:</b> {msgs.email.oggetto}
                </p>
                <pre className="rounded-md bg-card p-3 font-sans text-[13px] whitespace-pre-wrap">{msgs.email.testo}</pre>
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={`${msgs.email.oggetto}\n\n${msgs.email.testo}`} />
                  {email && (
                    <Button asChild size="sm" variant="outline">
                      <a href={`mailto:${email}?subject=${encodeURIComponent(msgs.email.oggetto)}&body=${encodeURIComponent(msgs.email.testo)}`}>
                        <Mail /> Apri nella posta ({email})
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <pre className="rounded-md bg-card p-3 font-sans text-[13px] whitespace-pre-wrap">{msgTab === "telefono" ? msgs.telefono : msgs.linkedin}</pre>
                <div>
                  <CopyButton text={msgTab === "telefono" ? msgs.telefono : msgs.linkedin} />
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-col gap-2 border-t border-sales/30 pt-3">
              <p className="text-[12.5px] font-semibold">{p.status === "contattato" ? "Nuovo contatto" : "Li hai contattati?"}</p>
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} aria-label="Canale" className="h-8 rounded-md border bg-background px-2 text-[13px]">
                  <option value="telefono">Telefonata</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="email">Email</option>
                  <option value="di_persona">Di persona</option>
                </select>
                <span className="text-muted-foreground">richiamo fra</span>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Richiamo fra" className="h-8 rounded-md border bg-background px-2 text-[13px]">
                  {[2, 3, 6, 10, 14, 30].map((d) => (
                    <option key={d} value={d}>
                      {d} giorni
                    </option>
                  ))}
                </select>
              </div>
              <Textarea value={outcome} onChange={(e) => setOutcome(e.target.value)} rows={2} maxLength={1000} placeholder="Com'è andata? (es. parlato con la titolare, richiamare dopo le 15)" className="bg-background text-[13px]" />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  className="bg-sales text-on-warning hover:bg-sales/90"
                  disabled={pending}
                  onClick={() => run(() => markContactedAction(p.id, { channel, followupDays: days, outcome }).then((r) => (r.ok && setOutcome(""), r)))}
                >
                  <Check /> Segna come contattato
                </Button>
                {(p.status === "contattato" || p.status === "da_contattare") && (
                  <>
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setStatusAction([p.id], "interessato"))}>
                      Interessato
                    </Button>
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setStatusAction([p.id], "non_interessato"))}>
                      Non interessato
                    </Button>
                  </>
                )}
              </div>
              <p className="text-[11.5px] text-muted-foreground">Quando lo segni come contattato diventa anche un Lead (fonte «Prospezione») e ti arriva un promemoria il giorno del richiamo.</p>
            </div>
          </section>
        )}

        <section className="flex flex-col gap-2">
          <label htmlFor="pr-notes" className="text-[13px] font-semibold">
            Note
          </label>
          <Textarea id="pr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={4000} disabled={!canEdit} />
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {notes !== (p.notes ?? "") && (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => saveNotesAction(p.id, notes))}>
                  Salva note
                </Button>
              )}
              <select
                value={p.status}
                onChange={(e) => run(() => setStatusAction([p.id], e.target.value as ProspectStatus))}
                aria-label="Stato"
                className="ml-auto h-8 rounded-md border bg-background px-2 text-[13px]"
              >
                {Object.entries(STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
