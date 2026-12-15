import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { getStudentInfoForParent } from "@/modules/parents/services/portal";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  inactive: "Inactivo",
  withdrawn: "Retirado",
  transferred: "Trasladado",
  graduated: "Egresado",
};

export default async function StudentInfoForParentPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { studentId } = await params;
  const result = await getStudentInfoForParent(studentId, session.userId);

  if (!result.success) {
    redirect("/padres/portal");
  }

  const s = result.data.student;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">
        Información del estudiante
      </h1>
      <div className="rounded-md border p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Nombres:</span>{" "}
            {s.firstNames}
          </div>
          <div>
            <span className="text-muted-foreground">Apellidos:</span>{" "}
            {s.lastNames}
          </div>
          <div>
            <span className="text-muted-foreground">Código:</span>{" "}
            {s.studentCode}
          </div>
          <div>
            <span className="text-muted-foreground">Estado:</span>{" "}
            {STATUS_LABELS[s.status] ?? s.status}
          </div>
          <div>
            <span className="text-muted-foreground">Nivel educativo:</span>{" "}
            {s.educationLevel}
          </div>
          <div>
            <span className="text-muted-foreground">Grado:</span> {s.grade}
          </div>
          <div>
            <span className="text-muted-foreground">Sección:</span> {s.section}
          </div>
        </div>
      </div>
    </div>
  );
}
