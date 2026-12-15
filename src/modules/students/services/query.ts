import { type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";

interface StudentListItem {
  id: string;
  studentCode: string;
  personName: string;
  status: string;
}

interface StudentDetail {
  id: string;
  studentCode: string;
  person: {
    id: string;
    firstNames: string;
    lastNames: string;
    documentType: string;
    documentNumber: string;
    birthDate: Date;
  };
  gender: string | null;
  address: string | null;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  status: string;
  version: number;
  currentSection: {
    id: string;
    sectionName: string;
    gradeName: string;
    levelName: string;
    periodName: string;
  } | null;
  history: Array<{
    id: string;
    sectionName: string;
    gradeName: string;
    startDate: Date;
    endDate: Date | null;
    endReason: string | null;
  }>;
  transitions: Array<{
    fromStatus: string;
    toStatus: string;
    reason: string;
    changedAt: Date;
  }>;
}

export async function listStudentsBySection(
  sectionId: string,
  periodId: string | undefined,
  userId: string
): Promise<ActionResult<{ students: StudentListItem[] }>> {
  const authResult = await canPerform(userId, "students:list", { sectionId });
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const activePeriod = periodId
    ? await prisma.academicPeriod.findUnique({
        where: { id: periodId },
        select: { id: true },
      })
    : await prisma.academicPeriod.findFirst({
        where: { status: "active" },
        select: { id: true },
      });

  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  const associations = await prisma.studentSectionAssociation.findMany({
    where: {
      sectionId,
      academicPeriodId: activePeriod.id,
      ...(periodId ? {} : { endDate: null }),
    },
    include: {
      student: {
        select: {
          id: true,
          studentCode: true,
          status: true,
          person: {
            select: { firstNames: true, lastNames: true },
          },
        },
      },
    },
    orderBy: { student: { person: { lastNames: "asc" } } },
  });

  const students: StudentListItem[] = associations.map((a) => ({
    id: a.student.id,
    studentCode: a.student.studentCode,
    personName: `${a.student.person.lastNames}, ${a.student.person.firstNames}`,
    status: a.student.status,
  }));

  return ok({ students });
}

export async function getStudentProfile(
  studentId: string,
  userId: string
): Promise<ActionResult<{ student: StudentDetail }>> {
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: {
      person: {
        select: {
          id: true,
          firstNames: true,
          lastNames: true,
          documentType: true,
          documentNumber: true,
          birthDate: true,
        },
      },
      sectionAssociations: {
        include: {
          section: {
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
          },
          academicPeriod: { select: { name: true } },
        },
        orderBy: { startDate: "desc" },
      },
      stateTransitions: {
        orderBy: { changedAt: "desc" },
        select: {
          fromStatus: true,
          toStatus: true,
          reason: true,
          changedAt: true,
        },
      },
    },
  });

  if (!student) return fail(ErrorCodes.NOT_FOUND);

  const currentAssoc = student.sectionAssociations.find((a) => !a.endDate);

  const authContext: { sectionId?: string; studentId?: string } = {};
  if (currentAssoc) {
    authContext.sectionId = currentAssoc.sectionId;
  }
  authContext.studentId = studentId;

  const authResult = await canPerform(
    userId,
    "students:read-profile",
    authContext
  );
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const isAdmin =
    authResult.grantingRole === "superadmin" ||
    authResult.grantingRole === "director" ||
    authResult.grantingRole === "admin_institucional";

  const detail: StudentDetail = {
    id: student.id,
    studentCode: student.studentCode,
    person: student.person,
    gender: isAdmin ? student.gender : null,
    address: isAdmin ? student.address : null,
    emergencyContactName: isAdmin ? student.emergencyContactName : "",
    emergencyContactRelation: isAdmin ? student.emergencyContactRelation : "",
    emergencyContactPhone: isAdmin ? student.emergencyContactPhone : "",
    status: student.status,
    version: student.version,
    currentSection: currentAssoc
      ? {
          id: currentAssoc.sectionId,
          sectionName: currentAssoc.section.name,
          gradeName: currentAssoc.section.grade.name,
          levelName: currentAssoc.section.grade.educationLevel.name,
          periodName: currentAssoc.academicPeriod.name,
        }
      : null,
    history: student.sectionAssociations.map((a) => ({
      id: a.id,
      sectionName: a.section.name,
      gradeName: a.section.grade.name,
      startDate: a.startDate,
      endDate: a.endDate,
      endReason: a.endReason,
    })),
    transitions: student.stateTransitions,
  };

  return ok({ student: detail });
}

export async function searchStudents(
  query: string,
  status: string | undefined,
  userId: string
): Promise<ActionResult<{ results: StudentListItem[] }>> {
  const authResult = await canPerform(userId, "students:list");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  if (authResult.grantingRole === "padre") {
    return fail(ErrorCodes.FORBIDDEN);
  }

  const where: Record<string, unknown> = {};

  if (query) {
    where.OR = [
      { studentCode: { contains: query, mode: "insensitive" } },
      { person: { firstNames: { contains: query, mode: "insensitive" } } },
      { person: { lastNames: { contains: query, mode: "insensitive" } } },
      { person: { documentNumber: { contains: query } } },
    ];
  }

  if (status) {
    where.status = status;
  }

  if (
    authResult.grantingRole === "docente" ||
    authResult.grantingRole === "tutor"
  ) {
    const teacherSections = await prisma.teacherSectionAssignment.findMany({
      where: {
        teacher: {
          person: {
            userAccount: { id: userId },
          },
        },
        status: "active",
      },
      select: { sectionId: true },
    });

    const tutoringSections = await prisma.tutoringAssignment.findMany({
      where: { userId, status: "active" },
      select: { sectionId: true },
    });

    const sectionIds = [
      ...new Set([
        ...teacherSections.map((t) => t.sectionId),
        ...tutoringSections.map((t) => t.sectionId),
      ]),
    ];

    where.sectionAssociations = {
      some: {
        sectionId: { in: sectionIds },
        endDate: null,
      },
    };
  }

  const students = await prisma.studentProfile.findMany({
    where: where as Prisma.StudentProfileWhereInput,
    include: {
      person: { select: { firstNames: true, lastNames: true } },
    },
    take: 50,
    orderBy: { person: { lastNames: "asc" } },
  });

  return ok({
    results: students.map((s) => ({
      id: s.id,
      studentCode: s.studentCode,
      personName: `${s.person.lastNames}, ${s.person.firstNames}`,
      status: s.status,
    })),
  });
}
