import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PrintButton } from "@/modules/preventivi/components/print-button";
import { getCompany } from "@/modules/preventivi/queries";
import type { Comparison } from "@/modules/prospezione/compare";
import { ComparisonReport } from "@/modules/prospezione/components/comparison-report";
import { getComparison } from "@/modules/prospezione/queries";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: PageProps<"/stampa/confronto/[id]">) {
  const { id } = await params;
  const p = UUID.test(id) ? await getComparison(id) : null;
  // il titolo diventa il nome del PDF salvato dal browser
  return { title: { absolute: p ? `Presenza online – ${p.name}` : "Confronto" } };
}

export default async function StampaConfronto({ params }: PageProps<"/stampa/confronto/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await getCurrentUser();
  if (user.role === "team") redirect("/");
  const [p, company] = await Promise.all([getComparison(id), getCompany()]);
  if (!p) notFound();
  const c = p.comparison as unknown as Comparison | null;
  if (!c) redirect(`/prospezione/${p.id}/confronto`);
  const name = company?.legal_name ?? "Omnira Soft";

  return (
    <div className="min-h-svh bg-[#eef1f6] py-8 text-[#1b2233] print:bg-white print:py-0">
      <style>{`@page { size: A4; margin: 14mm 12mm; } @media print { html, body { background: #fff !important; } }`}</style>
      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-2 print:hidden">
        <Link href={`/prospezione/${p.id}/confronto`} className="text-[13px] text-[#5b6478] hover:underline">
          ← Torna al confronto
        </Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-[210mm] bg-white px-[12mm] py-[12mm] shadow-lg print:max-w-none print:p-0 print:shadow-none">
        <header className="mb-6 flex items-center justify-between gap-6 border-b-[3px] border-[#1F4196] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#1F4196] text-lg font-bold text-white">O</span>
            <div className="text-[11.5px] leading-snug text-[#5b6478]">
              <p className="text-[16px] font-semibold text-[#1b2233]">{name}</p>
              <p>{[company?.email, company?.phone].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <p className="text-right text-[11px] font-semibold tracking-wide text-[#1F4196] uppercase">Analisi della presenza online</p>
        </header>
        <ComparisonReport c={c} />
      </article>
    </div>
  );
}
