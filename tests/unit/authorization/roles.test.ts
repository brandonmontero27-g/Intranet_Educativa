import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockFindUnique,
  mockRoleFindUnique,
  mockUserRoleFindMany,
  mockTx,
  mockTransaction,
} = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    userRole: {
      findFirst: fn(),
      findMany: fn(),
      create: fn(),
      update: fn(),
    },
    userAccount: { update: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockFindUnique: fn(),
    mockRoleFindUnique: fn(),
    mockUserRoleFindMany: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    userAccount: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
    role: {
      findUnique: (...args: unknown[]) => mockRoleFindUnique(...args),
    },
    userRole: {
      findMany: (...args: unknown[]) => mockUserRoleFindMany(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { assignRole, revokeRole } from "@/modules/authorization/services/roles";

describe("assignRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("assigns role successfully", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "docente",
      displayName: "Docente",
    });
    mockUserRoleFindMany.mockResolvedValue([]);
    mockTx.userRole.findFirst.mockResolvedValue(null);
    mockTx.userRole.create.mockResolvedValue({ id: "ur-new" });

    const result = await assignRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.userRoleId).toBe("ur-new");
    }
  });

  it("rejects duplicate role assignment (ROLE_ALREADY_ASSIGNED)", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "docente",
      displayName: "Docente",
    });
    mockUserRoleFindMany.mockResolvedValue([{ role: { name: "docente" } }]);
    mockTx.userRole.findFirst.mockResolvedValue({ id: "ur-existing" });

    const result = await assignRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.ROLE_ALREADY_ASSIGNED);
    }
  });

  it("fails if user not found", async () => {
    mockFindUnique.mockResolvedValue(null);
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "docente",
      displayName: "Docente",
    });

    const result = await assignRole(
      { userId: "user-99", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });

  it("fails if role not found", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue(null);

    const result = await assignRole(
      { userId: "user-1", roleId: "role-99" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });

  it("blocks superadmin role assignment (H01 privilege escalation)", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-sa",
      name: "superadmin",
      displayName: "Superadministrador",
    });

    const result = await assignRole(
      { userId: "user-1", roleId: "role-sa" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.FORBIDDEN);
    }
    expect(mockTransaction).not.toHaveBeenCalled();
  });
});

describe("revokeRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.userRole.update.mockResolvedValue({});
    mockTx.userAccount.update.mockResolvedValue({});
  });

  it("revokes role successfully when user has multiple roles", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "docente",
      displayName: "Docente",
    });
    mockTx.userRole.findMany.mockResolvedValue([
      { id: "ur-1", roleId: "role-1", role: { name: "docente" } },
      { id: "ur-2", roleId: "role-2", role: { name: "tutor" } },
    ]);

    const result = await revokeRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    expect(mockTx.userRole.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ur-1" },
        data: expect.objectContaining({ revokedBy: "actor-1" }),
      })
    );
  });

  it("rejects revoking the last role of an active account (FR-ROL-006)", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "docente",
      displayName: "Docente",
    });
    mockTx.userRole.findMany.mockResolvedValue([
      { id: "ur-1", roleId: "role-1", role: { name: "docente" } },
    ]);

    const result = await revokeRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.LAST_ROLE_ACTIVE_ACCOUNT);
    }
  });

  it("allows revoking last role of deactivated account", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "deactivated" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "docente",
      displayName: "Docente",
    });
    mockTx.userRole.findMany.mockResolvedValue([
      { id: "ur-1", roleId: "role-1", role: { name: "docente" } },
    ]);

    const result = await revokeRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("rejects revoking the last superadmin (LAST_SUPERADMIN)", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "superadmin",
      displayName: "Superadministrador",
    });
    mockTx.userRole.findMany.mockResolvedValue([
      { id: "ur-1", roleId: "role-1", role: { name: "superadmin" } },
      { id: "ur-2", roleId: "role-2", role: { name: "director" } },
    ]);
    mockTx.$queryRaw.mockResolvedValue([{ cnt: BigInt(1) }]);

    const result = await revokeRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.LAST_SUPERADMIN);
    }
  });

  it("allows revoking superadmin when others exist", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "superadmin",
      displayName: "Superadministrador",
    });
    mockTx.userRole.findMany.mockResolvedValue([
      { id: "ur-1", roleId: "role-1", role: { name: "superadmin" } },
      { id: "ur-2", roleId: "role-2", role: { name: "director" } },
    ]);
    mockTx.$queryRaw.mockResolvedValue([{ cnt: BigInt(2) }]);

    const result = await revokeRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("fails if target role not assigned to user", async () => {
    mockFindUnique.mockResolvedValue({ id: "user-1", status: "active" });
    mockRoleFindUnique.mockResolvedValue({
      id: "role-1",
      name: "docente",
      displayName: "Docente",
    });
    mockTx.userRole.findMany.mockResolvedValue([
      { id: "ur-2", roleId: "role-2", role: { name: "tutor" } },
    ]);

    const result = await revokeRole(
      { userId: "user-1", roleId: "role-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });
});
