import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { getInstitution } from "@/modules/institution/services/institution";
import { listAcademicPeriods } from "@/modules/academic-periods/services/period";
import { PeriodList } from "./period-list";
import { CreatePeriodForm } from "./create-period-form";

export const dynamic = "force-dynamic";

export default async function PeriodosPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const auth = await canPerform(session.userId, "periods:view");
  if (!auth.allowed) redirect("/dashboard");

  const institution = await getInstitution();
  if (!institution) redirect("/institucion");

  const periods = await listAcademicPeriods(institution.id);

  const canManage = await canPerform(session.userId, "periods:manage");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            Periodos académicos
          </h1>
          <p className="text-sm text-muted-foreground">
            Gestión de periodos y subperiodos académicos de la institución.
          </p>
        </div>
      </div>

      {canManage.allowed && <CreatePeriodForm institutionId={institution.id} />}

      {periods.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No hay periodos académicos registrados.
          </p>
        </div>
      ) : (
        <PeriodList periods={periods} canManage={canManage.allowed} />
      )}
    </div>
  );
}
