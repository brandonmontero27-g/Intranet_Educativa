import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTx, mockTransaction } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    userAccount: { update: fn() },
    session: { deleteMany: fn() },
    emailDelivery: { updateMany: fn() },
    auditLog: { create: fn() },
  };
  return { mockTx, mockTransaction: fn() };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

vi.mock("@/lib/security/hash", () => ({
  hashPassword: vi.fn().mockResolvedValue("$argon2id$new-hash"),
}));

vi.mock("@/lib/security/token", () => ({
  hashToken: vi.fn().mockReturnValue("hashed-reset-token"),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { resetPassword } from "@/modules/auth/services/reset-password";
import { logAudit } from "@/modules/audit/services/audit-log";

const validInput = { token: "valid-token", newPassword: "NewSecure@1" };

describe("resetPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.userAccount.update.mockResolvedValue({});
    mockTx.session.deleteMany.mockResolvedValue({ count: 2 });
    mockTx.emailDelivery.updateMany.mockResolvedValue({ count: 1 });
  });

  it("returns TOKEN_INVALID when no token is consumed (expired/used)", async () => {
    mockTx.$queryRaw.mockResolvedValue([]);

    const result = await resetPassword(validInput);

    expect(result).toEqual({ success: false, error: "TOKEN_INVALID" });
  });

  it("atomically consumes token via UPDATE...RETURNING", async () => {
    mockTx.$queryRaw.mockResolvedValue([{ id: "token-1", user_id: "user-1" }]);

    await resetPassword(validInput);

    expect(mockTx.$queryRaw).toHaveBeenCalled();
  });

  it("updates password hash on valid token", async () => {
    mockTx.$queryRaw.mockResolvedValue([{ id: "token-1", user_id: "user-1" }]);

    await resetPassword(validInput);

    expect(mockTx.userAccount.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { passwordHash: "$argon2id$new-hash" },
    });
  });

  it("deletes all sessions for the user (invalidate all sessions)", async () => {
    mockTx.$queryRaw.mockResolvedValue([{ id: "token-1", user_id: "user-1" }]);

    await resetPassword(validInput);

    expect(mockTx.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });
  });

  it("clears tokenPayloadEncrypted from email deliveries", async () => {
    mockTx.$queryRaw.mockResolvedValue([{ id: "token-1", user_id: "user-1" }]);

    await resetPassword(validInput);

    expect(mockTx.emailDelivery.updateMany).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        emailType: "recovery",
        tokenPayloadEncrypted: { not: null },
      },
      data: { tokenPayloadEncrypted: null },
    });
  });

  it("logs audit with correct operation", async () => {
    mockTx.$queryRaw.mockResolvedValue([{ id: "token-1", user_id: "user-1" }]);

    await resetPassword(validInput);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        operation: "account.password_reset",
        entityType: "UserAccount",
        entityId: "user-1",
        tx: mockTx,
      })
    );
  });

  it("returns ok on successful reset", async () => {
    mockTx.$queryRaw.mockResolvedValue([{ id: "token-1", user_id: "user-1" }]);

    const result = await resetPassword(validInput);

    expect(result).toEqual({ success: true, data: undefined });
  });

  it("re-throws unexpected errors (not TokenInvalidError)", async () => {
    mockTx.$queryRaw.mockRejectedValue(new Error("DB connection lost"));

    await expect(resetPassword(validInput)).rejects.toThrow(
      "DB connection lost"
    );
  });
});
