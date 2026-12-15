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
    parentProfile: {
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
  logAudit: vi.fn(),
}));

import { createParentProfile } from "@/modules/parents/services/parent";

beforeEach(() => {
  vi.clearAllMocks();
  mockTransaction.mockImplementation(
    async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
  );
});

describe("createParentProfile", () => {
  it("creates a parent profile", async () => {
    mockPersonFindUnique.mockResolvedValue({ id: "p1", institutionId: "i1" });
    mockInstitutionFindUnique.mockResolvedValue({ id: "i1" });
    mockTx.parentProfile.findUnique.mockResolvedValue(null);
    mockTx.parentProfile.create.mockResolvedValue({ id: "pp1" });

    const result = await createParentProfile(
      { personId: "p1", institutionId: "i1" },
      "u1"
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.parentId).toBe("pp1");
    }
  });

  it("rejects if person not found", async () => {
    mockPersonFindUnique.mockResolvedValue(null);
    mockInstitutionFindUnique.mockResolvedValue({ id: "i1" });

    const result = await createParentProfile(
      { personId: "none", institutionId: "i1" },
      "u1"
    );
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("rejects if institution mismatch", async () => {
    mockPersonFindUnique.mockResolvedValue({ id: "p1", institutionId: "i2" });
    mockInstitutionFindUnique.mockResolvedValue({ id: "i1" });

    const result = await createParentProfile(
      { personId: "p1", institutionId: "i1" },
      "u1"
    );
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
  });

  it("rejects duplicate parent profile", async () => {
    mockPersonFindUnique.mockResolvedValue({ id: "p1", institutionId: "i1" });
    mockInstitutionFindUnique.mockResolvedValue({ id: "i1" });
    mockTx.parentProfile.findUnique.mockResolvedValue({ id: "existing" });

    const result = await createParentProfile(
      { personId: "p1", institutionId: "i1" },
      "u1"
    );
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.PARENT_PROFILE_EXISTS);
  });
});
