import { redirect } from "next/navigation";
import { Radar } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { ProspectingView } from "@/modules/prospezione/components/prospecting-view";
import { listProspects, listSearches, prospectingConfig } from "@/modules/prospezione/queries";

export const metadata = { title: "Prospezione" };
export const maxDuration = 60;

export default async function ProspezionePage({ searchParams }: PageProps<"/prospezione">) {
  const user = await getCurrentUser();
  if (user.role === "team") redirect("/");
  const sp = await searchParams;
  const [prospects, searches] = await Promise.all([listProspects(), listSearches()]);
  return (
    <>
      <PageHeader
        title="Prospezione"
        area="sales"
        icon={Radar}
        description="Trova aziende della zona, scopri chi ha problemi con il sito o la presenza online e preparati al primo contatto."
      />
      <PageBody>
        <ProspectingView
          prospects={prospects}
          searches={searches}
          config={prospectingConfig()}
          canEdit={can.editLeads(user.role)}
          initialOpen={typeof sp.aperto === "string" ? sp.aperto : undefined}
        />
      </PageBody>
    </>
  );
}
