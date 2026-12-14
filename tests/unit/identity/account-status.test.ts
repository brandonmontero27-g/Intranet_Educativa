import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const { mockFindUnique, mockCount, mockTx, mockTransaction } = vi.hoisted(
  () => {
    const fn = vi.fn;
    const mockTx = {
      userAccount: { update: fn() },
      session: { deleteMany: fn() },
      auditLog: { create: fn() },
    };
    return {
      mockFindUnique: fn(),
      mockCount: fn(),
      mockTx,
      mockTransaction: fn(),
    };
  }
);

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    userAccount: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      count: (...args: unknown[]) => mockCount(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import {
  deactivateUserAccount,
  reactivateUserAccount,
} from "@/modules/auth/services/account-status";

describe("deactivateUserAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.userAccount.update.mockResolvedValue({});
    mockTx.session.deleteMany.mockResolvedValue({ count: 0 });
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("deactivates an active account", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      version: 1,
      userRoles: [{ role: { name: "docente" } }],
    });

    const result = await deactivateUserAccount(
      { userId: "user-1", reason: "admin" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    expect(mockTx.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });
  });

  it("rejects deactivation of last superadmin (FR-AUT-014)", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      version: 1,
      userRoles: [{ role: { name: "superadmin" } }],
    });
    mockCount.mockResolvedValue(1);

    const result = await deactivateUserAccount(
      { userId: "user-1", reason: "admin" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.LAST_SUPERADMIN);
    }
  });

  it("rejects deactivation of non-active account", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "deactivated",
      version: 1,
      userRoles: [],
    });

    const result = await deactivateUserAccount(
      { userId: "user-1", reason: "admin" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
    }
  });
});

describe("reactivateUserAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.userAccount.update.mockResolvedValue({});
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("reactivates a deactivated account", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "deactivated",
      version: 1,
    });

    const result = await reactivateUserAccount({ userId: "user-1" }, "actor-1");

    expect(result.success).toBe(true);
  });

  it("rejects reactivation of active account", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      status: "active",
      version: 1,
    });

    const result = await reactivateUserAccount({ userId: "user-1" }, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
    }
  });
});
