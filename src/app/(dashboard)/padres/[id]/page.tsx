import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { getParentProfile } from "@/modules/parents/services/query";
import { ParentDetail } from "./parent-detail";

export const dynamic = "force-dynamic";

export default async function ParentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const result = await getParentProfile(id, session.userId);

  if (!result.success) {
    redirect("/padres");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">
        Detalle de padre/apoderado
      </h1>
      <ParentDetail parent={result.data.parent} />
    </div>
  );
}
