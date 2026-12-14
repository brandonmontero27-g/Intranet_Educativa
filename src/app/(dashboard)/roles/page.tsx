import { redirect } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { prisma } from "@/lib/db/client";
import { RoleManagement } from "./role-management";

export const dynamic = "force-dynamic";

export default async function RolesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const auth = await canPerform(session.userId, "roles:assign");
  if (!auth.allowed) redirect("/dashboard");

  const users = await prisma.userAccount.findMany({
    where: { status: { in: ["active", "pending_activation"] } },
    select: {
      id: true,
      email: true,
      status: true,
      person: {
        select: {
          firstNames: true,
          lastNames: true,
        },
      },
      userRoles: {
        where: { revokedAt: null },
        select: {
          id: true,
          roleId: true,
          assignedAt: true,
          role: {
            select: {
              name: true,
              displayName: true,
            },
          },
          assignedByUser: {
            select: {
              person: {
                select: { firstNames: true, lastNames: true },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const roles = await prisma.role.findMany({
    where: { isSystem: true },
    select: { id: true, name: true, displayName: true },
    orderBy: { name: "asc" },
  });

  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true, name: true },
  });

  const tutoringAssignments = activePeriod
    ? await prisma.tutoringAssignment.findMany({
        where: {
          academicPeriodId: activePeriod.id,
          status: "active",
        },
        select: {
          id: true,
          userId: true,
          sectionId: true,
          startDate: true,
          user: {
            select: {
              person: {
                select: { firstNames: true, lastNames: true },
              },
            },
          },
          section: {
            select: {
              name: true,
              grade: {
                select: {
                  name: true,
                  educationLevel: { select: { name: true } },
                },
              },
            },
          },
        },
      })
    : [];

  const sections = activePeriod
    ? await prisma.section.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          grade: {
            select: {
              name: true,
              educationLevel: { select: { name: true } },
            },
          },
        },
        orderBy: { name: "asc" },
      })
    : [];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">
          Gestión de roles y permisos
        </h1>
        <p className="text-sm text-muted-foreground">
          Asigna y revoca roles de usuarios. Gestiona asignaciones de tutoría.
        </p>
      </div>
      <RoleManagement
        users={users.map((u) => ({
          id: u.id,
          email: u.email,
          status: u.status,
          fullName: `${u.person.firstNames} ${u.person.lastNames}`,
          roles: u.userRoles.map((ur) => ({
            id: ur.id,
            roleId: ur.roleId,
            roleName: ur.role.name,
            roleDisplayName: ur.role.displayName,
            assignedAt: ur.assignedAt.toISOString(),
            assignedByName: `${ur.assignedByUser.person.firstNames} ${ur.assignedByUser.person.lastNames}`,
          })),
        }))}
        availableRoles={roles.map((r) => ({
          id: r.id,
          name: r.name,
          displayName: r.displayName,
        }))}
        activePeriod={
          activePeriod ? { id: activePeriod.id, name: activePeriod.name } : null
        }
        tutoringAssignments={tutoringAssignments.map((ta) => ({
          id: ta.id,
          userId: ta.userId,
          userName: `${ta.user.person.firstNames} ${ta.user.person.lastNames}`,
          sectionId: ta.sectionId,
          sectionName: `${ta.section.grade.educationLevel.name} - ${ta.section.grade.name} "${ta.section.name}"`,
          startDate: ta.startDate.toISOString(),
        }))}
        sections={sections.map((s) => ({
          id: s.id,
          label: `${s.grade.educationLevel.name} - ${s.grade.name} "${s.name}"`,
        }))}
      />
    </div>
  );
}
