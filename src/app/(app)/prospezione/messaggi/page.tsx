import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { TemplatesManager } from "@/modules/prospezione/components/templates-manager";
import { listTemplates, profileNames, senderInfo } from "@/modules/prospezione/queries";

export const metadata = { title: "Modelli di messaggio" };

export default async function MessaggiPage() {
  const user = await getCurrentUser();
  if (user.role === "team") redirect("/");
  const [templates, sender, names] = await Promise.all([listTemplates(), senderInfo(), profileNames()]);
  return (
    <>
      <PageHeader
        area="sales"
        icon={MessageSquareText}
        eyebrow={
          <Link href="/prospezione" className="flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3" /> Prospezione
          </Link>
        }
        title="Modelli di messaggio"
        description="I testi di primo contatto che scegliete nella scheda di ogni azienda. I segnaposto tra graffe si riempiono da soli con i dati dell'azienda scelta."
      />
      <PageBody>
        <TemplatesManager templates={templates} me={{ name: user.full_name, company: sender.company, phone: sender.phone }} names={names} canEdit={can.editLeads(user.role)} />
      </PageBody>
    </>
  );
}
