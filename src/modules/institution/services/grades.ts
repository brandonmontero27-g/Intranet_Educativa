import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { z } from "zod";
import type {
  createGradeSchema,
  deactivateGradeSchema,
} from "@/modules/institution/validators";

type CreateGradeInput = z.infer<typeof createGradeSchema>;
type DeactivateGradeInput = z.infer<typeof deactivateGradeSchema>;

export async function createGrade(
  input: CreateGradeInput,
  userId: string
): Promise<ActionResult<{ gradeId: string }>> {
  const level = await prisma.educationLevel.findUnique({
    where: { id: input.educationLevelId },
  });

  if (!level) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (!level.isEnabled) {
    return fail(ErrorCodes.LEVEL_DISABLED);
  }

  try {
    const grade = await prisma.$transaction(async (tx) => {
      const created = await tx.grade.create({
        data: {
          educationLevelId: input.educationLevelId,
          name: input.name,
          displayOrder: input.displayOrder,
        },
      });

      await logAudit({
        userId,
        operation: "institution.create_grade",
        entityType: "Grade",
        entityId: created.id,
        afterValue: {
          name: created.name,
          educationLevelId: created.educationLevelId,
          displayOrder: created.displayOrder,
        },
        reason: "Creación de grado",
        tx,
      });

      return created;
    });

    return ok({ gradeId: grade.id });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.DUPLICATE_GRADE);
    }
    throw error;
  }
}

export type DeactivateResult = { operation: "deleted" | "deactivated" };

export async function deactivateGrade(
  input: DeactivateGradeInput,
  userId: string
): Promise<ActionResult<DeactivateResult>> {
  const grade = await prisma.grade.findUnique({
    where: { id: input.gradeId },
  });

  if (!grade) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  const result = await prisma.$transaction(async (tx) => {
    const sections = await tx.section.findMany({
      where: { gradeId: input.gradeId },
      include: {
        studentSectionAssociations: { take: 1 },
        teacherSectionAssignments: { take: 1 },
        tutoringAssignments: { take: 1 },
      },
    });

    const hasHistory = sections.some(
      (s) =>
        s.studentSectionAssociations.length > 0 ||
        s.teacherSectionAssignments.length > 0 ||
        s.tutoringAssignments.length > 0
    );

    if (hasHistory) {
      await tx.grade.update({
        where: { id: input.gradeId },
        data: { isActive: false },
      });
    } else {
      await tx.section.deleteMany({
        where: { gradeId: input.gradeId },
      });
      await tx.grade.delete({
        where: { id: input.gradeId },
      });
    }

    await logAudit({
      userId,
      operation: hasHistory
        ? "institution.deactivate_grade"
        : "institution.delete_grade",
      entityType: "Grade",
      entityId: input.gradeId,
      beforeValue: { name: grade.name, isActive: grade.isActive },
      afterValue: hasHistory ? { isActive: false } : undefined,
      reason: hasHistory
        ? "Desactivación de grado con historial"
        : "Eliminación de grado sin historial",
      tx,
    });

    return hasHistory ? "deactivated" : "deleted";
  });

  return ok({ operation: result } as DeactivateResult);
}
