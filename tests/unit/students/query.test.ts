import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErrorCodes } from "@/lib/errors";

const {
  mockCanPerform,
  mockPeriodFindFirst,
  mockPeriodFindUnique,
  mockAssociationFindMany,
  mockStudentFindUnique,
  mockStudentFindMany,
  mockTeacherAssignmentFindMany,
  mockTutoringAssignmentFindMany,
} = vi.hoisted(() => {
  const fn = vi.fn;
  return {
    mockCanPerform: fn(),
    mockPeriodFindFirst: fn(),
    mockPeriodFindUnique: fn(),
    mockAssociationFindMany: fn(),
    mockStudentFindUnique: fn(),
    mockStudentFindMany: fn(),
    mockTeacherAssignmentFindMany: fn(),
    mockTutoringAssignmentFindMany: fn(),
  };
});

vi.mock("@/modules/authorization/services/can-perform", () => ({
  canPerform: (...args: unknown[]) => mockCanPerform(...args),
}));

vi.mock("@/lib/db/client", () => ({
  prisma: {
    academicPeriod: {
      findFirst: (...args: unknown[]) => mockPeriodFindFirst(...args),
      findUnique: (...args: unknown[]) => mockPeriodFindUnique(...args),
    },
    studentSectionAssociation: {
      findMany: (...args: unknown[]) => mockAssociationFindMany(...args),
    },
    studentProfile: {
      findUnique: (...args: unknown[]) => mockStudentFindUnique(...args),
      findMany: (...args: unknown[]) => mockStudentFindMany(...args),
    },
    teacherSectionAssignment: {
      findMany: (...args: unknown[]) => mockTeacherAssignmentFindMany(...args),
    },
    tutoringAssignment: {
      findMany: (...args: unknown[]) => mockTutoringAssignmentFindMany(...args),
    },
  },
}));

import {
  listStudentsBySection,
  getStudentProfile,
  searchStudents,
} from "@/modules/students/services/query";

describe("listStudentsBySection", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns students when authorized", async () => {
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "admin_institucional",
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockAssociationFindMany.mockResolvedValue([
      {
        student: {
          id: "s-1",
          studentCode: "EST-2026-ABC",
          status: "active",
          person: { firstNames: "Juan", lastNames: "Pérez" },
        },
      },
    ]);

    const result = await listStudentsBySection("sec-1", undefined, "user-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.students).toHaveLength(1);
      expect(result.data.students[0]!.personName).toBe("Pérez, Juan");
    }
  });

  it("rejects unauthorized access", async () => {
    mockCanPerform.mockResolvedValue({ allowed: false });

    const result = await listStudentsBySection("sec-1", undefined, "user-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.FORBIDDEN);
  });

  it("passes sectionId as context to canPerform", async () => {
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "docente",
    });
    mockPeriodFindFirst.mockResolvedValue({ id: "period-1" });
    mockAssociationFindMany.mockResolvedValue([]);

    await listStudentsBySection("sec-42", undefined, "user-1");

    expect(mockCanPerform).toHaveBeenCalledWith("user-1", "students:list", {
      sectionId: "sec-42",
    });
  });

  it("fails when no active period found", async () => {
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "admin_institucional",
    });
    mockPeriodFindFirst.mockResolvedValue(null);

    const result = await listStudentsBySection("sec-1", undefined, "user-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
  });
});

