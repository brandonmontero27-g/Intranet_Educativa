import { prisma } from "@/lib/db/client";
import type { EffectivePermissions } from "../types";

interface PermissionContext {
  sectionId?: string;
  studentId?: string;
  periodId?: string;
}

export async function getUserEffectivePermissions(
  userId: string,
  context?: PermissionContext
): Promise<EffectivePermissions> {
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

  if (!user) {
    return {
      permissions: [],
      contextualAccess: { sections: [], students: [] },
    };
  }

  const profileStatuses = await getProfileStatuses(user.personId);

  const permissionSet = new Set<string>();
  const sectionSet = new Set<string>();
  const studentSet = new Set<string>();

  for (const userRole of user.userRoles) {
    const roleName = userRole.role.name;

    if (isProfileLinkedRole(roleName)) {
      if (!isProfileActive(roleName, profileStatuses)) continue;
    }

    for (const rp of userRole.role.rolePermissions) {
      permissionSet.add(rp.permission.code);
    }

    await collectContextualAccess(
      userId,
      user.personId,
      roleName,
      sectionSet,
      studentSet,
      context
    );
  }

  return {
    permissions: Array.from(permissionSet).sort(),
    contextualAccess: {
      sections: Array.from(sectionSet),
      students: Array.from(studentSet),
    },
  };
}

const PROFILE_LINKED = new Set([
  "docente",
  "tutor",
  "personal_administrativo",
  "padre",
  "estudiante",
]);

function isProfileLinkedRole(roleName: string): boolean {
  return PROFILE_LINKED.has(roleName);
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

function isProfileActive(roleName: string, statuses: ProfileStatuses): boolean {
  switch (roleName) {
    case "docente":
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

async function collectContextualAccess(
  userId: string,
  personId: string,
  roleName: string,
  sectionSet: Set<string>,
  studentSet: Set<string>,
  context?: PermissionContext
): Promise<void> {
  if (roleName === "docente") {
    const teacher = await prisma.teacherProfile.findFirst({
      where: { personId, status: { in: ["active", "on_leave"] } },
      select: { id: true },
    });
    if (teacher) {
      const assignments = await prisma.teacherSectionAssignment.findMany({
        where: {
          teacherId: teacher.id,
          status: "active",
          ...(context?.periodId ? { academicPeriodId: context.periodId } : {}),
        },
        select: { sectionId: true },
      });
      for (const a of assignments) sectionSet.add(a.sectionId);
    }
  }

  if (roleName === "tutor") {
    const assignments = await prisma.tutoringAssignment.findMany({
      where: {
        userId,
        status: "active",
        ...(context?.periodId ? { academicPeriodId: context.periodId } : {}),
      },
      select: { sectionId: true },
    });
    for (const a of assignments) sectionSet.add(a.sectionId);
  }

  if (roleName === "padre") {
    const parent = await prisma.parentProfile.findFirst({
      where: { personId },
      select: { id: true },
    });
    if (parent) {
      const links = await prisma.parentStudentLink.findMany({
        where: { parentId: parent.id, status: "authorized" },
        select: { studentId: true },
      });
      for (const l of links) studentSet.add(l.studentId);
    }
  }

  if (roleName === "estudiante") {
    const students = await prisma.studentProfile.findMany({
      where: { personId, status: "active" },
      select: { id: true },
    });
    for (const s of students) studentSet.add(s.id);
  }
}
