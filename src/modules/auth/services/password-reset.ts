import { randomUUID } from "crypto";
import { prisma } from "@/lib/db/client";
import {
  generateToken,
  hashToken,
  encryptTokenPayload,
} from "@/lib/security/token";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok } from "@/lib/errors";
import type { RequestPasswordResetInput } from "@/modules/auth/validators/auth";
import type { EmailAdapter } from "@/lib/email/adapter";

const RESET_TOKEN_EXPIRY_MS = 1 * 60 * 60 * 1000;
const MAX_EMAIL_RETRIES = 3;

export async function requestPasswordReset(
  input: RequestPasswordResetInput,
  emailAdapter: EmailAdapter | null
): Promise<ActionResult<void>> {
  const account = await prisma.userAccount.findUnique({
    where: { email: input.email },
    select: { id: true, status: true, email: true },
  });

  if (!account || account.status !== "active") {
    return ok(undefined);
  }

  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);
  const idempotencyKey = randomUUID();

  let tokenPayloadEncrypted: Uint8Array<ArrayBuffer> | null = null;
  try {
    const buf = encryptTokenPayload(token);
    const ab = new ArrayBuffer(buf.byteLength);
    new Uint8Array(ab).set(buf);
    tokenPayloadEncrypted = new Uint8Array(ab);
  } catch {
    tokenPayloadEncrypted = null;
  }

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.create({
      data: {
        userId: account.id,
        tokenHash,
        expiresAt,
      },
    });

    await tx.emailDelivery.create({
      data: {
        userId: account.id,
        emailType: "recovery",
        recipientEmail: account.email,
        status: "pending",
        maxRetries: MAX_EMAIL_RETRIES,
        idempotencyKey,
        tokenPayloadEncrypted,
      },
    });

    await logAudit({
      userId: account.id,
      operation: "account.request_password_reset",
      entityType: "PasswordResetToken",
      entityId: account.id,
      reason: "Solicitud de recuperación de contraseña",
      tx,
    });
  });

  if (emailAdapter) {
    const baseUrl = process.env.APP_URL ?? "http://localhost:3000";
    const resetUrl = `${baseUrl}/recuperar-acceso/restablecer?token=${token}`;

    try {
      const result = await emailAdapter.sendEmail({
        to: account.email,
        subject: "Recuperación de contraseña — Intranet Educativa",
        html: `<p>Se solicitó un restablecimiento de contraseña para su cuenta.</p>
<p><a href="${resetUrl}">Restablecer contraseña</a></p>
<p>Este enlace expira en 1 hora. Si no realizó esta solicitud, ignore este correo.</p>`,
        idempotencyKey,
      });

      await prisma.emailDelivery.updateMany({
        where: { idempotencyKey },
        data: {
          status: "sent",
          externalId: result.externalId,
          lastAttemptAt: new Date(),
        },
      });
    } catch (error) {
      await prisma.emailDelivery.updateMany({
        where: { idempotencyKey },
        data: {
          status: "failed",
          lastError:
            error instanceof Error ? error.message : "Unknown email error",
          lastAttemptAt: new Date(),
          retryCount: 1,
        },
      });
    }
  }

  return ok(undefined);
}
