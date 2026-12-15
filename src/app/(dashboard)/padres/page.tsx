import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { searchParents } from "@/modules/parents/services/query";
import { prisma } from "@/lib/db/client";
import { ParentList } from "./parent-list";

export const dynamic = "force-dynamic";

export default async function PadresPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const params = await searchParams;
  const query = params.q || "";

  const result = await searchParents(query, session.userId);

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
            Padres y Apoderados
          </h1>
          <p className="text-sm text-muted-foreground">
            Gestión de perfiles y vinculaciones padre-estudiante.
          </p>
        </div>
      </div>
      <ParentList
        parents={result.data.results}
        institutionId={institution?.id ?? null}
        currentQuery={query}
      />
    </div>
  );
}
