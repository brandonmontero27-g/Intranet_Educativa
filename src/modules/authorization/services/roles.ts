import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { AssignRoleInput, RevokeRoleInput } from "../types";

export async function assignRole(
  input: AssignRoleInput,
  actorUserId: string
): Promise<ActionResult<{ userRoleId: string }>> {
  const [user, role] = await Promise.all([
    prisma.userAccount.findUnique({
      where: { id: input.userId },
      select: { id: true, status: true },
    }),
    prisma.role.findUnique({
      where: { id: input.roleId },
      select: { id: true, name: true, displayName: true },
    }),
  ]);

  if (!user) return fail(ErrorCodes.NOT_FOUND);
  if (!role) return fail(ErrorCodes.NOT_FOUND);
  if (role.name === "superadmin") return fail(ErrorCodes.FORBIDDEN);

  const existingRoles = await prisma.userRole.findMany({
    where: { userId: input.userId, revokedAt: null },
    include: { role: { select: { name: true } } },
  });
  const previousRoleNames = existingRoles.map((ur) => ur.role.name);

  type TxResult =
    { ok: true; userRoleId: string } | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        await tx.$queryRaw`
          SELECT id FROM user_accounts WHERE id = ${input.userId}::uuid FOR UPDATE
        `;

        const duplicate = await tx.userRole.findFirst({
          where: {
            userId: input.userId,
            roleId: input.roleId,
            revokedAt: null,
          },
        });
        if (duplicate) {
          return { ok: false, error: ErrorCodes.ROLE_ALREADY_ASSIGNED };
        }

        const userRole = await tx.userRole.create({
          data: {
            userId: input.userId,
            roleId: input.roleId,
            assignedBy: actorUserId,
            assignedAt: new Date(),
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "role.assign",
          entityType: "UserRole",
          entityId: userRole.id,
          beforeValue: { roles: previousRoleNames },
          afterValue: { roles: [...previousRoleNames, role.name] },
          reason: `Asignación de rol ${role.displayName}`,
          tx,
        });

        return { ok: true, userRoleId: userRole.id };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(ErrorCodes.ROLE_ALREADY_ASSIGNED);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({ userRoleId: txResult.userRoleId });
}

export async function revokeRole(
  input: RevokeRoleInput,
  actorUserId: string
): Promise<ActionResult<void>> {
  const user = await prisma.userAccount.findUnique({
    where: { id: input.userId },
    select: { id: true, status: true },
  });
  if (!user) return fail(ErrorCodes.NOT_FOUND);

  const role = await prisma.role.findUnique({
    where: { id: input.roleId },
    select: { id: true, name: true, displayName: true },
  });
  if (!role) return fail(ErrorCodes.NOT_FOUND);

  type TxResult = { ok: true } | { ok: false; error: string };

  const txResult = await prisma.$transaction(
    async (tx): Promise<TxResult> => {
      if (role.name === "superadmin") {
        await tx.$queryRaw`
          SELECT ua.id
          FROM user_accounts ua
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
        const count = Number(activeSuperadmins[0]?.cnt ?? 0);
        if (count <= 1) {
          return { ok: false, error: ErrorCodes.LAST_SUPERADMIN };
        }
      } else {
        await tx.$queryRaw`
          SELECT id FROM user_accounts WHERE id = ${input.userId}::uuid FOR UPDATE
        `;
      }

      const activeRoles = await tx.userRole.findMany({
        where: { userId: input.userId, revokedAt: null },
        include: { role: { select: { name: true } } },
      });

      const targetUserRole = activeRoles.find(
        (ur) => ur.roleId === input.roleId
      );
      if (!targetUserRole) {
        return { ok: false, error: ErrorCodes.NOT_FOUND };
      }

      if (user.status === "active" && activeRoles.length <= 1) {
        return { ok: false, error: ErrorCodes.LAST_ROLE_ACTIVE_ACCOUNT };
      }

      const previousRoleNames = activeRoles.map((ur) => ur.role.name);
      const now = new Date();

      await tx.userRole.update({
        where: { id: targetUserRole.id },
        data: { revokedAt: now, revokedBy: actorUserId },
      });

      if (role.name === "superadmin") {
        await tx.userAccount.update({
          where: { id: input.userId },
          data: { version: { increment: 1 } },
        });
      }

      await logAudit({
        userId: actorUserId,
        operation: "role.revoke",
        entityType: "UserRole",
        entityId: targetUserRole.id,
        beforeValue: { roles: previousRoleNames },
        afterValue: {
          roles: previousRoleNames.filter((n) => n !== role.name),
        },
        reason: `Revocación de rol ${role.displayName}`,
        tx,
      });

      return { ok: true };
    },
    { timeout: 10000 }
  );

  if (!txResult.ok) return fail(txResult.error);
  return ok(undefined);
}
