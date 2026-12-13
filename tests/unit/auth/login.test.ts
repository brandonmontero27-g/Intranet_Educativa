import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockCookieStore,
  mockTx,
  mockTransaction,
  mockFindUnique,
  mockUpdate,
  mockCreate,
} = vi.hoisted(() => {
  const fn = vi.fn;
  const mockCookieStore = { set: fn(), get: fn(), delete: fn() };
  const mockTx = {
    userAccount: { update: fn() },
    session: { create: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockCookieStore,
    mockTx,
    mockTransaction: fn(),
    mockFindUnique: fn(),
    mockUpdate: fn(),
    mockCreate: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    userAccount: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
    loginAttempt: { create: (...args: unknown[]) => mockCreate(...args) },
  },
}));

vi.mock("@/lib/security/hash", () => ({
  hashPassword: vi.fn().mockResolvedValue("$argon2id$dummy-hash"),
  verifyPassword: vi.fn(),
}));

vi.mock("@/lib/security/token", () => ({
  generateToken: vi.fn().mockReturnValue("mock-session-token"),
  hashToken: vi.fn().mockReturnValue("hashed-token"),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(mockCookieStore),
}));

import { login } from "@/modules/auth/services/login";
import { verifyPassword } from "@/lib/security/hash";

const validInput = { email: "user@test.com", password: "SecureP@ss1" };

function makeAccount(overrides: Record<string, unknown> = {}) {
  return {
    id: "user-1",
    email: "user@test.com",
    passwordHash: "$argon2id$hashed",
    status: "active",
    failedLoginAttempts: 0,
    lockedUntil: null,
    ...overrides,
  };
}

