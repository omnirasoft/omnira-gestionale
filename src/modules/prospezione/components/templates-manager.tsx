"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Copy, Loader2, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { deleteTemplateAction, saveTemplateAction } from "../actions";
import { CHANNELS, type MessageTemplate, PLACEHOLDERS, SAMPLE, type Sender, type TemplateChannel, type TemplateTone, render, unknownPlaceholders } from "../templates";

type Draft = { id?: string; name: string; channel: TemplateChannel; tone: TemplateTone; subject: string; body: string; is_default: boolean };

const empty = (channel: TemplateChannel): Draft => ({ name: "", channel, tone: "tu", subject: "", body: "", is_default: false });
const toDraft = (t: MessageTemplate): Draft => ({ id: t.id, name: t.name, channel: t.channel, tone: t.tone, subject: t.subject ?? "", body: t.body, is_default: t.is_default });

/** Elenco dei modelli a sinistra, modifica con anteprima a destra */
export function TemplatesManager({ templates, me, names, canEdit }: { templates: MessageTemplate[]; me: Sender; names: Record<string, string>; canEdit: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = React.useState<Draft>(() => (templates[0] ? toDraft(templates[0]) : empty("whatsapp")));
  const [pending, start] = React.useTransition();
  const bodyRef = React.useRef<HTMLTextAreaElement>(null);

  const saved = draft.id ? templates.find((t) => t.id === draft.id) : undefined;
  const dirty = !saved || JSON.stringify(toDraft(saved)) !== JSON.stringify(draft);
  const preview = render({ tone: draft.tone, subject: draft.subject || null, body: draft.body || " " }, SAMPLE, me);
  const unknown = unknownPlaceholders(`${draft.subject} ${draft.body}`);

  const pick = (d: Draft) => {
    if (dirty && draft.body.trim() && !window.confirm("Ci sono modifiche non salvate a questo modello. Le perdi?")) return;
    setDraft(d);
  };
  const insert = (key: string) => {
    const el = bodyRef.current;
    const tag = `{${key}}`;
    if (!el) return setDraft({ ...draft, body: draft.body + tag });
    const a = el.selectionStart ?? draft.body.length;
    const b = el.selectionEnd ?? a;
    setDraft({ ...draft, body: draft.body.slice(0, a) + tag + draft.body.slice(b) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + tag.length, a + tag.length);
    });
  };
  const save = () =>
    start(async () => {
      const r = await saveTemplateAction({ ...draft, subject: draft.subject || null });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      if (r.data) setDraft({ ...draft, id: r.data.id });
      router.refresh();
    });
  const remove = () => {
    if (!draft.id || !window.confirm(`Eliminare il modello «${draft.name}»?`)) return;
    start(async () => {
      const r = await deleteTemplateAction(draft.id!);
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      const next = templates.find((t) => t.id !== draft.id);
      setDraft(next ? toDraft(next) : empty("whatsapp"));
      router.refresh();
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="flex flex-col gap-3">
        {CHANNELS.map((c) => {
          const list = templates.filter((t) => t.channel === c.value);
          return (
            <section key={c.value}>
              <div className="mb-1 flex items-center justify-between">
                <h3 className="text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">{c.label}</h3>
                {canEdit && (
                  <button type="button" onClick={() => pick(empty(c.value))} className="flex items-center gap-0.5 text-[12px] font-medium text-primary hover:underline">
                    <Plus className="size-3.5" /> Nuovo
                  </button>
                )}
              </div>
              <ul className="flex flex-col gap-1">
                {list.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => pick(toDraft(t))}
                      className={cn("flex w-full items-center gap-2 rounded-lg border bg-card px-3 py-2 text-left text-[13px] hover:border-primary/40", draft.id === t.id && "border-primary bg-primary/5 font-medium")}
                    >
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      {t.is_default && <Star className="size-3.5 shrink-0 fill-sales text-sales" aria-label="predefinito" />}
                    </button>
                  </li>
                ))}
                {!list.length && <li className="px-1 text-[12px] text-muted-foreground">Nessun modello</li>}
              </ul>
            </section>
          );
        })}
      </aside>

      <section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="flex flex-col gap-1 text-[12.5px] text-muted-foreground">
            Nome del modello
            <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} disabled={!canEdit} placeholder="es. Presentazione ristoranti" className="h-9 text-[13.5px] text-foreground" />
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] text-muted-foreground">
            Canale
            <select value={draft.channel} onChange={(e) => setDraft({ ...draft, channel: e.target.value as TemplateChannel })} disabled={!canEdit} className="filter-select">
              {CHANNELS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] text-muted-foreground">
            Si dà del
            <select value={draft.tone} onChange={(e) => setDraft({ ...draft, tone: e.target.value as TemplateTone })} disabled={!canEdit} className="filter-select">
              <option value="tu">tu</option>
              <option value="voi">voi</option>
            </select>
          </label>
        </div>

        {draft.channel === "email" && (
          <label className="flex flex-col gap-1 text-[12.5px] text-muted-foreground">
            Oggetto
            <Input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} disabled={!canEdit} placeholder="es. Un sito per {attività}" className="h-9 text-[13.5px] text-foreground" />
          </label>
        )}

        <div className="grid gap-3 xl:grid-cols-2">
          <label className="flex flex-col gap-1 text-[12.5px] text-muted-foreground">
            Testo
            <Textarea ref={bodyRef} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} disabled={!canEdit} rows={16} className="font-mono text-[12.5px] text-foreground" aria-label="Testo del modello" />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[12.5px] text-muted-foreground">Anteprima con un esempio (La Vecchia Stazione, Terni, referente Valentina)</span>
            <div className="min-h-[18rem] flex-1 rounded-md border bg-[#e9f7ef] p-3 text-[13px] whitespace-pre-wrap">
              {preview.subject && <p className="mb-2 font-semibold">Oggetto: {preview.subject}</p>}
              {preview.body}
            </div>
          </div>
        </div>

        {unknown.length > 0 && (
          <p className="flex items-center gap-1.5 text-[12.5px] text-destructive">
            <AlertTriangle className="size-4" /> Segnaposto non riconosciuti: {unknown.map((u) => `{${u}}`).join(", ")}. Controlla come sono scritti (accenti compresi).
          </p>
        )}

        {canEdit && (
          <div>
            <p className="mb-1.5 text-[12px] text-muted-foreground">Clicca per inserire nel testo, dove c&apos;è il cursore:</p>
            <div className="flex flex-wrap gap-1.5">
              {PLACEHOLDERS.map((ph) => (
                <button key={ph.key} type="button" title={ph.help} onClick={() => insert(ph.key)} className="rounded-full border border-primary/25 bg-primary/5 px-2.5 py-1 font-mono text-[12px] text-primary hover:bg-primary/10">
                  {`{${ph.key}}`}
                </button>
              ))}
            </div>
            <details className="mt-2 text-[12px] text-muted-foreground">
              <summary className="cursor-pointer">Cosa diventa ogni segnaposto</summary>
              <ul className="mt-1 space-y-0.5 pl-4">
                {PLACEHOLDERS.map((ph) => (
                  <li key={ph.key}>
                    <code className="text-primary">{`{${ph.key}}`}</code>: {ph.help}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <label className="mr-auto flex items-center gap-1.5 text-[13px]">
              <input type="checkbox" checked={draft.is_default} onChange={(e) => setDraft({ ...draft, is_default: e.target.checked })} className="size-4" />
              Predefinito per {CHANNELS.find((c) => c.value === draft.channel)?.label}
            </label>
            {saved && (
              <span className="text-[11.5px] text-muted-foreground">
                {saved.created_by && names[saved.created_by] ? `creato da ${names[saved.created_by]} · ` : ""}modificato il {new Date(saved.updated_at).toLocaleDateString("it-IT")}
              </span>
            )}
            {draft.id && (
              <>
                <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, id: undefined, name: `${draft.name} (copia)`, is_default: false })} disabled={pending}>
                  <Copy /> Duplica
                </Button>
                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={remove} disabled={pending}>
                  <Trash2 /> Elimina
                </Button>
              </>
            )}
            <Button onClick={save} disabled={pending || !dirty || !draft.name.trim() || !draft.body.trim()}>
              {pending && <Loader2 className="animate-spin" />} {draft.id ? "Salva modifiche" : "Crea modello"}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
