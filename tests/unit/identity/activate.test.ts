import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTransaction, mockQueryRaw, mockFindFirst, mockUpdateMany } =
  vi.hoisted(() => {
    const fn = vi.fn;
    return {
      mockTransaction: fn(),
      mockQueryRaw: fn(),
      mockFindFirst: fn(),
      mockUpdateMany: fn(),
    };
  });

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

vi.mock("@/lib/security/token", () => ({
  hashToken: vi.fn().mockReturnValue("hashed-token"),
}));

vi.mock("@/lib/security/hash", () => ({
  hashPassword: vi.fn().mockResolvedValue("$argon2id$hashed"),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { activateAccount } from "@/modules/auth/services/activate";

describe("activateAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: Record<string, unknown>) => Promise<unknown>) => {
        const tx = {
          $queryRaw: mockQueryRaw,
          userAccount: { findFirst: mockFindFirst },
          emailDelivery: { updateMany: mockUpdateMany },
          auditLog: { create: vi.fn().mockResolvedValue({ id: "a-1" }) },
        };
        return fn(tx);
      }
    );
  });

  it("activates account with valid token", async () => {
    mockQueryRaw.mockResolvedValue([
      { id: "user-1", person_id: "person-1", email: "test@example.com" },
    ]);
    mockUpdateMany.mockResolvedValue({ count: 1 });

    const result = await activateAccount({
      token: "valid-token",
      password: "SecureP@ss1",
    });

    expect(result.success).toBe(true);
    expect(mockQueryRaw).toHaveBeenCalledOnce();
    expect(mockUpdateMany).toHaveBeenCalled();
  });

  it("rejects invalid token", async () => {
    mockQueryRaw.mockResolvedValue([]);
    mockFindFirst.mockResolvedValue(null);

    await expect(
      activateAccount({ token: "invalid-token", password: "SecureP@ss1" })
    ).rejects.toThrow("Token invalid");
  });

  it("rejects expired token", async () => {
    mockQueryRaw.mockResolvedValue([]);
    mockFindFirst.mockResolvedValue({
      status: "pending_activation",
      activationExpiresAt: new Date(Date.now() - 1000),
    });

    await expect(
      activateAccount({ token: "expired-token", password: "SecureP@ss1" })
    ).rejects.toThrow("Token expired");
  });

  it("concurrent calls — only first succeeds (token atomicity)", async () => {
    let callCount = 0;
    mockQueryRaw.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return [
          { id: "user-1", person_id: "person-1", email: "test@example.com" },
        ];
      }
      return [];
    });
    mockUpdateMany.mockResolvedValue({ count: 1 });
    mockFindFirst.mockResolvedValue({
      status: "active",
      activationExpiresAt: null,
    });

    const results = await Promise.allSettled([
      activateAccount({ token: "token-1", password: "SecureP@ss1" }),
      activateAccount({ token: "token-1", password: "SecureP@ss1" }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
  });
});
