import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { type Analysis, type Group, type GroupBy, highlights } from "../analysis";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);
const eur = (c: number) => (c / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

function Bar({ value, tone, label }: { value: number | null; tone: "red" | "green" | "blue"; label?: string }) {
  if (value == null) return <span className="text-muted-foreground">—</span>;
  const color = tone === "red" ? "bg-destructive/70" : tone === "green" ? "bg-success/80" : "bg-primary/70";
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-16 shrink-0 overflow-hidden rounded-full bg-muted sm:w-24">
        <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.min(100, value)}%` }} />
      </span>
      <span className="w-10 text-right tabular-nums">{value}%</span>
      {label && <span className="text-[11px] text-muted-foreground">{label}</span>}
    </span>
  );
}

function Row({ g, total, strong }: { g: Group; total?: boolean; strong?: boolean }) {
  const few = g.contacted > 0 && g.contacted < 5;
  return (
    <tr className={total ? "border-t-2 border-primary/30 bg-primary/5 font-semibold" : "border-t"}>
      <td className={`py-2 pr-2 pl-3 ${strong ? "font-medium" : ""}`}>{g.key}</td>
      <td className="px-2 text-right tabular-nums">{g.found}</td>
      <td className="px-2">
        <Bar value={pct(g.noSite, g.found)} tone="red" />
      </td>
      <td className="px-2">
        <Bar value={pct(g.siteIssues, g.withSite)} tone="red" label={g.withSite ? `su ${g.withSite}` : undefined} />
      </td>
      <td className="px-2 text-right tabular-nums">{g.reviewsMedian ?? "—"}</td>
      <td className="px-2 text-right tabular-nums">{g.ratingAvg != null ? g.ratingAvg.toFixed(1).replace(".", ",") : "—"}</td>
      <td className="px-2 text-right tabular-nums">{g.contacted || "—"}</td>
      <td className="px-2">
        {g.contacted ? <Bar value={pct(g.interested, g.contacted)} tone="green" label={few ? "pochi dati" : undefined} /> : <span className="text-muted-foreground">—</span>}
      </td>
      <td className="px-2 text-right tabular-nums">{g.won || "—"}</td>
      <td className="px-2 pr-3 text-right tabular-nums">{g.wonCents ? eur(g.wonCents) : "—"}</td>
    </tr>
  );
}

const BY: { value: GroupBy; label: string }[] = [
  { value: "settore", label: "Per settore" },
  { value: "comune", label: "Per comune" },
  { value: "canale", label: "Per canale di contatto" },
];

export function AnalysisView({ data, by }: { data: Analysis; by: GroupBy }) {
  const notes = highlights(data.groups, by);
  const t = data.totals;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="seg max-w-full overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0" role="tablist" aria-label="Raggruppa">
          {BY.map((b) => (
            <Link key={b.value} href={`/prospezione?vista=analisi&per=${b.value}`} role="tab" aria-selected={by === b.value}>
              {b.label}
            </Link>
          ))}
        </div>
        <p className="text-[12.5px] text-muted-foreground">
          {t.found} aziende trovate · {t.contacted} contattate · {t.interested} interessate · {t.won} clienti
        </p>
      </div>

      <section className="rounded-xl border border-sales/40 bg-sales/5 px-4 py-3">
        <h2 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
          <Lightbulb className="size-4 text-sales-ink" /> Cosa dicono i vostri numeri
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-[13px] leading-snug">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>

      {data.groups.length === 0 ? (
        <p className="rounded-xl border border-dashed px-5 py-10 text-center text-[13px] text-muted-foreground">
          {by === "canale" ? "Nessuna azienda contattata ancora: i numeri per canale compaiono dopo i primi contatti." : "Nessuna azienda trovata ancora: fai una ricerca nella scheda Aziende."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
          <table className="w-full min-w-[56rem] border-collapse text-left text-[13px]">
            <thead>
              <tr className="text-[11px] leading-tight text-muted-foreground uppercase">
                <th className="py-2.5 pr-2 pl-3 font-semibold">{by === "comune" ? "Comune" : by === "canale" ? "Canale" : "Settore"}</th>
                <th className="px-2 text-right font-semibold">Trovate</th>
                <th className="px-2 font-semibold">Senza sito</th>
                <th className="px-2 font-semibold">Sito con problemi</th>
                <th className="px-2 text-right font-semibold" title="Valore centrale delle recensioni su Google: più recensioni, più clienti">
                  Recensioni
                </th>
                <th className="px-2 text-right font-semibold">Voto</th>
                <th className="px-2 text-right font-semibold">Contattate</th>
                <th className="px-2 font-semibold">Interessate</th>
                <th className="px-2 text-right font-semibold">Clienti</th>
                <th className="px-2 pr-3 text-right font-semibold">Preventivi accettati</th>
              </tr>
            </thead>
            <tbody>
              {data.groups.map((g) => (
                <Row key={g.key} g={g} strong />
              ))}
              {data.groups.length > 1 && <Row g={t} total />}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[11.5px] leading-snug text-muted-foreground">
        «Interessate» conta chi ha risposto in modo positivo o è andato avanti come lead (chiamata, analisi, preventivo, vinto). «Clienti» e «Preventivi accettati» seguono il lead nato dalla prospezione fino ai
        preventivi accettati (imponibile una tantum). «Sito con problemi»: non si apre, non adatto al telefono, senza https o fermo da 3 anni o più. I settori sono quelli che avete cercato.
      </p>
    </div>
  );
}
