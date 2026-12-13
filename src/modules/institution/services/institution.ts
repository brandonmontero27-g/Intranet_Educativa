import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { z } from "zod";
import type {
  createInstitutionSchema,
  updateInstitutionSchema,
} from "@/modules/institution/validators";

type CreateInstitutionInput = z.infer<typeof createInstitutionSchema>;
type UpdateInstitutionInput = z.infer<typeof updateInstitutionSchema>;

export async function createInstitution(
  input: CreateInstitutionInput,
  userId: string
): Promise<ActionResult<{ institutionId: string }>> {
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.institution.count();
        if (existing > 0) {
          throw new InstitutionExistsError();
        }

        const institution = await tx.institution.create({
          data: {
            name: input.name,
            modularCode: input.modularCode ?? null,
            address: input.address,
            phones: input.phones,
            email: input.email,
            logoUrl: input.logoUrl ?? null,
          },
        });

        await logAudit({
          userId,
          operation: "institution.create",
          entityType: "Institution",
          entityId: institution.id,
          afterValue: {
            name: institution.name,
            modularCode: institution.modularCode,
            address: institution.address,
            email: institution.email,
          },
          reason: "Creación de la institución educativa",
          tx,
        });

        return { institutionId: institution.id };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 10000,
      }
    );

    return ok(result);
  } catch (error) {
    if (error instanceof InstitutionExistsError) {
      return fail(ErrorCodes.INSTITUTION_ALREADY_EXISTS);
    }
    throw error;
  }
}

export async function updateInstitution(
  input: UpdateInstitutionInput,
  userId: string
): Promise<ActionResult<void>> {
  const current = await prisma.institution.findUnique({
    where: { id: input.institutionId },
  });

  if (!current) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (current.version !== input.version) {
    return fail(ErrorCodes.VERSION_CONFLICT);
  }

  const updateData: Prisma.InstitutionUpdateInput = {
    version: { increment: 1 },
  };

  if (input.name !== undefined) updateData.name = input.name;
  if (input.modularCode !== undefined)
    updateData.modularCode = input.modularCode;
  if (input.address !== undefined) updateData.address = input.address;
  if (input.phones !== undefined) updateData.phones = input.phones;
  if (input.email !== undefined) updateData.email = input.email;
  if (input.logoUrl !== undefined) updateData.logoUrl = input.logoUrl;

  const identityChanged =
    (input.name !== undefined && input.name !== current.name) ||
    (input.modularCode !== undefined &&
      input.modularCode !== current.modularCode);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.institution.update({
        where: { id: input.institutionId, version: input.version },
        data: updateData,
      });

      if (identityChanged) {
        await logAudit({
          userId,
          operation: "institution.update_identity",
          entityType: "Institution",
          entityId: input.institutionId,
          beforeValue: {
            name: current.name,
            modularCode: current.modularCode,
          },
          afterValue: {
            name: input.name ?? current.name,
            modularCode:
              input.modularCode !== undefined
                ? input.modularCode
                : current.modularCode,
          },
          reason: "Actualización de datos de identidad institucional",
          tx,
        });
      }
    });

    return ok(undefined);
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

export async function getInstitution() {
  return prisma.institution.findFirst({
    include: {
      educationLevels: {
        orderBy: { displayOrder: "asc" },
        include: {
          grades: {
            orderBy: { displayOrder: "asc" },
            include: {
              sections: {
                orderBy: { name: "asc" },
              },
            },
          },
        },
      },
    },
  });
}

class InstitutionExistsError extends Error {
  constructor() {
    super("Institution already exists");
    this.name = "InstitutionExistsError";
  }
}
