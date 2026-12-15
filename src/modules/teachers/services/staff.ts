import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { CreateStaffProfileInput } from "../types";

export async function createStaffProfile(
  input: CreateStaffProfileInput,
  actorUserId: string
): Promise<ActionResult<{ staffId: string }>> {
  const [person, institution] = await Promise.all([
    prisma.person.findUnique({
      where: { id: input.personId },
      select: { id: true, institutionId: true },
    }),
    prisma.institution.findUnique({
      where: { id: input.institutionId },
      select: { id: true },
    }),
  ]);

  if (!person) return fail(ErrorCodes.NOT_FOUND);
  if (!institution) return fail(ErrorCodes.NOT_FOUND);
  if (person.institutionId !== input.institutionId) {
    return fail(ErrorCodes.INSTITUTION_MISMATCH);
  }

  type TxResult = { ok: true; staffId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        const existing = await tx.staffProfile.findUnique({
          where: {
            personId_institutionId: {
              personId: input.personId,
              institutionId: input.institutionId,
            },
          },
          select: { id: true },
        });
        if (existing) {
          return { ok: false, error: ErrorCodes.STAFF_PROFILE_EXISTS };
        }

        const staff = await tx.staffProfile.create({
          data: {
            personId: input.personId,
            institutionId: input.institutionId,
            email: input.email,
            phone: input.phone,
            position: input.position,
            status: "active",
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "staff.create",
          entityType: "StaffProfile",
          entityId: staff.id,
          afterValue: {
            personId: input.personId,
            position: input.position,
            status: "active",
          },
          tx,
        });

        return { ok: true, staffId: staff.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.STAFF_PROFILE_EXISTS);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ staffId: txResult.staffId });
}
