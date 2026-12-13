import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/lib/security/hash";
import { hashToken } from "@/lib/security/token";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail } from "@/lib/errors";
import type { ResetPasswordInput } from "@/modules/auth/validators/auth";

export async function resetPassword(
  input: ResetPasswordInput
): Promise<ActionResult<void>> {
  const tokenHash = hashToken(input.token);
  const newPasswordHash = await hashPassword(input.newPassword);

  try {
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.$queryRaw<{ id: string; user_id: string }[]>`
        UPDATE password_reset_tokens
        SET used_at = NOW()
        WHERE token_hash = ${tokenHash}
          AND used_at IS NULL
          AND expires_at > NOW()
        RETURNING id, user_id
      `;

      if (consumed.length === 0) {
        throw new TokenInvalidError();
      }

      const userId = consumed[0]!.user_id;

      await tx.userAccount.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash },
      });

      await tx.session.deleteMany({
        where: { userId },
      });

      await tx.emailDelivery.updateMany({
        where: {
          userId,
          emailType: "recovery",
          tokenPayloadEncrypted: { not: null },
        },
        data: { tokenPayloadEncrypted: null },
      });

      await logAudit({
        userId,
        operation: "account.password_reset",
        entityType: "UserAccount",
        entityId: userId,
        reason: "Restablecimiento de contraseña mediante token de recuperación",
        tx,
      });
    });

    return ok(undefined);
  } catch (error) {
    if (error instanceof TokenInvalidError) {
      return fail("TOKEN_INVALID");
    }
    throw error;
  }
}

class TokenInvalidError extends Error {
  constructor() {
    super("Token invalid or expired");
    this.name = "TokenInvalidError";
  }
}
