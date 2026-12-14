import { prisma } from "@/lib/db/client";
import type { CanPerformResult } from "../types";

const PROFILE_LINKED_ROLES = new Set([
  "docente",
  "tutor",
  "personal_administrativo",
  "padre",
  "estudiante",
]);

const ROLE_DETAIL_PRIORITY: Record<string, number> = {
  estudiante: 6,
  padre: 5,
  docente: 4,
  tutor: 3,
  personal_administrativo: 2,
  admin_institucional: 1,
  director: 0,
  superadmin: 0,
};

/**
 * Context for resource-level authorization (US5-US9 MUST provide it).
 *
 * Required attributes per role when context is provided:
 * - docente / tutor → sectionId (+ optional periodId)
 * - padre / estudiante → studentId
 * - superadmin / director / admin_institucional → none (global access)
 *
 * Missing required attributes → deny-by-default (F01).
 * Omitting context entirely → navigation-level check (no contextual denial).
 */
interface CanPerformContext {
  sectionId?: string;
  studentId?: string;
  periodId?: string;
}

export async function canPerform(
  userId: string,
  action: string,
  context?: CanPerformContext
): Promise<CanPerformResult> {
  const user = await prisma.userAccount.findUnique({
    where: { id: userId },
    select: {
      id: true,
      personId: true,
      userRoles: {
        where: { revokedAt: null },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
        },
      },
    },
  });

  if (!user || user.userRoles.length === 0) {
    return { allowed: false, reason: "No active roles" };
  }

  const profileStatuses = await getProfileStatuses(user.personId);

  const matchingRoles: Array<{ roleName: string; detail: number }> = [];

  for (const userRole of user.userRoles) {
    const roleName = userRole.role.name;
    const hasPermission = userRole.role.rolePermissions.some(
      (rp) => rp.permission.code === action
    );
    if (!hasPermission) continue;

    if (PROFILE_LINKED_ROLES.has(roleName)) {
      const profileActive = isProfileActiveForRole(roleName, profileStatuses);
      if (!profileActive) continue;
    }

    if (context) {
      const contextValid = await checkContextualAccess(
        userId,
        user.personId,
        roleName,
        context
      );
      if (!contextValid) continue;
    }

    matchingRoles.push({
      roleName,
      detail: ROLE_DETAIL_PRIORITY[roleName] ?? 0,
    });
  }

  if (matchingRoles.length === 0) {
    return { allowed: false, reason: "No matching permission" };
  }

  matchingRoles.sort((a, b) => b.detail - a.detail);
  const best = matchingRoles[0]!;
  return { allowed: true, grantingRole: best.roleName };
}

interface ProfileStatuses {
  teacherActive: boolean;
  staffActive: boolean;
  parentActive: boolean;
  studentActive: boolean;
}

async function getProfileStatuses(personId: string): Promise<ProfileStatuses> {
  const [teachers, staff, parents, students] = await Promise.all([
    prisma.teacherProfile.findMany({
      where: { personId },
      select: { status: true },
    }),
    prisma.staffProfile.findMany({
      where: { personId },
      select: { status: true },
    }),
    prisma.parentProfile.findMany({
      where: { personId },
      select: { id: true },
    }),
    prisma.studentProfile.findMany({
      where: { personId },
      select: { status: true },
    }),
  ]);

  return {
    teacherActive: teachers.some(
      (t) => t.status === "active" || t.status === "on_leave"
    ),
    staffActive: staff.some(
      (s) => s.status === "active" || s.status === "on_leave"
    ),
    parentActive: parents.length > 0,
    studentActive: students.some((s) => s.status === "active"),
  };
}

function isProfileActiveForRole(
  roleName: string,
  statuses: ProfileStatuses
): boolean {
  switch (roleName) {
    case "docente":
      return statuses.teacherActive;
    case "tutor":
      return statuses.teacherActive;
    case "personal_administrativo":
      return statuses.staffActive;
    case "padre":
      return statuses.parentActive;
    case "estudiante":
      return statuses.studentActive;
    default:
      return true;
  }
}

async function checkContextualAccess(
  userId: string,
  personId: string,
  roleName: string,
  context: CanPerformContext
): Promise<boolean> {
  if (
    roleName === "superadmin" ||
    roleName === "director" ||
    roleName === "admin_institucional"
  ) {
    return true;
  }

  if (roleName === "docente") {
    if (!context.sectionId) return false;
    const teacher = await prisma.teacherProfile.findFirst({
      where: { personId, status: { in: ["active", "on_leave"] } },
      select: { id: true },
    });
    if (!teacher) return false;

    const assignment = await prisma.teacherSectionAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        sectionId: context.sectionId,
        status: "active",
        ...(context.periodId ? { academicPeriodId: context.periodId } : {}),
      },
    });
    return !!assignment;
  }

  if (roleName === "tutor") {
    if (!context.sectionId) return false;
    const assignment = await prisma.tutoringAssignment.findFirst({
      where: {
        userId,
        sectionId: context.sectionId,
        status: "active",
        ...(context.periodId ? { academicPeriodId: context.periodId } : {}),
      },
    });
    return !!assignment;
  }

  if (roleName === "padre") {
    if (!context.studentId) return false;
    const parent = await prisma.parentProfile.findFirst({
      where: { personId },
      select: { id: true },
    });
    if (!parent) return false;

    const link = await prisma.parentStudentLink.findFirst({
      where: {
        parentId: parent.id,
        studentId: context.studentId,
        status: "authorized",
      },
    });
    return !!link;
  }

  if (roleName === "estudiante") {
    if (!context.studentId) return false;
    const student = await prisma.studentProfile.findFirst({
      where: {
        personId,
        id: context.studentId,
        status: "active",
      },
    });
    return !!student;
  }

  // Roles without defined contextual requirements (e.g. personal_administrativo)
  // pass by default — PEN-005 will define their context rules.
  return true;
}
