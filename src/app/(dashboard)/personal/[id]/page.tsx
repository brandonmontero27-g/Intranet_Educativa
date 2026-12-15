import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { getStaffProfile } from "@/modules/teachers/services/query";
import { StaffDetail } from "./staff-detail";

export const dynamic = "force-dynamic";

export default async function PersonalDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const result = await getStaffProfile(id, session.userId);

  if (!result.success) {
    if (result.error === "FORBIDDEN") redirect("/dashboard");
    notFound();
  }

  return (
    <div className="space-y-6">
      <StaffDetail staff={result.data.staff} />
    </div>
  );
}
