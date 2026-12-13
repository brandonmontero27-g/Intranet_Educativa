import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
  vi,
} from "vitest";
import {
  getTestPrisma,
  setupTestDatabase,
  cleanupTestDatabase,
  disconnectTestDatabase,
} from "../helpers/db";

const testPrisma = getTestPrisma();

vi.mock("@/lib/db/client", () => ({
  prisma: getTestPrisma(),
}));

vi.mock("@/lib/security/hash", async () => {
  const actual = await vi.importActual<typeof import("@/lib/security/hash")>(
    "@/lib/security/hash"
  );
  return actual;
});

const mockCookieStore = vi.hoisted(() => {
  const fn = vi.fn;
  return { set: fn(), get: fn(), delete: fn() };
});

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(mockCookieStore),
  headers: vi.fn().mockResolvedValue(new Map()),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { login } from "@/modules/auth/services/login";
import { resetPassword } from "@/modules/auth/services/reset-password";
import { requestPasswordReset } from "@/modules/auth/services/password-reset";
import { hashPassword } from "@/lib/security/hash";
import { logAudit } from "@/modules/audit/services/audit-log";

beforeAll(async () => {
  await setupTestDatabase();
  await cleanupTestDatabase();
}, 30000);

afterEach(async () => {
  await cleanupTestDatabase();
  vi.clearAllMocks();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

async function createActiveUser(
  email: string,
  password: string
): Promise<string> {
  const passwordHash = await hashPassword(password);
  const person = await testPrisma.person.create({
    data: {
      institutionId: null,
      firstNames: "Test",
      lastNames: "User",
      documentType: "dni",
      documentNumber: `${Date.now()}`.slice(-8),
      birthDate: new Date("1990-01-15"),
    },
  });

  const user = await testPrisma.userAccount.create({
    data: {
      personId: person.id,
      email,
      passwordHash,
      status: "active",
    },
  });

  return user.id;
}

describe("Auth integration — login flow", () => {
  it("creates session in DB on successful login", async () => {
    await createActiveUser("test@example.com", "SecureP@ss1");

    const result = await login(
      { email: "test@example.com", password: "SecureP@ss1" },
      "127.0.0.1"
    );

    expect(result.success).toBe(true);

    const sessions = await testPrisma.session.findMany({
      where: { user: { email: "test@example.com" } },
    });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.ipAddress).toBe("127.0.0.1");
  });

  it("records login attempt in DB", async () => {
    await createActiveUser("log@example.com", "SecureP@ss1");

    await login(
      { email: "log@example.com", password: "SecureP@ss1" },
      "10.0.0.1"
    );

    const attempts = await testPrisma.loginAttempt.findMany({
      where: { email: "log@example.com" },
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]!.success).toBe(true);
  });

  it("records failed login attempt for wrong password", async () => {
    await createActiveUser("fail@example.com", "SecureP@ss1");

    await login(
      { email: "fail@example.com", password: "WrongPass1!" },
      "10.0.0.1"
    );

    const attempts = await testPrisma.loginAttempt.findMany({
      where: { email: "fail@example.com" },
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]!.success).toBe(false);
  });

  it("increments failedLoginAttempts on wrong password", async () => {
    await createActiveUser("lockme@example.com", "SecureP@ss1");

    for (let i = 0; i < 3; i++) {
      await login(
        { email: "lockme@example.com", password: "Wrong!" },
        "10.0.0.1"
      );
    }

    const account = await testPrisma.userAccount.findUnique({
      where: { email: "lockme@example.com" },
    });
    expect(account!.failedLoginAttempts).toBe(3);
  });

  it("locks account after 5 failed attempts and sets lockedUntil", async () => {
    await createActiveUser("lock5@example.com", "SecureP@ss1");

    for (let i = 0; i < 5; i++) {
      await login(
        { email: "lock5@example.com", password: "Wrong!" },
        "10.0.0.1"
      );
    }

    const account = await testPrisma.userAccount.findUnique({
      where: { email: "lock5@example.com" },
    });
    expect(account!.failedLoginAttempts).toBe(5);
    expect(account!.lockedUntil).not.toBeNull();
    expect(account!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
  });

  it("resets failedLoginAttempts on successful login", async () => {
    const userId = await createActiveUser("reset@example.com", "SecureP@ss1");

    await testPrisma.userAccount.update({
      where: { id: userId },
      data: { failedLoginAttempts: 3 },
    });

    await login(
      { email: "reset@example.com", password: "SecureP@ss1" },
      "10.0.0.1"
    );

    const account = await testPrisma.userAccount.findUnique({
      where: { email: "reset@example.com" },
    });
    expect(account!.failedLoginAttempts).toBe(0);
  });
});

describe("Auth integration — password reset flow", () => {
  it("creates reset token and email delivery record", async () => {
    await createActiveUser("recovery@example.com", "OldP@ssw0rd");

    const result = await requestPasswordReset(
      { email: "recovery@example.com" },
      null
    );

    expect(result.success).toBe(true);

    const tokens = await testPrisma.passwordResetToken.findMany({
      where: { user: { email: "recovery@example.com" } },
    });
    expect(tokens).toHaveLength(1);
    expect(tokens[0]!.usedAt).toBeNull();

    const deliveries = await testPrisma.emailDelivery.findMany({
      where: { user: { email: "recovery@example.com" } },
    });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]!.emailType).toBe("recovery");
  });

  it("does not create token for non-existent email (anti-enumeration)", async () => {
    const result = await requestPasswordReset(
      { email: "ghost@example.com" },
      null
    );

    expect(result.success).toBe(true);

    const tokens = await testPrisma.passwordResetToken.findMany();
    expect(tokens).toHaveLength(0);
  });

  it("atomic token consumption — resetPassword invalidates all sessions", async () => {
    const userId = await createActiveUser("atomic@example.com", "OldP@ssw0rd");

    await testPrisma.session.createMany({
      data: [
        {
          userId,
          tokenHash: "session-hash-1",
          expiresAt: new Date(Date.now() + 86400000),
          lastActiveAt: new Date(),
        },
        {
          userId,
          tokenHash: "session-hash-2",
          expiresAt: new Date(Date.now() + 86400000),
          lastActiveAt: new Date(),
        },
      ],
    });

    const { generateToken, hashToken } = await import("@/lib/security/token");
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    await testPrisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    const result = await resetPassword({
      token: rawToken,
      newPassword: "NewSecure@1",
    });

    expect(result.success).toBe(true);

    const sessions = await testPrisma.session.findMany({
      where: { userId },
    });
    expect(sessions).toHaveLength(0);

    const usedToken = await testPrisma.passwordResetToken.findFirst({
      where: { tokenHash },
    });
    expect(usedToken!.usedAt).not.toBeNull();
  });

  it("rejects already-used token", async () => {
    const userId = await createActiveUser("reuse@example.com", "OldP@ssw0rd");

    const { generateToken, hashToken } = await import("@/lib/security/token");
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    await testPrisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
        usedAt: new Date(),
      },
    });

    const result = await resetPassword({
      token: rawToken,
      newPassword: "NewSecure@1",
    });

    expect(result).toEqual({ success: false, error: "TOKEN_INVALID" });
  });

  it("rejects expired token", async () => {
    const userId = await createActiveUser("expired@example.com", "OldP@ssw0rd");

    const { generateToken, hashToken } = await import("@/lib/security/token");
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    await testPrisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    const result = await resetPassword({
      token: rawToken,
      newPassword: "NewSecure@1",
    });

    expect(result).toEqual({ success: false, error: "TOKEN_INVALID" });
  });

  it("allows login with new password after reset", async () => {
    const userId = await createActiveUser("newpw@example.com", "OldP@ssw0rd");

    const { generateToken, hashToken } = await import("@/lib/security/token");
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    await testPrisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    await resetPassword({
      token: rawToken,
      newPassword: "BrandNewP@ss1",
    });

    const result = await login(
      { email: "newpw@example.com", password: "BrandNewP@ss1" },
      "127.0.0.1"
    );

    expect(result.success).toBe(true);
  });
});

