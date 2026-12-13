import { describe, it, expect, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { ErrorCodes } from "@/lib/errors";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    section: { create: fn(), update: fn(), delete: fn(), findUnique: fn() },
    auditLog: { create: fn() },
  };
  const mockPrisma = {
    $transaction: fn(),
    grade: { findUnique: fn() },
    section: { findUnique: fn() },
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
  createSection,
  deactivateSection,
} from "@/modules/institution/services/sections";
import { logAudit } from "@/modules/audit/services/audit-log";

const userId = "user-1";

describe("createSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockPrisma.grade.findUnique.mockResolvedValue({
      id: "grade-1",
      isActive: true,
      educationLevel: { isEnabled: true },
    });
    mockTx.section.create.mockResolvedValue({
      id: "sec-1",
      name: "A",
      gradeId: "grade-1",
    });
  });

  it("creates section when grade is active and level is enabled", async () => {
    const result = await createSection(
      { gradeId: "grade-1", name: "A" },
      userId
    );

    expect(result).toEqual({ success: true, data: { sectionId: "sec-1" } });
  });

  it("rejects when grade not found", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue(null);

    const result = await createSection(
      { gradeId: "missing", name: "A" },
      userId
    );

    expect(result).toEqual({ success: false, error: ErrorCodes.NOT_FOUND });
  });

  it("rejects when grade is inactive", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue({
      id: "grade-1",
      isActive: false,
      educationLevel: { isEnabled: true },
    });

    const result = await createSection(
      { gradeId: "grade-1", name: "A" },
      userId
    );

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.LEVEL_DISABLED,
    });
  });

  it("rejects when education level is disabled (hierarchy validation)", async () => {
    mockPrisma.grade.findUnique.mockResolvedValue({
      id: "grade-1",
      isActive: true,
      educationLevel: { isEnabled: false },
    });

    const result = await createSection(
      { gradeId: "grade-1", name: "A" },
      userId
    );

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.LEVEL_DISABLED,
    });
  });

  it("catches P2002 as DUPLICATE_SECTION", async () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint",
      {
        code: "P2002",
        clientVersion: "6.0.0",
      }
    );
    mockTx.section.create.mockRejectedValue(prismaError);

    const result = await createSection(
      { gradeId: "grade-1", name: "A" },
      userId
    );

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.DUPLICATE_SECTION,
    });
  });

  it("logs audit within transaction", async () => {
    await createSection({ gradeId: "grade-1", name: "A" }, userId);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.create_section",
        entityType: "Section",
        tx: mockTx,
      })
    );
  });
});

describe("deactivateSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
  });

  it("returns NOT_FOUND when section does not exist", async () => {
    mockPrisma.section.findUnique.mockResolvedValue(null);

    const result = await deactivateSection({ sectionId: "missing" }, userId);

    expect(result).toEqual({ success: false, error: ErrorCodes.NOT_FOUND });
  });

  it("physically deletes section when no history exists", async () => {
    mockPrisma.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
    });
    mockTx.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
      studentSectionAssociations: [],
      teacherSectionAssignments: [],
      tutoringAssignments: [],
    });

    const result = await deactivateSection({ sectionId: "sec-1" }, userId);

    expect(result).toEqual({
      success: true,
      data: { operation: "deleted" },
    });
    expect(mockTx.section.delete).toHaveBeenCalledWith({
      where: { id: "sec-1" },
    });
    expect(mockTx.section.update).not.toHaveBeenCalled();
  });

  it("deactivates (sets isActive=false) when history exists (FR-INS-005)", async () => {
    mockPrisma.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
    });
    mockTx.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
      studentSectionAssociations: [{ id: "assoc-1" }],
      teacherSectionAssignments: [],
      tutoringAssignments: [],
    });

    const result = await deactivateSection({ sectionId: "sec-1" }, userId);

    expect(result).toEqual({
      success: true,
      data: { operation: "deactivated" },
    });
    expect(mockTx.section.update).toHaveBeenCalledWith({
      where: { id: "sec-1" },
      data: { isActive: false },
    });
    expect(mockTx.section.delete).not.toHaveBeenCalled();
  });

  it("detects history from teacherSectionAssignments", async () => {
    mockPrisma.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
    });
    mockTx.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
      studentSectionAssociations: [],
      teacherSectionAssignments: [{ id: "assign-1" }],
      tutoringAssignments: [],
    });

    await deactivateSection({ sectionId: "sec-1" }, userId);

    expect(mockTx.section.update).toHaveBeenCalledWith({
      where: { id: "sec-1" },
      data: { isActive: false },
    });
  });

  it("detects history from tutoringAssignments", async () => {
    mockPrisma.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
    });
    mockTx.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
      studentSectionAssociations: [],
      teacherSectionAssignments: [],
      tutoringAssignments: [{ id: "tutor-1" }],
    });

    await deactivateSection({ sectionId: "sec-1" }, userId);

    expect(mockTx.section.update).toHaveBeenCalledWith({
      where: { id: "sec-1" },
      data: { isActive: false },
    });
  });

  it("logs deactivate audit when history exists", async () => {
    mockPrisma.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
    });
    mockTx.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
      studentSectionAssociations: [{ id: "assoc-1" }],
      teacherSectionAssignments: [],
      tutoringAssignments: [],
    });

    await deactivateSection({ sectionId: "sec-1" }, userId);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.deactivate_section",
        afterValue: { isActive: false },
      })
    );
  });

  it("logs delete audit when no history", async () => {
    mockPrisma.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
    });
    mockTx.section.findUnique.mockResolvedValue({
      id: "sec-1",
      name: "A",
      isActive: true,
      studentSectionAssociations: [],
      teacherSectionAssignments: [],
      tutoringAssignments: [],
    });

    await deactivateSection({ sectionId: "sec-1" }, userId);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.delete_section",
        afterValue: undefined,
      })
    );
  });
});
