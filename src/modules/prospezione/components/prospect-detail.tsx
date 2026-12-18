"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Check, ChevronRight, ExternalLink, Globe, Mail, MapPin, Phone, RefreshCw, Send, Star, UserSearch } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ProspectStatus } from "@/lib/database.types";
import { cn, formatDate } from "@/lib/utils";
import { markContactedAction, reanalyzeAction, saveNotesAction, setContactNameAction, setEmailAction, setStatusAction } from "../actions";
import { gmailUrl, mailtoUrl } from "../mail";
import type { ProspectItem } from "../queries";
import type { SiteCheck } from "../site-check";
import { Check2, CopyButton, STATUS, ScorePill, tagsOf } from "./ui";
import { WhatsAppTab } from "./whatsapp-tab";
import { type MessageTemplate, type Sender, type TemplateChannel, type TemplateSubject, render } from "../templates";
import { waNumber } from "../whatsapp";


export function ProspectDetail({
  p,
  canEdit,
  sender,
  me,
  templates,
}: {
  p: ProspectItem & { comparison?: unknown; demo_url?: string | null; contact_name?: string | null; search?: { sector: string } | null };
  canEdit: boolean;
  sender: string;
  me: Sender;
  templates: MessageTemplate[];
}) {
  const router = useRouter();
  const site = p.site as SiteCheck | null;
  const [msgTab, setMsgTab] = React.useState<TemplateChannel>(waNumber(p.phone)?.mobile ? "whatsapp" : "email");
  // modello scelto per ogni canale (all'inizio il predefinito)
  const [chosen, setChosen] = React.useState<Partial<Record<TemplateChannel, string>>>({});
  const [contact, setContact] = React.useState(p.contact_name ?? "");
  const [emailCustom, setEmailCustom] = React.useState<{ subject: string; body: string } | null>(null);
  const [email, setEmail] = React.useState(p.email ?? "");
  const [channel, setChannel] = React.useState<"whatsapp" | "telefono" | "linkedin" | "email" | "di_persona">(p.email ? "email" : p.phone ? "telefono" : "email");
  const [outcome, setOutcome] = React.useState("");
  const [days, setDays] = React.useState(6);
  const [notes, setNotes] = React.useState(p.notes ?? "");
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      if (r.message) toast.success(r.message);
      after?.();
      router.refresh();
    });
  const forChannel = templates.filter((t) => t.channel === msgTab);
  const tpl = forChannel.find((t) => t.id === chosen[msgTab]) ?? forChannel.find((t) => t.is_default) ?? forChannel[0];
  const subjectData: TemplateSubject = { ...p, sector: p.search?.sector, contact_name: contact };
  const renderWith = (demo?: string) => (tpl ? render(tpl, { ...subjectData, demo_url: demo ?? p.demo_url }, me) : { subject: "", body: "" });
  const rendered = renderWith();
  const subject = emailCustom?.subject ?? rendered.subject;
  const body = emailCustom?.body ?? rendered.body;
  const setSubject = (v: string) => setEmailCustom({ subject: v, body });
  const setBody = (v: string) => setEmailCustom({ subject, body: v });
  const contactChanged = contact.trim() !== (p.contact_name ?? "");
  const st = STATUS[p.status];
  const draft = { to: email ? [email] : [], subject, body };
  const emailChanged = email.trim() !== (p.email ?? "");

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {/* Testata */}
        <section className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-4 shadow-xs">
          <ScorePill score={p.score} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] leading-tight font-semibold">{p.name}</h2>
              <Badge dot tone={st.tone}>
                {st.label}
              </Badge>
            </div>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {[p.category, p.address].filter(Boolean).join(" · ")}
            </p>
            {p.rating && (
              <p className="mt-1 flex items-center gap-1 text-[12.5px]">
                <Star className="size-3.5 fill-sales text-sales" /> {String(p.rating).replace(".", ",")} su Google · {p.reviews} recensioni
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-1">
              {tagsOf(p).map((t) => (
                <span key={t.label} className={cn("rounded px-1.5 py-px text-[11px] font-semibold", t.bad ? "bg-destructive/10 text-destructive" : "bg-success/12 text-success")}>
                  {t.label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Confronto con i concorrenti */}
        <Link href={`/prospezione/${p.id}/confronto`} className="flex items-center gap-3 rounded-xl border border-sales/50 bg-sales/10 px-4 py-3 shadow-xs hover:border-sales">
          <BarChart3 className="size-5 shrink-0 text-sales-ink" />
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold">Confronto con i concorrenti</span>
            <span className="block text-[12px] text-muted-foreground">Posizione su Google Maps per le ricerche della zona e siti dei concorrenti: da mostrare al cliente</span>
          </span>
          <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" />
        </Link>

        {/* Collegamenti */}
        <section className="grid gap-2 sm:grid-cols-2">
          {p.website ? (
            <a href={p.website} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs hover:border-primary/50">
              <Globe className="size-5 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold">Sito</span>
                <span className="block truncate text-[12px] text-muted-foreground">{p.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
              </span>
              <ExternalLink className="ml-auto size-4 text-muted-foreground" />
            </a>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-[13px] text-muted-foreground">
              <Globe className="size-5" /> Senza sito su Google Business
            </div>
          )}
          {p.phone && (
            <a href={`tel:${p.phone.replace(/\s+/g, "")}`} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs hover:border-primary/50">
              <Phone className="size-5 shrink-0 text-primary" />
              <span>
                <span className="block text-[13px] font-semibold">Chiama</span>
                <span className="block text-[12px] text-muted-foreground">{p.phone}</span>
              </span>
            </a>
          )}
          {p.maps_url && (
            <a href={p.maps_url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs hover:border-primary/50">
              <MapPin className="size-5 shrink-0 text-primary" />
              <span>
                <span className="block text-[13px] font-semibold">Google Maps</span>
                <span className="block text-[12px] text-muted-foreground">Scheda, foto e recensioni</span>
              </span>
              <ExternalLink className="ml-auto size-4 text-muted-foreground" />
            </a>
          )}
          <a href={`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(p.name)}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs hover:border-primary/50">
            <UserSearch className="size-5 shrink-0 text-primary" />
            <span>
              <span className="block text-[13px] font-semibold">LinkedIn</span>
              <span className="block text-[12px] text-muted-foreground">Cerca l&apos;azienda e il titolare</span>
            </span>
            <ExternalLink className="ml-auto size-4 text-muted-foreground" />
          </a>
          {site?.socials.map((s) => (
            <span key={s} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 text-[13px] capitalize shadow-xs">
              {s} <span className="text-[12px] text-muted-foreground normal-case">collegato dal sito</span>
            </span>
          ))}
          {p.lead_id && (
            <Link href={`/lead?aperto=${p.lead_id}`} className="flex items-center gap-3 rounded-xl border border-sales/50 bg-sales/5 px-4 py-3 shadow-xs">
              <ExternalLink className="size-5 text-sales-ink" />
              <span className="text-[13px] font-semibold">Apri il lead</span>
            </Link>
          )}
        </section>

        {/* Email */}
        {canEdit && (
          <section className="rounded-xl border border-sales/40 bg-sales/5 p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h3 className="text-[14px] font-semibold">Primo contatto</h3>
              <div className="seg" role="tablist">
                {(["whatsapp", "email", "telefono", "linkedin"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={msgTab === t}
                    onClick={() => setMsgTab(t)}
                  >
                    {t === "telefono" ? "Telefonata" : t === "linkedin" ? "LinkedIn" : t === "whatsapp" ? "WhatsApp" : "Email"}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2">
                <label htmlFor="pr-tpl" className="text-[12.5px] text-muted-foreground">
                  Messaggio
                </label>
                <select
                  id="pr-tpl"
                  value={tpl?.id ?? ""}
                  onChange={(e) => {
                    setChosen({ ...chosen, [msgTab]: e.target.value });
                    if (msgTab === "email") setEmailCustom(null);
                  }}
                  className="filter-select max-w-[14rem]"
                  disabled={!forChannel.length}
                >
                  {!forChannel.length && <option value="">Nessun modello</option>}
                  {forChannel.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.is_default ? " ★" : ""}
                    </option>
                  ))}
                </select>
                <Link href="/prospezione/messaggi" className="text-[12.5px] font-medium text-primary hover:underline">
                  Gestisci
                </Link>
              </div>
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label htmlFor="pr-contact" className="w-14 text-[12.5px] text-muted-foreground">
                Referente
              </label>
              <Input id="pr-contact" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Nome della persona da salutare (es. Valentina)" className="h-8 w-72 max-w-full bg-background text-[13px]" />
              {contactChanged && (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setContactNameAction(p.id, contact))}>
                  Salva
                </Button>
              )}
            </div>
            {msgTab === "whatsapp" ? (
              <WhatsAppTab key={`${tpl?.id}-${tpl?.body.length}`} p={p} render={(demo) => renderWith(demo).body} hasTemplate={!!tpl} days={days} run={run} pending={pending} />
            ) : msgTab === "email" ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="pr-to" className="w-14 text-[12.5px] text-muted-foreground">A</label>
                  <Input id="pr-to" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={site?.emails.length ? site.emails.join(", ") : "Email dell'azienda (non trovata sul sito)"} className="h-8 min-w-0 flex-1 bg-background text-[13px]" />
                  {emailChanged && (
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setEmailAction(p.id, email))}>
                      Salva
                    </Button>
                  )}
                </div>
                {site && site.emails.length > 1 && (
                  <p className="pl-16 text-[11.5px] text-muted-foreground">
                    Altre email sul sito:{" "}
                    {site.emails.map((e) => (
                      <button key={e} type="button" className="mr-2 text-primary hover:underline" onClick={() => setEmail(e)}>
                        {e}
                      </button>
                    ))}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <span className="w-14 text-[12.5px] text-muted-foreground">Da</span>
                  <span className="text-[13px] font-medium">{sender}</span>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="pr-subj" className="w-14 text-[12.5px] text-muted-foreground">Oggetto</label>
                  <Input id="pr-subj" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Oggetto dell'email" className="h-8 min-w-0 flex-1 bg-background text-[13px]" />
                </div>
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} aria-label="Testo dell'email" placeholder="Scegli un modello in alto o scrivi il testo" className="bg-background text-[13px]" />
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" className="bg-sales text-on-warning hover:bg-sales/90" disabled={!email || !body}>
                    <a href={email && body ? gmailUrl(sender, draft) : undefined} target="_blank" rel="noreferrer" aria-disabled={!email || !body}>
                      <Send /> Apri in Gmail da {sender}
                    </a>
                  </Button>
                  <Button asChild size="sm" variant="outline" disabled={!email || !body}>
                    <a href={email && body ? mailtoUrl(draft) : undefined} aria-disabled={!email || !body}>
                      <Mail /> Apri nel programma di posta
                    </a>
                  </Button>
                  {body && <CopyButton text={`${subject}\n\n${body}`} />}
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  Si apre la bozza: la rileggi e la invii tu. In Gmail parte dall&apos;account {sender} se è collegato nel browser; nel programma di posta il mittente lo scegli lì.
                </p>
              </div>
            ) : !tpl ? (
              <p className="text-[12.5px] text-muted-foreground">
                Nessun modello per questo canale: crealo in <Link href="/prospezione/messaggi" className="text-primary hover:underline">Modelli di messaggio</Link>.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <pre className="rounded-md bg-card p-3 font-sans text-[13px] whitespace-pre-wrap">{rendered.body}</pre>
                <div>
                  <CopyButton text={rendered.body} />
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2 border-t border-sales/30 pt-3">
              <p className="text-[13px] font-semibold">{p.status === "contattato" ? "Nuovo contatto" : "Li hai contattati?"}</p>
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} aria-label="Canale" className="h-8 rounded-md border bg-background px-2 text-[13px]">
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="telefono">Telefonata</option>
                  <option value="linkedin">LinkedIn</option>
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
                <Button size="sm" className="bg-sales text-on-warning hover:bg-sales/90" disabled={pending} onClick={() => run(() => markContactedAction(p.id, { channel, followupDays: days, outcome }), () => setOutcome(""))}>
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
              {p.contacted_at && (
                <p className="text-[12px] text-muted-foreground">
                  Ultimo contatto il {formatDate(p.contacted_at)}
                  {p.channel ? ` (${p.channel.replace("_", " ")})` : ""}
                  {p.followup_on ? ` · richiamo il ${formatDate(p.followup_on)}` : ""}
                </p>
              )}
            </div>
          </section>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <section className="rounded-xl border bg-card p-4 shadow-xs">
          <h3 className="mb-2 text-[13px] font-semibold">Perché contattarli</h3>
          <ul className="flex list-disc flex-col gap-1 pl-4 text-[13px]">
            {p.reasons.length ? p.reasons.map((r) => <li key={r}>{r}</li>) : <li className="text-muted-foreground">Analisi in corso…</li>}
          </ul>
        </section>
        <section className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="mb-2 flex items-center">
            <h3 className="text-[13px] font-semibold">Il sito</h3>
            {canEdit && p.website && (
              <Button size="sm" variant="ghost" className="ml-auto h-7" disabled={pending} onClick={() => run(() => reanalyzeAction(p.id))}>
                <RefreshCw /> Rianalizza
              </Button>
            )}
          </div>
          {!p.website ? (
            <p className="text-[13px] text-muted-foreground">Nessun sito indicato su Google Business.</p>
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
            </ul>
          )}
        </section>
        <section className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs">
          <label htmlFor="pr-notes" className="text-[13px] font-semibold">
            Note
          </label>
          <Textarea id="pr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={4000} disabled={!canEdit} />
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {notes !== (p.notes ?? "") && (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => saveNotesAction(p.id, notes))}>
                  Salva note
                </Button>
              )}
              <select value={p.status} onChange={(e) => run(() => setStatusAction([p.id], e.target.value as ProspectStatus))} aria-label="Stato" className="ml-auto h-8 rounded-md border bg-background px-2 text-[13px]">
                {Object.entries(STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
