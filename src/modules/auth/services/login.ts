import { prisma } from "@/lib/db/client";
import { hashPassword, verifyPassword } from "@/lib/security/hash";
import { generateToken, hashToken } from "@/lib/security/token";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { LoginInput } from "@/modules/auth/validators/auth";
import { cookies } from "next/headers";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATIONS_MS: number[] = [
  1 * 60 * 1000,
  5 * 60 * 1000,
  15 * 60 * 1000,
];
const SESSION_MAX_DURATION_MS = 24 * 60 * 60 * 1000;

let dummyHash: string | null = null;
async function getDummyHash(): Promise<string> {
  if (!dummyHash) {
    dummyHash = await hashPassword("dummy-password-for-timing");
  }
  return dummyHash;
}

function getLockoutDuration(failedAttempts: number): number {
  const index = Math.min(
    Math.floor((failedAttempts - MAX_FAILED_ATTEMPTS) / MAX_FAILED_ATTEMPTS),
    LOCKOUT_DURATIONS_MS.length - 1
  );
  return LOCKOUT_DURATIONS_MS[Math.max(0, index)] ?? LOCKOUT_DURATIONS_MS[0]!;
}

export async function login(
  input: LoginInput,
  ipAddress?: string | null
): Promise<ActionResult<void>> {
  const account = await prisma.userAccount.findUnique({
    where: { email: input.email },
  });

  if (!account) {
    await verifyPassword(await getDummyHash(), input.password);
    await recordAttempt(input.email, ipAddress, false, "invalid_credentials");
    return fail(ErrorCodes.INVALID_CREDENTIALS);
  }

  if (account.lockedUntil && account.lockedUntil > new Date()) {
    await recordAttempt(input.email, ipAddress, false, "rate_limited");
    return fail(ErrorCodes.INVALID_CREDENTIALS);
  }

  if (account.status === "deactivated") {
    await recordAttempt(input.email, ipAddress, false, "account_deactivated");
    return fail(ErrorCodes.INVALID_CREDENTIALS);
  }

  if (account.status === "pending_activation") {
    await recordAttempt(input.email, ipAddress, false, "account_pending");
    return fail(ErrorCodes.INVALID_CREDENTIALS);
  }

  if (!account.passwordHash) {
    await recordAttempt(input.email, ipAddress, false, "invalid_credentials");
    return fail(ErrorCodes.INVALID_CREDENTIALS);
  }

  const passwordValid = await verifyPassword(
    account.passwordHash,
    input.password
  );

  if (!passwordValid) {
    const newFailedCount = account.failedLoginAttempts + 1;
    const updateData: { failedLoginAttempts: number; lockedUntil?: Date } = {
      failedLoginAttempts: newFailedCount,
    };

    if (newFailedCount >= MAX_FAILED_ATTEMPTS) {
      const lockoutMs = getLockoutDuration(newFailedCount);
      updateData.lockedUntil = new Date(Date.now() + lockoutMs);
    }

    await prisma.userAccount.update({
      where: { id: account.id },
      data: updateData,
    });

    await recordAttempt(input.email, ipAddress, false, "invalid_credentials");
    return fail(ErrorCodes.INVALID_CREDENTIALS);
  }

  const token = generateToken();
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_DURATION_MS);

  await prisma.$transaction(async (tx) => {
    if (account.failedLoginAttempts > 0 || account.lockedUntil) {
      await tx.userAccount.update({
        where: { id: account.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    await tx.session.create({
      data: {
        userId: account.id,
        tokenHash,
        ipAddress: ipAddress ?? null,
        expiresAt,
        lastActiveAt: now,
      },
    });

    await logAudit({
      userId: account.id,
      operation: "account.login",
      entityType: "Session",
      entityId: account.id,
      afterValue: { ip: ipAddress ?? null },
      reason: "Inicio de sesión exitoso",
      tx,
    });
  });

  await recordAttempt(input.email, ipAddress, true, null);

  const cookieStore = await cookies();
  cookieStore.set("session_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_MAX_DURATION_MS / 1000),
  });

  return ok(undefined);
}

async function recordAttempt(
  email: string,
  ipAddress: string | null | undefined,
  success: boolean,
  failureReason: string | null
): Promise<void> {
  await prisma.loginAttempt.create({
    data: {
      email,
      ipAddress: ipAddress ?? null,
      success,
      failureReason,
    },
  });
}
