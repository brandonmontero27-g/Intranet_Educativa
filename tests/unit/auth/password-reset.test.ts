import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTx, mockTransaction, mockFindUnique, mockUpdateMany } = vi.hoisted(
  () => {
    const fn = vi.fn;
    const mockTx = {
      passwordResetToken: { create: fn() },
      emailDelivery: { create: fn() },
      auditLog: { create: fn() },
    };
    return {
      mockTx,
      mockTransaction: fn(),
      mockFindUnique: fn(),
      mockUpdateMany: fn(),
    };
  }
);

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    userAccount: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
    emailDelivery: {
      updateMany: (...args: unknown[]) => mockUpdateMany(...args),
    },
  },
}));

vi.mock("@/lib/security/token", () => ({
  generateToken: vi.fn().mockReturnValue("reset-token-plain"),
  hashToken: vi.fn().mockReturnValue("reset-token-hashed"),
  encryptTokenPayload: vi.fn().mockReturnValue(Buffer.from("encrypted")),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { requestPasswordReset } from "@/modules/auth/services/password-reset";

describe("requestPasswordReset", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.passwordResetToken.create.mockResolvedValue({});
    mockTx.emailDelivery.create.mockResolvedValue({});
    mockUpdateMany.mockResolvedValue({ count: 1 });
  });

  it("returns ok even when account does not exist (anti-enumeration)", async () => {
    mockFindUnique.mockResolvedValue(null);

    const result = await requestPasswordReset(
      { email: "nobody@test.com" },
      null
    );

    expect(result).toEqual({ success: true, data: undefined });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("returns ok when account is deactivated (anti-enumeration)", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "deactivated",
      email: "user@test.com",
    });

    const result = await requestPasswordReset({ email: "user@test.com" }, null);

    expect(result).toEqual({ success: true, data: undefined });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("creates token and email delivery in transaction for active account", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      email: "user@test.com",
    });

    await requestPasswordReset({ email: "user@test.com" }, null);

    expect(mockTx.passwordResetToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        tokenHash: "reset-token-hashed",
        expiresAt: expect.any(Date),
      }),
    });

    expect(mockTx.emailDelivery.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        emailType: "recovery",
        recipientEmail: "user@test.com",
        status: "pending",
        idempotencyKey: expect.any(String),
      }),
    });
  });

  it("sends email via adapter when provided", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      email: "user@test.com",
    });

    const mockAdapter = {
      sendEmail: vi.fn().mockResolvedValue({ externalId: "ext-1" }),
    };

    await requestPasswordReset({ email: "user@test.com" }, mockAdapter);

    expect(mockAdapter.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "user@test.com",
        subject: expect.stringContaining("Recuperación"),
        idempotencyKey: expect.any(String),
      })
    );
  });

  it("updates delivery status to sent on successful email send", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      email: "user@test.com",
    });

    const mockAdapter = {
      sendEmail: vi.fn().mockResolvedValue({ externalId: "ext-1" }),
    };

    await requestPasswordReset({ email: "user@test.com" }, mockAdapter);

    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "sent",
          externalId: "ext-1",
        }),
      })
    );
  });

  it("updates delivery status to failed on email send error", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      email: "user@test.com",
    });

    const mockAdapter = {
      sendEmail: vi.fn().mockRejectedValue(new Error("SMTP timeout")),
    };

    await requestPasswordReset({ email: "user@test.com" }, mockAdapter);

    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "failed",
          lastError: "SMTP timeout",
          retryCount: 1,
        }),
      })
    );
  });

  it("sets token expiry to 1 hour", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      email: "user@test.com",
    });

    const before = Date.now();
    await requestPasswordReset({ email: "user@test.com" }, null);
    const after = Date.now();

    const createCall = mockTx.passwordResetToken.create.mock.calls[0] as [
      { data: { expiresAt: Date } },
    ];
    const expiresAt = createCall[0].data.expiresAt.getTime();
    const oneHour = 60 * 60 * 1000;

    expect(expiresAt).toBeGreaterThanOrEqual(before + oneHour);
    expect(expiresAt).toBeLessThanOrEqual(after + oneHour);
  });
});
