import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { getLinkedStudents } from "@/modules/parents/services/portal";
import { LinkedStudentsList } from "./linked-students-list";

export const dynamic = "force-dynamic";

export default async function ParentPortalPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const result = await getLinkedStudents(session.userId);

  if (!result.success) {
    if (result.error === "FORBIDDEN") redirect("/dashboard");
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Portal de padres</h1>
        <p className="text-muted-foreground">
          No tiene un perfil de padre/apoderado registrado o no tiene
          estudiantes vinculados.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Mis estudiantes</h1>
        <p className="text-sm text-muted-foreground">
          Información de sus estudiantes vinculados.
        </p>
      </div>
      <LinkedStudentsList students={result.data.students} />
    </div>
  );
}
