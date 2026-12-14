import { decryptTokenPayload, hashToken } from "@/lib/security/token";
import type { EmailAdapter } from "@/lib/email/adapter";
import type { PrismaClient } from "@prisma/client";

const ADVISORY_LOCK_KEY = 867530901;

export interface RetryJobResult {
  processed: number;
  succeeded: number;
  failed: number;
  skipped: number;
}

interface RawDeliveryRow {
  id: string;
  user_id: string;
  email_type: string;
  recipient_email: string;
  retry_count: number;
  max_retries: number;
  idempotency_key: string | null;
  token_payload_encrypted: Buffer | null;
}

export async function processEmailRetries(
  emailAdapter: EmailAdapter,
  db: PrismaClient
): Promise<RetryJobResult> {
  const retryIntervalMs = parseInt(
    process.env.RETRY_INTERVAL_MS ?? "300000",
    10
  );
  if (retryIntervalMs < 10000 || !Number.isFinite(retryIntervalMs)) {
    throw new Error(
      "RETRY_INTERVAL_MS must be a finite number >= 10000 (10 seconds)"
    );
  }
  const retryIntervalMinutes = Math.max(1, Math.floor(retryIntervalMs / 60000));

  const reservationTime = new Date();

  const reserved = await db.$transaction(async (tx) => {
    const lockResult = await tx.$queryRaw<[{ locked: boolean }]>`
      SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK_KEY}) as locked
    `;
    if (!lockResult[0].locked) return [];

    const eligible = await tx.$queryRaw<RawDeliveryRow[]>`
      SELECT ed.id, ed.user_id, ed.email_type, ed.recipient_email,
             ed.retry_count, ed.max_retries, ed.idempotency_key,
             ed.token_payload_encrypted
      FROM email_deliveries ed
      WHERE ed.status IN ('pending', 'failed')
        AND ed.retry_count < ed.max_retries
        AND (ed.last_attempt_at IS NULL
             OR ed.last_attempt_at < NOW() - make_interval(mins => ${retryIntervalMinutes}::integer))
      ORDER BY ed.created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 10
    `;

    if (eligible.length === 0) return [];

    for (const row of eligible) {
      await tx.$queryRaw`
        UPDATE email_deliveries
        SET last_attempt_at = ${reservationTime}, updated_at = ${reservationTime}
        WHERE id = ${row.id}::uuid
      `;
    }

    return eligible;
  });

  const result: RetryJobResult = {
    processed: 0,
    succeeded: 0,
    failed: 0,
    skipped: 0,
  };

  if (reserved.length === 0) return result;

  for (const row of reserved) {
    const delivery = {
      id: row.id,
      userId: row.user_id,
      emailType: row.email_type as "activation" | "recovery",
      recipientEmail: row.recipient_email,
      retryCount: row.retry_count,
      maxRetries: row.max_retries,
      idempotencyKey: row.idempotency_key,
      tokenPayloadEncrypted: row.token_payload_encrypted,
    };

    if (!delivery.tokenPayloadEncrypted) {
      await markPermanentlyFailed(
        db,
        delivery,
        reservationTime,
        "Token payload missing (consumed or cleared)"
      );
      result.skipped++;
      continue;
    }

    let decryptedToken: string;
    try {
      decryptedToken = decryptTokenPayload(
        Buffer.from(delivery.tokenPayloadEncrypted)
      );
    } catch {
      await markPermanentlyFailed(
        db,
        delivery,
        reservationTime,
        "Failed to decrypt token payload"
      );
      result.failed++;
      continue;
    }

    const account = await db.userAccount.findUnique({
      where: { id: delivery.userId },
      select: {
        status: true,
        activationTokenHash: true,
        activationExpiresAt: true,
      },
    });

    if (!account) {
      await markPermanentlyFailed(
        db,
        delivery,
        reservationTime,
        "User account not found"
      );
      result.skipped++;
      continue;
    }

    const skipReason = await checkEligibility(
      db,
      delivery.emailType,
      decryptedToken,
      account
    );
    if (skipReason) {
      await markPermanentlyFailed(db, delivery, reservationTime, skipReason);
      result.skipped++;
      continue;
    }

    result.processed++;

    const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";
    const path =
      delivery.emailType === "activation"
        ? "activar-cuenta"
        : "recuperar-acceso/restablecer";
    const tokenUrl = `${baseUrl}/${path}?token=${decryptedToken}`;

    const subject =
      delivery.emailType === "activation"
        ? "Activación de cuenta — Intranet Educativa"
        : "Recuperación de contraseña — Intranet Educativa";

    const actionLabel =
      delivery.emailType === "activation"
        ? "Activar cuenta y establecer contraseña"
        : "Restablecer contraseña";

    const html = `<p><a href="${tokenUrl}">${actionLabel}</a></p>`;

    try {
      const emailResult = await emailAdapter.sendEmail({
        to: delivery.recipientEmail,
        subject,
        html,
        idempotencyKey: delivery.idempotencyKey ?? undefined,
      });

      const updated = await db.emailDelivery.updateMany({
        where: {
          id: delivery.id,
          lastAttemptAt: reservationTime,
        },
        data: {
          status: "sent",
          externalId: emailResult.externalId,
          lastAttemptAt: new Date(),
          retryCount: { increment: 1 },
          lastError: null,
        },
      });

      if (updated.count > 0) {
        result.succeeded++;
      } else {
        result.skipped++;
        result.processed--;
      }
    } catch (error) {
      const updated = await db.emailDelivery.updateMany({
        where: {
          id: delivery.id,
          lastAttemptAt: reservationTime,
          status: { not: "sent" },
        },
        data: {
          status: "failed",
          lastError:
            error instanceof Error ? error.message : "Unknown email error",
          lastAttemptAt: new Date(),
          retryCount: { increment: 1 },
        },
      });

      if (updated.count > 0) {
        result.failed++;
      } else {
        result.skipped++;
        result.processed--;
      }
    }
  }

  return result;
}

async function markPermanentlyFailed(
  db: PrismaClient,
  delivery: { id: string; maxRetries: number },
  reservationTime: Date,
  reason: string
): Promise<void> {
  await db.emailDelivery.updateMany({
    where: {
      id: delivery.id,
      lastAttemptAt: reservationTime,
    },
    data: {
      status: "failed",
      lastError: reason,
      retryCount: delivery.maxRetries,
    },
  });
}

async function checkEligibility(
  db: PrismaClient,
  emailType: "activation" | "recovery",
  decryptedToken: string,
  account: {
    status: string;
    activationTokenHash: string | null;
    activationExpiresAt: Date | null;
  }
): Promise<string | null> {
  const computedHash = hashToken(decryptedToken);

  if (emailType === "activation") {
    if (account.status !== "pending_activation") {
      return `Account status is '${account.status}', activation email no longer applicable`;
    }
    if (!account.activationTokenHash) {
      return "Activation token consumed";
    }
    if (account.activationTokenHash !== computedHash) {
      return "Activation token superseded by newer token";
    }
    if (
      account.activationExpiresAt &&
      account.activationExpiresAt < new Date()
    ) {
      return "Activation token expired";
    }
  }

  if (emailType === "recovery") {
    if (account.status !== "active") {
      return `Account status is '${account.status}', recovery email no longer applicable`;
    }
    const recoveryToken = await db.passwordResetToken.findFirst({
      where: { tokenHash: computedHash, usedAt: null },
      select: { expiresAt: true },
    });
    if (!recoveryToken) {
      return "Recovery token consumed or not found";
    }
    if (recoveryToken.expiresAt < new Date()) {
      return "Recovery token expired";
    }
  }

  return null;
}
