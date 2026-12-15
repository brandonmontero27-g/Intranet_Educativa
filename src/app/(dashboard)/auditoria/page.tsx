import { getSession } from "@/lib/actions/session";
import { redirect } from "next/navigation";
import { AuditLogViewer } from "./audit-log-viewer";

export const dynamic = "force-dynamic";

export default async function AuditoriaPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Registro de Auditoría
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Historial de operaciones del sistema
        </p>
      </div>
      <AuditLogViewer />
    </div>
  );
}
