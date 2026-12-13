import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const { mockTx, mockTransaction } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $executeRaw: fn(),
    userAccount: { count: fn(), create: fn() },
    person: { create: fn() },
    role: { findUnique: fn() },
    userRole: { create: fn() },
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
  hashPassword: vi.fn().mockResolvedValue("$argon2id$hashed"),
}));

vi.mock("@/lib/security/constant-time", () => ({
  constantTimeEqual: vi.fn((a: string, b: string) => a === b),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { initializeSuperAdmin } from "@/modules/auth/services/initialize";
import { logAudit } from "@/modules/audit/services/audit-log";

const validInput = {
  initSecret: "correct-secret",
  email: "admin@test.com",
  password: "SecureP@ss123",
  firstName: "Admin",
  lastName: "User",
  documentType: "dni" as const,
  documentNumber: "12345678",
  birthDate: new Date("1990-01-01"),
};

describe("initializeSuperAdmin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.INIT_SECRET = "correct-secret";

    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => {
        return fn(mockTx);
      }
    );

    mockTx.$executeRaw.mockResolvedValue(0);
    mockTx.userAccount.count.mockResolvedValue(0);
    mockTx.person.create.mockResolvedValue({ id: "person-1" });
    mockTx.role.findUnique.mockResolvedValue({
      id: "role-superadmin",
      name: "superadmin",
    });
    mockTx.userAccount.create.mockResolvedValue({ id: "user-1" });
    mockTx.userRole.create.mockResolvedValue({});
  });

  afterEach(() => {
    delete process.env.INIT_SECRET;
  });

  it("fails when INIT_SECRET env var is not set", async () => {
    delete process.env.INIT_SECRET;

    const result = await initializeSuperAdmin(validInput);

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.INVALID_INIT_SECRET,
    });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("fails when provided secret does not match env secret", async () => {
    const result = await initializeSuperAdmin({
      ...validInput,
      initSecret: "wrong-secret",
    });

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.INVALID_INIT_SECRET,
    });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("acquires advisory lock within the transaction", async () => {
    await initializeSuperAdmin(validInput);

    expect(mockTx.$executeRaw).toHaveBeenCalled();
  });

  it("rejects when user accounts already exist (system already initialized)", async () => {
    mockTx.userAccount.count.mockResolvedValue(1);

    const result = await initializeSuperAdmin(validInput);

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.SYSTEM_ALREADY_INITIALIZED,
    });
  });

  it("creates Person → UserAccount → UserRole atomically on success", async () => {
    const result = await initializeSuperAdmin(validInput);

    expect(result).toEqual({ success: true, data: { userId: "user-1" } });

    expect(mockTx.person.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        institutionId: null,
        firstNames: "Admin",
        lastNames: "User",
        documentType: "dni",
        documentNumber: "12345678",
      }),
    });

    expect(mockTx.userAccount.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        personId: "person-1",
        email: "admin@test.com",
        status: "active",
      }),
    });

    expect(mockTx.userRole.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        roleId: "role-superadmin",
        assignedBy: "user-1",
      }),
    });
  });

  it("throws when superadmin role is not found in DB (seed not run)", async () => {
    mockTx.role.findUnique.mockResolvedValue(null);

    await expect(initializeSuperAdmin(validInput)).rejects.toThrow(
      "Role superadmin not found — run seed first"
    );
  });

  it("logs audit within the transaction context", async () => {
    await initializeSuperAdmin(validInput);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "system.initialize",
        entityType: "UserAccount",
        entityId: "user-1",
        tx: mockTx,
      })
    );
  });

  it("uses serializable isolation level", async () => {
    await initializeSuperAdmin(validInput);

    expect(mockTransaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel: "Serializable",
        timeout: 10000,
      })
    );
  });
});
