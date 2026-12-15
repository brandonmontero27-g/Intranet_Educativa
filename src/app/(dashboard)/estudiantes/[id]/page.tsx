import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { getStudentProfile } from "@/modules/students/services/query";
import { StudentDetail } from "./student-detail";

export const dynamic = "force-dynamic";

export default async function EstudianteDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const result = await getStudentProfile(id, session.userId);

  if (!result.success) {
    if (result.error === "FORBIDDEN") redirect("/dashboard");
    notFound();
  }

  return (
    <div className="space-y-6">
      <StudentDetail student={result.data.student} />
    </div>
  );
}