describe("getStudentProfile", () => {
  const mockStudentData = {
    id: "s-1",
    studentCode: "EST-2026-ABC",
    person: {
      id: "p-1",
      firstNames: "Juan",
      lastNames: "Pérez",
      documentType: "dni",
      documentNumber: "12345678",
      birthDate: new Date("2010-01-01"),
    },
    gender: "M",
    address: "Jr. Test 123",
    emergencyContactName: "María López",
    emergencyContactRelation: "Madre",
    emergencyContactPhone: "987654321",
    status: "active",
    version: 1,
    sectionAssociations: [],
    stateTransitions: [],
  };

  beforeEach(() => vi.clearAllMocks());

  it("returns full profile for admin role", async () => {
    mockStudentFindUnique.mockResolvedValue(mockStudentData);
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "admin_institucional",
    });

    const result = await getStudentProfile("s-1", "user-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.student.gender).toBe("M");
      expect(result.data.student.address).toBe("Jr. Test 123");
      expect(result.data.student.emergencyContactName).toBe("María López");
    }
  });

  it("returns minimized profile for docente role (data minimization)", async () => {
    mockStudentFindUnique.mockResolvedValue(mockStudentData);
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "docente",
    });

    const result = await getStudentProfile("s-1", "user-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.student.gender).toBeNull();
      expect(result.data.student.address).toBeNull();
      expect(result.data.student.emergencyContactName).toBe("");
      expect(result.data.student.emergencyContactRelation).toBe("");
      expect(result.data.student.emergencyContactPhone).toBe("");
    }
  });

  it("returns full profile for director role", async () => {
    mockStudentFindUnique.mockResolvedValue(mockStudentData);
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "director",
    });

    const result = await getStudentProfile("s-1", "user-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.student.gender).toBe("M");
      expect(result.data.student.emergencyContactName).toBe("María López");
    }
  });

  it("returns full profile for superadmin role", async () => {
    mockStudentFindUnique.mockResolvedValue(mockStudentData);
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "superadmin",
    });

    const result = await getStudentProfile("s-1", "user-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.student.address).toBe("Jr. Test 123");
    }
  });

  it("rejects unauthorized access", async () => {
    mockStudentFindUnique.mockResolvedValue(mockStudentData);
    mockCanPerform.mockResolvedValue({ allowed: false });

    const result = await getStudentProfile("s-1", "user-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.FORBIDDEN);
  });

  it("returns NOT_FOUND when student does not exist", async () => {
    mockStudentFindUnique.mockResolvedValue(null);

    const result = await getStudentProfile("s-99", "user-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.NOT_FOUND);
  });

  it("includes section and transition history in response", async () => {
    mockStudentFindUnique.mockResolvedValue({
      ...mockStudentData,
      sectionAssociations: [
        {
          id: "assoc-1",
          sectionId: "sec-1",
          startDate: new Date("2026-03-01"),
          endDate: null,
          endReason: null,
          section: {
            id: "sec-1",
            name: "A",
            grade: { name: "1°", educationLevel: { name: "Primaria" } },
          },
          academicPeriod: { name: "2026-I" },
        },
      ],
      stateTransitions: [
        {
          fromStatus: "active",
          toStatus: "withdrawn",
          reason: "Retiro",
          changedAt: new Date("2026-06-01"),
        },
      ],
    });
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "admin_institucional",
    });

    const result = await getStudentProfile("s-1", "user-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.student.history).toHaveLength(1);
      expect(result.data.student.history[0]!.sectionName).toBe("A");
      expect(result.data.student.transitions).toHaveLength(1);
      expect(result.data.student.currentSection).not.toBeNull();
      expect(result.data.student.currentSection!.gradeName).toBe("1°");
    }
  });
});

describe("searchStudents", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns search results when authorized", async () => {
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "admin_institucional",
    });
    mockStudentFindMany.mockResolvedValue([
      {
        id: "s-1",
        studentCode: "EST-2026-ABC",
        status: "active",
        person: { firstNames: "Juan", lastNames: "Pérez" },
      },
    ]);

    const result = await searchStudents("Juan", undefined, "user-1");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.results).toHaveLength(1);
    }
  });

  it("denies padre role (FR-APO-007)", async () => {
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "padre",
    });

    const result = await searchStudents("test", undefined, "user-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.FORBIDDEN);
  });

  it("filters docente to assigned sections only", async () => {
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "docente",
    });
    mockTeacherAssignmentFindMany.mockResolvedValue([{ sectionId: "sec-1" }]);
    mockTutoringAssignmentFindMany.mockResolvedValue([]);
    mockStudentFindMany.mockResolvedValue([]);

    const result = await searchStudents("test", undefined, "user-1");

    expect(result.success).toBe(true);
    expect(mockStudentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sectionAssociations: expect.objectContaining({
            some: expect.objectContaining({
              sectionId: { in: ["sec-1"] },
            }),
          }),
        }),
      })
    );
  });

  it("rejects unauthorized access", async () => {
    mockCanPerform.mockResolvedValue({ allowed: false });

    const result = await searchStudents("test", undefined, "user-1");

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe(ErrorCodes.FORBIDDEN);
  });
});
