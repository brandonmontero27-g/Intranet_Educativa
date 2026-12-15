import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { searchStaff } from "@/modules/teachers/services/query";
import { prisma } from "@/lib/db/client";
import { StaffList } from "./staff-list";

export const dynamic = "force-dynamic";

export default async function PersonalPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const params = await searchParams;
  const statusFilter = params.status;
  const query = params.q || "";

  const result = await searchStaff(query, statusFilter, session.userId);

  if (!result.success) {
    if (result.error === "FORBIDDEN") redirect("/dashboard");
    redirect("/dashboard");
  }

  const institution = await prisma.institution.findFirst({
    select: { id: true },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            Personal administrativo
          </h1>
          <p className="text-sm text-muted-foreground">
            Gestión de perfiles del personal administrativo.
          </p>
        </div>
      </div>
      <StaffList
        staff={result.data.results}
        institutionId={institution?.id ?? null}
        currentQuery={query}
        currentStatus={statusFilter ?? ""}
      />
    </div>
  );
}
