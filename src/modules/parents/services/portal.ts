import { prisma } from "@/lib/db/client";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";

interface LinkedStudent {
  id: string;
  studentCode: string;
  name: string;
  grade: string;
  section: string;
  educationLevel: string;
  status: string;
}

interface StudentBasicInfo {
  id: string;
  studentCode: string;
  firstNames: string;
  lastNames: string;
  grade: string;
  section: string;
  educationLevel: string;
  status: string;
}

export async function getLinkedStudents(
  userId: string
): Promise<ActionResult<{ students: LinkedStudent[] }>> {
  const authResult = await canPerform(userId, "students:read-profile");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const user = await prisma.userAccount.findUnique({
    where: { id: userId },
    select: { personId: true },
  });
  if (!user) return fail(ErrorCodes.NOT_FOUND);

  const parentProfile = await prisma.parentProfile.findFirst({
    where: { personId: user.personId },
    select: { id: true },
  });
  if (!parentProfile) return fail(ErrorCodes.NOT_FOUND);

  const links = await prisma.parentStudentLink.findMany({
    where: {
      parentId: parentProfile.id,
      status: "authorized",
    },
    include: {
      student: {
        select: {
          id: true,
          studentCode: true,
          status: true,
          person: { select: { firstNames: true, lastNames: true } },
          sectionAssociations: {
            where: { endDate: null },
            take: 1,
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
            },
          },
        },
      },
    },
  });

  return ok({
    students: links.map((l) => {
      const assoc = l.student.sectionAssociations[0];
      return {
        id: l.student.id,
        studentCode: l.student.studentCode,
        name: `${l.student.person.lastNames}, ${l.student.person.firstNames}`,
        grade: assoc?.section.grade.name ?? "—",
        section: assoc?.section.name ?? "—",
        educationLevel: assoc?.section.grade.educationLevel.name ?? "—",
        status: l.student.status,
      };
    }),
  });
}

export async function getStudentInfoForParent(
  studentId: string,
  userId: string
): Promise<ActionResult<{ student: StudentBasicInfo }>> {
  const authResult = await canPerform(userId, "students:read-profile", {
    studentId,
  });
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const user = await prisma.userAccount.findUnique({
    where: { id: userId },
    select: { personId: true },
  });
  if (!user) return fail(ErrorCodes.NOT_FOUND);

  const parentProfile = await prisma.parentProfile.findFirst({
    where: { personId: user.personId },
    select: { id: true },
  });
  if (!parentProfile) return fail(ErrorCodes.ACCESS_DENIED);

  const link = await prisma.parentStudentLink.findFirst({
    where: {
      parentId: parentProfile.id,
      studentId,
      status: "authorized",
    },
    select: { id: true },
  });
  if (!link) return fail(ErrorCodes.ACCESS_DENIED);

  const student = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      studentCode: true,
      status: true,
      person: { select: { firstNames: true, lastNames: true } },
      sectionAssociations: {
        where: { endDate: null },
        take: 1,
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
        },
      },
    },
  });

  if (!student) return fail(ErrorCodes.NOT_FOUND);

  const assoc = student.sectionAssociations[0];
  return ok({
    student: {
      id: student.id,
      studentCode: student.studentCode,
      firstNames: student.person.firstNames,
      lastNames: student.person.lastNames,
      grade: assoc?.section.grade.name ?? "—",
      section: assoc?.section.name ?? "—",
      educationLevel: assoc?.section.grade.educationLevel.name ?? "—",
      status: student.status,
    },
  });
}
