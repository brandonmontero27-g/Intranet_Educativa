import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import {
  generateToken,
  hashToken,
  encryptTokenPayload,
} from "@/lib/security/token";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { UserAccountResult } from "@/modules/identity/types";
import type { CreateUserAccountInput } from "@/modules/identity/validators/account";
import type { EmailAdapter } from "@/lib/email/adapter";

const ACTIVATION_TOKEN_EXPIRY_MS = 48 * 60 * 60 * 1000;
const MAX_EMAIL_RETRIES = 3;

export async function createUserAccount(
  input: CreateUserAccountInput,
  actorUserId: string,
  emailAdapter: EmailAdapter | null
): Promise<ActionResult<UserAccountResult>> {
  const person = await prisma.person.findUnique({
    where: { id: input.personId },
    include: { userAccount: { select: { id: true } } },
  });

  if (!person) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (person.userAccount) {
    return fail(ErrorCodes.PERSON_HAS_ACCOUNT);
  }

  const emailExists = await prisma.userAccount.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (emailExists) {
    return fail(ErrorCodes.EMAIL_EXISTS);
  }

  const roles = await prisma.role.findMany({
    where: { id: { in: input.roleIds } },
    select: { id: true, name: true },
  });

  if (roles.length !== input.roleIds.length) {
    return fail(ErrorCodes.NOT_FOUND);
  }

  if (roles.some((r) => r.name === "superadmin")) {
    return fail(ErrorCodes.FORBIDDEN);
  }

  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + ACTIVATION_TOKEN_EXPIRY_MS);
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

  try {
    const result = await prisma.$transaction(async (tx) => {
      const account = await tx.userAccount.create({
        data: {
          personId: input.personId,
          email: input.email,
          status: "pending_activation",
          activationTokenHash: tokenHash,
          activationExpiresAt: expiresAt,
        },
      });

      for (const role of roles) {
        await tx.userRole.create({
          data: {
            userId: account.id,
            roleId: role.id,
            assignedBy: actorUserId,
            assignedAt: new Date(),
          },
        });
      }

      await tx.emailDelivery.create({
        data: {
          userId: account.id,
          emailType: "activation",
          recipientEmail: input.email,
          status: "pending",
          maxRetries: MAX_EMAIL_RETRIES,
          idempotencyKey,
          tokenPayloadEncrypted,
        },
      });

      await logAudit({
        userId: actorUserId,
        operation: "account.create",
        entityType: "UserAccount",
        entityId: account.id,
        afterValue: {
          email: input.email,
          status: "pending_activation",
          roles: roles.map((r) => r.name),
          personId: input.personId,
        },
        reason: "Creación de cuenta de usuario",
        tx,
      });

      return { userId: account.id };
    });

    if (emailAdapter) {
      const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";
      const activationUrl = `${baseUrl}/activar-cuenta?token=${token}`;

      try {
        const emailResult = await emailAdapter.sendEmail({
          to: input.email,
          subject: "Activación de cuenta — Intranet Educativa",
          html: `<p>Se ha creado una cuenta para usted en la Intranet Educativa.</p>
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

    return ok(result);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = error.meta?.target;
      if (Array.isArray(target) && target.includes("email")) {
        return fail(ErrorCodes.EMAIL_EXISTS);
      }
      if (Array.isArray(target) && target.includes("person_id")) {
        return fail(ErrorCodes.PERSON_HAS_ACCOUNT);
      }
    }
    throw error;
  }
}
