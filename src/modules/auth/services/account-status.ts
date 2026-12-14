import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  DeactivateAccountInput,
  ReactivateAccountInput,
} from "@/modules/identity/validators/account";

export async function deactivateUserAccount(
  input: DeactivateAccountInput,
  actorUserId: string
): Promise<ActionResult<void>> {
  const account = await prisma.userAccount.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      status: true,
      version: true,
      userRoles: {
        where: { revokedAt: null },
        include: { role: { select: { name: true } } },
      },
    },
  });

  if (!account) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (account.status !== "active") {
    return fail(ErrorCodes.INVALID_STATUS_TRANSITION);
  }

  const isSuperadmin = account.userRoles.some(
    (ur) => ur.role.name === "superadmin"
  );

  if (isSuperadmin) {
    const activeSuperadmins = await prisma.userAccount.count({
      where: {
        status: "active",
        userRoles: {
          some: {
            revokedAt: null,
            role: { name: "superadmin" },
          },
        },
      },
    });

    if (activeSuperadmins <= 1) {
      return fail(ErrorCodes.LAST_SUPERADMIN);
    }
  }

  const deactivationReason = input.reason === "security" ? "security" : "admin";

  try {
    await prisma.$transaction(async (tx) => {
      if (isSuperadmin) {
        await tx.$queryRaw`
          SELECT ua.id FROM user_accounts ua
          JOIN user_roles ur ON ur.user_id = ua.id AND ur.revoked_at IS NULL
          JOIN roles r ON r.id = ur.role_id AND r.name = 'superadmin'
          WHERE ua.status = 'active'
          FOR UPDATE OF ua
        `;
        const activeSuperadmins = await tx.$queryRaw<Array<{ cnt: bigint }>>`
          SELECT COUNT(DISTINCT ua.id) as cnt
          FROM user_accounts ua
          JOIN user_roles ur ON ur.user_id = ua.id AND ur.revoked_at IS NULL
          JOIN roles r ON r.id = ur.role_id AND r.name = 'superadmin'
          WHERE ua.status = 'active'
        `;
        if (Number(activeSuperadmins[0]?.cnt ?? 0) <= 1) {
          throw new LastSuperadminLockError();
        }
      }

      await tx.userAccount.update({
        where: { id: input.userId, version: account.version },
        data: {
          status: "deactivated",
          deactivationReason,
          version: { increment: 1 },
        },
      });

      await tx.session.deleteMany({
        where: { userId: input.userId },
      });

      await logAudit({
        userId: actorUserId,
        operation: "account.deactivate",
        entityType: "UserAccount",
        entityId: input.userId,
        beforeValue: { status: "active" },
        afterValue: {
          status: "deactivated",
          deactivationReason,
        },
        reason: input.reason,
        tx,
      });
    });
  } catch (error) {
    if (error instanceof LastSuperadminLockError) {
      return fail(ErrorCodes.LAST_SUPERADMIN);
    }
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

class LastSuperadminLockError extends Error {
  constructor() {
    super("Cannot deactivate last superadmin");
  }
}

export async function reactivateUserAccount(
  input: ReactivateAccountInput,
  actorUserId: string
): Promise<ActionResult<void>> {
  const account = await prisma.userAccount.findUnique({
    where: { id: input.userId },
    select: { id: true, status: true, version: true },
  });

  if (!account) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (account.status !== "deactivated") {
    return fail(ErrorCodes.INVALID_STATUS_TRANSITION);
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.userAccount.update({
        where: { id: input.userId, version: account.version },
        data: {
          status: "active",
          deactivationReason: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
          version: { increment: 1 },
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "account.reactivate",
        entityType: "UserAccount",
        entityId: input.userId,
        beforeValue: { status: "deactivated" },
        afterValue: { status: "active" },
        reason: "Reactivación de cuenta",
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
