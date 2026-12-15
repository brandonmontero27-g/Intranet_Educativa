import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { PersonResult } from "@/modules/identity/types";
import type {
  CreatePersonInput,
  UpdatePersonDocumentInput,
} from "@/modules/identity/validators/person";

export async function createPerson(
  input: CreatePersonInput,
  actorUserId: string
): Promise<ActionResult<PersonResult>> {
  const existing = await prisma.person.findFirst({
    where: {
      institutionId: input.institutionId,
      documentType: input.documentType,
      documentNumber: input.documentNumber,
    },
  });

  if (existing) {
    return ok({ personId: existing.id, existing: true });
  }

  try {
    const person = await prisma.$transaction(async (tx) => {
      const created = await tx.person.create({
        data: {
          institutionId: input.institutionId,
          firstNames: input.firstNames,
          lastNames: input.lastNames,
          documentType: input.documentType,
          documentNumber: input.documentNumber,
          birthDate: input.birthDate,
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "person.create",
        entityType: "Person",
        entityId: created.id,
        afterValue: {
          firstNames: created.firstNames,
          lastNames: created.lastNames,
          documentType: created.documentType,
          documentNumber: created.documentNumber,
          institutionId: created.institutionId,
        },
        reason: "Registro de nueva persona",
        tx,
      });

      return created;
    });

    return ok({ personId: person.id });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const raced = await prisma.person.findFirst({
        where: {
          institutionId: input.institutionId,
          documentType: input.documentType,
          documentNumber: input.documentNumber,
        },
      });
      if (raced) {
        return ok({ personId: raced.id, existing: true });
      }
    }
    throw error;
  }
}

export async function updatePersonDocument(
  input: UpdatePersonDocumentInput,
  actorUserId: string
): Promise<ActionResult<void>> {
  const person = await prisma.person.findUnique({
    where: { id: input.personId },
  });

  if (!person) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (person.version !== input.version) {
    return fail(ErrorCodes.VERSION_CONFLICT);
  }

  if (person.institutionId) {
    const conflict = await prisma.person.findFirst({
      where: {
        institutionId: person.institutionId,
        documentType: input.newDocumentType,
        documentNumber: input.newDocumentNumber,
        id: { not: person.id },
      },
    });

    if (conflict) {
      return fail(ErrorCodes.DOCUMENT_CONFLICT);
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.person.update({
        where: { id: input.personId, version: input.version },
        data: {
          documentType: input.newDocumentType,
          documentNumber: input.newDocumentNumber,
          version: { increment: 1 },
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "person.document_update",
        entityType: "Person",
        entityId: person.id,
        beforeValue: {
          documentType: person.documentType,
          documentNumber: person.documentNumber,
        },
        afterValue: {
          documentType: updated.documentType,
          documentNumber: updated.documentNumber,
        },
        reason: input.reason,
        tx,
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return fail(ErrorCodes.VERSION_CONFLICT);
    }
    throw error;
  }

  return ok(undefined);
}
