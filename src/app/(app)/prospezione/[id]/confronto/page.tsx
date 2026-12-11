import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText, Radar } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { type Comparison, suggestKeywords } from "@/modules/prospezione/compare";
import { ComparisonReport } from "@/modules/prospezione/components/comparison-report";
import { ComparisonTools } from "@/modules/prospezione/components/comparison-tools";
import { getComparison, senderInfo } from "@/modules/prospezione/queries";

export const maxDuration = 60;

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: PageProps<"/prospezione/[id]/confronto">) {
  const { id } = await params;
  const p = UUID.test(id) ? await getComparison(id) : null;
  return { title: p ? `Confronto · ${p.name}` : "Confronto" };
}

export default async function ConfrontoPage({ params }: PageProps<"/prospezione/[id]/confronto">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await getCurrentUser();
  if (user.role === "team") redirect("/");
  const [p, sender] = await Promise.all([getComparison(id), senderInfo()]);
  if (!p) notFound();
  const c = p.comparison as unknown as Comparison | null;
  const sector = (p.search as { sector: string } | null)?.sector;
  const keywords = c?.keywords.map((k) => k.keyword) ?? suggestKeywords(p, sector);
  return (
    <>
      <PageHeader
        area="sales"
        icon={Radar}
        eyebrow={
          <Link href={`/prospezione/${p.id}`} className="flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3" /> {p.name}
          </Link>
        }
        title="Confronto con i concorrenti"
        description="Dove compare su Google Maps rispetto agli altri della zona, e com'è messo il loro sito: da far vedere al cliente."
        actions={
          c ? (
            <Button asChild variant="outline">
              <Link href={`/stampa/confronto/${p.id}`} target="_blank">
                <FileText /> Versione per il cliente
              </Link>
            </Button>
          ) : undefined
        }
      />
      <PageBody className="flex flex-col gap-4">
        {can.editLeads(user.role) && <ComparisonTools id={p.id} initial={keywords} done={!!c} />}
        {c ? (
          <section className="rounded-xl border bg-white p-5 shadow-xs sm:p-7">
            <ComparisonReport c={c} by={sender.company ?? undefined} />
          </section>
        ) : (
          <p className="rounded-xl border border-dashed px-5 py-10 text-center text-[13px] text-muted-foreground">
            Nessun confronto ancora: controlla le ricerche qui sopra e premi «Fai il confronto».
          </p>
        )}
      </PageBody>
    </>
  );
}
