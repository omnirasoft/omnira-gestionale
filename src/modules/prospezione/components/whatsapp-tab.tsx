"use client";

import * as React from "react";
import { Check, MessageCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { markContactedAction, setDemoUrlAction } from "../actions";
import type { ProspectItem } from "../queries";
import { waNumber, waUrl } from "../whatsapp";
import { CopyButton } from "./ui";

type Result = { ok: boolean; error?: string; message?: string };
type Run = (fn: () => Promise<Result>, after?: () => void) => void;

/** Scheda "WhatsApp" del primo contatto: numero, link alla demo, testo dal modello scelto e apertura di WhatsApp */
export function WhatsAppTab({
  p,
  render,
  hasTemplate,
  days,
  run,
  pending,
}: {
  p: ProspectItem & { demo_url?: string | null };
  /** il testo del modello scelto, con il link alla demo indicato */
  render: (demo: string) => string;
  hasTemplate: boolean;
  days: number;
  run: Run;
  pending: boolean;
}) {
  const [phone, setPhone] = React.useState(p.phone ?? "");
  const [demo, setDemo] = React.useState(p.demo_url ?? "");
  /** null = testo dal modello; una stringa = modificato a mano */
  const [custom, setCustom] = React.useState<string | null>(null);
  const [opened, setOpened] = React.useState(false);

  const text = custom ?? render(demo);
  const edited = custom != null;
  const num = waNumber(phone);
  const demoChanged = demo.trim() !== (p.demo_url ?? "");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="wa-to" className="w-14 text-[12.5px] text-muted-foreground">
          A
        </label>
        <Input id="wa-to" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Numero di cellulare" className="h-8 w-48 bg-background text-[13px]" />
        {num ? (
          num.mobile ? (
            <span className="text-[12px] text-success">Cellulare</span>
          ) : (
            <span className="text-[12px] text-sales-ink">Numero fisso: di solito non ha WhatsApp. Se trovi un cellulare (sul sito o sui social), scrivilo qui.</span>
          )
        ) : (
          <span className="text-[12px] text-muted-foreground">Nessun numero valido</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="wa-demo" className="w-14 text-[12.5px] text-muted-foreground">
          Demo
        </label>
        <Input
          id="wa-demo"
          value={demo}
          onChange={(e) => setDemo(e.target.value)}
          placeholder="Link alla demo personalizzata (facoltativo)"
          className="h-8 min-w-0 flex-1 bg-background text-[13px]"
        />
        {demoChanged && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setDemoUrlAction(p.id, demo))}>
            Salva
          </Button>
        )}
      </div>

      <Textarea
        value={text}
        onChange={(e) => setCustom(e.target.value)}
        rows={14}
        placeholder={hasTemplate ? undefined : "Nessun modello WhatsApp: crealo in Modelli di messaggio, o scrivi qui il testo"}
        aria-label="Testo del messaggio WhatsApp"
        className="bg-background text-[13px]"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild size="sm" className="bg-[#25D366] text-white hover:bg-[#1ebe5b]" disabled={!num || !text.trim()}>
          <a href={num && text.trim() ? waUrl(num.intl, text) : undefined} target="_blank" rel="noreferrer" aria-disabled={!num || !text.trim()} onClick={() => num && setOpened(true)}>
            <MessageCircle /> Apri WhatsApp
          </a>
        </Button>
        <CopyButton text={text} />
        {edited && (
          <Button size="sm" variant="ghost" onClick={() => setCustom(null)}>
            <RotateCcw /> Torna al testo del modello
          </Button>
        )}

      </div>

      {opened && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#25D366]/50 bg-[#25D366]/10 px-3 py-2 text-[13px]">
          <span>L&apos;hai inviato?</span>
          <Button
            size="sm"
            className="bg-sales text-on-warning hover:bg-sales/90"
            disabled={pending}
            onClick={() => run(() => markContactedAction(p.id, { channel: "whatsapp", followupDays: days, outcome: "Primo messaggio WhatsApp inviato" }), () => setOpened(false))}
          >
            <Check /> Sì, segna come contattata
          </Button>
          <span className="text-[12px] text-muted-foreground">richiamo fra {days} giorni (lo cambi qui sotto)</span>
          <Button size="sm" variant="ghost" onClick={() => setOpened(false)}>
            No
          </Button>
        </div>
      )}

      <p className="text-[11.5px] text-muted-foreground">
        Si apre WhatsApp (app o WhatsApp Web) con il messaggio già scritto: lo rileggi e lo invii tu dal tuo WhatsApp Business. Meglio pochi messaggi personalizzati al giorno: se in tanti segnalano il numero, WhatsApp lo limita.
      </p>
    </div>
  );
}
