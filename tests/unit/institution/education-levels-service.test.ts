import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    educationLevel: { upsert: fn() },
    auditLog: { create: fn() },
  };
  const mockPrisma = {
    $transaction: fn(),
    institution: { findUnique: fn() },
  };
  return { mockTx, mockPrisma };
});

vi.mock("@/lib/db/client", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { setEducationLevels } from "@/modules/institution/services/education-levels";
import { logAudit } from "@/modules/audit/services/audit-log";

const userId = "user-1";

describe("setEducationLevels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.institution.findUnique.mockResolvedValue({ id: "inst-1" });
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.educationLevel.upsert.mockResolvedValue({});
  });

  it("upserts each level within a transaction", async () => {
    const levels = [
      { name: "Inicial", isEnabled: true, displayOrder: 0 },
      { name: "Primaria", isEnabled: true, displayOrder: 1 },
      { name: "Secundaria", isEnabled: false, displayOrder: 2 },
    ];

    const result = await setEducationLevels(
      { institutionId: "inst-1", levels },
      userId
    );

    expect(result).toEqual({ success: true, data: undefined });
    expect(mockTx.educationLevel.upsert).toHaveBeenCalledTimes(3);
  });

  it("returns NOT_FOUND when institution does not exist", async () => {
    mockPrisma.institution.findUnique.mockResolvedValue(null);

    const result = await setEducationLevels(
      {
        institutionId: "missing",
        levels: [{ name: "Inicial", isEnabled: true, displayOrder: 0 }],
      },
      userId
    );

    expect(result).toEqual({ success: false, error: ErrorCodes.NOT_FOUND });
  });

  it("rejects duplicate level names", async () => {
    const result = await setEducationLevels(
      {
        institutionId: "inst-1",
        levels: [
          { name: "Primaria", isEnabled: true, displayOrder: 0 },
          { name: "Primaria", isEnabled: false, displayOrder: 1 },
        ],
      },
      userId
    );

    expect(result).toEqual({ success: false, error: ErrorCodes.CONFLICT });
  });

  it("uses compound unique key for upsert", async () => {
    await setEducationLevels(
      {
        institutionId: "inst-1",
        levels: [{ name: "Inicial", isEnabled: true, displayOrder: 0 }],
      },
      userId
    );

    expect(mockTx.educationLevel.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          institutionId_name: {
            institutionId: "inst-1",
            name: "Inicial",
          },
        },
      })
    );
  });

  it("logs audit within transaction", async () => {
    await setEducationLevels(
      {
        institutionId: "inst-1",
        levels: [{ name: "Inicial", isEnabled: true, displayOrder: 0 }],
      },
      userId
    );

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.set_education_levels",
        entityType: "EducationLevel",
        tx: mockTx,
      })
    );
  });
});
