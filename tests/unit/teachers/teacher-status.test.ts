import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const { mockTeacherFindUnique, mockTx, mockTransaction } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    teacherProfile: { findUnique: fn(), update: fn(), findFirst: fn() },
    staffProfile: { findFirst: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockTeacherFindUnique: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    teacherProfile: {
      findUnique: (...args: unknown[]) => mockTeacherFindUnique(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { changeTeacherStatus } from "@/modules/teachers/services/status";

describe("changeTeacherStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.teacherProfile.update.mockResolvedValue({});
  });

  it("transitions active → inactive", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findFirst.mockResolvedValue(null);
    mockTx.staffProfile.findFirst.mockResolvedValue(null);

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "inactive", reason: "Renuncia" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.noActiveProfiles).toBe(true);
    }
  });

  it("transitions active → on_leave", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "on_leave", reason: "Licencia médica" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("transitions inactive → active", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "inactive",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findUnique.mockResolvedValue({
      id: "t-1",
      status: "inactive",
      personId: "p-1",
      version: 1,
    });

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "active", reason: "Reincorporación" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("transitions on_leave → active", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "on_leave",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findUnique.mockResolvedValue({
      id: "t-1",
      status: "on_leave",
      personId: "p-1",
      version: 1,
    });

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "active", reason: "Fin de licencia" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("rejects invalid transition active → active", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "active", reason: "N/A" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
    }
  });

  it("rejects invalid transition inactive → on_leave", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "inactive",
      personId: "p-1",
      version: 1,
    });

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "on_leave", reason: "N/A" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
    }
  });

  it("fails when teacher not found", async () => {
    mockTeacherFindUnique.mockResolvedValue(null);

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "inactive", reason: "Test" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });

  it("returns noActiveProfiles: false when other active profiles exist", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      personId: "p-1",
      version: 1,
    });
    mockTx.teacherProfile.findFirst.mockResolvedValue({ id: "t-other" });
    mockTx.staffProfile.findFirst.mockResolvedValue(null);

    const result = await changeTeacherStatus(
      { teacherId: "t-1", newStatus: "inactive", reason: "Renuncia" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.noActiveProfiles).toBeUndefined();
    }
  });
});
