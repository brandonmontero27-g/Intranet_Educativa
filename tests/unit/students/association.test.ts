import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockStudentFindUnique,
  mockSectionFindUnique,
  mockPeriodFindFirst,
  mockTx,
  mockTransaction,
} = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    academicPeriod: { findUnique: fn() },
    studentProfile: { findUnique: fn() },
    studentSectionAssociation: { findFirst: fn(), create: fn(), update: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockStudentFindUnique: fn(),
    mockSectionFindUnique: fn(),
    mockPeriodFindFirst: fn(),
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
  associateStudentToSection,
  reassignStudentSection,
} from "@/modules/students/services/association";

describe("associateStudentToSection", () => {
  const validInput = { studentId: "s-1", sectionId: "sec-1" };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("associates student to section successfully", async () => {
    mockStudentFindUnique.mockResolvedValue({ id: "s-1", status: "active" });
    mockSectionFindUnique.mockResolvedValue({ id: "sec-1", isActive: true });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);
    mockTx.studentSectionAssociation.create.mockResolvedValue({
      id: "assoc-new",
    });

    const result = await associateStudentToSection(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.associationId).toBe("assoc-new");
    }
  });

  it("rejects when student not found", async () => {
    mockStudentFindUnique.mockResolvedValue(null);
    mockSectionFindUnique.mockResolvedValue({ id: "sec-1", isActive: true });

    const result = await associateStudentToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects when student is not active", async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: "s-1",
      status: "withdrawn",
    });
    mockSectionFindUnique.mockResolvedValue({ id: "sec-1", isActive: true });

    const result = await associateStudentToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.STUDENT_NOT_ACTIVE);
  });

  it("rejects when section not found", async () => {
    mockStudentFindUnique.mockResolvedValue({ id: "s-1", status: "active" });
    mockSectionFindUnique.mockResolvedValue(null);

    const result = await associateStudentToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects when section is inactive", async () => {
    mockStudentFindUnique.mockResolvedValue({ id: "s-1", status: "active" });
    mockSectionFindUnique.mockResolvedValue({ id: "sec-1", isActive: false });

    const result = await associateStudentToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects when no active academic period", async () => {
    mockStudentFindUnique.mockResolvedValue({ id: "s-1", status: "active" });
    mockSectionFindUnique.mockResolvedValue({ id: "sec-1", isActive: true });
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await associateStudentToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
  });

  it("rejects when student already associated in period (tx-level)", async () => {
    mockStudentFindUnique.mockResolvedValue({ id: "s-1", status: "active" });
    mockSectionFindUnique.mockResolvedValue({ id: "sec-1", isActive: true });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue({
      id: "assoc-existing",
    });

    const result = await associateStudentToSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.ALREADY_ASSOCIATED);
  });

  it("uses FOR UPDATE locks on period and student", async () => {
    mockStudentFindUnique.mockResolvedValue({ id: "s-1", status: "active" });
    mockSectionFindUnique.mockResolvedValue({ id: "sec-1", isActive: true });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);
    mockTx.studentSectionAssociation.create.mockResolvedValue({ id: "a-1" });

    await associateStudentToSection(validInput, "actor-1");

    expect(mockTx.$queryRaw).toHaveBeenCalledTimes(2);
  });
});

describe("reassignStudentSection", () => {
  const validInput = {
    studentId: "s-1",
    newSectionId: "sec-2",
    reason: "Cambio de sección",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("reassigns student to new section", async () => {
    mockSectionFindUnique.mockResolvedValue({ id: "sec-2", isActive: true });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue({
      id: "assoc-old",
      sectionId: "sec-1",
      section: { name: "A" },
    });
    mockTx.studentSectionAssociation.update.mockResolvedValue({});
    mockTx.studentSectionAssociation.create.mockResolvedValue({
      id: "assoc-new",
    });

    const result = await reassignStudentSection(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.associationId).toBe("assoc-new");
    }
  });

  it("closes old association before creating new one", async () => {
    mockSectionFindUnique.mockResolvedValue({ id: "sec-2", isActive: true });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue({
      id: "assoc-old",
      sectionId: "sec-1",
      section: { name: "A" },
    });
    mockTx.studentSectionAssociation.update.mockResolvedValue({});
    mockTx.studentSectionAssociation.create.mockResolvedValue({
      id: "assoc-new",
    });

    await reassignStudentSection(validInput, "actor-1");

    expect(mockTx.studentSectionAssociation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "assoc-old" },
        data: expect.objectContaining({
          endDate: expect.any(Date),
          endReason: "Cambio de sección",
        }),
      })
    );
  });

  it("rejects when new section not found", async () => {
    mockSectionFindUnique.mockResolvedValue(null);

    const result = await reassignStudentSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects when no active period", async () => {
    mockSectionFindUnique.mockResolvedValue({ id: "sec-2", isActive: true });
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await reassignStudentSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
  });

  it("rejects when no active association to reassign", async () => {
    mockSectionFindUnique.mockResolvedValue({ id: "sec-2", isActive: true });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentProfile.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentSectionAssociation.findFirst.mockResolvedValue(null);

    const result = await reassignStudentSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_ASSOCIATION);
  });

  it("rejects when student is not active (tx-level re-check)", async () => {
    mockSectionFindUnique.mockResolvedValue({ id: "sec-2", isActive: true });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({ status: "active" });
    mockTx.studentProfile.findUnique.mockResolvedValue({
      status: "withdrawn",
    });

    const result = await reassignStudentSection(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.STUDENT_NOT_ACTIVE);
  });
});
