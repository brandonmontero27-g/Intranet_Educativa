import { prisma } from "@/lib/db/client";
import { hashToken } from "@/lib/security/token";
import { hashPassword } from "@/lib/security/hash";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { ActivateAccountInput } from "@/modules/identity/validators/account";

export async function activateAccount(
  input: ActivateAccountInput
): Promise<ActionResult<void>> {
  const tokenHash = hashToken(input.token);
  const passwordHash = await hashPassword(input.password);

  const result = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{ id: string; person_id: string; email: string }>
    >`UPDATE user_accounts
       SET activation_token_hash = NULL,
           password_hash = ${passwordHash},
           status = 'active',
           activation_expires_at = NULL,
           updated_at = NOW(),
           version = version + 1
       WHERE activation_token_hash = ${tokenHash}
         AND activation_expires_at > NOW()
         AND status = 'pending_activation'
       RETURNING id, person_id, email`;

    if (rows.length === 0) {
      const account = await tx.userAccount.findFirst({
        where: { activationTokenHash: tokenHash },
        select: { status: true, activationExpiresAt: true },
      });

      if (!account) {
        throw new TokenInvalidError();
      }
      if (account.status !== "pending_activation") {
        throw new TokenInvalidError();
      }
      if (
        account.activationExpiresAt &&
        account.activationExpiresAt <= new Date()
      ) {
        throw new TokenExpiredError();
      }
      throw new TokenInvalidError();
    }

    const activated = rows[0]!;

    await tx.emailDelivery.updateMany({
      where: { userId: activated.id, emailType: "activation" },
      data: { tokenPayloadEncrypted: null },
    });

    await logAudit({
      userId: activated.id,
      operation: "account.activate",
      entityType: "UserAccount",
      entityId: activated.id,
      beforeValue: { status: "pending_activation" },
      afterValue: { status: "active" },
      reason: "Activación de cuenta mediante token",
      tx,
    });

    return activated;
  });

  if (!result) {
    return fail(ErrorCodes.TOKEN_INVALID);
  }

  return ok(undefined);
}

class TokenInvalidError extends Error {
  constructor() {
    super("Token invalid");
    this.name = "TokenInvalidError";
  }
}

class TokenExpiredError extends Error {
  constructor() {
    super("Token expired");
    this.name = "TokenExpiredError";
  }
}

export { TokenInvalidError, TokenExpiredError };
