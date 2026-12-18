import Link from "next/link";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { MessageSquareText, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { refreshStaleProspects } from "@/modules/prospezione/actions";
import { ProspectingView } from "@/modules/prospezione/components/prospecting-view";
import { listProspects, listSearches, prospectingConfig, senderInfo } from "@/modules/prospezione/queries";

export const metadata = { title: "Prospezione" };
export const maxDuration = 60;

export default async function ProspezionePage({ searchParams }: PageProps<"/prospezione">) {
  const user = await getCurrentUser();
  if (user.role === "team") redirect("/");
  const sp = await searchParams;
  if (typeof sp.aperto === "string" && /^[0-9a-f-]{36}$/i.test(sp.aperto)) redirect(`/prospezione/${sp.aperto}`);
  const [prospects, searches, sender] = await Promise.all([listProspects(), listSearches(), senderInfo()]);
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
      <PageBody>
        <ProspectingView prospects={prospects} searches={searches} config={prospectingConfig()} canEdit={editor} sender={{ ...sender, name: user.full_name }} />
      </PageBody>
    </>
  );
}
