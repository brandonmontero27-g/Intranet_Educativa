import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockFindUnique, mockTx, mockTransaction } = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn().mockResolvedValue([]),
    academicPeriod: { findUnique: fn() },
    subPeriod: { findMany: fn(), create: fn() },
  };
  return {
    mockFindUnique: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    academicPeriod: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

import { createSubPeriod } from "@/modules/academic-periods/services/sub-period";

function makePeriod(overrides = {}) {
  return {
    id: "period-1",
    institutionId: "inst-1",
    name: "2027",
    startDate: new Date("2027-03-01"),
    endDate: new Date("2027-12-20"),
    status: "active",
    ...overrides,
  };
}

function setupTransaction(
  periodInTx = makePeriod(),
  subPeriodsInTx: unknown[] = []
) {
  mockTransaction.mockImplementation(
    async (fn: (tx: typeof mockTx) => Promise<unknown>) => {
      mockTx.academicPeriod.findUnique.mockResolvedValue(periodInTx);
      mockTx.subPeriod.findMany.mockResolvedValue(subPeriodsInTx);
      return fn(mockTx);
    }
  );
}

describe("createSubPeriod", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates sub-period within parent range", async () => {
    mockFindUnique.mockResolvedValue(makePeriod());
    setupTransaction();
    mockTx.subPeriod.create.mockResolvedValue({ id: "sp-1" });

    const result = await createSubPeriod(
      {
        academicPeriodId: "period-1",
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      "user-1"
    );

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.subPeriodId).toBe("sp-1");
  });

  it("rejects sub-period starting before parent", async () => {
    mockFindUnique.mockResolvedValue(makePeriod());
    setupTransaction();

    const result = await createSubPeriod(
      {
        academicPeriodId: "period-1",
        name: "I Bimestre",
        startDate: new Date("2027-02-15"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("SUBPERIOD_OUT_OF_RANGE");
  });

  it("rejects sub-period ending after parent", async () => {
    mockFindUnique.mockResolvedValue(makePeriod());
    setupTransaction();

    const result = await createSubPeriod(
      {
        academicPeriodId: "period-1",
        name: "IV Bimestre",
        startDate: new Date("2027-10-01"),
        endDate: new Date("2027-12-25"),
        displayOrder: 4,
      },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("SUBPERIOD_OUT_OF_RANGE");
  });

  it("rejects overlapping sub-periods", async () => {
    mockFindUnique.mockResolvedValue(makePeriod());
    setupTransaction(makePeriod(), [
      {
        id: "sp-1",
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
    ]);

    const result = await createSubPeriod(
      {
        academicPeriodId: "period-1",
        name: "II Bimestre",
        startDate: new Date("2027-05-01"),
        endDate: new Date("2027-07-15"),
        displayOrder: 2,
      },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("SUBPERIOD_OVERLAP");
  });

  it("allows adjacent sub-periods (end == start)", async () => {
    mockFindUnique.mockResolvedValue(makePeriod());
    setupTransaction(makePeriod(), [
      {
        id: "sp-1",
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
    ]);
    mockTx.subPeriod.create.mockResolvedValue({ id: "sp-2" });

    const result = await createSubPeriod(
      {
        academicPeriodId: "period-1",
        name: "II Bimestre",
        startDate: new Date("2027-05-15"),
        endDate: new Date("2027-07-30"),
        displayOrder: 2,
      },
      "user-1"
    );

    expect(result.success).toBe(true);
  });

  it("returns NOT_FOUND for missing period", async () => {
    mockFindUnique.mockResolvedValue(null);

    const result = await createSubPeriod(
      {
        academicPeriodId: "missing",
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("NOT_FOUND");
  });

  it("rejects sub-period on closed period", async () => {
    mockFindUnique.mockResolvedValue(makePeriod({ status: "closed" }));

    const result = await createSubPeriod(
      {
        academicPeriodId: "period-1",
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("PERIOD_NOT_ACTIVE");
  });

  it("rejects when period becomes closed during transaction", async () => {
    mockFindUnique.mockResolvedValue(makePeriod({ status: "active" }));
    setupTransaction(makePeriod({ status: "closed" }));

    const result = await createSubPeriod(
      {
        academicPeriodId: "period-1",
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      "user-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("PERIOD_NOT_ACTIVE");
  });
});
