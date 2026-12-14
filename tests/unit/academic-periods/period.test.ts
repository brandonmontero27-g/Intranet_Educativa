import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockFindUnique, mockCreate, mockTx, mockTransaction } = vi.hoisted(
  () => {
    const fn = vi.fn;
    const mockTx = {
      $queryRaw: fn(),
      academicPeriod: { update: fn(), findUnique: fn() },
      studentSectionAssociation: { updateMany: fn() },
      teacherSectionAssignment: { updateMany: fn() },
      tutoringAssignment: { updateMany: fn() },
      auditLog: { create: fn() },
    };
    return {
      mockFindUnique: fn(),
      mockCreate: fn(),
      mockTx,
      mockTransaction: fn(),
    };
  }
);

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    institution: { findUnique: vi.fn().mockResolvedValue({ id: "inst-1" }) },
    academicPeriod: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      create: (...args: unknown[]) => mockCreate(...args),
      findMany: vi.fn().mockResolvedValue([]),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { Prisma } from "@prisma/client";
import {
  createAcademicPeriod,
  activateAcademicPeriod,
  closeAcademicPeriod,
} from "@/modules/academic-periods/services/period";

describe("createAcademicPeriod", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates a period with status planned", async () => {
    mockCreate.mockResolvedValue({ id: "period-1" });

    const result = await createAcademicPeriod(
      {
        institutionId: "inst-1",
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      "user-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.periodId).toBe("period-1");
    }
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: "2027" }),
      })
    );
  });

  it("fails when institution not found", async () => {
    const { prisma } = await import("@/lib/db/client");
    vi.mocked(prisma.institution.findUnique).mockResolvedValueOnce(null);

    const result = await createAcademicPeriod(
      {
        institutionId: "missing",
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("NOT_FOUND");
  });
});

describe("activateAcademicPeriod", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
  });

  it("activates a planned period", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "planned",
      version: 1,
    });
    mockTx.academicPeriod.update.mockResolvedValue({});
    mockTx.auditLog.create.mockResolvedValue({ id: "audit-1" });

    const result = await activateAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(true);
    expect(mockTx.academicPeriod.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "active" }),
      })
    );
  });

  it("rejects activation of non-planned period", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "closed",
      version: 1,
    });

    const result = await activateAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("INVALID_STATUS_TRANSITION");
  });

  it("rejects when another period is already active (P2002)", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "planned",
      version: 1,
    });
    const p2002 = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed",
      { code: "P2002", clientVersion: "6.0.0" }
    );
    mockTransaction.mockRejectedValueOnce(p2002);

    const result = await activateAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("ANOTHER_PERIOD_ACTIVE");
  });

  it("returns NOT_FOUND for missing period", async () => {
    mockFindUnique.mockResolvedValue(null);

    const result = await activateAcademicPeriod(
      { periodId: "missing" },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("NOT_FOUND");
  });

  it("returns VERSION_CONFLICT on P2025", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "planned",
      version: 1,
    });
    const p2025 = new Prisma.PrismaClientKnownRequestError("Record not found", {
      code: "P2025",
      clientVersion: "6.0.0",
    });
    mockTransaction.mockRejectedValueOnce(p2025);

    const result = await activateAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("VERSION_CONFLICT");
  });
});

describe("closeAcademicPeriod", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.academicPeriod.findUnique.mockResolvedValue({
      status: "active",
      version: 2,
    });
  });

  it("closes active period and auto-finalizes associations", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "active",
      version: 2,
    });
    mockTx.studentSectionAssociation.updateMany.mockResolvedValue({
      count: 3,
    });
    mockTx.teacherSectionAssignment.updateMany.mockResolvedValue({
      count: 2,
    });
    mockTx.tutoringAssignment.updateMany.mockResolvedValue({ count: 1 });
    mockTx.academicPeriod.update.mockResolvedValue({});
    mockTx.auditLog.create.mockResolvedValue({ id: "audit-1" });

    const result = await closeAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.studentAssociations).toBe(3);
      expect(result.data.teacherAssignments).toBe(2);
      expect(result.data.tutoringAssignments).toBe(1);
    }
  });

  it("auto-finalizes zero associations when none exist", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "active",
      version: 1,
    });
    mockTx.academicPeriod.findUnique.mockResolvedValue({
      status: "active",
      version: 1,
    });
    mockTx.studentSectionAssociation.updateMany.mockResolvedValue({
      count: 0,
    });
    mockTx.teacherSectionAssignment.updateMany.mockResolvedValue({
      count: 0,
    });
    mockTx.tutoringAssignment.updateMany.mockResolvedValue({ count: 0 });
    mockTx.academicPeriod.update.mockResolvedValue({});
    mockTx.auditLog.create.mockResolvedValue({ id: "audit-1" });

    const result = await closeAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.studentAssociations).toBe(0);
      expect(result.data.teacherAssignments).toBe(0);
      expect(result.data.tutoringAssignments).toBe(0);
    }
  });

  it("rejects closing a non-active period", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "planned",
      version: 1,
    });

    const result = await closeAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("PERIOD_NOT_ACTIVE");
  });

  it("rejects closing already-closed period", async () => {
    mockFindUnique.mockResolvedValue({
      id: "period-1",
      status: "closed",
      version: 3,
    });

    const result = await closeAcademicPeriod(
      { periodId: "period-1" },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("PERIOD_NOT_ACTIVE");
  });
});
