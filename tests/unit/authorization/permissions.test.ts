import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockFindUnique,
  mockTeacherFindMany,
  mockStaffFindMany,
  mockParentFindMany,
  mockStudentFindMany,
  mockTeacherFindFirst,
  mockTutoringFindMany,
  mockParentFindFirst,
  mockParentLinkFindMany,
  mockStudentProfileFindMany,
  mockTeacherAssignmentFindMany,
} = vi.hoisted(() => {
  const fn = vi.fn;
  return {
    mockFindUnique: fn(),
    mockTeacherFindMany: fn(),
    mockStaffFindMany: fn(),
    mockParentFindMany: fn(),
    mockStudentFindMany: fn(),
    mockTeacherFindFirst: fn(),
    mockTutoringFindMany: fn(),
    mockParentFindFirst: fn(),
    mockParentLinkFindMany: fn(),
    mockStudentProfileFindMany: fn(),
    mockTeacherAssignmentFindMany: fn(),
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
      findMany: (...args: unknown[]) => {
        const where = (args[0] as { where?: { status?: unknown } })?.where;
        if (where?.status) return mockStudentProfileFindMany(...args);
        return mockStudentFindMany(...args);
      },
    },
    teacherSectionAssignment: {
      findMany: (...args: unknown[]) => mockTeacherAssignmentFindMany(...args),
    },
    tutoringAssignment: {
      findMany: (...args: unknown[]) => mockTutoringFindMany(...args),
    },
    parentStudentLink: {
      findMany: (...args: unknown[]) => mockParentLinkFindMany(...args),
    },
  },
}));

import { getUserEffectivePermissions } from "@/modules/authorization/services/permissions";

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
  mockStudentProfileFindMany.mockResolvedValue([]);
}

describe("getUserEffectivePermissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProfilesDefault();
  });

  it("returns empty permissions for nonexistent user", async () => {
    mockFindUnique.mockResolvedValue(null);

    const result = await getUserEffectivePermissions("nonexistent");
    expect(result.permissions).toEqual([]);
    expect(result.contextualAccess.sections).toEqual([]);
    expect(result.contextualAccess.students).toEqual([]);
  });

  it("returns sorted permissions from active roles", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "superadmin", permissions: ["system:manage", "roles:assign"] },
      ])
    );

    const result = await getUserEffectivePermissions("user-1");
    expect(result.permissions).toEqual(["roles:assign", "system:manage"]);
  });

  it("deduplicates permissions across multiple roles", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        {
          name: "director",
          permissions: ["grades:view", "institution:manage"],
        },
        {
          name: "admin_institucional",
          permissions: ["grades:view", "users:manage"],
        },
      ])
    );

    const result = await getUserEffectivePermissions("user-1");
    expect(result.permissions).toEqual([
      "grades:view",
      "institution:manage",
      "users:manage",
    ]);
  });

  it("excludes permissions from roles with inactive profiles", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([
        { name: "director", permissions: ["institution:manage"] },
        { name: "docente", permissions: ["grades:edit"] },
      ])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "inactive" }]);

    const result = await getUserEffectivePermissions("user-1");
    expect(result.permissions).toEqual(["institution:manage"]);
    expect(result.permissions).not.toContain("grades:edit");
  });

  it("collects section contextual access for docente", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "docente", permissions: ["grades:edit"] }])
    );
    mockTeacherFindMany.mockResolvedValue([{ status: "active" }]);
    mockTeacherFindFirst.mockResolvedValue({ id: "teacher-1" });
    mockTeacherAssignmentFindMany.mockResolvedValue([
      { sectionId: "sec-a" },
      { sectionId: "sec-b" },
    ]);

    const result = await getUserEffectivePermissions("user-1");
    expect(result.contextualAccess.sections).toContain("sec-a");
    expect(result.contextualAccess.sections).toContain("sec-b");
  });

  it("collects student contextual access for padre", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "padre", permissions: ["students:view_child"] }])
    );
    mockParentFindMany.mockResolvedValue([{ id: "parent-1" }]);
    mockParentFindFirst.mockResolvedValue({ id: "parent-1" });
    mockParentLinkFindMany.mockResolvedValue([
      { studentId: "student-a" },
      { studentId: "student-b" },
    ]);

    const result = await getUserEffectivePermissions("user-1");
    expect(result.contextualAccess.students).toContain("student-a");
    expect(result.contextualAccess.students).toContain("student-b");
  });

  it("collects student contextual access for estudiante", async () => {
    mockFindUnique.mockResolvedValue(
      makeUser([{ name: "estudiante", permissions: ["students:view_own"] }])
    );
    mockStudentFindMany.mockResolvedValue([{ status: "active" }]);
    mockStudentProfileFindMany.mockResolvedValue([{ id: "student-self" }]);

    const result = await getUserEffectivePermissions("user-1");
    expect(result.contextualAccess.students).toContain("student-self");
  });
});
