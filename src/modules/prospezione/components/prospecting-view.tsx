"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Loader2, Mail, Radar, RefreshCw, Search, Send, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Combobox, type ComboOption } from "@/components/app/combobox";
import { EmptyState } from "@/components/app/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ProspectStatus } from "@/lib/database.types";
import { cn, formatDate } from "@/lib/utils";
import { analyzePendingAction, deleteProspectsAction, markManyContactedAction, runSearchAction, setStatusAction } from "../actions";
import { CATEGORIES } from "../categories";
import { gmailUrl, groupDraft, mailtoUrl } from "../mail";
import type { ProspectItem, SearchItem } from "../queries";
import { STATUS, ScorePill, tagsOf } from "./ui";

const TABS: { v: ProspectStatus | "tutti"; label: string }[] = [
  { v: "da_valutare", label: "Da valutare" },
  { v: "da_contattare", label: "Da contattare" },
  { v: "contattato", label: "Contattati" },
  { v: "interessato", label: "Interessati" },
  { v: "non_interessato", label: "Non interessati" },
  { v: "scartato", label: "Scartati" },
  { v: "tutti", label: "Tutti" },
];
const SECTOR_OPTIONS: ComboOption[] = CATEGORIES.map((c) => ({ value: c.label, label: c.label, group: c.group }));
async function loadComuni(): Promise<ComboOption[]> {
  const res = await fetch("/data/comuni.json");
  const rows = (await res.json()) as [string, string, number][];
  return rows.map(([nome, sigla]) => ({ value: `${nome} (${sigla})`, label: nome, hint: sigla }));
}

type Sender = { email: string; name: string; company: string; phone: string | null };

