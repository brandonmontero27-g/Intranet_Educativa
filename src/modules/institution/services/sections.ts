import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { z } from "zod";
import type {
  createSectionSchema,
  deactivateSectionSchema,
} from "@/modules/institution/validators";

type CreateSectionInput = z.infer<typeof createSectionSchema>;
type DeactivateSectionInput = z.infer<typeof deactivateSectionSchema>;

export async function createSection(
  input: CreateSectionInput,
  userId: string
): Promise<ActionResult<{ sectionId: string }>> {
  const grade = await prisma.grade.findUnique({
    where: { id: input.gradeId },
    include: {
      educationLevel: true,
    },
  });

  if (!grade) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (!grade.isActive) {
    return fail(ErrorCodes.LEVEL_DISABLED);
  }

  if (!grade.educationLevel.isEnabled) {
    return fail(ErrorCodes.LEVEL_DISABLED);
  }

  try {
    const section = await prisma.$transaction(async (tx) => {
      const created = await tx.section.create({
        data: {
          gradeId: input.gradeId,
          name: input.name,
        },
      });

      await logAudit({
        userId,
        operation: "institution.create_section",
        entityType: "Section",
        entityId: created.id,
        afterValue: {
          name: created.name,
          gradeId: created.gradeId,
        },
        reason: "Creación de sección",
        tx,
      });

      return created;
    });

    return ok({ sectionId: section.id });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.DUPLICATE_SECTION);
    }
    throw error;
  }
}

export type DeactivateSectionResult = { operation: "deleted" | "deactivated" };

export async function deactivateSection(
  input: DeactivateSectionInput,
  userId: string
): Promise<ActionResult<DeactivateSectionResult>> {
  const section = await prisma.section.findUnique({
    where: { id: input.sectionId },
  });

  if (!section) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.section.findUnique({
      where: { id: input.sectionId },
      include: {
        studentSectionAssociations: { take: 1 },
        teacherSectionAssignments: { take: 1 },
        tutoringAssignments: { take: 1 },
      },
    });

    if (!current) {
      throw new Error("Section disappeared during transaction");
    }

    const hasHistory =
      current.studentSectionAssociations.length > 0 ||
      current.teacherSectionAssignments.length > 0 ||
      current.tutoringAssignments.length > 0;

    if (hasHistory) {
      await tx.section.update({
        where: { id: input.sectionId },
        data: { isActive: false },
      });
    } else {
      await tx.section.delete({
        where: { id: input.sectionId },
      });
    }

    await logAudit({
      userId,
      operation: hasHistory
        ? "institution.deactivate_section"
        : "institution.delete_section",
      entityType: "Section",
      entityId: input.sectionId,
      beforeValue: { name: section.name, isActive: section.isActive },
      afterValue: hasHistory ? { isActive: false } : undefined,
      reason: hasHistory
        ? "Desactivación de sección con historial (FR-INS-005)"
        : "Eliminación de sección sin historial",
      tx,
    });

    return hasHistory ? "deactivated" : "deleted";
  });

  return ok({ operation: result } as DeactivateSectionResult);
}
