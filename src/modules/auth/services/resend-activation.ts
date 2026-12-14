import { randomUUID } from "crypto";
import { prisma } from "@/lib/db/client";
import {
  generateToken,
  hashToken,
  encryptTokenPayload,
  decryptTokenPayload,
} from "@/lib/security/token";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { ResendActivationInput } from "@/modules/identity/validators/account";
import type { EmailAdapter } from "@/lib/email/adapter";

const ACTIVATION_TOKEN_EXPIRY_MS = 48 * 60 * 60 * 1000;
const MAX_EMAIL_RETRIES = 3;

export async function resendActivationEmail(
  input: ResendActivationInput,
  actorUserId: string,
  emailAdapter: EmailAdapter | null
): Promise<ActionResult<void>> {
  const account = await prisma.userAccount.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      email: true,
      status: true,
      activationTokenHash: true,
      activationExpiresAt: true,
    },
  });

  if (!account) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (account.status !== "pending_activation") {
    return fail(ErrorCodes.INVALID_STATUS_TRANSITION);
  }

  const now = new Date();
  const tokenNotExpired =
    account.activationExpiresAt && account.activationExpiresAt > now;

  let tokenForUrl: string;
  let tokenPayloadEncrypted: Uint8Array<ArrayBuffer> | null = null;

  if (tokenNotExpired && account.activationTokenHash) {
    const existingDelivery = await prisma.emailDelivery.findFirst({
      where: {
        userId: account.id,
        emailType: "activation",
        tokenPayloadEncrypted: { not: null },
      },
      orderBy: { createdAt: "desc" },
      select: { tokenPayloadEncrypted: true },
    });

    if (existingDelivery?.tokenPayloadEncrypted) {
      try {
        tokenForUrl = decryptTokenPayload(
          Buffer.from(existingDelivery.tokenPayloadEncrypted)
        );
      } catch {
        const newToken = generateToken();
        tokenForUrl = newToken;
        const newTokenHash = hashToken(newToken);
        const expiresAt = new Date(now.getTime() + ACTIVATION_TOKEN_EXPIRY_MS);

        await prisma.userAccount.update({
          where: { id: account.id },
          data: {
            activationTokenHash: newTokenHash,
            activationExpiresAt: expiresAt,
          },
        });

        try {
          const buf = encryptTokenPayload(newToken);
          const ab = new ArrayBuffer(buf.byteLength);
          new Uint8Array(ab).set(buf);
          tokenPayloadEncrypted = new Uint8Array(ab);
        } catch {
          tokenPayloadEncrypted = null;
        }
      }
    } else {
      const newToken = generateToken();
      tokenForUrl = newToken;
      const newTokenHash = hashToken(newToken);
      const expiresAt = new Date(now.getTime() + ACTIVATION_TOKEN_EXPIRY_MS);

      await prisma.userAccount.update({
        where: { id: account.id },
        data: {
          activationTokenHash: newTokenHash,
          activationExpiresAt: expiresAt,
        },
      });

      try {
        const buf = encryptTokenPayload(newToken);
        const ab = new ArrayBuffer(buf.byteLength);
        new Uint8Array(ab).set(buf);
        tokenPayloadEncrypted = new Uint8Array(ab);
      } catch {
        tokenPayloadEncrypted = null;
      }
    }
  } else {
    const newToken = generateToken();
    tokenForUrl = newToken;
    const newTokenHash = hashToken(newToken);
    const expiresAt = new Date(now.getTime() + ACTIVATION_TOKEN_EXPIRY_MS);

    await prisma.userAccount.update({
      where: { id: account.id },
      data: {
        activationTokenHash: newTokenHash,
        activationExpiresAt: expiresAt,
      },
    });

    try {
      const buf = encryptTokenPayload(newToken);
      const ab = new ArrayBuffer(buf.byteLength);
      new Uint8Array(ab).set(buf);
      tokenPayloadEncrypted = new Uint8Array(ab);
    } catch {
      tokenPayloadEncrypted = null;
    }
  }

  const idempotencyKey = randomUUID();

  await prisma.$transaction(async (tx) => {
    await tx.emailDelivery.create({
      data: {
        userId: account.id,
        emailType: "activation",
        recipientEmail: account.email,
        status: "pending",
        maxRetries: MAX_EMAIL_RETRIES,
        idempotencyKey,
        tokenPayloadEncrypted:
          tokenPayloadEncrypted ??
          (tokenNotExpired ? undefined : tokenPayloadEncrypted),
      },
    });

    await logAudit({
      userId: actorUserId,
      operation: "account.resend_activation",
      entityType: "EmailDelivery",
      entityId: account.id,
      afterValue: { recipientEmail: account.email },
      reason: "Reenvío manual de correo de activación",
      tx,
    });
  });

  if (emailAdapter) {
    const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";
    const activationUrl = `${baseUrl}/activar-cuenta?token=${tokenForUrl}`;

    try {
      const emailResult = await emailAdapter.sendEmail({
        to: account.email,
        subject: "Activación de cuenta — Intranet Educativa",
        html: `<p>Se ha reenviado el enlace de activación de su cuenta.</p>
<p><a href="${activationUrl}">Activar cuenta y establecer contraseña</a></p>
<p>Este enlace expira en 48 horas.</p>`,
        idempotencyKey,
      });

      await prisma.emailDelivery.updateMany({
        where: { idempotencyKey },
        data: {
          status: "sent",
          externalId: emailResult.externalId,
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