describe("login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockCreate.mockResolvedValue({});
    mockTx.userAccount.update.mockResolvedValue({});
    mockTx.session.create.mockResolvedValue({});
  });

  describe("generic error on all failure paths (anti-enumeration)", () => {
    it("returns INVALID_CREDENTIALS when account not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await login(validInput, "1.2.3.4");

      expect(result).toEqual({
        success: false,
        error: ErrorCodes.INVALID_CREDENTIALS,
      });
    });

    it("returns INVALID_CREDENTIALS when account is deactivated", async () => {
      mockFindUnique.mockResolvedValue(makeAccount({ status: "deactivated" }));

      const result = await login(validInput, "1.2.3.4");

      expect(result).toEqual({
        success: false,
        error: ErrorCodes.INVALID_CREDENTIALS,
      });
    });

    it("returns INVALID_CREDENTIALS when account is pending_activation", async () => {
      mockFindUnique.mockResolvedValue(
        makeAccount({ status: "pending_activation" })
      );

      const result = await login(validInput, "1.2.3.4");

      expect(result).toEqual({
        success: false,
        error: ErrorCodes.INVALID_CREDENTIALS,
      });
    });

    it("returns INVALID_CREDENTIALS when passwordHash is null", async () => {
      mockFindUnique.mockResolvedValue(makeAccount({ passwordHash: null }));

      const result = await login(validInput, "1.2.3.4");

      expect(result).toEqual({
        success: false,
        error: ErrorCodes.INVALID_CREDENTIALS,
      });
    });

    it("returns INVALID_CREDENTIALS when password is wrong", async () => {
      mockFindUnique.mockResolvedValue(makeAccount());
      vi.mocked(verifyPassword).mockResolvedValue(false);

      const result = await login(validInput, "1.2.3.4");

      expect(result).toEqual({
        success: false,
        error: ErrorCodes.INVALID_CREDENTIALS,
      });
    });
  });

  describe("rate limiting — progressive lockout", () => {
    it("returns INVALID_CREDENTIALS when account is locked (generic per contract)", async () => {
      const lockedUntil = new Date(Date.now() + 60_000);
      mockFindUnique.mockResolvedValue(
        makeAccount({ lockedUntil, failedLoginAttempts: 5 })
      );

      const result = await login(validInput, "1.2.3.4");

      expect(result).toEqual({
        success: false,
        error: ErrorCodes.INVALID_CREDENTIALS,
      });
    });

    it("allows login when lock has expired", async () => {
      const lockedUntil = new Date(Date.now() - 1000);
      mockFindUnique.mockResolvedValue(
        makeAccount({ lockedUntil, failedLoginAttempts: 5 })
      );
      vi.mocked(verifyPassword).mockResolvedValue(true);

      const result = await login(validInput, "1.2.3.4");

      expect(result.success).toBe(true);
    });

    it("sets lockedUntil after reaching MAX_FAILED_ATTEMPTS", async () => {
      mockFindUnique.mockResolvedValue(makeAccount({ failedLoginAttempts: 4 }));
      vi.mocked(verifyPassword).mockResolvedValue(false);

      await login(validInput, "1.2.3.4");

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            failedLoginAttempts: 5,
            lockedUntil: expect.any(Date),
          }),
        })
      );
    });

    it("does not set lockedUntil before reaching threshold", async () => {
      mockFindUnique.mockResolvedValue(makeAccount({ failedLoginAttempts: 3 }));
      vi.mocked(verifyPassword).mockResolvedValue(false);

      await login(validInput, "1.2.3.4");

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { failedLoginAttempts: 4 },
        })
      );
    });

    it("escalates lockout duration on repeated lockout cycles", async () => {
      mockFindUnique.mockResolvedValue(makeAccount({ failedLoginAttempts: 9 }));
      vi.mocked(verifyPassword).mockResolvedValue(false);

      await login(validInput, "1.2.3.4");

      const updateCall = mockUpdate.mock.calls[0] as [
        { data: { lockedUntil: Date } },
      ];
      const lockDuration =
        updateCall[0].data.lockedUntil.getTime() - Date.now();
      expect(lockDuration).toBeGreaterThan(60_000);
      expect(lockDuration).toBeLessThanOrEqual(5 * 60_000 + 1000);
    });
  });

  describe("successful login", () => {
    beforeEach(() => {
      mockFindUnique.mockResolvedValue(makeAccount());
      vi.mocked(verifyPassword).mockResolvedValue(true);
    });

    it("returns ok on valid credentials", async () => {
      const result = await login(validInput, "1.2.3.4");
      expect(result).toEqual({ success: true, data: undefined });
    });

    it("creates a new session in the transaction", async () => {
      await login(validInput, "1.2.3.4");

      expect(mockTx.session.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: "user-1",
          tokenHash: "hashed-token",
          ipAddress: "1.2.3.4",
          expiresAt: expect.any(Date),
          lastActiveAt: expect.any(Date),
        }),
      });
    });

    it("sets session cookie with correct options", async () => {
      await login(validInput);

      expect(mockCookieStore.set).toHaveBeenCalledWith(
        "session_token",
        "mock-session-token",
        expect.objectContaining({
          httpOnly: true,
          sameSite: "lax",
          path: "/",
        })
      );
    });

    it("resets failedLoginAttempts when account had previous failures", async () => {
      mockFindUnique.mockResolvedValue(makeAccount({ failedLoginAttempts: 3 }));

      await login(validInput, "1.2.3.4");

      expect(mockTx.userAccount.update).toHaveBeenCalledWith({
        where: { id: "user-1" },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    });

    it("does not reset failedLoginAttempts when already zero", async () => {
      await login(validInput, "1.2.3.4");

      expect(mockTx.userAccount.update).not.toHaveBeenCalled();
    });

    it("generates new session token per login (session fixation mitigation)", async () => {
      const { generateToken } = await import("@/lib/security/token");
      vi.mocked(generateToken).mockReturnValueOnce("token-a");
      await login(validInput, "1.2.3.4");
      expect(generateToken).toHaveBeenCalled();
    });
  });

  describe("login attempt logging", () => {
    it("records failed attempt on invalid credentials", async () => {
      mockFindUnique.mockResolvedValue(null);

      await login(validInput, "1.2.3.4");

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: "user@test.com",
          ipAddress: "1.2.3.4",
          success: false,
          failureReason: "invalid_credentials",
        }),
      });
    });

    it("records successful attempt on valid login", async () => {
      mockFindUnique.mockResolvedValue(makeAccount());
      vi.mocked(verifyPassword).mockResolvedValue(true);

      await login(validInput, "1.2.3.4");

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: "user@test.com",
          success: true,
          failureReason: null,
        }),
      });
    });

    it("records rate_limited when account is locked", async () => {
      mockFindUnique.mockResolvedValue(
        makeAccount({ lockedUntil: new Date(Date.now() + 60_000) })
      );

      await login(validInput, "1.2.3.4");

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          failureReason: "rate_limited",
        }),
      });
    });
  });
});
