import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Radar } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { ProspectDetail } from "@/modules/prospezione/components/prospect-detail";
import { getProspect, listTemplates, senderInfo } from "@/modules/prospezione/queries";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: PageProps<"/prospezione/[id]">) {
  const { id } = await params;
  const p = UUID.test(id) ? await getProspect(id) : null;
  return { title: p ? `${p.name} · Prospezione` : "Prospezione" };
}

export default async function ProspectPage({ params }: PageProps<"/prospezione/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await getCurrentUser();
  if (user.role === "team") redirect("/");
  const [p, sender, templates] = await Promise.all([getProspect(id), senderInfo(), listTemplates()]);
  if (!p) notFound();
  return (
    <>
      <PageHeader
        area="sales"
        icon={Radar}
        eyebrow={
          <Link href="/prospezione" className="flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3" /> Prospezione
          </Link>
        }
        title={p.name}
        description={[p.category, p.city].filter(Boolean).join(" · ")}
      />
      <PageBody>
        <ProspectDetail p={p} canEdit={can.editLeads(user.role)} sender={sender.email} me={{ name: user.full_name, company: sender.company, phone: sender.phone }} templates={templates} />
      </PageBody>
    </>
  );
}
