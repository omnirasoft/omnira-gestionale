import { Check, Minus, X } from "lucide-react";
import { type Comparison, type Competitor, talkingPoints } from "../compare";

/**
 * Il confronto con i concorrenti, scritto per il cliente ("la vostra attività").
 * Colori espliciti (non i token dell'app) così è uguale a schermo, in stampa e nel PDF.
 */

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

function Yes({ v, title }: { v: boolean | null | undefined; title?: string }) {
  if (v == null) return <Minus className="mx-auto size-4 text-[#b5bccb]" aria-label="non applicabile" />;
  return v ? <Check className="mx-auto size-4 text-[#1a7f4b]" aria-label={title ? `${title}: sì` : "sì"} /> : <X className="mx-auto size-4 text-[#c62828]" aria-label={title ? `${title}: no` : "no"} />;
}

function host(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
}

function Row({ c, me }: { c: Omit<Competitor, "best"> & { best: number | null }; me?: boolean }) {
  const s = c.site;
  const hasSite = !!c.website;
  const works = hasSite ? !!s?.reachable : null;
  return (
    <tr className={me ? "bg-[#fff6d6] font-medium" : "border-t border-[#e3e7ef]"}>
      <td className="py-2 pr-2 pl-2">
        <span className="block leading-tight">{me ? "La vostra attività" : c.name}</span>
        <span className="block text-[11px] font-normal text-[#5b6478]">{me ? c.name : [c.category, c.city].filter(Boolean).join(" · ")}</span>
      </td>
      <td className="px-2 text-center tabular-nums">{c.best ? `${c.best}°` : "—"}</td>
      <td className="px-2 text-center tabular-nums">{c.rating ? String(c.rating).replace(".", ",") : "—"}</td>
      <td className="px-2 text-center tabular-nums">{c.reviews ?? "—"}</td>
      <td className="px-2 text-center">
        {hasSite ? (
          <span className="inline-flex flex-col items-center">
            <Yes v={works} title="sito" />
            <span className="max-w-[9rem] truncate text-[10px] font-normal text-[#5b6478]">{host(c.website!)}</span>
          </span>
        ) : (
          <Yes v={false} title="sito" />
        )}
      </td>
      <td className="px-2 text-center">{works ? <Yes v={s!.mobile} title="adatto al telefono" /> : <Yes v={null} />}</td>
      <td className="px-2 text-center">{works ? <Yes v={s!.https} title="sicuro" /> : <Yes v={null} />}</td>
      <td className="px-2 pr-2 text-center">{works ? <Yes v={s!.booking || s!.ecommerce} title="prenotazioni o negozio online" /> : <Yes v={null} />}</td>
    </tr>
  );
}

export function ComparisonReport({ c, by }: { c: Comparison; by?: string }) {
  const points = talkingPoints(c);
  const names = new Map(c.competitors.map((x) => [x.place_id, x]));
  return (
    <div className="text-[13px] text-[#1b2233]">
      <h2 className="text-[19px] leading-tight font-semibold">
        {c.me.name}: la vostra presenza online rispetto ai concorrenti
      </h2>
      <p className="mt-1 text-[12px] text-[#5b6478]">
        {[c.me.city, `dati del ${fmtDate(c.at)}`, by && `a cura di ${by}`].filter(Boolean).join(" · ")}
      </p>

      {points.length > 0 && (
        <section className="mt-5 rounded-lg border border-[#d7def0] bg-[#f4f7fd] px-4 py-3 break-inside-avoid">
          <h3 className="mb-1.5 text-[12px] font-semibold tracking-wide text-[#1F4196] uppercase">In sintesi</h3>
          <ul className="list-disc space-y-1 pl-5 leading-snug">
            {points.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 break-inside-avoid">
        <h3 className="mb-2 text-[12px] font-semibold tracking-wide text-[#1F4196] uppercase">Cosa trovano i clienti su Google Maps</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-[#1F4196] text-[11px] text-[#5b6478] uppercase">
                <th className="py-1.5 pr-2 pl-2 font-semibold">Ricerca</th>
                <th className="px-2 text-center font-semibold">Voi</th>
                <th className="px-2 font-semibold">I primi risultati</th>
              </tr>
            </thead>
            <tbody>
              {c.keywords.map((k) => (
                <tr key={k.keyword} className="border-t border-[#e3e7ef] align-top">
                  <td className="py-2 pr-2 pl-2 font-medium">«{k.keyword}»</td>
                  <td className={`px-2 py-2 text-center font-semibold tabular-nums ${k.position === 1 ? "text-[#1a7f4b]" : k.position && k.position <= 3 ? "" : "text-[#c62828]"}`}>
                    {k.position ? `${k.position}° su ${k.total}` : `oltre il ${k.total}°`}
                  </td>
                  <td className="px-2 py-2">
                    <ol className="space-y-0.5">
                      {k.top.slice(0, 3).map((id, i) => {
                        const x = id === c.me.place_id ? null : names.get(id);
                        return (
                          <li key={id} className="flex items-baseline gap-1.5">
                            <span className="w-4 shrink-0 text-[11px] text-[#5b6478] tabular-nums">{i + 1}.</span>
                            {x ? (
                              <span>
                                {x.name} <span className="text-[11px] text-[#5b6478]">{x.website ? "· ha un sito" : "· senza sito"}</span>
                              </span>
                            ) : (
                              <span className="font-semibold">voi</span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 break-inside-avoid">
        <h3 className="mb-2 text-[12px] font-semibold tracking-wide text-[#1F4196] uppercase">I concorrenti più visibili</h3>
        {c.competitors.length === 0 ? (
          <p className="text-[#5b6478]">Nessun concorrente trovato per queste ricerche.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-[#1F4196] text-[10.5px] leading-tight text-[#5b6478] uppercase">
                  <th className="w-[30%] py-1.5 pr-2 pl-2 font-semibold">Attività</th>
                  <th className="px-2 text-center font-semibold">Posizione</th>
                  <th className="px-2 text-center font-semibold">Voto</th>
                  <th className="px-2 text-center font-semibold">Recensioni</th>
                  <th className="px-2 text-center font-semibold">Sito</th>
                  <th className="px-2 text-center font-semibold">Adatto al telefono</th>
                  <th className="px-2 text-center font-semibold">Sicuro (https)</th>
                  <th className="px-2 pr-2 text-center font-semibold">Prenota / acquista online</th>
                </tr>
              </thead>
              <tbody>
                <Row c={c.me} me />
                {c.competitors.map((x) => (
                  <Row key={x.place_id} c={x} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-6 text-[10.5px] leading-snug text-[#7a8296]">
        Posizioni ottenute cercando su Google Maps le ricerche indicate il {fmtDate(c.at)}: possono variare in base a chi cerca e da dove. Dati delle attività: Google Maps. Analisi dei siti
        (raggiungibilità, adattamento al telefono, https, prenotazioni o negozio online) fatta sulla pagina iniziale di ciascun sito.
      </p>
    </div>
  );
}
