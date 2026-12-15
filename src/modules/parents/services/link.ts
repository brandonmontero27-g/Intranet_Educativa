import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  RequestLinkInput,
  ReviewLinkInput,
  ApproveLinkInput,
  RejectLinkInput,
  RevokeLinkInput,
} from "../types";

export async function requestLink(
  input: RequestLinkInput,
  actorUserId: string
): Promise<ActionResult<{ linkId: string; status: string }>> {
  const [parent, student] = await Promise.all([
    prisma.parentProfile.findUnique({
      where: { id: input.parentId },
      select: { id: true, institutionId: true },
    }),
    prisma.studentProfile.findUnique({
      where: { id: input.studentId },
      select: { id: true, institutionId: true },
    }),
  ]);

  if (!parent) return fail(ErrorCodes.NOT_FOUND);
  if (!student) return fail(ErrorCodes.NOT_FOUND);
  if (parent.institutionId !== student.institutionId) {
    return fail(ErrorCodes.INSTITUTION_MISMATCH);
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const existingActive = await tx.parentStudentLink.findFirst({
        where: {
          parentId: input.parentId,
          studentId: input.studentId,
          status: { notIn: ["rejected", "revoked"] },
        },
        select: { id: true },
      });
      if (existingActive) {
        return { ok: false as const, error: ErrorCodes.ACTIVE_LINK_EXISTS };
      }

      const link = await tx.parentStudentLink.create({
        data: {
          parentId: input.parentId,
          studentId: input.studentId,
          relationshipType: input.relationshipType,
          status: "requested",
          requestedAt: new Date(),
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "parent_link.request",
        entityType: "ParentStudentLink",
        entityId: link.id,
        afterValue: {
          parentId: input.parentId,
          studentId: input.studentId,
          relationshipType: input.relationshipType,
          status: "requested",
        },
        tx,
      });

      return { ok: true as const, linkId: link.id };
    },
    { timeout: 10000 }
  );

  if (!result.ok) return fail(result.error);
  return ok({ linkId: result.linkId, status: "requested" });
}

export async function reviewLink(
  input: ReviewLinkInput,
  actorUserId: string
): Promise<ActionResult<{ status: string }>> {
  const result = await prisma.$transaction(
    async (tx) => {
      const link = await tx.parentStudentLink.findUnique({
        where: { id: input.linkId },
        select: { id: true, status: true },
      });

      if (!link)
        return { ok: false as const, error: ErrorCodes.LINK_NOT_FOUND };
      if (link.status !== "requested") {
        return { ok: false as const, error: ErrorCodes.LINK_INVALID_STATUS };
      }

      await tx.parentStudentLink.update({
        where: { id: input.linkId },
        data: {
          status: "under_review",
          reviewedAt: new Date(),
          reviewedBy: actorUserId,
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "parent_link.review",
        entityType: "ParentStudentLink",
        entityId: input.linkId,
        beforeValue: { status: "requested" },
        afterValue: { status: "under_review" },
        tx,
      });

      return { ok: true as const };
    },
    { timeout: 10000 }
  );

  if (!result.ok) return fail(result.error);
  return ok({ status: "under_review" });
}

export async function approveLink(
  input: ApproveLinkInput,
  actorUserId: string
): Promise<ActionResult<{ status: string }>> {
  const result = await prisma.$transaction(
    async (tx) => {
      const link = await tx.parentStudentLink.findUnique({
        where: { id: input.linkId },
        select: { id: true, status: true },
      });

      if (!link)
        return { ok: false as const, error: ErrorCodes.LINK_NOT_FOUND };
      if (link.status !== "under_review") {
        return { ok: false as const, error: ErrorCodes.LINK_INVALID_STATUS };
      }

      await tx.parentStudentLink.update({
        where: { id: input.linkId },
        data: {
          status: "authorized",
          resolvedAt: new Date(),
          resolvedBy: actorUserId,
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "parent_link.approve",
        entityType: "ParentStudentLink",
        entityId: input.linkId,
        beforeValue: { status: "under_review" },
        afterValue: { status: "authorized" },
        tx,
      });

      return { ok: true as const };
    },
    { timeout: 10000 }
  );

  if (!result.ok) return fail(result.error);
  return ok({ status: "authorized" });
}

export async function rejectLink(
  input: RejectLinkInput,
  actorUserId: string
): Promise<ActionResult<{ status: string }>> {
  const result = await prisma.$transaction(
    async (tx) => {
      const link = await tx.parentStudentLink.findUnique({
        where: { id: input.linkId },
        select: { id: true, status: true },
      });

      if (!link)
        return { ok: false as const, error: ErrorCodes.LINK_NOT_FOUND };
      if (link.status !== "under_review") {
        return { ok: false as const, error: ErrorCodes.LINK_INVALID_STATUS };
      }

      await tx.parentStudentLink.update({
        where: { id: input.linkId },
        data: {
          status: "rejected",
          resolvedAt: new Date(),
          resolvedBy: actorUserId,
          rejectionReason: input.reason,
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "parent_link.reject",
        entityType: "ParentStudentLink",
        entityId: input.linkId,
        beforeValue: { status: "under_review" },
        afterValue: { status: "rejected", reason: input.reason },
        tx,
      });

      return { ok: true as const };
    },
    { timeout: 10000 }
  );

  if (!result.ok) return fail(result.error);
  return ok({ status: "rejected" });
}

export async function revokeLink(
  input: RevokeLinkInput,
  actorUserId: string
): Promise<ActionResult<{ status: string }>> {
  const result = await prisma.$transaction(
    async (tx) => {
      const link = await tx.parentStudentLink.findUnique({
        where: { id: input.linkId },
        select: { id: true, status: true },
      });

      if (!link)
        return { ok: false as const, error: ErrorCodes.LINK_NOT_FOUND };
      if (link.status !== "authorized") {
        return { ok: false as const, error: ErrorCodes.LINK_INVALID_STATUS };
      }

      await tx.parentStudentLink.update({
        where: { id: input.linkId },
        data: {
          status: "revoked",
          revokedAt: new Date(),
          revokedBy: actorUserId,
          revocationReason: input.reason,
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "parent_link.revoke",
        entityType: "ParentStudentLink",
        entityId: input.linkId,
        beforeValue: { status: "authorized" },
        afterValue: { status: "revoked", reason: input.reason },
        tx,
      });

      return { ok: true as const };
    },
    { timeout: 10000 }
  );

  if (!result.ok) return fail(result.error);
  return ok({ status: "revoked" });
}
