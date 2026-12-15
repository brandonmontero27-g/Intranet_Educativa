import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockFindUnique,
  mockTeacherFindMany,
  mockStaffFindMany,
  mockParentFindMany,
  mockStudentFindMany,
  mockTeacherFindFirst,
  mockTutoringFindFirst,
  mockParentFindFirst,
  mockStudentFindFirst,
  mockTeacherAssignmentFindFirst,
  mockParentLinkFindFirst,
} = vi.hoisted(() => {
  const fn = vi.fn;
  return {
    mockFindUnique: fn(),
    mockTeacherFindMany: fn(),
    mockStaffFindMany: fn(),
    mockParentFindMany: fn(),
    mockStudentFindMany: fn(),
    mockTeacherFindFirst: fn(),
    mockTutoringFindFirst: fn(),
    mockParentFindFirst: fn(),
    mockStudentFindFirst: fn(),
    mockTeacherAssignmentFindFirst: fn(),
    mockParentLinkFindFirst: fn(),
  };
});

vi.mock("@/lib/db/client", () => ({
  prisma: {
    userAccount: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
    teacherProfile: {
      findMany: (...args: unknown[]) => mockTeacherFindMany(...args),
      findFirst: (...args: unknown[]) => mockTeacherFindFirst(...args),
    },
    staffProfile: {
      findMany: (...args: unknown[]) => mockStaffFindMany(...args),
    },
    parentProfile: {
      findMany: (...args: unknown[]) => mockParentFindMany(...args),
      findFirst: (...args: unknown[]) => mockParentFindFirst(...args),
    },
    studentProfile: {
      findMany: (...args: unknown[]) => mockStudentFindMany(...args),
      findFirst: (...args: unknown[]) => mockStudentFindFirst(...args),
    },
    teacherSectionAssignment: {
      findFirst: (...args: unknown[]) =>
        mockTeacherAssignmentFindFirst(...args),
    },
    tutoringAssignment: {
      findFirst: (...args: unknown[]) => mockTutoringFindFirst(...args),
    },
    parentStudentLink: {
      findFirst: (...args: unknown[]) => mockParentLinkFindFirst(...args),
    },
  },
}));

import { canPerform } from "@/modules/authorization/services/can-perform";

function makeUser(roles: Array<{ name: string; permissions: string[] }>) {
  return {
    id: "user-1",
    personId: "person-1",
    userRoles: roles.map((r, i) => ({
      id: `ur-${i}`,
      roleId: `role-${i}`,
      revokedAt: null,
      role: {
        name: r.name,
        rolePermissions: r.permissions.map((code) => ({
          permission: { code },
        })),
      },
    })),
  };
}

function mockProfilesDefault() {
  mockTeacherFindMany.mockResolvedValue([]);
  mockStaffFindMany.mockResolvedValue([]);
  mockParentFindMany.mockResolvedValue([]);
  mockStudentFindMany.mockResolvedValue([]);
}

describe("canPerform — profile status gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProfilesDefault();
  });

  it("denies docente with inactive teacher profile even with active role", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "docente", permissions: ["grades:view"] }])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "inactive" }]);

    const result = await canPerform("user-1", "grades:view");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No matching permission");
  });

  it("allows docente with active teacher profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "docente", permissions: ["grades:view"] }])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "active" }]);

    const result = await canPerform("user-1", "grades:view");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("allows docente with on_leave teacher profile (treated as active)", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "docente", permissions: ["grades:view"] }])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "on_leave" }]);

    const result = await canPerform("user-1", "grades:view");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("denies estudiante with withdrawn student profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "estudiante", permissions: ["students:view_own"] }])
    );
    mockStudentFindMany.mockResolvedValue([{ status: "withdrawn" }]);

    const result = await canPerform("user-1", "students:view_own");
    expect(result.allowed).toBe(false);
  });

  it("allows estudiante with active student profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "estudiante", permissions: ["students:view_own"] }])
    );
    mockStudentFindMany.mockResolvedValue([{ status: "active" }]);

    const result = await canPerform("user-1", "students:view_own");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("estudiante");
  });

  it("denies personal_administrativo with inactive staff profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "personal_administrativo", permissions: ["staff:manage"] },
      ])
    );
    mockStaffFindMany.mockResolvedValue([{ status: "inactive" }]);

    const result = await canPerform("user-1", "staff:manage");
    expect(result.allowed).toBe(false);
  });

  it("allows personal_administrativo with on_leave staff profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "personal_administrativo", permissions: ["staff:manage"] },
      ])
    );
    mockStaffFindMany.mockResolvedValue([{ status: "on_leave" }]);

    const result = await canPerform("user-1", "staff:manage");
    expect(result.allowed).toBe(true);
  });

  it("denies padre with no parent profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "padre", permissions: ["students:view_child"] }])
    );
    mockParentFindMany.mockResolvedValue([]);

    const result = await canPerform("user-1", "students:view_child");
    expect(result.allowed).toBe(false);
  });

  it("allows padre with existing parent profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "padre", permissions: ["students:view_child"] }])
    );
    mockParentFindMany.mockResolvedValue([{ id: "parent-1" }]);

    const result = await canPerform("user-1", "students:view_child");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("padre");
  });

  it("superadmin bypasses profile status gate", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "superadmin", permissions: ["system:manage"] }])
    );

    const result = await canPerform("user-1", "system:manage");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("superadmin");
  });

  it("director bypasses profile status gate", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "director", permissions: ["institution:manage"] }])
    );

    const result = await canPerform("user-1", "institution:manage");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("director");
  });
});

