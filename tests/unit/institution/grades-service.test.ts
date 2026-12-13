import { describe, it, expect, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { ErrorCodes } from "@/lib/errors";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    grade: { create: fn(), update: fn(), delete: fn() },
    section: { findMany: fn(), deleteMany: fn() },
    auditLog: { create: fn() },
  };
  const mockPrisma = {
    $transaction: fn(),
    educationLevel: { findUnique: fn() },
    grade: { findUnique: fn() },
  };
  return { mockTx, mockPrisma };
});

vi.mock("@/lib/db/client", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import {
  createGrade,
  deactivateGrade,
} from "@/modules/institution/services/grades";
import { logAudit } from "@/modules/audit/services/audit-log";

const userId = "user-1";

describe("createGrade", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockPrisma.educationLevel.findUnique.mockResolvedValue({
      id: "lev-1",
      isEnabled: true,
    });
    mockTx.grade.create.mockResolvedValue({
      id: "grade-1",
      name: "1°",
      educationLevelId: "lev-1",
      displayOrder: 0,
    });
  });

  it("creates grade when level exists and is enabled", async () => {
    const result = await createGrade(
      { educationLevelId: "lev-1", name: "1°", displayOrder: 0 },
      userId
    );

    expect(result).toEqual({ success: true, data: { gradeId: "grade-1" } });
  });

  it("rejects when education level not found", async () => {
    mockPrisma.educationLevel.findUnique.mockResolvedValue(null);

    const result = await createGrade(
      { educationLevelId: "lev-missing", name: "1°", displayOrder: 0 },
      userId
    );

    expect(result).toEqual({ success: false, error: ErrorCodes.NOT_FOUND });
  });

  it("rejects when education level is disabled", async () => {
    mockPrisma.educationLevel.findUnique.mockResolvedValue({
      id: "lev-1",
      isEnabled: false,
    });

    const result = await createGrade(
      { educationLevelId: "lev-1", name: "1°", displayOrder: 0 },
      userId
    );

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.LEVEL_DISABLED,
    });
  });

  it("catches P2002 as DUPLICATE_GRADE (unique constraint on name within level)", async () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint",
      {
        code: "P2002",
        clientVersion: "6.0.0",
      }
    );
    mockTx.grade.create.mockRejectedValue(prismaError);

    const result = await createGrade(
      { educationLevelId: "lev-1", name: "1°", displayOrder: 0 },
      userId
    );

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.DUPLICATE_GRADE,
    });
  });

  it("logs audit within transaction", async () => {
    await createGrade(
      { educationLevelId: "lev-1", name: "1°", displayOrder: 0 },
      userId
    );

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.create_grade",
        entityType: "Grade",
        tx: mockTx,
      })
    );
  });
});

describe("deactivateGrade", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
  });

  it("returns NOT_FOUND when grade does not exist", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue(null);

    const result = await deactivateGrade({ gradeId: "missing" }, userId);

    expect(result).toEqual({ success: false, error: ErrorCodes.NOT_FOUND });
  });

  it("physically deletes grade and its sections when no history exists", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue({
      id: "grade-1",
      name: "1°",
      isActive: true,
    });
    mockTx.section.findMany.mockResolvedValue([
      {
        studentSectionAssociations: [],
        teacherSectionAssignments: [],
        tutoringAssignments: [],
      },
    ]);

    const result = await deactivateGrade({ gradeId: "grade-1" }, userId);

    expect(result).toEqual({
      success: true,
      data: { operation: "deleted" },
    });
    expect(mockTx.section.deleteMany).toHaveBeenCalledWith({
      where: { gradeId: "grade-1" },
    });
    expect(mockTx.grade.delete).toHaveBeenCalledWith({
      where: { id: "grade-1" },
    });
    expect(mockTx.grade.update).not.toHaveBeenCalled();
  });

  it("deactivates (sets isActive=false) when sections have history (FR-INS-005)", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue({
      id: "grade-1",
      name: "1°",
      isActive: true,
    });
    mockTx.section.findMany.mockResolvedValue([
      {
        studentSectionAssociations: [{ id: "assoc-1" }],
        teacherSectionAssignments: [],
        tutoringAssignments: [],
      },
    ]);

    const result = await deactivateGrade({ gradeId: "grade-1" }, userId);

    expect(result).toEqual({
      success: true,
      data: { operation: "deactivated" },
    });
    expect(mockTx.grade.update).toHaveBeenCalledWith({
      where: { id: "grade-1" },
      data: { isActive: false },
    });
    expect(mockTx.grade.delete).not.toHaveBeenCalled();
  });

  it("logs appropriate audit operation based on history", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue({
      id: "grade-1",
      name: "1°",
      isActive: true,
    });
    mockTx.section.findMany.mockResolvedValue([
      {
        studentSectionAssociations: [{ id: "assoc-1" }],
        teacherSectionAssignments: [],
        tutoringAssignments: [],
      },
    ]);

    await deactivateGrade({ gradeId: "grade-1" }, userId);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.deactivate_grade",
        afterValue: { isActive: false },
      })
    );
  });

  it("logs delete operation when no history", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue({
      id: "grade-1",
      name: "1°",
      isActive: true,
    });
    mockTx.section.findMany.mockResolvedValue([]);

    await deactivateGrade({ gradeId: "grade-1" }, userId);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.delete_grade",
        afterValue: undefined,
      })
    );
  });
});