export function ProspectingView({
  prospects,
  searches,
  config,
  canEdit,
  sender,
}: {
  prospects: ProspectItem[];
  searches: SearchItem[];
  config: { places: boolean; ai: boolean };
  canEdit: boolean;
  sender: Sender;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<ProspectStatus | "tutti">(prospects.some((p) => p.status === "da_valutare") ? "da_valutare" : "tutti");
  const [searchId, setSearchId] = React.useState("");
  const [lastSearch, setLastSearch] = React.useState<string | null>(null);
  const [minScore, setMinScore] = React.useState(0);
  const [noSite, setNoSite] = React.useState(false);
  const [withEmail, setWithEmail] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [mailing, setMailing] = React.useState(false);
  const [pending, start] = React.useTransition();

  const counts = prospects.reduce<Record<string, number>>((m, p) => ((m[p.status] = (m[p.status] ?? 0) + 1), m), {});
  const unchecked = prospects.filter((p) => !p.site_checked_at).length;
  const shown = prospects
    .filter(
      (p) =>
        (tab === "tutti" || p.status === tab) &&
        (!searchId || p.search_id === searchId) &&
        (!minScore || (p.score ?? 0) >= minScore) &&
        (!noSite || !p.website) &&
        (!withEmail || !!p.email) &&
        (!q.trim() || `${p.name} ${p.category ?? ""} ${p.city ?? ""} ${p.address ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())),
    )
    // le aziende appena trovate in cima, poi per interesse
    .sort((a, b) => Number(b.search_id === lastSearch) - Number(a.search_id === lastSearch) || (b.score ?? 0) - (a.score ?? 0));
  const toggle = (id: string) => setSelected((s) => (s.has(id) ? (s.delete(id), new Set(s)) : new Set(s).add(id)));
  const allShownSelected = shown.length > 0 && shown.every((p) => selected.has(p.id));
  const chosen = prospects.filter((p) => selected.has(p.id));
  const withMail = chosen.filter((p) => p.email);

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
      {canEdit && (
        <SearchBox
          configured={config.places}
          onDone={(id) => {
            setLastSearch(id);
            setSearchId("");
            setTab("da_valutare");
          }}
        />
      )}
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
          <input type="checkbox" checked={noSite} onChange={(e) => setNoSite(e.target.checked)} className="size-4" /> Senza sito su Google Business
        </label>
        <label className="flex items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={withEmail} onChange={(e) => setWithEmail(e.target.checked)} className="size-4" /> Con email
        </label>
        <label className="relative ml-auto w-full sm:w-56">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca" aria-label="Cerca aziende" className="h-8 w-full rounded-md border bg-background pr-2 pl-8 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring/40" />
        </label>
      </div>

      {canEdit && selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[13px] shadow-md">
          <b>{selected.size} selezionate</b>
          <Button size="sm" className="bg-sales text-on-warning hover:bg-sales/90" disabled={pending || withMail.length === 0} onClick={() => setMailing(true)} title={withMail.length ? undefined : "Nessuna delle selezionate ha un'email"}>
            <Mail /> Email ({withMail.length})
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk(() => setStatusAction([...selected], "da_contattare"))}>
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
              : "Scegli un tipo di attività e un comune: il gestionale trova le aziende su Google, analizza il loro sito e ti dice chi vale la pena contattare e perché."
          }
        />
      ) : (
        <>
          {canEdit && (
            <label className="-mb-2 flex items-center gap-2 px-3 text-[12.5px] text-muted-foreground">
              <input
                type="checkbox"
                className="size-4"
                checked={allShownSelected}
                onChange={() => setSelected(allShownSelected ? new Set() : new Set(shown.map((p) => p.id)))}
                aria-label="Seleziona tutte quelle in elenco"
              />
              Seleziona tutte ({shown.length})
            </label>
          )}
          <ul className="flex flex-col gap-2">
            {shown.map((p) => {
              const st = STATUS[p.status];
              const isNew = lastSearch && p.search_id === lastSearch;
              return (
                <li key={p.id} className={cn("group flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 shadow-xs transition-colors hover:border-sales/60", selected.has(p.id) && "border-sales bg-sales/5")}>
                  {canEdit && <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Seleziona ${p.name}`} className="size-4 shrink-0" />}
                  <button type="button" onClick={() => router.push(`/prospezione/${p.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Apri la scheda di ${p.name}`}>
                    <ScorePill score={p.score} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold">{p.name}</span>
                        {isNew && <span className="shrink-0 rounded bg-primary px-1.5 py-px text-[10px] font-bold text-primary-foreground uppercase">Nuova</span>}
                        {p.rating && (
                          <span className="flex shrink-0 items-center gap-0.5 text-[11.5px] text-muted-foreground">
                            <Star className="size-3 fill-sales text-sales" />
                            {String(p.rating).replace(".", ",")} ({p.reviews})
                          </span>
                        )}
                        {p.email && <Mail className="size-3.5 shrink-0 text-muted-foreground" aria-label="Ha un'email" />}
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
        </>
      )}
      <p className="text-[11.5px] text-muted-foreground">
        Le aziende trovate restano qui finché non le scarti (le scartate si cancellano dopo 30 giorni). Dati delle aziende da Google Maps; elenco dei comuni ISTAT (CC BY 3.0). Il primo contatto è vostro: le email promozionali
        senza consenso sono vietate, anche verso le aziende.
      </p>
      {mailing && (
        <GroupMailDialog
          recipients={withMail}
          skipped={chosen.length - withMail.length}
          sender={sender}
          onClose={() => setMailing(false)}
          onSent={(ids, days) => {
            setMailing(false);
            bulk(() => markManyContactedAction(ids, days));
          }}
        />
      )}
    </div>
  );
}

