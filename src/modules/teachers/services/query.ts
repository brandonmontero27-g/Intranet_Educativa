import { type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";

interface TeacherListItem {
  id: string;
  personName: string;
  specialty: string | null;
  status: string;
}

interface StaffListItem {
  id: string;
  personName: string;
  position: string;
  status: string;
}

interface TeacherDetail {
  id: string;
  person: {
    id: string;
    firstNames: string;
    lastNames: string;
    documentType: string;
    documentNumber: string;
  };
  email: string | null;
  phone: string | null;
  specialty: string | null;
  status: string;
  version: number;
  assignments: Array<{
    id: string;
    sectionName: string;
    gradeName: string;
    levelName: string;
    periodName: string;
    startDate: Date;
    endDate: Date | null;
    endReason: string | null;
    status: string;
  }>;
}

interface StaffDetail {
  id: string;
  person: {
    id: string;
    firstNames: string;
    lastNames: string;
    documentType: string;
    documentNumber: string;
  };
  email: string | null;
  phone: string | null;
  position: string;
  status: string;
  version: number;
}

export async function searchTeachers(
  query: string,
  status: string | undefined,
  userId: string
): Promise<ActionResult<{ results: TeacherListItem[] }>> {
  const authResult = await canPerform(userId, "teachers:list");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const where: Record<string, unknown> = {};

  if (query) {
    where.OR = [
      { person: { firstNames: { contains: query, mode: "insensitive" } } },
      { person: { lastNames: { contains: query, mode: "insensitive" } } },
      { person: { documentNumber: { contains: query } } },
      { specialty: { contains: query, mode: "insensitive" } },
    ];
  }

  if (status) {
    where.status = status;
  }

  const teachers = await prisma.teacherProfile.findMany({
    where: where as Prisma.TeacherProfileWhereInput,
    include: {
      person: { select: { firstNames: true, lastNames: true } },
    },
    take: 50,
    orderBy: { person: { lastNames: "asc" } },
  });

  return ok({
    results: teachers.map((t) => ({
      id: t.id,
      personName: `${t.person.lastNames}, ${t.person.firstNames}`,
      specialty: t.specialty,
      status: t.status,
    })),
  });
}

export async function getTeacherProfile(
  teacherId: string,
  userId: string
): Promise<ActionResult<{ teacher: TeacherDetail }>> {
  const authResult = await canPerform(userId, "teachers:list");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const teacher = await prisma.teacherProfile.findUnique({
    where: { id: teacherId },
    include: {
      person: {
        select: {
          id: true,
          firstNames: true,
          lastNames: true,
          documentType: true,
          documentNumber: true,
        },
      },
      sectionAssignments: {
        include: {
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
          academicPeriod: { select: { name: true } },
        },
        orderBy: { startDate: "desc" },
      },
    },
  });

  if (!teacher) return fail(ErrorCodes.NOT_FOUND);

  const detail: TeacherDetail = {
    id: teacher.id,
    person: teacher.person,
    email: teacher.email,
    phone: teacher.phone,
    specialty: teacher.specialty,
    status: teacher.status,
    version: teacher.version,
    assignments: teacher.sectionAssignments.map((a) => ({
      id: a.id,
      sectionName: a.section.name,
      gradeName: a.section.grade.name,
      levelName: a.section.grade.educationLevel.name,
      periodName: a.academicPeriod.name,
      startDate: a.startDate,
      endDate: a.endDate,
      endReason: a.endReason,
      status: a.status,
    })),
  };

  return ok({ teacher: detail });
}

export async function searchStaff(
  query: string,
  status: string | undefined,
  userId: string
): Promise<ActionResult<{ results: StaffListItem[] }>> {
  const authResult = await canPerform(userId, "staff:list");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const where: Record<string, unknown> = {};

  if (query) {
    where.OR = [
      { person: { firstNames: { contains: query, mode: "insensitive" } } },
      { person: { lastNames: { contains: query, mode: "insensitive" } } },
      { person: { documentNumber: { contains: query } } },
      { position: { contains: query, mode: "insensitive" } },
    ];
  }

  if (status) {
    where.status = status;
  }

  const staff = await prisma.staffProfile.findMany({
    where: where as Prisma.StaffProfileWhereInput,
    include: {
      person: { select: { firstNames: true, lastNames: true } },
    },
    take: 50,
    orderBy: { person: { lastNames: "asc" } },
  });

  return ok({
    results: staff.map((s) => ({
      id: s.id,
      personName: `${s.person.lastNames}, ${s.person.firstNames}`,
      position: s.position,
      status: s.status,
    })),
  });
}

export async function getStaffProfile(
  staffId: string,
  userId: string
): Promise<ActionResult<{ staff: StaffDetail }>> {
  const authResult = await canPerform(userId, "staff:list");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const staffMember = await prisma.staffProfile.findUnique({
    where: { id: staffId },
    include: {
      person: {
        select: {
          id: true,
          firstNames: true,
          lastNames: true,
          documentType: true,
          documentNumber: true,
        },
      },
    },
  });

  if (!staffMember) return fail(ErrorCodes.NOT_FOUND);

  const detail: StaffDetail = {
    id: staffMember.id,
    person: staffMember.person,
    email: staffMember.email,
    phone: staffMember.phone,
    position: staffMember.position,
    status: staffMember.status,
    version: staffMember.version,
  };

  return ok({ staff: detail });
}
