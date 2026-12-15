import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const { mockStaffFindUnique, mockTx, mockTransaction } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    staffProfile: { findUnique: fn(), update: fn(), findFirst: fn() },
    teacherProfile: { findFirst: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockStaffFindUnique: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    staffProfile: {
      findUnique: (...args: unknown[]) => mockStaffFindUnique(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { changeStaffStatus } from "@/modules/teachers/services/status";

describe("changeStaffStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.staffProfile.update.mockResolvedValue({});
  });

  it("transitions active → inactive", async () => {
    mockStaffFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.staffProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findFirst.mockResolvedValue(null);
    mockTx.staffProfile.findFirst.mockResolvedValue(null);

    const result = await changeStaffStatus(
      { staffId: "s-1", newStatus: "inactive", reason: "Renuncia" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.noActiveProfiles).toBe(true);
    }
  });

  it("transitions active → on_leave", async () => {
    mockStaffFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.staffProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });

    const result = await changeStaffStatus(
      { staffId: "s-1", newStatus: "on_leave", reason: "Licencia" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("transitions inactive → active", async () => {
    mockStaffFindUnique.mockResolvedValue({
      id: "s-1",
      status: "inactive",
      personId: "p-1",
      version: 1,
    });
    mockTx.staffProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "inactive",
      personId: "p-1",
      version: 1,
    });

    const result = await changeStaffStatus(
      { staffId: "s-1", newStatus: "active", reason: "Reincorporación" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("rejects invalid transition inactive → on_leave", async () => {
    mockStaffFindUnique.mockResolvedValue({
      id: "s-1",
      status: "inactive",
      personId: "p-1",
      version: 1,
    });

    const result = await changeStaffStatus(
      { staffId: "s-1", newStatus: "on_leave", reason: "N/A" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
    }
  });

  it("fails when staff not found", async () => {
    mockStaffFindUnique.mockResolvedValue(null);

    const result = await changeStaffStatus(
      { staffId: "s-1", newStatus: "inactive", reason: "Test" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });
});
