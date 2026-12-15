import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const { mockParentFindUnique, mockStudentFindUnique, mockTx, mockTransaction } =
  vi.hoisted(() => {
    const fn = vi.fn;
    const mockTx = {
      parentStudentLink: {
        findFirst: fn(),
        findUnique: fn(),
        create: fn(),
        update: fn(),
      },
      auditLog: { create: fn() },
    };
    return {
      mockParentFindUnique: fn(),
      mockStudentFindUnique: fn(),
      mockTx,
      mockTransaction: fn(),
    };
  });

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    parentProfile: {
      findUnique: (...args: unknown[]) => mockParentFindUnique(...args),
    },
    studentProfile: {
      findUnique: (...args: unknown[]) => mockStudentFindUnique(...args),
    },
  },
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn(),
}));

import {
  requestLink,
  reviewLink,
  approveLink,
  rejectLink,
  revokeLink,
} from "@/modules/parents/services/link";

beforeEach(() => {
  vi.clearAllMocks();
  mockTransaction.mockImplementation(
    async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
  );
});

describe("requestLink", () => {
  it("creates a link in requested state", async () => {
    mockParentFindUnique.mockResolvedValue({ id: "pp1", institutionId: "i1" });
    mockStudentFindUnique.mockResolvedValue({ id: "sp1", institutionId: "i1" });
    mockTx.parentStudentLink.findFirst.mockResolvedValue(null);
    mockTx.parentStudentLink.create.mockResolvedValue({ id: "lk1" });

    const result = await requestLink(
      { parentId: "pp1", studentId: "sp1", relationshipType: "father" },
      "u1"
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe("requested");
    }
  });

  it("rejects if institution mismatch", async () => {
    mockParentFindUnique.mockResolvedValue({ id: "pp1", institutionId: "i1" });
    mockStudentFindUnique.mockResolvedValue({ id: "sp1", institutionId: "i2" });

    const result = await requestLink(
      { parentId: "pp1", studentId: "sp1", relationshipType: "father" },
      "u1"
    );
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
  });

  it("rejects if active link already exists", async () => {
    mockParentFindUnique.mockResolvedValue({ id: "pp1", institutionId: "i1" });
    mockStudentFindUnique.mockResolvedValue({ id: "sp1", institutionId: "i1" });
    mockTx.parentStudentLink.findFirst.mockResolvedValue({ id: "existing" });

    const result = await requestLink(
      { parentId: "pp1", studentId: "sp1", relationshipType: "father" },
      "u1"
    );
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.ACTIVE_LINK_EXISTS);
  });
});

describe("link state machine", () => {
  it("reviewLink: requested → under_review", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue({
      id: "lk1",
      status: "requested",
    });
    mockTx.parentStudentLink.update.mockResolvedValue({});

    const result = await reviewLink({ linkId: "lk1" }, "u1");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.status).toBe("under_review");
  });

  it("reviewLink: rejects non-requested status", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue({
      id: "lk1",
      status: "authorized",
    });

    const result = await reviewLink({ linkId: "lk1" }, "u1");
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.LINK_INVALID_STATUS);
  });

  it("approveLink: under_review → authorized", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue({
      id: "lk1",
      status: "under_review",
    });
    mockTx.parentStudentLink.update.mockResolvedValue({});

    const result = await approveLink({ linkId: "lk1" }, "u1");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.status).toBe("authorized");
  });

  it("rejectLink: under_review → rejected (terminal)", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue({
      id: "lk1",
      status: "under_review",
    });
    mockTx.parentStudentLink.update.mockResolvedValue({});

    const result = await rejectLink(
      { linkId: "lk1", reason: "Documentación insuficiente" },
      "u1"
    );
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.status).toBe("rejected");
  });

  it("rejectLink: rejects non-under_review status", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue({
      id: "lk1",
      status: "requested",
    });

    const result = await rejectLink(
      { linkId: "lk1", reason: "No aplica" },
      "u1"
    );
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.LINK_INVALID_STATUS);
  });

  it("revokeLink: authorized → revoked (terminal)", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue({
      id: "lk1",
      status: "authorized",
    });
    mockTx.parentStudentLink.update.mockResolvedValue({});

    const result = await revokeLink(
      { linkId: "lk1", reason: "Pérdida de custodia" },
      "u1"
    );
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.status).toBe("revoked");
  });

  it("revokeLink: rejects non-authorized status", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue({
      id: "lk1",
      status: "requested",
    });

    const result = await revokeLink(
      { linkId: "lk1", reason: "No aplica" },
      "u1"
    );
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error).toBe(ErrorCodes.LINK_INVALID_STATUS);
  });

  it("reviewLink: rejects not found link", async () => {
    mockTx.parentStudentLink.findUnique.mockResolvedValue(null);

    const result = await reviewLink({ linkId: "none" }, "u1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.LINK_NOT_FOUND);
  });
});
