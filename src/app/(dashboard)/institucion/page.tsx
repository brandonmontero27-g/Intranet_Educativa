import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { getInstitution } from "@/modules/institution/services/institution";
import { InstitutionView } from "./institution-view";
import { CreateInstitutionForm } from "./create-institution-form";

export const dynamic = "force-dynamic";

export default async function InstitucionPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const auth = await canPerform(session.userId, "institution:view");
  if (!auth.allowed) redirect("/dashboard");

  const institution = await getInstitution();

  if (!institution) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">
            Registrar institución educativa
          </h1>
          <p className="text-sm text-muted-foreground">
            Aún no se ha registrado una institución. Complete el formulario para
            comenzar.
          </p>
        </div>
        <CreateInstitutionForm />
      </div>
    );
  }

  return <InstitutionView institution={institution} />;
}
