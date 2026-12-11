"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { compareAction } from "../actions";

/** Parole chiave del confronto (modificabili) e pulsante per farlo o rifarlo */
export function ComparisonTools({ id, initial, done }: { id: string; initial: string[]; done: boolean }) {
  const router = useRouter();
  const [keywords, setKeywords] = React.useState(initial);
  const [draft, setDraft] = React.useState("");
  const [pending, start] = React.useTransition();

  const add = () => {
    const v = draft.trim().replace(/\s+/g, " ");
    if (v.length < 3 || keywords.includes(v.toLowerCase()) || keywords.length >= 4) return;
    setKeywords([...keywords, v.toLowerCase()]);
    setDraft("");
  };
  const run = () =>
    start(async () => {
      const r = await compareAction({ id, keywords });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      router.refresh();
    });

  return (
    <section className="rounded-xl border border-sales/40 bg-sales/5 p-4">
      <h2 className="text-[14px] font-semibold">Ricerche da confrontare</h2>
      <p className="mt-0.5 text-[12.5px] text-muted-foreground">
        Quello che scriverebbe un cliente su Google per trovare un&apos;attività come questa. Per ognuna guardo la posizione su Google Maps e chi compare prima.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {keywords.map((k) => (
          <span key={k} className="flex items-center gap-1 rounded-full border bg-card py-1 pr-1 pl-3 text-[13px]">
            {k}
            <button type="button" onClick={() => setKeywords(keywords.filter((x) => x !== k))} aria-label={`Togli ${k}`} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {keywords.length < 4 && (
          <form
            className="flex w-full items-center gap-1 sm:w-auto"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input id="cmp-kw" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="es. pizzeria con forno a legna Longobucco" aria-label="Aggiungi una ricerca" className="h-8 min-w-0 flex-1 text-[13px] sm:w-72 sm:flex-none" />
            <Button type="submit" size="sm" variant="outline" disabled={draft.trim().length < 3}>
              <Plus /> Aggiungi
            </Button>
          </form>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={run} disabled={pending || !keywords.length} className="bg-sales text-on-warning hover:bg-sales/90">
          {pending ? <Loader2 className="animate-spin" /> : <BarChart3 />} {pending ? "Confronto in corso…" : done ? "Rifai il confronto" : "Fai il confronto"}
        </Button>
        <span className="text-[12px] text-muted-foreground">
          {keywords.length} {keywords.length === 1 ? "ricerca" : "ricerche"} su Google ({keywords.length} {keywords.length === 1 ? "chiamata" : "chiamate"}), poi controllo i siti dei concorrenti: circa 15 secondi.
        </span>
      </div>
    </section>
  );
}
