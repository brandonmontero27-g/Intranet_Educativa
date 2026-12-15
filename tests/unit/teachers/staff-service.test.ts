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
    staffProfile: {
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

import { createStaffProfile } from "@/modules/teachers/services/staff";

describe("createStaffProfile", () => {
  const validInput = {
    personId: "person-1",
    institutionId: "inst-1",
    position: "Secretaria académica",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
  });

  it("creates staff profile successfully", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });
    mockTx.staffProfile.findUnique.mockResolvedValue(null);
    mockTx.staffProfile.create.mockResolvedValue({
      id: "staff-1",
    });

    const result = await createStaffProfile(validInput, "actor-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.staffId).toBe("staff-1");
    }
  });

  it("fails when person not found", async () => {
    mockPersonFindUnique.mockResolvedValue(null);
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });

    const result = await createStaffProfile(validInput, "actor-1");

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

    const result = await createStaffProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
    }
  });

  it("fails when staff profile already exists", async () => {
    mockPersonFindUnique.mockResolvedValue({
      id: "person-1",
      institutionId: "inst-1",
    });
    mockInstitutionFindUnique.mockResolvedValue({ id: "inst-1" });
    mockTx.staffProfile.findUnique.mockResolvedValue({ id: "existing-1" });

    const result = await createStaffProfile(validInput, "actor-1");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.STAFF_PROFILE_EXISTS);
    }
  });
});
