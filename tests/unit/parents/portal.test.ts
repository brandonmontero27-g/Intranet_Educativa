import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockCanPerform,
  mockUserFindUnique,
  mockParentFindFirst,
  mockLinkFindMany,
  mockLinkFindFirst,
  mockStudentFindUnique,
} = vi.hoisted(() => ({
  mockCanPerform: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockParentFindFirst: vi.fn(),
  mockLinkFindMany: vi.fn(),
  mockLinkFindFirst: vi.fn(),
  mockStudentFindUnique: vi.fn(),
}));

vi.mock("@/lib/db/client", () => ({
  prisma: {
    userAccount: {
      findUnique: (...args: unknown[]) => mockUserFindUnique(...args),
    },
    parentProfile: {
      findFirst: (...args: unknown[]) => mockParentFindFirst(...args),
    },
    parentStudentLink: {
      findMany: (...args: unknown[]) => mockLinkFindMany(...args),
      findFirst: (...args: unknown[]) => mockLinkFindFirst(...args),
    },
    studentProfile: {
      findUnique: (...args: unknown[]) => mockStudentFindUnique(...args),
    },
  },
}));

vi.mock("@/modules/authorization/services/can-perform", () => ({
  canPerform: (...args: unknown[]) => mockCanPerform(...args),
}));

import {
  getLinkedStudents,
  getStudentInfoForParent,
} from "@/modules/parents/services/portal";

beforeEach(() => vi.clearAllMocks());

describe("getLinkedStudents", () => {
  it("returns only students with authorized links", async () => {
    mockCanPerform.mockResolvedValue({ allowed: true, grantingRole: "padre" });
    mockUserFindUnique.mockResolvedValue({ personId: "per1" });
    mockParentFindFirst.mockResolvedValue({ id: "pp1" });
    mockLinkFindMany.mockResolvedValue([
      {
        student: {
          id: "s1",
          studentCode: "EST-001",
          status: "active",
          person: { firstNames: "Juan", lastNames: "Pérez" },
          sectionAssociations: [
            {
              section: {
                name: "A",
                grade: {
                  name: "1°",
                  educationLevel: { name: "Secundaria" },
                },
              },
            },
          ],
        },
      },
    ]);

    const result = await getLinkedStudents("u1");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.students).toHaveLength(1);
      expect(result.data.students[0]!.name).toBe("Pérez, Juan");
      expect(result.data.students[0]!.grade).toBe("1°");
    }
  });

  it("returns empty when no parent profile", async () => {
    mockCanPerform.mockResolvedValue({ allowed: true, grantingRole: "padre" });
    mockUserFindUnique.mockResolvedValue({ personId: "per1" });
    mockParentFindFirst.mockResolvedValue(null);

    const result = await getLinkedStudents("u1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });
});

describe("getStudentInfoForParent", () => {
  it("returns basic info only (data minimization)", async () => {
    mockCanPerform.mockResolvedValue({ allowed: true, grantingRole: "padre" });
    mockUserFindUnique.mockResolvedValue({ personId: "per1" });
    mockParentFindFirst.mockResolvedValue({ id: "pp1" });
    mockLinkFindFirst.mockResolvedValue({ id: "lk1" });
    mockStudentFindUnique.mockResolvedValue({
      id: "s1",
      studentCode: "EST-001",
      status: "active",
      gender: "masculino",
      address: "Jr. Secreto 123",
      emergencyContactName: "María",
      emergencyContactPhone: "999999999",
      person: { firstNames: "Juan", lastNames: "Pérez" },
      sectionAssociations: [
        {
          section: {
            name: "A",
            grade: {
              name: "1°",
              educationLevel: { name: "Secundaria" },
            },
          },
        },
      ],
    });

    const result = await getStudentInfoForParent("s1", "u1");
    expect(result.success).toBe(true);
    if (result.success) {
      const s = result.data.student;
      expect(s.firstNames).toBe("Juan");
      expect(s.lastNames).toBe("Pérez");
      expect(s.grade).toBe("1°");
      expect(s.section).toBe("A");
      // Data minimization: no gender, address, emergency contact in response
      expect(s).not.toHaveProperty("gender");
      expect(s).not.toHaveProperty("address");
      expect(s).not.toHaveProperty("emergencyContactName");
    }
  });

  it("denies access when no authorized link", async () => {
    mockCanPerform.mockResolvedValue({ allowed: true, grantingRole: "padre" });
    mockUserFindUnique.mockResolvedValue({ personId: "per1" });
    mockParentFindFirst.mockResolvedValue({ id: "pp1" });
    mockLinkFindFirst.mockResolvedValue(null);

    const result = await getStudentInfoForParent("s-unlinked", "u1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.ACCESS_DENIED);
  });

  it("denies access when canPerform fails", async () => {
    mockCanPerform.mockResolvedValue({
      allowed: false,
      reason: "No matching permission",
    });

    const result = await getStudentInfoForParent("s1", "u1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.FORBIDDEN);
  });
});

describe("getStudentInfoForParent — revoked/pending links", () => {
  it("denies access when link is revoked", async () => {
    mockCanPerform.mockResolvedValue({ allowed: true, grantingRole: "padre" });
    mockUserFindUnique.mockResolvedValue({ personId: "per1" });
    mockParentFindFirst.mockResolvedValue({ id: "pp1" });
    mockLinkFindFirst.mockResolvedValue(null);

    const result = await getStudentInfoForParent("s-revoked", "u1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.ACCESS_DENIED);
  });

  it("denies access when link is pending (requested)", async () => {
    mockCanPerform.mockResolvedValue({ allowed: true, grantingRole: "padre" });
    mockUserFindUnique.mockResolvedValue({ personId: "per1" });
    mockParentFindFirst.mockResolvedValue({ id: "pp1" });
    mockLinkFindFirst.mockResolvedValue(null);

    const result = await getStudentInfoForParent("s-pending", "u1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.ACCESS_DENIED);
  });
});

describe("FR-APO-007: no search capability for parents", () => {
  it("searchStudents denies padre role", async () => {
    const { searchStudents } =
      await import("@/modules/students/services/query");
    mockCanPerform.mockResolvedValue({ allowed: true, grantingRole: "padre" });

    const result = await searchStudents("Carlos", undefined, "u1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.FORBIDDEN);
  });
});
