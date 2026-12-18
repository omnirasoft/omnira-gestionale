"use client";

import { useRouter, useSearchParams } from "next/navigation";

export function TaskScopeToggle({ all }: { all: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const set = (v: boolean) => {
    const next = new URLSearchParams(params);
    if (v) next.delete("miei");
    else next.set("miei", "1");
    router.replace(`/task?${next.toString()}`, { scroll: false });
  };
  return (
    <div className="seg max-w-full overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0" role="group" aria-label="Quali task">
      {[
        { v: true, l: "Tutti" },
        { v: false, l: "Solo i miei" },
      ].map((o) => (
        <button
          key={o.l}
          type="button"
          aria-pressed={all === o.v}
          onClick={() => set(o.v)}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}
