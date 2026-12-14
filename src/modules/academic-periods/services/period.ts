import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  CreateAcademicPeriodInput,
  ActivateAcademicPeriodInput,
  CloseAcademicPeriodInput,
  CloseResult,
} from "../types";

export async function createAcademicPeriod(
  input: CreateAcademicPeriodInput,
  _userId: string
): Promise<ActionResult<{ periodId: string }>> {
  const institution = await prisma.institution.findUnique({
    where: { id: input.institutionId },
  });
  if (!institution) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  const period = await prisma.academicPeriod.create({
    data: {
      institutionId: input.institutionId,
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
    },
  });

  return ok({ periodId: period.id });
}

export async function activateAcademicPeriod(
  input: ActivateAcademicPeriodInput,
  userId: string
): Promise<ActionResult<void>> {
  const period = await prisma.academicPeriod.findUnique({
    where: { id: input.periodId },
  });

  if (!period) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (period.status !== "planned") {
    return fail(ErrorCodes.INVALID_STATUS_TRANSITION);
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.academicPeriod.update({
        where: { id: input.periodId, version: period.version },
        data: {
          status: "active",
          version: { increment: 1 },
        },
      });

      await logAudit({
        userId,
        operation: "period.activate",
        entityType: "AcademicPeriod",
        entityId: period.id,
        beforeValue: { status: period.status },
        afterValue: { status: "active" },
        reason: "Activación del periodo académico",
        tx,
      });
    });

    return ok(undefined);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.ANOTHER_PERIOD_ACTIVE);
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return fail(ErrorCodes.VERSION_CONFLICT);
    }
    throw error;
  }
}

export async function closeAcademicPeriod(
  input: CloseAcademicPeriodInput,
  userId: string
): Promise<ActionResult<CloseResult>> {
  const period = await prisma.academicPeriod.findUnique({
    where: { id: input.periodId },
  });

  if (!period) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (period.status !== "active") {
    return fail(ErrorCodes.PERIOD_NOT_ACTIVE);
  }

  const now = new Date();
  const endReason = "Cierre de periodo académico";

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM academic_periods WHERE id = ${period.id}::uuid FOR UPDATE
      `;

      const freshPeriod = await tx.academicPeriod.findUnique({
        where: { id: period.id },
        select: { status: true, version: true },
      });
      if (!freshPeriod || freshPeriod.status !== "active") {
        throw new Prisma.PrismaClientKnownRequestError("Version conflict", {
          code: "P2025",
          clientVersion: "0",
        });
      }

      const studentResult = await tx.studentSectionAssociation.updateMany({
        where: { academicPeriodId: period.id, endDate: null },
        data: { endDate: now, endReason },
      });

      const teacherResult = await tx.teacherSectionAssignment.updateMany({
        where: { academicPeriodId: period.id, status: "active" },
        data: {
          endDate: now,
          status: "finalized",
          endReason,
        },
      });

      const tutoringResult = await tx.tutoringAssignment.updateMany({
        where: { academicPeriodId: period.id, status: "active" },
        data: {
          endDate: now,
          status: "finalized",
          endReason,
        },
      });

      await tx.academicPeriod.update({
        where: { id: period.id, version: freshPeriod.version },
        data: {
          status: "closed",
          closedAt: now,
          version: { increment: 1 },
        },
      });

      await logAudit({
        userId,
        operation: "period.close",
        entityType: "AcademicPeriod",
        entityId: period.id,
        beforeValue: { status: period.status },
        afterValue: {
          status: "closed",
          closedAt: now.toISOString(),
          finalized: {
            studentAssociations: studentResult.count,
            teacherAssignments: teacherResult.count,
            tutoringAssignments: tutoringResult.count,
          },
        },
        reason: "Cierre del periodo académico con auto-finalización",
        tx,
      });

      return {
        studentAssociations: studentResult.count,
        teacherAssignments: teacherResult.count,
        tutoringAssignments: tutoringResult.count,
      };
    });

    return ok(result);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return fail(ErrorCodes.VERSION_CONFLICT);
    }
    throw error;
  }
}

export async function listAcademicPeriods(institutionId: string) {
  return prisma.academicPeriod.findMany({
    where: { institutionId },
    include: {
      subPeriods: { orderBy: { displayOrder: "asc" } },
    },
    orderBy: { startDate: "desc" },
  });
}

export async function getAcademicPeriod(periodId: string) {
  return prisma.academicPeriod.findUnique({
    where: { id: periodId },
    include: {
      subPeriods: { orderBy: { displayOrder: "asc" } },
      institution: { select: { id: true, name: true } },
    },
  });
}