describe("Auth integration — concurrent token consumption (H04)", () => {
  it("exactly one resetPassword succeeds when two run concurrently with the same token", async () => {
    const userId = await createActiveUser(
      "concurrent@example.com",
      "OldP@ssw0rd"
    );

    await testPrisma.session.createMany({
      data: [
        {
          userId,
          tokenHash: "concurrent-session-1",
          expiresAt: new Date(Date.now() + 86400000),
          lastActiveAt: new Date(),
        },
        {
          userId,
          tokenHash: "concurrent-session-2",
          expiresAt: new Date(Date.now() + 86400000),
          lastActiveAt: new Date(),
        },
      ],
    });

    const { generateToken, hashToken } = await import("@/lib/security/token");
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    await testPrisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    const results = await Promise.allSettled([
      resetPassword({ token: rawToken, newPassword: "ConcurrentA@1" }),
      resetPassword({ token: rawToken, newPassword: "ConcurrentB@1" }),
    ]);

    const successes = results.filter(
      (r) => r.status === "fulfilled" && r.value.success
    );
    const nonSuccesses = results.filter(
      (r) =>
        r.status === "rejected" ||
        (r.status === "fulfilled" && !r.value.success)
    );

    expect(successes).toHaveLength(1);
    expect(nonSuccesses).toHaveLength(1);

    const token = await testPrisma.passwordResetToken.findFirst({
      where: { tokenHash },
    });
    expect(token!.usedAt).not.toBeNull();

    const sessions = await testPrisma.session.findMany({
      where: { userId },
    });
    expect(sessions).toHaveLength(0);
  });

  it("rollback on failure — password, token, sessions unchanged if transaction fails mid-way", async () => {
    const userId = await createActiveUser(
      "rollback@example.com",
      "OriginalP@ss1"
    );

    await testPrisma.session.createMany({
      data: [
        {
          userId,
          tokenHash: "rollback-session-1",
          expiresAt: new Date(Date.now() + 86400000),
          lastActiveAt: new Date(),
        },
        {
          userId,
          tokenHash: "rollback-session-2",
          expiresAt: new Date(Date.now() + 86400000),
          lastActiveAt: new Date(),
        },
      ],
    });

    const { generateToken, hashToken } = await import("@/lib/security/token");
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    await testPrisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    vi.mocked(logAudit).mockRejectedValueOnce(
      new Error("Simulated audit failure — test-only")
    );

    await expect(
      resetPassword({ token: rawToken, newPassword: "NewP@ss1" })
    ).rejects.toThrow("Simulated audit failure");

    const token = await testPrisma.passwordResetToken.findFirst({
      where: { tokenHash },
    });
    expect(token!.usedAt).toBeNull();

    const sessions = await testPrisma.session.findMany({
      where: { userId },
    });
    expect(sessions).toHaveLength(2);

    const originalPasswordWorks = await login(
      { email: "rollback@example.com", password: "OriginalP@ss1" },
      "127.0.0.1"
    );
    expect(originalPasswordWorks.success).toBe(true);
  });
});
