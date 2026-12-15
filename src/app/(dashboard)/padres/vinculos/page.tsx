import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { getPendingLinks } from "@/modules/parents/services/query";
import { PendingLinksList } from "./pending-links-list";

export const dynamic = "force-dynamic";

export default async function VinculosPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const result = await getPendingLinks(session.userId);

  if (!result.success) {
    if (result.error === "FORBIDDEN") redirect("/dashboard");
    redirect("/dashboard");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">
          Vinculaciones pendientes
        </h1>
        <p className="text-sm text-muted-foreground">
          Cola de solicitudes de vinculación padre-estudiante para verificación.
        </p>
      </div>
      <PendingLinksList links={result.data.links} />
    </div>
  );
}
