import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockPersonFindUnique,
  mockInstitutionFindUnique,
  mockTx,
  mockTransaction,
} = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    teacherProfile: {
      findUnique: fn(),
      create: fn(),
    },
    auditLog: { create: fn() },
  };
  return {
    mockPersonFindUnique: fn(),
    mockInstitutionFindUnique: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    person: {
      findUnique: (...args: unknown[]) => mockPersonFindUnique(...args),
    },
    institution: {
      findUnique: (...args: unknown[]) => mockInstitutionFindUnique(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { createTeacherProfile } from "@/modules/teachers/services/teacher";

describe("createTeacherProfile", () => {
  const validInput = {
    personId: "person-1",
    institutionId: "inst-1",
    specialty: "Matemáticas",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("creates teacher profile successfully", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });
    mockTx.teacherProfile.findUnique.mockResolvedValue(null);
    mockTx.teacherProfile.create.mockResolvedValue({
      id: "teacher-1",
    });

    const result = await createTeacherProfile(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.teacherId).toBe("teacher-1");
    }
  });

  it("fails when person not found", async () => {
    mockPersonFindUnique.mockResolvedValue(null);
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });

    const result = await createTeacherProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });

  it("fails when institution not found", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue(null);

    const result = await createTeacherProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });

  it("fails on institution mismatch", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "other-inst",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });

    const result = await createTeacherProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
    }
  });

  it("fails when teacher profile already exists", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });
    mockTx.teacherProfile.findUnique.mockResolvedValue({ id: "existing-1" });

    const result = await createTeacherProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.TEACHER_PROFILE_EXISTS);
    }
  });
});
