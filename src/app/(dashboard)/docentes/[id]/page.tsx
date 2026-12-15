import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { getTeacherProfile } from "@/modules/teachers/services/query";
import { TeacherDetail } from "./teacher-detail";

export const dynamic = "force-dynamic";

export default async function DocenteDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const result = await getTeacherProfile(id, session.userId);

  if (!result.success) {
    if (result.error === "FORBIDDEN") redirect("/dashboard");
    notFound();
  }

  return (
    <div className="space-y-6">
      <TeacherDetail teacher={result.data.teacher} />
    </div>
  );
}
