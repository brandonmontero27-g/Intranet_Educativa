import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  AssignTeacherToSectionInput,
  ReassignTeacherSectionInput,
  RemoveTeacherFromSectionInput,
} from "../types";

async function getSectionInstitutionId(
  sectionId: string
): Promise<string | null> {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    select: {
      isActive: true,
      grade: {
        select: {
          educationLevel: { select: { institutionId: true } },
        },
      },
    },
  });
  if (!section || !section.isActive) return null;
  return section.grade.educationLevel.institutionId;
}

export async function assignTeacherToSection(
  input: AssignTeacherToSectionInput,
  actorUserId: string
): Promise<ActionResult<{ assignmentId: string }>> {
  const [teacher, sectionInstId] = await Promise.all([
    prisma.teacherProfile.findUnique({
      where: { id: input.teacherId },
      select: { id: true, status: true, institutionId: true },
    }),
    getSectionInstitutionId(input.sectionId),
  ]);

  if (!teacher) return fail(ErrorCodes.TEACHER_NOT_FOUND);
  if (teacher.status !== "active") return fail(ErrorCodes.TEACHER_NOT_ACTIVE);
  if (!sectionInstId) return fail(ErrorCodes.SECTION_NOT_ACTIVE);
  if (teacher.institutionId !== sectionInstId) {
    return fail(ErrorCodes.INSTITUTION_MISMATCH);
  }

  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  type TxResult =
    { ok: true; assignmentId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        await tx.$queryRaw`
          SELECT id FROM academic_periods WHERE id = ${activePeriod.id}::uuid FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT id FROM teacher_profiles WHERE id = ${input.teacherId}::uuid FOR UPDATE
        `;

        const periodCheck = await tx.academicPeriod.findUnique({
          where: { id: activePeriod.id },
          select: { status: true },
        });
        if (!periodCheck || periodCheck.status !== "active") {
          return { ok: false, error: ErrorCodes.NO_ACTIVE_PERIOD };
        }

        const freshTeacher = await tx.teacherProfile.findUnique({
          where: { id: input.teacherId },
          select: { status: true },
        });
        if (!freshTeacher || freshTeacher.status !== "active") {
          return { ok: false, error: ErrorCodes.TEACHER_NOT_ACTIVE };
        }

        const existing = await tx.teacherSectionAssignment.findFirst({
          where: {
            teacherId: input.teacherId,
            sectionId: input.sectionId,
            academicPeriodId: activePeriod.id,
            status: "active",
          },
        });
        if (existing) {
          return { ok: false, error: ErrorCodes.ALREADY_ASSIGNED };
        }

        const assignment = await tx.teacherSectionAssignment.create({
          data: {
            teacherId: input.teacherId,
            sectionId: input.sectionId,
            academicPeriodId: activePeriod.id,
            startDate: new Date(),
            status: "active",
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "teacher.section_assign",
          entityType: "TeacherSectionAssignment",
          entityId: assignment.id,
          afterValue: {
            teacherId: input.teacherId,
            sectionId: input.sectionId,
            periodId: activePeriod.id,
          },
          tx,
        });

        return { ok: true, assignmentId: assignment.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.ALREADY_ASSIGNED);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ assignmentId: txResult.assignmentId });
}

export async function reassignTeacherSection(
  input: ReassignTeacherSectionInput,
  actorUserId: string
): Promise<ActionResult<{ assignmentId: string }>> {
  const newSectionInstId = await getSectionInstitutionId(input.newSectionId);
  if (!newSectionInstId) return fail(ErrorCodes.SECTION_NOT_ACTIVE);

  const teacher = await prisma.teacherProfile.findUnique({
    where: { id: input.teacherId },
    select: { id: true, status: true, institutionId: true },
  });
  if (!teacher) return fail(ErrorCodes.TEACHER_NOT_FOUND);
  if (teacher.institutionId !== newSectionInstId) {
    return fail(ErrorCodes.INSTITUTION_MISMATCH);
  }

  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  type TxResult =
    { ok: true; assignmentId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        await tx.$queryRaw`
          SELECT id FROM academic_periods WHERE id = ${activePeriod.id}::uuid FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT id FROM teacher_profiles WHERE id = ${input.teacherId}::uuid FOR UPDATE
        `;

        const current = await tx.teacherSectionAssignment.findFirst({
          where: {
            teacherId: input.teacherId,
            sectionId: input.currentSectionId,
            academicPeriodId: activePeriod.id,
            status: "active",
          },
          include: { section: { select: { name: true } } },
        });
        if (!current) {
          return { ok: false, error: ErrorCodes.NO_ACTIVE_ASSIGNMENT };
        }

        const now = new Date();

        await tx.teacherSectionAssignment.update({
          where: { id: current.id },
          data: {
            endDate: now,
            endReason: input.reason,
            status: "finalized",
          },
        });

        const newAssignment = await tx.teacherSectionAssignment.create({
          data: {
            teacherId: input.teacherId,
            sectionId: input.newSectionId,
            academicPeriodId: activePeriod.id,
            startDate: now,
            status: "active",
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "teacher.section_reassign",
          entityType: "TeacherSectionAssignment",
          entityId: newAssignment.id,
          beforeValue: {
            sectionId: input.currentSectionId,
            sectionName: current.section.name,
          },
          afterValue: {
            sectionId: input.newSectionId,
          },
          reason: input.reason,
          tx,
        });

        return { ok: true, assignmentId: newAssignment.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.ALREADY_ASSIGNED);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ assignmentId: txResult.assignmentId });
}

export async function removeTeacherFromSection(
  input: RemoveTeacherFromSectionInput,
  actorUserId: string
): Promise<ActionResult<void>> {
  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  type TxResult = { ok: true } | { ok: false; error: string };

  const txResult = await prisma.$transaction(
    async (tx): Promise<TxResult> => {
      await tx.$queryRaw`
        SELECT id FROM academic_periods WHERE id = ${activePeriod.id}::uuid FOR UPDATE
      `;
      await tx.$queryRaw`
        SELECT id FROM teacher_profiles WHERE id = ${input.teacherId}::uuid FOR UPDATE
      `;

      const current = await tx.teacherSectionAssignment.findFirst({
        where: {
          teacherId: input.teacherId,
          sectionId: input.sectionId,
          academicPeriodId: activePeriod.id,
          status: "active",
        },
      });
      if (!current) {
        return { ok: false, error: ErrorCodes.NO_ACTIVE_ASSIGNMENT };
      }

      const now = new Date();

      await tx.teacherSectionAssignment.update({
        where: { id: current.id },
        data: {
          endDate: now,
          endReason: input.reason,
          status: "finalized",
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "teacher.section_remove",
        entityType: "TeacherSectionAssignment",
        entityId: current.id,
        beforeValue: {
          teacherId: input.teacherId,
          sectionId: input.sectionId,
          status: "active",
        },
        afterValue: {
          status: "finalized",
        },
        reason: input.reason,
        tx,
      });

      return { ok: true };
    },
    { timeout: 10000 }
  );

  if (!txResult.ok) return fail(txResult.error);
  return ok(undefined);
}
