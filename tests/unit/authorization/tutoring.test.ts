import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockUserFindUnique,
  mockSectionFindUnique,
  mockPeriodFindFirst,
  mockTx,
  mockTransaction,
  mockNewUserFindUnique,
} = vi.hoisted(() => {
  const fn = vi.fn;
  const mockTx = {
    $queryRaw: fn(),
    tutoringAssignment: {
      findFirst: fn(),
      create: fn(),
      update: fn(),
    },
    academicPeriod: { findFirst: fn(), findUnique: fn() },
    auditLog: { create: fn() },
  };
  return {
    mockUserFindUnique: fn(),
    mockSectionFindUnique: fn(),
    mockPeriodFindFirst: fn(),
    mockNewUserFindUnique: fn(),
    mockTx,
    mockTransaction: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    userAccount: {
      findUnique: (...args: unknown[]) => {
        const whereArg = (args[0] as { where?: { id?: string } })?.where;
        if (whereArg?.id === "new-user-1")
          return mockNewUserFindUnique(...args);
        return mockUserFindUnique(...args);
      },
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
  assignTutor,
  reassignTutor,
  removeTutor,
} from "@/modules/tutoring/services/tutoring";

describe("assignTutor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.academicPeriod.findFirst.mockResolvedValue({ id: "period-1" });
    mockTx.academicPeriod.findUnique.mockResolvedValue({
      status: "active",
    });
  });

  it("assigns tutor successfully", async () => {
    mockUserFindUnique.mockResolvedValue({
      id: "user-1",
      userRoles: [{ role: { name: "tutor" }, revokedAt: null }],
    });
    mockSectionFindUnique.mockResolvedValue({
      id: "section-1",
      isActive: true,
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.tutoringAssignment.findFirst.mockResolvedValue(null);
    mockTx.tutoringAssignment.create.mockResolvedValue({ id: "ta-new" });

    const result = await assignTutor(
      { userId: "user-1", sectionId: "section-1" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.assignmentId).toBe("ta-new");
    }
  });

  it("rejects user without tutor role (NOT_TUTOR_ROLE)", async () => {
    mockUserFindUnique.mockResolvedValue({
      id: "user-1",
      userRoles: [{ role: { name: "docente" }, revokedAt: null }],
    });
    mockSectionFindUnique.mockResolvedValue({
      id: "section-1",
      isActive: true,
    });

    const result = await assignTutor(
      { userId: "user-1", sectionId: "section-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_TUTOR_ROLE);
    }
  });

  it("rejects when no active academic period (NO_ACTIVE_PERIOD)", async () => {
    mockUserFindUnique.mockResolvedValue({
      id: "user-1",
      userRoles: [{ role: { name: "tutor" }, revokedAt: null }],
    });
    mockSectionFindUnique.mockResolvedValue({
      id: "section-1",
      isActive: true,
    });
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await assignTutor(
      { userId: "user-1", sectionId: "section-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
    }
  });

  it("rejects when section already has active tutor (GROUP_HAS_ACTIVE_TUTOR)", async () => {
    mockUserFindUnique.mockResolvedValue({
      id: "user-1",
      userRoles: [{ role: { name: "tutor" }, revokedAt: null }],
    });
    mockSectionFindUnique.mockResolvedValue({
      id: "section-1",
      isActive: true,
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.tutoringAssignment.findFirst.mockResolvedValue({
      id: "ta-existing",
    });

    const result = await assignTutor(
      { userId: "user-1", sectionId: "section-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.GROUP_HAS_ACTIVE_TUTOR);
    }
  });

  it("fails if user not found", async () => {
    mockUserFindUnique.mockResolvedValue(null);
    mockSectionFindUnique.mockResolvedValue({
      id: "section-1",
      isActive: true,
    });

    const result = await assignTutor(
      { userId: "user-1", sectionId: "section-1" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });

  it("fails if section not found", async () => {
    mockUserFindUnique.mockResolvedValue({
      id: "user-1",
      userRoles: [{ role: { name: "tutor" }, revokedAt: null }],
    });
    mockSectionFindUnique.mockResolvedValue(null);

    const result = await assignTutor(
      { userId: "user-1", sectionId: "section-99" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });
});

describe("reassignTutor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.tutoringAssignment.update.mockResolvedValue({});
    mockTx.academicPeriod.findUnique.mockResolvedValue({
      status: "active",
    });
  });

  it("reassigns tutor successfully", async () => {
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockNewUserFindUnique.mockResolvedValue({
      id: "new-user-1",
      userRoles: [{ role: { name: "tutor" }, revokedAt: null }],
    });
    mockTx.tutoringAssignment.findFirst.mockResolvedValue({
      id: "ta-old",
      userId: "user-old",
    });
    mockTx.tutoringAssignment.create.mockResolvedValue({ id: "ta-new" });

    const result = await reassignTutor(
      {
        sectionId: "section-1",
        newUserId: "new-user-1",
        reason: "Cambio de tutor",
      },
      "actor-1"
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.assignmentId).toBe("ta-new");
    }
  });

  it("rejects when no active period", async () => {
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await reassignTutor(
      {
        sectionId: "section-1",
        newUserId: "new-user-1",
        reason: "Cambio",
      },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
    }
  });

  it("rejects new user without tutor role", async () => {
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockNewUserFindUnique.mockResolvedValue({
      id: "new-user-1",
      userRoles: [{ role: { name: "docente" }, revokedAt: null }],
    });

    const result = await reassignTutor(
      {
        sectionId: "section-1",
        newUserId: "new-user-1",
        reason: "Cambio",
      },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_TUTOR_ROLE);
    }
  });

  it("fails if no current active assignment exists", async () => {
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockNewUserFindUnique.mockResolvedValue({
      id: "new-user-1",
      userRoles: [{ role: { name: "tutor" }, revokedAt: null }],
    });
    mockTx.tutoringAssignment.findFirst.mockResolvedValue(null);

    const result = await reassignTutor(
      {
        sectionId: "section-1",
        newUserId: "new-user-1",
        reason: "Cambio",
      },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });
});

describe("removeTutor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.$queryRaw.mockResolvedValue([]);
    mockTx.auditLog.create.mockResolvedValue({ id: "a-1" });
    mockTx.tutoringAssignment.update.mockResolvedValue({});
  });

  it("removes tutor successfully", async () => {
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.tutoringAssignment.findFirst.mockResolvedValue({
      id: "ta-1",
      userId: "user-1",
    });

    const result = await removeTutor(
      { sectionId: "section-1", reason: "Finalización" },
      "actor-1"
    );

    expect(result.success).toBe(true);
    expect(mockTx.tutoringAssignment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ta-1" },
        data: expect.objectContaining({ status: "finalized" }),
      })
    );
  });

  it("rejects when no active period", async () => {
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await removeTutor(
      { sectionId: "section-1", reason: "Finalización" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
    }
  });

  it("fails if no active assignment to remove", async () => {
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockTx.tutoringAssignment.findFirst.mockResolvedValue(null);

    const result = await removeTutor(
      { sectionId: "section-1", reason: "Finalización" },
      "actor-1"
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });
});
