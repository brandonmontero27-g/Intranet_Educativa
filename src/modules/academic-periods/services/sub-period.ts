import { prisma } from "@/lib/db/client";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { CreateSubPeriodInput } from "../types";

type TxResult =
  { ok: true; subPeriodId: string } | { ok: false; error: string };

export async function createSubPeriod(
  input: CreateSubPeriodInput,
  _userId: string
): Promise<ActionResult<{ subPeriodId: string }>> {
  const period = await prisma.academicPeriod.findUnique({
    where: { id: input.academicPeriodId },
  });

  if (!period) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (period.status === "closed") {
    return fail(ErrorCodes.PERIOD_NOT_ACTIVE);
  }

  const txResult = await prisma.$transaction(
    async (tx): Promise<TxResult> => {
      await tx.$queryRaw`SELECT id FROM "academic_periods" WHERE "id" = ${input.academicPeriodId}::uuid FOR UPDATE`;

      const currentPeriod = await tx.academicPeriod.findUnique({
        where: { id: input.academicPeriodId },
      });
      if (!currentPeriod || currentPeriod.status === "closed") {
        return { ok: false, error: ErrorCodes.PERIOD_NOT_ACTIVE };
      }

      const existingSubPeriods = await tx.subPeriod.findMany({
        where: { academicPeriodId: input.academicPeriodId },
      });

      const periodStart = currentPeriod.startDate.getTime();
      const periodEnd = currentPeriod.endDate.getTime();
      const subStart = input.startDate.getTime();
      const subEnd = input.endDate.getTime();

      if (subStart < periodStart || subEnd > periodEnd) {
        return { ok: false, error: ErrorCodes.SUBPERIOD_OUT_OF_RANGE };
      }

      const hasOverlap = existingSubPeriods.some((existing) => {
        const existingStart = existing.startDate.getTime();
        const existingEnd = existing.endDate.getTime();
        return subStart < existingEnd && subEnd > existingStart;
      });

      if (hasOverlap) {
        return { ok: false, error: ErrorCodes.SUBPERIOD_OVERLAP };
      }

      const subPeriod = await tx.subPeriod.create({
        data: {
          academicPeriodId: input.academicPeriodId,
          name: input.name,
          startDate: input.startDate,
          endDate: input.endDate,
          displayOrder: input.displayOrder,
        },
      });

      return { ok: true, subPeriodId: subPeriod.id };
    },
    { timeout: 10000 }
  );

  if (!txResult.ok) {
    return fail(txResult.error);
  }

  return ok({ subPeriodId: txResult.subPeriodId });
}
