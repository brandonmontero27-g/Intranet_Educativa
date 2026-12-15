import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockTeacherFindUnique,
  mockSectionFindUnique,
  mockPeriodFindFirst,
  mockTx,
  mockTransaction,
} = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    academicPeriod: { findUnique: fn() },
    teacherProfile: { findUnique: fn() },
    teacherSectionAssignment: { findFirst: fn(), create: fn(), update: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockTeacherFindUnique: fn(),
    mockSectionFindUnique: fn(),
    mockPeriodFindFirst: fn(),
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
    section: {
      findUnique: (...args: unknown[]) => mockSectionFindUnique(...args),
    },
    academicPeriod: {
      findFirst: (...args: unknown[]) => mockPeriodFindFirst(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import {
  assignTeacherToSection,
  reassignTeacherSection,
  removeTeacherFromSection,
} from "@/modules/teachers/services/assignment";

describe("assignTeacherToSection", () => {
  const validInput = { teacherId: "t-1", sectionId: "sec-1" };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("assigns teacher to section successfully", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      institutionId: "inst-1",
    });
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "inst-1" } },
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.teacherProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.teacherSectionAssignment.findFirst.mockResolvedValue(null);
    mockTx.teacherSectionAssignment.create.mockResolvedValue({
      id: "assign-1",
    });

    const result = await assignTeacherToSection(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.assignmentId).toBe("assign-1");
    }
  });

  it("fails when teacher not found", async () => {
    mockTeacherFindUnique.mockResolvedValue(null);
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "inst-1" } },
    });

    const result = await assignTeacherToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.TEACHER_NOT_FOUND);
    }
  });

  it("fails when teacher not active", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "inactive",
      institutionId: "inst-1",
    });
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "inst-1" } },
    });

    const result = await assignTeacherToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.TEACHER_NOT_ACTIVE);
    }
  });

  it("fails when section not active", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      institutionId: "inst-1",
    });
    mockSectionFindUnique.mockResolvedValue(null);

    const result = await assignTeacherToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.SECTION_NOT_ACTIVE);
    }
  });

  it("fails on institution mismatch", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      institutionId: "inst-1",
    });
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "other-inst" } },
    });

    const result = await assignTeacherToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
    }
  });

  it("fails when no active period", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      institutionId: "inst-1",
    });
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "inst-1" } },
    });
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await assignTeacherToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
    }
  });

  it("fails when already assigned", async () => {
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      institutionId: "inst-1",
    });
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "inst-1" } },
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.teacherProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.teacherSectionAssignment.findFirst.mockResolvedValue({
      id: "existing-1",
    });

    const result = await assignTeacherToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.ALREADY_ASSIGNED);
    }
  });
});

describe("reassignTeacherSection", () => {
  const validInput = {
    teacherId: "t-1",
    currentSectionId: "sec-1",
    newSectionId: "sec-2",
    reason: "Cambio de horario",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("reassigns teacher section successfully", async () => {
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "inst-1" } },
    });
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      institutionId: "inst-1",
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.teacherSectionAssignment.findFirst.mockResolvedValue({
      id: "assign-old",
      sectionId: "sec-1",
      section: { name: "A" },
    });
    mockTx.teacherSectionAssignment.update.mockResolvedValue({});
    mockTx.teacherSectionAssignment.create.mockResolvedValue({
      id: "assign-new",
    });

    const result = await reassignTeacherSection(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.assignmentId).toBe("assign-new");
    }
  });

  it("fails when no active assignment exists", async () => {
    mockSectionFindUnique.mockResolvedValue({
      isActive: true,
      grade: { educationLevel: { institutionId: "inst-1" } },
    });
    mockTeacherFindUnique.mockResolvedValue({
      id: "t-1",
      status: "active",
      institutionId: "inst-1",
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.teacherSectionAssignment.findFirst.mockResolvedValue(null);

    const result = await reassignTeacherSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_ASSIGNMENT);
    }
  });
});

describe("removeTeacherFromSection", () => {
  const validInput = {
    teacherId: "t-1",
    sectionId: "sec-1",
    reason: "Fin de periodo",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("removes teacher from section successfully", async () => {
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.teacherSectionAssignment.findFirst.mockResolvedValue({
      id: "assign-1",
    });
    mockTx.teacherSectionAssignment.update.mockResolvedValue({});

    const result = await removeTeacherFromSection(validInput, "actor-1");

    expect(result.success).toBe(true);
  });

  it("fails when no active period", async () => {
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await removeTeacherFromSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
    }
  });

  it("fails when no active assignment exists", async () => {
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.teacherSectionAssignment.findFirst.mockResolvedValue(null);

    const result = await removeTeacherFromSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_ASSIGNMENT);
    }
  });
});
