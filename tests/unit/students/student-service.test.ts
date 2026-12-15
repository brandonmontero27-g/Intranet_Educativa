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
    studentProfile: {
      findUnique: fn(),
      create: fn(),
      update: fn(),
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
    studentProfile: {
      findUnique: (...args: unknown[]) =>
        mockTx.studentProfile.findUnique(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import {
  createStudentProfile,
  updateStudentProfile,
} from "@/modules/students/services/student";

describe("createStudentProfile", () => {
  const validInput = {
    personId: "person-1",
    institutionId: "inst-1",
    emergencyContact: { name: "María", relation: "Madre", phone: "987654321" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("creates student profile successfully", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });
    mockTx.studentProfile.findUnique.mockResolvedValue(null);
    mockTx.studentProfile.create.mockResolvedValue({
      id: "student-1",
      studentCode: "EST-2026-ABC123",
    });

    const result = await createStudentProfile(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.studentId).toBe("student-1");
      expect(result.data.studentCode).toMatch(/^EST-\d{4}-/);
    }
  });

  it("generates student code with EST-YYYY- prefix", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });
    mockTx.studentProfile.findUnique.mockResolvedValue(null);
    mockTx.studentProfile.create.mockImplementation(
      async (args: { data: { studentCode: string } }) => ({
        id: "s-1",
        studentCode: args.data.studentCode,
      })
    );

    const result = await createStudentProfile(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.studentCode).toMatch(/^EST-\d{4}-[A-Z0-9]{6}$/);
    }
  });

  it("rejects when person not found", async () => {
    mockPersonFindUnique.mockResolvedValue(null);
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });

    const result = await createStudentProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects when institution not found", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue(null);

    const result = await createStudentProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects when person institution does not match", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-other",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });

    const result = await createStudentProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
  });

  it("rejects duplicate student profile (tx-level check)", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });
    mockTx.studentProfile.findUnique.mockResolvedValue({ id: "existing-1" });

    const result = await createStudentProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.STUDENT_PROFILE_EXISTS);
  });
});

describe("updateStudentProfile", () => {
  const validInput = {
    studentId: "student-1",
    version: 1,
    gender: "F",
    address: "New address",
    emergencyContact: { name: "Juan", relation: "Padre", phone: "123456" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.studentProfile.update.mockResolvedValue({ id: "student-1" });
  });

  it("updates student profile with version check", async () => {
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "student-1",
      version: 1,
      gender: "M",
      address: "Old address",
      emergencyContactName: "Old Name",
      emergencyContactRelation: "Old Relation",
      emergencyContactPhone: "000000",
    });

    const result = await updateStudentProfile(validInput, "actor-1");
    expect(result.success).toBe(true);
  });

  it("rejects when student not found", async () => {
    mockTx.studentProfile.findUnique.mockResolvedValue(null);

    const result = await updateStudentProfile(validInput, "actor-1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects on version mismatch (optimistic locking)", async () => {
    mockTx.studentProfile.findUnique.mockResolvedValue({
      id: "student-1",
      version: 2,
      gender: "M",
      address: "Old",
      emergencyContactName: "X",
      emergencyContactRelation: "Y",
      emergencyContactPhone: "Z",
    });

    const result = await updateStudentProfile(validInput, "actor-1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.VERSION_CONFLICT);
  });
});
