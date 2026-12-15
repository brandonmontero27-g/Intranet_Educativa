import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  AssociateStudentInput,
  ReassignStudentSectionInput,
} from "../types";

export async function associateStudentToSection(
  input: AssociateStudentInput,
  actorUserId: string
): Promise<ActionResult<{ associationId: string }>> {
  const [student, section] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { id: input.studentId },
      select: { id: true, status: true },
    }),
    prisma.section.findUnique({
      where: { id: input.sectionId },
      select: { id: true, isActive: true },
    }),
  ]);

  if (!student) return fail(ErrorCodes.NOT_FOUND);
  if (!section) return fail(ErrorCodes.NOT_FOUND);
  if (student.status !== "active") return fail(ErrorCodes.STUDENT_NOT_ACTIVE);
  if (!section.isActive) return fail(ErrorCodes.NOT_FOUND);

  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  type TxResult =
    { ok: true; associationId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        await tx.$queryRaw`
          SELECT id FROM academic_periods WHERE id = ${activePeriod.id}::uuid FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT id FROM student_profiles WHERE id = ${input.studentId}::uuid FOR UPDATE
        `;

        const periodCheck = await tx.academicPeriod.findUnique({
          where: { id: activePeriod.id },
          select: { status: true },
        });
        if (!periodCheck || periodCheck.status !== "active") {
          return { ok: false, error: ErrorCodes.NO_ACTIVE_PERIOD };
        }

        const freshStudent = await tx.studentProfile.findUnique({
          where: { id: input.studentId },
          select: { status: true },
        });
        if (!freshStudent || freshStudent.status !== "active") {
          return { ok: false, error: ErrorCodes.STUDENT_NOT_ACTIVE };
        }

        const existing = await tx.studentSectionAssociation.findFirst({
          where: {
            studentId: input.studentId,
            academicPeriodId: activePeriod.id,
            endDate: null,
          },
        });
        if (existing) {
          return { ok: false, error: ErrorCodes.ALREADY_ASSOCIATED };
        }

        const association = await tx.studentSectionAssociation.create({
          data: {
            studentId: input.studentId,
            sectionId: input.sectionId,
            academicPeriodId: activePeriod.id,
            startDate: new Date(),
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "student.associate_section",
          entityType: "StudentSectionAssociation",
          entityId: association.id,
          afterValue: {
            studentId: input.studentId,
            sectionId: input.sectionId,
            periodId: activePeriod.id,
          },
          tx,
        });

        return { ok: true, associationId: association.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.ALREADY_ASSOCIATED);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ associationId: txResult.associationId });
}

export async function reassignStudentSection(
  input: ReassignStudentSectionInput,
  actorUserId: string
): Promise<ActionResult<{ associationId: string }>> {
  const newSection = await prisma.section.findUnique({
    where: { id: input.newSectionId },
    select: { id: true, isActive: true },
  });
  if (!newSection || !newSection.isActive) return fail(ErrorCodes.NOT_FOUND);

  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  type TxResult =
    { ok: true; associationId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        await tx.$queryRaw`
          SELECT id FROM academic_periods WHERE id = ${activePeriod.id}::uuid FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT id FROM student_profiles WHERE id = ${input.studentId}::uuid FOR UPDATE
        `;

        const periodCheck = await tx.academicPeriod.findUnique({
          where: { id: activePeriod.id },
          select: { status: true },
        });
        if (!periodCheck || periodCheck.status !== "active") {
          return { ok: false, error: ErrorCodes.NO_ACTIVE_PERIOD };
        }

        const freshStudent = await tx.studentProfile.findUnique({
          where: { id: input.studentId },
          select: { status: true },
        });
        if (!freshStudent || freshStudent.status !== "active") {
          return { ok: false, error: ErrorCodes.STUDENT_NOT_ACTIVE };
        }

        const current = await tx.studentSectionAssociation.findFirst({
          where: {
            studentId: input.studentId,
            academicPeriodId: activePeriod.id,
            endDate: null,
          },
          include: { section: { select: { name: true } } },
        });
        if (!current) {
          return { ok: false, error: ErrorCodes.NO_ACTIVE_ASSOCIATION };
        }

        const now = new Date();

        await tx.studentSectionAssociation.update({
          where: { id: current.id },
          data: {
            endDate: now,
            endReason: input.reason,
          },
        });

        const newAssociation = await tx.studentSectionAssociation.create({
          data: {
            studentId: input.studentId,
            sectionId: input.newSectionId,
            academicPeriodId: activePeriod.id,
            startDate: now,
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "student.reassign_section",
          entityType: "StudentSectionAssociation",
          entityId: newAssociation.id,
          beforeValue: {
            sectionId: current.sectionId,
            sectionName: current.section.name,
          },
          afterValue: {
            sectionId: input.newSectionId,
          },
          reason: input.reason,
          tx,
        });

        return { ok: true, associationId: newAssociation.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.ALREADY_ASSOCIATED);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ associationId: txResult.associationId });
}
