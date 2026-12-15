import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { ChangeStudentStatusInput } from "../types";

const VALID_TRANSITIONS: Record<string, string[]> = {
  active: ["withdrawn", "transferred", "graduated"],
};

export async function changeStudentStatus(
  input: ChangeStudentStatusInput,
  actorUserId: string
): Promise<
  ActionResult<{ closedAssociation?: { sectionName: string; closedAt: Date } }>
> {
  const student = await prisma.studentProfile.findUnique({
    where: { id: input.studentId },
    select: { id: true, status: true, version: true },
  });

  if (!student) return fail(ErrorCodes.NOT_FOUND);

  const allowed = VALID_TRANSITIONS[student.status];
  if (!allowed || !allowed.includes(input.newStatus)) {
    return fail(ErrorCodes.INVALID_STATUS_TRANSITION);
  }

  type TxResult =
    | {
        ok: true;
        closedAssociation?: { sectionName: string; closedAt: Date };
      }
    | { ok: false; error: string };

  const txResult = await prisma.$transaction(
    async (tx): Promise<TxResult> => {
      await tx.$queryRaw`
        SELECT id FROM student_profiles WHERE id = ${input.studentId}::uuid FOR UPDATE
      `;

      const freshStudent = await tx.studentProfile.findUnique({
        where: { id: input.studentId },
        select: { id: true, status: true, version: true },
      });
      if (!freshStudent || freshStudent.status !== "active") {
        return { ok: false, error: ErrorCodes.INVALID_STATUS_TRANSITION };
      }

      const now = new Date();

      await tx.studentProfile.update({
        where: { id: input.studentId },
        data: {
          status: input.newStatus as "withdrawn" | "transferred" | "graduated",
          version: { increment: 1 },
        },
      });

      await tx.studentStateTransition.create({
        data: {
          studentId: input.studentId,
          fromStatus: student.status,
          toStatus: input.newStatus,
          reason: input.reason,
          changedBy: actorUserId,
          changedAt: now,
        },
      });

      let closedAssociation:
        { sectionName: string; closedAt: Date } | undefined;

      const activeAssociation = await tx.studentSectionAssociation.findFirst({
        where: {
          studentId: input.studentId,
          endDate: null,
        },
        include: {
          section: { select: { name: true } },
        },
      });

      if (activeAssociation) {
        await tx.studentSectionAssociation.update({
          where: { id: activeAssociation.id },
          data: {
            endDate: now,
            endReason: `Estado cambiado a ${input.newStatus}: ${input.reason}`,
          },
        });
        closedAssociation = {
          sectionName: activeAssociation.section.name,
          closedAt: now,
        };
      }

      await logAudit({
        userId: actorUserId,
        operation: "student.status_change",
        entityType: "StudentProfile",
        entityId: input.studentId,
        beforeValue: { status: student.status },
        afterValue: {
          status: input.newStatus,
          ...(closedAssociation
            ? { closedAssociation: closedAssociation.sectionName }
            : {}),
        },
        reason: input.reason,
        tx,
      });

      return { ok: true, closedAssociation };
    },
    { timeout: 10000 }
  );

  if (!txResult.ok) return fail(txResult.error);
  return ok({
    closedAssociation: txResult.closedAssociation,
  });
}
