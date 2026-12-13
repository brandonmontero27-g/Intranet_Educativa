import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { z } from "zod";
import type { setEducationLevelsSchema } from "@/modules/institution/validators";

type SetEducationLevelsInput = z.infer<typeof setEducationLevelsSchema>;

export async function setEducationLevels(
  input: SetEducationLevelsInput,
  userId: string
): Promise<ActionResult<void>> {
  const institution = await prisma.institution.findUnique({
    where: { id: input.institutionId },
  });

  if (!institution) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  const names = input.levels.map((l) => l.name);
  if (new Set(names).size !== names.length) {
    return fail(ErrorCodes.CONFLICT);
  }

  await prisma.$transaction(async (tx) => {
    for (const level of input.levels) {
      await tx.educationLevel.upsert({
        where: {
          institutionId_name: {
            institutionId: input.institutionId,
            name: level.name,
          },
        },
        update: {
          isEnabled: level.isEnabled,
          displayOrder: level.displayOrder,
        },
        create: {
          institutionId: input.institutionId,
          name: level.name,
          isEnabled: level.isEnabled,
          displayOrder: level.displayOrder,
        },
      });
    }

    await logAudit({
      userId,
      operation: "institution.set_education_levels",
      entityType: "EducationLevel",
      entityId: input.institutionId,
      afterValue: {
        levels: input.levels.map((l) => ({
          name: l.name,
          isEnabled: l.isEnabled,
          displayOrder: l.displayOrder,
        })),
      },
      reason: "Configuración de niveles educativos",
      tx,
    });
  });

  return ok(undefined);
}
