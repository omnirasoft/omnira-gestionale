import Link from "next/link";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { Building2, ChartColumn, MessageSquareText, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { refreshStaleProspects } from "@/modules/prospezione/actions";
import { type GroupBy, marketAnalysis } from "@/modules/prospezione/analysis";
import { AnalysisView } from "@/modules/prospezione/components/analysis-view";
import { ProspectingView } from "@/modules/prospezione/components/prospecting-view";
import { listProspects, listSearches, prospectingConfig, senderInfo } from "@/modules/prospezione/queries";

export const metadata = { title: "Prospezione" };
export const maxDuration = 60;

export default async function ProspezionePage({ searchParams }: PageProps<"/prospezione">) {
  const user = await getCurrentUser();
  if (user.role === "team") redirect("/");
  const sp = await searchParams;
  if (typeof sp.aperto === "string" && /^[0-9a-f-]{36}$/i.test(sp.aperto)) redirect(`/prospezione/${sp.aperto}`);
  const analysis = sp.vista === "analisi";
  const by: GroupBy = sp.per === "comune" || sp.per === "canale" ? sp.per : "settore";
  const editor = can.editLeads(user.role);
  // dopo la risposta: rilegge da Google le aziende tenute da quasi 30 giorni
  if (editor && prospectingConfig().places) after(() => refreshStaleProspects().catch(() => {}));
  return (
    <>
      <PageHeader
        title="Prospezione"
        area="sales"
        icon={Radar}
        description="Trova aziende della zona, scopri chi ha problemi con il sito o la presenza online e preparati al primo contatto."
        actions={
          <Button asChild variant="outline">
            <Link href="/prospezione/messaggi">
              <MessageSquareText /> Modelli di messaggio
            </Link>
          </Button>
        }
      />
      <PageBody className="flex flex-col gap-4">
        <div className="seg w-fit" role="tablist" aria-label="Sezioni della prospezione">
          <Link href="/prospezione" role="tab" aria-selected={!analysis}>
            <Building2 className="size-4" /> Aziende
          </Link>
          <Link href="/prospezione?vista=analisi" role="tab" aria-selected={analysis}>
            <ChartColumn className="size-4" /> Analisi di mercato
          </Link>
        </div>
        {analysis ? <AnalysisTab by={by} /> : <CompaniesTab editor={editor} name={user.full_name} />}
      </PageBody>
    </>
  );
}

async function CompaniesTab({ editor, name }: { editor: boolean; name: string }) {
  const [prospects, searches, sender] = await Promise.all([listProspects(), listSearches(), senderInfo()]);
  return <ProspectingView prospects={prospects} searches={searches} config={prospectingConfig()} canEdit={editor} sender={{ ...sender, name }} />;
}

async function AnalysisTab({ by }: { by: GroupBy }) {
  return <AnalysisView data={await marketAnalysis(by)} by={by} />;
}
