import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { CreateTeacherProfileInput } from "../types";

export async function createTeacherProfile(
  input: CreateTeacherProfileInput,
  actorUserId: string
): Promise<ActionResult<{ teacherId: string }>> {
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

  type TxResult =
    { ok: true; teacherId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        const existing = await tx.teacherProfile.findUnique({
          where: {
            personId_institutionId: {
              personId: input.personId,
              institutionId: input.institutionId,
            },
          },
          select: { id: true },
        });
        if (existing) {
          return { ok: false, error: ErrorCodes.TEACHER_PROFILE_EXISTS };
        }

        const teacher = await tx.teacherProfile.create({
          data: {
            personId: input.personId,
            institutionId: input.institutionId,
            email: input.email,
            phone: input.phone,
            specialty: input.specialty,
            status: "active",
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "teacher.create",
          entityType: "TeacherProfile",
          entityId: teacher.id,
          afterValue: {
            personId: input.personId,
            status: "active",
            ...(input.specialty ? { specialty: input.specialty } : {}),
          },
          tx,
        });

        return { ok: true, teacherId: teacher.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.TEACHER_PROFILE_EXISTS);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ teacherId: txResult.teacherId });
}