function SearchBox({ configured, onDone }: { configured: boolean; onDone: (searchId: string) => void }) {
  const router = useRouter();
  const [sector, setSector] = React.useState("");
  const [area, setArea] = React.useState("");
  const [max, setMax] = React.useState(40);
  const [nearby, setNearby] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const run = () =>
    start(async () => {
      setError(null);
      const r = await runSearchAction({ sector, area, max, nearby });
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
        <label htmlFor="pr-sector" className="flex min-w-[13rem] flex-1 flex-col gap-1 text-[12.5px] font-medium">
          Che tipo di attività?
          <Combobox id="pr-sector" value={sector} onChange={setSector} options={SECTOR_OPTIONS} placeholder="Scrivi o scegli, es. parrucchieri" disabled={pending} required max={300} />
        </label>
        <label htmlFor="pr-area" className="flex min-w-[12rem] flex-1 flex-col gap-1 text-[12.5px] font-medium">
          In quale comune?
          <Combobox id="pr-area" value={area} onChange={setArea} load={loadComuni} placeholder="Scrivi il comune, es. Terni" disabled={pending} required max={80} emptyText="Nessun comune con questo nome: puoi cercare comunque (es. una provincia)" />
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
      <label className="mt-2 flex w-fit items-center gap-1.5 text-[12.5px] text-muted-foreground">
        <input type="checkbox" checked={nearby} onChange={(e) => setNearby(e.target.checked)} disabled={pending} className="size-3.5" />
        Includi anche i comuni vicini (Google li mescola: es. per Spezzano della Sila anche Spezzano Piccolo)
      </label>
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

/** Una sola email a più aziende, in copia nascosta (nessuno vede gli altri destinatari) */
function GroupMailDialog({
  recipients,
  skipped,
  sender,
  onClose,
  onSent,
}: {
  recipients: ProspectItem[];
  skipped: number;
  sender: Sender;
  onClose: () => void;
  onSent: (ids: string[], days: number) => void;
}) {
  const base = groupDraft(sender);
  const [subject, setSubject] = React.useState(base.subject);
  const [body, setBody] = React.useState(base.body);
  const [days, setDays] = React.useState(7);
  const [opened, setOpened] = React.useState(false);
  const bcc = recipients.map((p) => p.email!).filter(Boolean);
  const draft = { to: [sender.email], bcc, subject, body };
  const tooLongForMailto = mailtoUrl(draft).length > 1900;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Email a {bcc.length} aziende</DialogTitle>
          <DialogDescription>
            Parte da {sender.email}, con le aziende in copia nascosta: nessuno vede gli altri indirizzi.
            {skipped > 0 && ` ${skipped} selezionate non hanno un'email e restano fuori.`}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-24 overflow-y-auto rounded-md border bg-muted/30 px-3 py-2 text-[12px] text-muted-foreground">
          {recipients.map((p) => `${p.name} <${p.email}>`).join(" · ")}
        </div>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Oggetto" className="text-[13px]" />
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} aria-label="Testo" className="text-[13px]" />
        <p className="flex items-start gap-2 rounded-lg border border-warning bg-warning/10 px-3 py-2 text-[12px]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
          In Italia le email promozionali senza consenso sono vietate anche verso le aziende: usala per chi vi conosce già o vi ha dato il permesso, e tieni sempre la frase per dire «no grazie».
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="bg-sales text-on-warning hover:bg-sales/90">
            <a href={gmailUrl(sender.email, draft)} target="_blank" rel="noreferrer" onClick={() => setOpened(true)}>
              <Send /> Apri in Gmail da {sender.email}
            </a>
          </Button>
          <Button asChild variant="outline" disabled={tooLongForMailto}>
            <a href={tooLongForMailto ? undefined : mailtoUrl(draft)} onClick={() => setOpened(true)} title={tooLongForMailto ? "Troppi destinatari per il programma di posta: usa Gmail" : undefined}>
              <Mail /> Programma di posta
            </a>
          </Button>
        </div>
        <div className={cn("flex flex-wrap items-center gap-2 border-t pt-3 text-[13px]", !opened && "opacity-60")}>
          <span>Inviata? Segnale come contattate, richiamo fra</span>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Richiamo fra" className="h-8 rounded-md border bg-background px-2 text-[13px]">
            {[3, 7, 14, 30].map((d) => (
              <option key={d} value={d}>
                {d} giorni
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => onSent(recipients.map((p) => p.id), days)}>
            <Check /> Segna {recipients.length} come contattate
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
