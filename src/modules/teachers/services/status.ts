import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  ChangeTeacherStatusInput,
  ChangeStaffStatusInput,
} from "../types";

const VALID_TEACHER_TRANSITIONS: Record<string, string[]> = {
  active: ["inactive", "on_leave"],
  inactive: ["active"],
  on_leave: ["active"],
};

export async function changeTeacherStatus(
  input: ChangeTeacherStatusInput,
  actorUserId: string
): Promise<ActionResult<{ noActiveProfiles?: boolean }>> {
  const teacher = await prisma.teacherProfile.findUnique({
    where: { id: input.teacherId },
    select: { id: true, status: true, personId: true, version: true },
  });

  if (!teacher) return fail(ErrorCodes.NOT_FOUND);

  const allowed = VALID_TEACHER_TRANSITIONS[teacher.status];
  if (!allowed || !allowed.includes(input.newStatus)) {
    return fail(ErrorCodes.INVALID_STATUS_TRANSITION);
  }

  type TxResult =
    { ok: true; noActiveProfiles?: boolean } | { ok: false; error: string };

  const txResult = await prisma.$transaction(
    async (tx): Promise<TxResult> => {
      await tx.$queryRaw`
        SELECT id FROM teacher_profiles WHERE id = ${input.teacherId}::uuid FOR UPDATE
      `;

      const freshTeacher = await tx.teacherProfile.findUnique({
        where: { id: input.teacherId },
        select: { id: true, status: true, personId: true, version: true },
      });
      if (!freshTeacher) {
        return { ok: false, error: ErrorCodes.NOT_FOUND };
      }

      const freshAllowed = VALID_TEACHER_TRANSITIONS[freshTeacher.status];
      if (!freshAllowed || !freshAllowed.includes(input.newStatus)) {
        return { ok: false, error: ErrorCodes.INVALID_STATUS_TRANSITION };
      }

      await tx.teacherProfile.update({
        where: { id: input.teacherId },
        data: {
          status: input.newStatus as "active" | "inactive" | "on_leave",
          version: { increment: 1 },
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "teacher.status_change",
        entityType: "TeacherProfile",
        entityId: input.teacherId,
        beforeValue: { status: freshTeacher.status },
        afterValue: { status: input.newStatus },
        reason: input.reason,
        tx,
      });

      let noActiveProfiles: boolean | undefined;
      if (input.newStatus === "inactive") {
        const activeTeacher = await tx.teacherProfile.findFirst({
          where: {
            personId: freshTeacher.personId,
            status: { in: ["active", "on_leave"] },
            id: { not: input.teacherId },
          },
          select: { id: true },
        });
        const activeStaff = await tx.staffProfile.findFirst({
          where: {
            personId: freshTeacher.personId,
            status: { in: ["active", "on_leave"] },
          },
          select: { id: true },
        });
        if (!activeTeacher && !activeStaff) {
          noActiveProfiles = true;
        }
      }

      return { ok: true, noActiveProfiles };
    },
    { timeout: 10000 }
  );

  if (!txResult.ok) return fail(txResult.error);
  return ok({ noActiveProfiles: txResult.noActiveProfiles });
}

const VALID_STAFF_TRANSITIONS: Record<string, string[]> = {
  active: ["inactive", "on_leave"],
  inactive: ["active"],
  on_leave: ["active"],
};

export async function changeStaffStatus(
  input: ChangeStaffStatusInput,
  actorUserId: string
): Promise<ActionResult<{ noActiveProfiles?: boolean }>> {
  const staff = await prisma.staffProfile.findUnique({
    where: { id: input.staffId },
    select: { id: true, status: true, personId: true, version: true },
  });

  if (!staff) return fail(ErrorCodes.NOT_FOUND);

  const allowed = VALID_STAFF_TRANSITIONS[staff.status];
  if (!allowed || !allowed.includes(input.newStatus)) {
    return fail(ErrorCodes.INVALID_STATUS_TRANSITION);
  }

  type TxResult =
    { ok: true; noActiveProfiles?: boolean } | { ok: false; error: string };

  const txResult = await prisma.$transaction(
    async (tx): Promise<TxResult> => {
      await tx.$queryRaw`
        SELECT id FROM staff_profiles WHERE id = ${input.staffId}::uuid FOR UPDATE
      `;

      const freshStaff = await tx.staffProfile.findUnique({
        where: { id: input.staffId },
        select: { id: true, status: true, personId: true, version: true },
      });
      if (!freshStaff) {
        return { ok: false, error: ErrorCodes.NOT_FOUND };
      }

      const freshAllowed = VALID_STAFF_TRANSITIONS[freshStaff.status];
      if (!freshAllowed || !freshAllowed.includes(input.newStatus)) {
        return { ok: false, error: ErrorCodes.INVALID_STATUS_TRANSITION };
      }

      await tx.staffProfile.update({
        where: { id: input.staffId },
        data: {
          status: input.newStatus as "active" | "inactive" | "on_leave",
          version: { increment: 1 },
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "staff.status_change",
        entityType: "StaffProfile",
        entityId: input.staffId,
        beforeValue: { status: freshStaff.status },
        afterValue: { status: input.newStatus },
        reason: input.reason,
        tx,
      });

      let noActiveProfiles: boolean | undefined;
      if (input.newStatus === "inactive") {
        const activeTeacher = await tx.teacherProfile.findFirst({
          where: {
            personId: freshStaff.personId,
            status: { in: ["active", "on_leave"] },
          },
          select: { id: true },
        });
        const activeStaffOther = await tx.staffProfile.findFirst({
          where: {
            personId: freshStaff.personId,
            status: { in: ["active", "on_leave"] },
            id: { not: input.staffId },
          },
          select: { id: true },
        });
        if (!activeTeacher && !activeStaffOther) {
          noActiveProfiles = true;
        }
      }

      return { ok: true, noActiveProfiles };
    },
    { timeout: 10000 }
  );

  if (!txResult.ok) return fail(txResult.error);
  return ok({ noActiveProfiles: txResult.noActiveProfiles });
}
