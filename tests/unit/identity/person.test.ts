import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockFindFirst, mockTx, mockTransaction } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    person: { create: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockFindFirst: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    person: {
      findFirst: (...args: unknown[]) => mockFindFirst(...args),
      findUnique: vi.fn(),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

import { createPerson } from "@/modules/identity/services/person";

describe("createPerson", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
  });

  it("creates a new person when no duplicate exists", async () => {
    mockFindFirst.mockResolvedValue(null);
    mockTx.person.create.mockResolvedValue({
      id: "person-1",
      firstNames: "Juan",
      lastNames: "Pérez",
      documentType: "dni",
      documentNumber: "12345678",
      institutionId: "inst-1",
    });
    mockTx.auditLog.create.mockResolvedValue({ id: "audit-1" });

    const result = await createPerson(
      {
        institutionId: "inst-1",
        firstNames: "Juan",
        lastNames: "Pérez",
        documentType: "dni",
        documentNumber: "12345678",
        birthDate: new Date("2000-01-01"),
      },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.personId).toBe("person-1");
      expect(result.data.existing).toBeUndefined();
    }
  });

  it("returns existing person when document matches (FR-AUT-017)", async () => {
    mockFindFirst.mockResolvedValue({ id: "existing-person" });

    const result = await createPerson(
      {
        institutionId: "inst-1",
        firstNames: "Juan",
        lastNames: "Pérez",
        documentType: "dni",
        documentNumber: "12345678",
        birthDate: new Date("2000-01-01"),
      },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.personId).toBe("existing-person");
      expect(result.data.existing).toBe(true);
    }
    expect(mockTransaction).not.toHaveBeenCalled();
  });
});