describe("canPerform — grantingRole selection (highest-detail priority)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProfilesDefault();
  });

  it("selects estudiante (detail=6) over padre (detail=5) when both match", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "padre", permissions: ["students:read-profile"] },
        { name: "estudiante", permissions: ["students:read-profile"] },
      ])
    );
    mockParentFindMany.mockResolvedValue([{ id: "parent-1" }]);
    mockStudentFindMany.mockResolvedValue([{ status: "active" }]);

    const result = await canPerform("user-1", "students:read-profile");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("estudiante");
  });

  it("selects docente (detail=4) over admin_institucional (detail=1)", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "admin_institucional", permissions: ["grades:view"] },
        { name: "docente", permissions: ["grades:view"] },
      ])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "active" }]);

    const result = await canPerform("user-1", "grades:view");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("selects tutor (detail=3) over director (detail=0)", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "director", permissions: ["tutoring:view"] },
        { name: "tutor", permissions: ["tutoring:view"] },
      ])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "active" }]);

    const result = await canPerform("user-1", "tutoring:view");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("tutor");
  });

  it("falls back to lower-detail role when higher-detail role has inactive profile", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "director", permissions: ["grades:view"] },
        { name: "docente", permissions: ["grades:view"] },
      ])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "inactive" }]);

    const result = await canPerform("user-1", "grades:view");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("director");
  });
});

describe("canPerform — contextual access checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProfilesDefault();
  });

  it("denies docente contextual access to unassigned section", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "docente", permissions: ["grades:edit"] }])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "active" }]);
    mockTeacherFindFirst.mockResolvedValue({ id: "teacher-1" });
    mockTeacherAssignmentFindFirst.mockResolvedValue(null);

    const result = await canPerform("user-1", "grades:edit", {
      sectionId: "section-99",
    });
    expect(result.allowed).toBe(false);
  });

  it("allows docente contextual access to assigned section", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "docente", permissions: ["grades:edit"] }])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "active" }]);
    mockTeacherFindFirst.mockResolvedValue({ id: "teacher-1" });
    mockTeacherAssignmentFindFirst.mockResolvedValue({ id: "tsa-1" });

    const result = await canPerform("user-1", "grades:edit", {
      sectionId: "section-1",
    });
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("allows superadmin contextual access without assignment check", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "superadmin", permissions: ["grades:edit"] }])
    );

    const result = await canPerform("user-1", "grades:edit", {
      sectionId: "section-1",
    });
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("superadmin");
  });

  it("denies padre contextual access to unauthorized student", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "padre", permissions: ["students:read-profile"] }])
    );
    mockParentFindMany.mockResolvedValue([{ id: "parent-1" }]);
    mockParentFindFirst.mockResolvedValue({ id: "parent-1" });
    mockParentLinkFindFirst.mockResolvedValue(null);

    const result = await canPerform("user-1", "students:read-profile", {
      studentId: "student-99",
    });
    expect(result.allowed).toBe(false);
  });

  it("allows padre contextual access to authorized student", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "padre", permissions: ["students:read-profile"] }])
    );
    mockParentFindMany.mockResolvedValue([{ id: "parent-1" }]);
    mockParentFindFirst.mockResolvedValue({ id: "parent-1" });
    mockParentLinkFindFirst.mockResolvedValue({ id: "link-1" });

    const result = await canPerform("user-1", "students:read-profile", {
      studentId: "student-1",
    });
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("padre");
  });

  it("denies tutor contextual access to unassigned section", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "tutor", permissions: ["tutoring:manage"] }])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "active" }]);
    mockTutoringFindFirst.mockResolvedValue(null);

    const result = await canPerform("user-1", "tutoring:manage", {
      sectionId: "section-99",
    });
    expect(result.allowed).toBe(false);
  });
});
