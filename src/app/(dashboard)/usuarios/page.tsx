import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { prisma } from "@/lib/db/client";
import { UserList } from "./user-list";

export const dynamic = "force-dynamic";

export default async function UsuariosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const auth = await canPerform(session.userId, "persons:create");
  if (!auth.allowed) redirect("/dashboard");

  const params = await searchParams;
  const statusFilter = params.status;
  const query = params.q;

  const persons = await prisma.person.findMany({
    where: {
      institutionId: { not: null },
      ...(query
        ? {
            OR: [
              { firstNames: { contains: query, mode: "insensitive" } },
              { lastNames: { contains: query, mode: "insensitive" } },
              { documentNumber: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      userAccount: {
        select: {
          id: true,
          email: true,
          status: true,
          createdAt: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const filtered = statusFilter
    ? persons.filter((p) => {
        if (statusFilter === "sin_cuenta") return !p.userAccount;
        return p.userAccount?.status === statusFilter;
      })
    : persons;

  const institution = await prisma.institution.findFirst({
    select: { id: true },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            Gestión de usuarios
          </h1>
          <p className="text-sm text-muted-foreground">
            Administra personas y cuentas de acceso al sistema.
          </p>
        </div>
      </div>
      <UserList
        persons={filtered.map((p) => ({
          id: p.id,
          firstNames: p.firstNames,
          lastNames: p.lastNames,
          documentType: p.documentType,
          documentNumber: p.documentNumber,
          birthDate: p.birthDate.toISOString(),
          account: p.userAccount
            ? {
                id: p.userAccount.id,
                email: p.userAccount.email,
                status: p.userAccount.status,
              }
            : null,
        }))}
        institutionId={institution?.id ?? null}
        currentQuery={query ?? ""}
        currentStatus={statusFilter ?? ""}
      />
    </div>
  );
}
