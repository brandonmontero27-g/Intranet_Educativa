import { describe, it, expect, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { ErrorCodes } from "@/lib/errors";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    institution: { count: fn(), create: fn(), update: fn() },
    auditLog: { create: fn() },
  };
  const mockPrisma = {
    $transaction: fn(),
    institution: { findUnique: fn(), findFirst: fn() },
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
  createInstitution,
  updateInstitution,
  getInstitution,
} from "@/modules/institution/services/institution";
import { logAudit } from "@/modules/audit/services/audit-log";

const userId = "user-1";

const createInput = {
  name: "IE Test",
  address: "Jr. Test 123",
  phones: ["987654321"],
  email: "test@school.edu.pe",
};

describe("createInstitution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.institution.count.mockResolvedValue(0);
    mockTx.institution.create.mockResolvedValue({
      id: "inst-1",
      name: "IE Test",
      modularCode: null,
      address: "Jr. Test 123",
      email: "test@school.edu.pe",
    });
  });

  it("creates institution when none exists (v1 restriction)", async () => {
    const result = await createInstitution(createInput, userId);

    expect(result).toEqual({
      success: true,
      data: { institutionId: "inst-1" },
    });
    expect(mockTx.institution.count).toHaveBeenCalled();
    expect(mockTx.institution.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "IE Test",
        address: "Jr. Test 123",
      }),
    });
  });

  it("rejects creation when an institution already exists (v1 single-institution)", async () => {
    mockTx.institution.count.mockResolvedValue(1);

    const result = await createInstitution(createInput, userId);

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.INSTITUTION_ALREADY_EXISTS,
    });
    expect(mockTx.institution.create).not.toHaveBeenCalled();
  });

  it("uses serializable isolation level", async () => {
    await createInstitution(createInput, userId);

    expect(mockPrisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: "Serializable" })
    );
  });

  it("logs audit within transaction on creation", async () => {
    await createInstitution(createInput, userId);

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        operation: "institution.create",
        entityType: "Institution",
        entityId: "inst-1",
        tx: mockTx,
      })
    );
  });
});

describe("updateInstitution", () => {
  const institution = {
    id: "inst-1",
    name: "Old Name",
    modularCode: "MOD-001",
    address: "Old Address",
    phones: ["111"],
    email: "old@test.com",
    logoUrl: null,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.institution.findUnique.mockResolvedValue(institution);
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.institution.update.mockResolvedValue({});
  });

  it("returns NOT_FOUND when institution does not exist", async () => {
    mockPrisma.institution.findUnique.mockResolvedValue(null);

    const result = await updateInstitution(
      { institutionId: "inst-1", version: 1, name: "New" },
      userId
    );

    expect(result).toEqual({ success: false, error: ErrorCodes.NOT_FOUND });
  });

  it("returns VERSION_CONFLICT when version does not match (optimistic locking)", async () => {
    const result = await updateInstitution(
      { institutionId: "inst-1", version: 999, name: "New" },
      userId
    );

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.VERSION_CONFLICT,
    });
  });

  it("updates successfully with matching version", async () => {
    const result = await updateInstitution(
      { institutionId: "inst-1", version: 1, name: "New Name" },
      userId
    );

    expect(result).toEqual({ success: true, data: undefined });
    expect(mockTx.institution.update).toHaveBeenCalledWith({
      where: { id: "inst-1", version: 1 },
      data: expect.objectContaining({
        name: "New Name",
        version: { increment: 1 },
      }),
    });
  });

  it("logs audit when identity fields (name, modularCode) change", async () => {
    await updateInstitution(
      { institutionId: "inst-1", version: 1, name: "New Name" },
      userId
    );

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "institution.update_identity",
        entityType: "Institution",
        beforeValue: expect.objectContaining({ name: "Old Name" }),
        afterValue: expect.objectContaining({ name: "New Name" }),
      })
    );
  });

  it("does NOT log audit when non-identity fields change", async () => {
    await updateInstitution(
      { institutionId: "inst-1", version: 1, address: "New Address" },
      userId
    );

    expect(logAudit).not.toHaveBeenCalled();
  });

  it("catches P2025 as VERSION_CONFLICT (concurrent update)", async () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      "Record not found",
      { code: "P2025", clientVersion: "6.0.0" }
    );
    mockTx.institution.update.mockRejectedValue(prismaError);

    const result = await updateInstitution(
      { institutionId: "inst-1", version: 1, name: "New" },
      userId
    );

    expect(result).toEqual({
      success: false,
      error: ErrorCodes.VERSION_CONFLICT,
    });
  });
});

describe("getInstitution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null when no institution exists", async () => {
    mockPrisma.institution.findFirst.mockResolvedValue(null);

    const result = await getInstitution();

    expect(result).toBeNull();
  });

  it("includes nested educationLevels → grades → sections", async () => {
    const full = {
      id: "inst-1",
      name: "IE",
      educationLevels: [
        {
          id: "lev-1",
          name: "Primaria",
          grades: [
            { id: "g-1", name: "1°", sections: [{ id: "s-1", name: "A" }] },
          ],
        },
      ],
    };
    mockPrisma.institution.findFirst.mockResolvedValue(full);

    const result = await getInstitution();

    expect(result).toEqual(full);
    expect(mockPrisma.institution.findFirst).toHaveBeenCalledWith({
      include: expect.objectContaining({
        educationLevels: expect.objectContaining({
          orderBy: { displayOrder: "asc" },
          include: expect.objectContaining({
            grades: expect.objectContaining({
              orderBy: { displayOrder: "asc" },
            }),
          }),
        }),
      }),
    });
  });
});
