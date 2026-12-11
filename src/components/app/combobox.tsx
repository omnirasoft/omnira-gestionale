"use client";

import * as React from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ComboOption = { value: string; label: string; hint?: string; group?: string };

/** Minuscole e senza accenti: "Forlì" si trova scrivendo "forli" */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/**
 * Campo con elenco a tendina filtrabile scrivendo. Accetta anche testo libero.
 * `load` serve per elenchi grandi caricati solo al primo uso (es. i comuni).
 */
export function Combobox({
  id,
  value,
  onChange,
  options,
  load,
  placeholder,
  disabled,
  max = 60,
  emptyText = "Nessun risultato: puoi usare comunque quello che hai scritto",
  required,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  options?: ComboOption[];
  load?: () => Promise<ComboOption[]>;
  placeholder?: string;
  disabled?: boolean;
  max?: number;
  emptyText?: string;
  required?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [all, setAll] = React.useState<ComboOption[] | null>(options ?? null);
  const [loading, setLoading] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const listRef = React.useRef<HTMLUListElement>(null);
  const listId = React.useId();

  const ensure = React.useCallback(async () => {
    if (all || !load || loading) return;
    setLoading(true);
    try {
      setAll(await load());
    } finally {
      setLoading(false);
    }
  }, [all, load, loading]);

  const q = fold(value);
  const matches = React.useMemo(() => {
    const src = all ?? [];
    if (!q) return src.slice(0, max);
    const starts: ComboOption[] = [];
    const contains: ComboOption[] = [];
    for (const o of src) {
      const f = fold(o.label);
      if (f.startsWith(q)) starts.push(o);
      else if (f.includes(q) || (o.hint && fold(o.hint).includes(q))) contains.push(o);
      if (starts.length >= max) break;
    }
    return [...starts, ...contains].slice(0, max);
  }, [all, q, max]);

  const pick = (o: ComboOption) => {
    onChange(o.value);
    setOpen(false);
  };

  React.useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        onFocus={() => {
          void ensure();
          setOpen(true);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setOpen(true);
          void ensure();
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && open && matches[active]) {
            e.preventDefault();
            pick(matches[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        className="h-9 w-full rounded-md border bg-background pr-14 pl-3 text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
      />
      <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5 text-muted-foreground">
        {value && !disabled && (
          <button type="button" tabIndex={-1} aria-label="Svuota" onMouseDown={(e) => e.preventDefault()} onClick={() => (onChange(""), setOpen(true))} className="rounded p-0.5 hover:text-foreground">
            <X className="size-3.5" />
          </button>
        )}
        <button type="button" tabIndex={-1} aria-label="Mostra elenco" onMouseDown={(e) => e.preventDefault()} onClick={() => (void ensure(), setOpen((o) => !o))} className="rounded p-0.5 hover:text-foreground" disabled={disabled}>
          <ChevronDown className="size-4" />
        </button>
      </span>
      {open && !disabled && (
        <ul ref={listRef} id={listId} role="listbox" className="scroll-brand absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-popover p-1 text-[13px] shadow-lg">
          {loading && <li className="px-2 py-1.5 text-muted-foreground">Carico l&apos;elenco…</li>}
          {!loading && matches.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">{emptyText}</li>}
          {matches.map((o, i) => {
            const showGroup = o.group && (i === 0 || matches[i - 1].group !== o.group) && !q;
            return (
              <React.Fragment key={`${o.value}-${i}`}>
                {showGroup && <li className="px-2 pt-2 pb-0.5 text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">{o.group}</li>}
                <li
                  role="option"
                  aria-selected={i === active}
                  data-index={i}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                  className={cn("flex cursor-pointer items-center gap-2 rounded px-2 py-1.5", i === active && "bg-muted")}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="shrink-0 text-[11.5px] text-muted-foreground">{o.hint}</span>}
                  {fold(o.value) === q && <Check className="size-3.5 text-primary" />}
                </li>
              </React.Fragment>
            );
          })}
          {!loading && all && matches.length === max && <li className="px-2 py-1 text-[11px] text-muted-foreground">Continua a scrivere per restringere…</li>}
        </ul>
      )}
    </div>
  );
}
