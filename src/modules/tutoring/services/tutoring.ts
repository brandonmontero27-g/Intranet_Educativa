import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  AssignTutorInput,
  ReassignTutorInput,
  RemoveTutorInput,
} from "../types";

export async function assignTutor(
  input: AssignTutorInput,
  actorUserId: string
): Promise<ActionResult<{ assignmentId: string }>> {
  const [user, section] = await Promise.all([
    prisma.userAccount.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        userRoles: {
          where: { revokedAt: null },
          include: { role: { select: { name: true } } },
        },
      },
    }),
    prisma.section.findUnique({
      where: { id: input.sectionId },
      select: { id: true, isActive: true },
    }),
  ]);

  if (!user) return fail(ErrorCodes.NOT_FOUND);
  if (!section) return fail(ErrorCodes.NOT_FOUND);

  const hasTutorRole = user.userRoles.some((ur) => ur.role.name === "tutor");
  if (!hasTutorRole) return fail(ErrorCodes.NOT_TUTOR_ROLE);

  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  type TxResult =
    { ok: true; assignmentId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        await tx.$queryRaw`
          SELECT id FROM academic_periods WHERE id = ${activePeriod.id}::uuid FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT id FROM sections WHERE id = ${input.sectionId}::uuid FOR UPDATE
        `;

        const activePeriodCheck = await tx.academicPeriod.findUnique({
          where: { id: activePeriod.id },
          select: { status: true },
        });
        if (!activePeriodCheck || activePeriodCheck.status !== "active") {
          return { ok: false, error: ErrorCodes.NO_ACTIVE_PERIOD };
        }

        const existing = await tx.tutoringAssignment.findFirst({
          where: {
            sectionId: input.sectionId,
            academicPeriodId: activePeriod.id,
            status: "active",
          },
        });
        if (existing) {
          return { ok: false, error: ErrorCodes.GROUP_HAS_ACTIVE_TUTOR };
        }

        const assignment = await tx.tutoringAssignment.create({
          data: {
            userId: input.userId,
            sectionId: input.sectionId,
            academicPeriodId: activePeriod.id,
            startDate: new Date(),
            status: "active",
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "tutoring.assign",
          entityType: "TutoringAssignment",
          entityId: assignment.id,
          afterValue: {
            userId: input.userId,
            sectionId: input.sectionId,
            periodId: activePeriod.id,
          },
          reason: "Asignación de tutoría",
          tx,
        });

        return { ok: true, assignmentId: assignment.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.GROUP_HAS_ACTIVE_TUTOR);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ assignmentId: txResult.assignmentId });
}

export async function reassignTutor(
  input: ReassignTutorInput,
  actorUserId: string
): Promise<ActionResult<{ assignmentId: string }>> {
  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  const newUser = await prisma.userAccount.findUnique({
    where: { id: input.newUserId },
    select: {
      id: true,
      userRoles: {
        where: { revokedAt: null },
        include: { role: { select: { name: true } } },
      },
    },
  });
  if (!newUser) return fail(ErrorCodes.NOT_FOUND);

  const hasTutorRole = newUser.userRoles.some((ur) => ur.role.name === "tutor");
  if (!hasTutorRole) return fail(ErrorCodes.NOT_TUTOR_ROLE);

  type TxResult =
    { ok: true; assignmentId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        await tx.$queryRaw`
          SELECT id FROM academic_periods WHERE id = ${activePeriod.id}::uuid FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT id FROM sections WHERE id = ${input.sectionId}::uuid FOR UPDATE
        `;

        const activePeriodCheck = await tx.academicPeriod.findUnique({
          where: { id: activePeriod.id },
          select: { status: true },
        });
        if (!activePeriodCheck || activePeriodCheck.status !== "active") {
          return { ok: false, error: ErrorCodes.NO_ACTIVE_PERIOD };
        }

        const current = await tx.tutoringAssignment.findFirst({
          where: {
            sectionId: input.sectionId,
            academicPeriodId: activePeriod.id,
            status: "active",
          },
        });
        if (!current) {
          return { ok: false, error: ErrorCodes.NOT_FOUND };
        }

        const now = new Date();

        await tx.tutoringAssignment.update({
          where: { id: current.id },
          data: {
            status: "finalized",
            endDate: now,
            endReason: input.reason,
          },
        });

        const newAssignment = await tx.tutoringAssignment.create({
          data: {
            userId: input.newUserId,
            sectionId: input.sectionId,
            academicPeriodId: activePeriod.id,
            startDate: now,
            status: "active",
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "tutoring.reassign",
          entityType: "TutoringAssignment",
          entityId: newAssignment.id,
          beforeValue: {
            userId: current.userId,
            assignmentId: current.id,
          },
          afterValue: {
            userId: input.newUserId,
            assignmentId: newAssignment.id,
          },
          reason: input.reason,
          tx,
        });

        return { ok: true, assignmentId: newAssignment.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.GROUP_HAS_ACTIVE_TUTOR);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ assignmentId: txResult.assignmentId });
}

export async function removeTutor(
  input: RemoveTutorInput,
  actorUserId: string
): Promise<ActionResult<void>> {
  const activePeriod = await prisma.academicPeriod.findFirst({
    where: { status: "active" },
    select: { id: true },
  });
  if (!activePeriod) return fail(ErrorCodes.NO_ACTIVE_PERIOD);

  type TxResult = { ok: true } | { ok: false; error: string };

  const txResult = await prisma.$transaction(
    async (tx): Promise<TxResult> => {
      await tx.$queryRaw`
        SELECT id FROM sections WHERE id = ${input.sectionId}::uuid FOR UPDATE
      `;

      const current = await tx.tutoringAssignment.findFirst({
        where: {
          sectionId: input.sectionId,
          academicPeriodId: activePeriod.id,
          status: "active",
        },
      });
      if (!current) {
        return { ok: false, error: ErrorCodes.NOT_FOUND };
      }

      await tx.tutoringAssignment.update({
        where: { id: current.id },
        data: {
          status: "finalized",
          endDate: new Date(),
          endReason: input.reason,
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "tutoring.remove",
        entityType: "TutoringAssignment",
        entityId: current.id,
        beforeValue: {
          userId: current.userId,
          sectionId: input.sectionId,
          status: "active",
        },
        afterValue: {
          status: "finalized",
          endReason: input.reason,
        },
        reason: input.reason,
        tx,
      });

      return { ok: true };
    },
    { timeout: 10000 }
  );

  if (!txResult.ok) return fail(txResult.error);
  return ok(undefined);
}
