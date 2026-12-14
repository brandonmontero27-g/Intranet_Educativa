import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockFindUnique,
  mockFindFirst,
  mockCreate,
  mockUpdateMany,
  mockUpdate,
  mockTx,
  mockTransaction,
} = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    emailDelivery: { create: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockFindUnique: fn(),
    mockFindFirst: fn(),
    mockCreate: fn(),
    mockUpdateMany: fn(),
    mockUpdate: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    userAccount: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
    emailDelivery: {
      findFirst: (...args: unknown[]) => mockFindFirst(...args),
      create: (...args: unknown[]) => mockCreate(...args),
      updateMany: (...args: unknown[]) => mockUpdateMany(...args),
    },
  },
}));

vi.mock("@/lib/security/token", () => ({
  generateToken: vi.fn().mockReturnValue("new-token-hex"),
  hashToken: vi.fn().mockReturnValue("new-token-hash"),
  encryptTokenPayload: vi.fn().mockReturnValue(Buffer.from("encrypted")),
  decryptTokenPayload: vi.fn().mockReturnValue("decrypted-token"),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { resendActivationEmail } from "@/modules/auth/services/resend-activation";

describe("resendActivationEmail — idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.emailDelivery.create.mockResolvedValue({ id: "ed-1" });
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("creates new EmailDelivery with new idempotency_key for resend (not a retry)", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      status: "pending_activation",
      activationTokenHash: "existing-hash",
      activationExpiresAt: new Date(Date.now() + 100000),
    });
    mockFindFirst.mockResolvedValue({
      tokenPayloadEncrypted: Buffer.from("encrypted-data"),
    });
    mockUpdateMany.mockResolvedValue({ count: 0 });

    const result = await resendActivationEmail(
      { userId: "user-1" },
      "actor-1",
      null
    );

    expect(result.success).toBe(true);
    expect(mockTx.emailDelivery.create).toHaveBeenCalledOnce();
    const createCall = mockTx.emailDelivery.create.mock.calls[0]![0];
    expect(createCall.data.idempotencyKey).toBeDefined();
    expect(createCall.data.emailType).toBe("activation");
  });

  it("generates new token when existing is expired", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      status: "pending_activation",
      activationTokenHash: "old-hash",
      activationExpiresAt: new Date(Date.now() - 1000),
    });
    mockUpdate.mockResolvedValue({});
    mockUpdateMany.mockResolvedValue({ count: 0 });

    const result = await resendActivationEmail(
      { userId: "user-1" },
      "actor-1",
      null
    );

    expect(result.success).toBe(true);
    expect(mockUpdate).toHaveBeenCalled();
  });

  it("rejects resend for non-pending account", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      email: "test@example.com",
      status: "active",
      activationTokenHash: null,
      activationExpiresAt: null,
    });

    const result = await resendActivationEmail(
      { userId: "user-1" },
      "actor-1",
      null
    );

    expect(result.success).toBe(false);
  });
});
