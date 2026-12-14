import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockFindUnique, mockFindMany, mockTransaction, mockTx } = vi.hoisted(
  () => {
    const fn = vi.fn;
    const mockTx = {
      userAccount: { create: fn() },
      userRole: { create: fn() },
      emailDelivery: { create: fn() },
      auditLog: { create: fn() },
    };
    return {
      mockFindUnique: fn(),
      mockFindMany: fn(),
      mockTransaction: fn(),
      mockTx,
    };
  }
);

vi.mock("@/lib/db/client", () => ({
  prisma: {
    person: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
    userAccount: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    role: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    emailDelivery: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  },
}));

vi.mock("@/lib/security/token", () => ({
  generateToken: vi.fn().mockReturnValue("test-token"),
  hashToken: vi.fn().mockReturnValue("test-hash"),
  encryptTokenPayload: vi.fn().mockReturnValue(Buffer.from("encrypted")),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { createUserAccount } from "@/modules/auth/services/user-account";

describe("createUserAccount — O04 role assignment guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.userAccount.create.mockResolvedValue({ id: "new-account-1" });
    mockTx.userRole.create.mockResolvedValue({});
    mockTx.emailDelivery.create.mockResolvedValue({});
  });

  it("rejects superadmin role assignment with FORBIDDEN", async () => {
    mockFindUnique.mockResolvedValue({
      id: "person-1",
      userAccount: null,
    });
    mockFindMany.mockResolvedValue([{ id: "role-sa", name: "superadmin" }]);

    const result = await createUserAccount(
      { personId: "person-1", email: "test@example.com", roleIds: ["role-sa"] },
      "actor-1",
      null
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("FORBIDDEN");
    }
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("rejects when roleIds include superadmin among valid roles", async () => {
    mockFindUnique.mockResolvedValue({
      id: "person-1",
      userAccount: null,
    });
    mockFindMany.mockResolvedValue([
      { id: "role-admin", name: "admin" },
      { id: "role-sa", name: "superadmin" },
    ]);

    const result = await createUserAccount(
      {
        personId: "person-1",
        email: "test@example.com",
        roleIds: ["role-admin", "role-sa"],
      },
      "actor-1",
      null
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("FORBIDDEN");
    }
  });

  it("allows valid non-superadmin role assignment", async () => {
    mockFindUnique.mockResolvedValue({
      id: "person-1",
      userAccount: null,
    });
    mockFindMany.mockResolvedValue([{ id: "role-admin", name: "admin" }]);

    const result = await createUserAccount(
      {
        personId: "person-1",
        email: "test@example.com",
        roleIds: ["role-admin"],
      },
      "actor-1",
      null
    );

    expect(result.success).toBe(true);
  });

  it("rejects non-existent roleIds with NOT_FOUND", async () => {
    mockFindUnique.mockResolvedValue({
      id: "person-1",
      userAccount: null,
    });
    mockFindMany.mockResolvedValue([]);

    const result = await createUserAccount(
      {
        personId: "person-1",
        email: "test@example.com",
        roleIds: ["fake-role"],
      },
      "actor-1",
      null
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("NOT_FOUND");
    }
  });

  it("rejects partial roleIds match (some valid, some not) with NOT_FOUND", async () => {
    mockFindUnique.mockResolvedValue({
      id: "person-1",
      userAccount: null,
    });
    mockFindMany.mockResolvedValue([{ id: "role-admin", name: "admin" }]);

    const result = await createUserAccount(
      {
        personId: "person-1",
        email: "test@example.com",
        roleIds: ["role-admin", "nonexistent"],
      },
      "actor-1",
      null
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("NOT_FOUND");
    }
  });
});
