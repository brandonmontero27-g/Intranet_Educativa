import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const { mockStudentFindUnique, mockTx, mockTransaction } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    studentProfile: { findUnique: fn(), update: fn() },
    studentStateTransition: { create: fn() },
    studentSectionAssociation: { findFirst: fn(), update: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockStudentFindUnique: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    studentProfile: {
      findUnique: (...args: unknown[]) => mockStudentFindUnique(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { changeStudentStatus } from "@/modules/students/services/student-status";

describe("changeStudentStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.studentProfile.update.mockResolvedValue({});
    mockTx.studentStateTransition.create.mockResolvedValue({});
  });

  it("transitions active → withdrawn", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);

    const result = await changeStudentStatus(
      { studentId: "s-1", newStatus: "withdrawn", reason: "Retiro voluntario" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("transitions active → transferred", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);

    const result = await changeStudentStatus(
      { studentId: "s-1", newStatus: "transferred", reason: "Traslado" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("transitions active → graduated", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);

    const result = await changeStudentStatus(
      { studentId: "s-1", newStatus: "graduated", reason: "Completó estudios" },
      "actor-1"
    );

    expect(result.success).toBe(true);
  });

  it("auto-closes active section association on status change", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue({
      id: "assoc-1",
      sectionId: "sec-1",
      section: { name: "A" },
    });
    mockTx.studentSectionAssociation.update.mockResolvedValue({});

    const result = await changeStudentStatus(
      { studentId: "s-1", newStatus: "withdrawn", reason: "Retiro" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.closedAssociation).toBeDefined();
      expect(result.data.closedAssociation!.sectionName).toBe("A");
    }
    expect(mockTx.studentSectionAssociation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "assoc-1" },
        data: expect.objectContaining({
          endDate: expect.any(Date),
          endReason: expect.stringContaining("withdrawn"),
        }),
      })
    );
  });

  it("creates state transition record", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);

    await changeStudentStatus(
      { studentId: "s-1", newStatus: "graduated", reason: "Completó" },
      "actor-1"
    );

    expect(mockTx.studentStateTransition.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          studentId: "s-1",
          fromStatus: "active",
          toStatus: "graduated",
          reason: "Completó",
          changedBy: "actor-1",
        }),
      })
    );
  });

  it("rejects invalid transition withdrawn → active", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "withdrawn",
      version: 1,
    });

    const result = await changeStudentStatus(
      {
        studentId: "s-1",
        newStatus: "active" as "withdrawn",
        reason: "Reactivar",
      },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
  });

  it("rejects invalid transition graduated → withdrawn", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "graduated",
      version: 1,
    });

    const result = await changeStudentStatus(
      { studentId: "s-1", newStatus: "withdrawn", reason: "Retiro" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
  });

  it("rejects when student not found", async () => {
    mockStudentFindUnique.mockResolvedValue(null);

    const result = await changeStudentStatus(
      { studentId: "s-99", newStatus: "withdrawn", reason: "Test" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("uses FOR UPDATE lock on student profile", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "s-1",
      status: "active",
      version: 1,
    });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);

    await changeStudentStatus(
      { studentId: "s-1", newStatus: "withdrawn", reason: "Test" },
      "actor-1"
    );

    expect(mockTx.$queryRaw).toHaveBeenCalled();
  });
});
