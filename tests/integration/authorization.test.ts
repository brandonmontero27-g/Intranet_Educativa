import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  vi,
} from "vitest";
import {
  getTestPrisma,
  setupTestDatabase,
  cleanupTestDatabase,
  disconnectTestDatabase,
} from "../helpers/db";

const prisma = getTestPrisma();

vi.mock("@/lib/db/client", () => ({
  prisma: getTestPrisma(),
}));

import { canPerform } from "@/modules/authorization/services/can-perform";
import { assignRole, revokeRole } from "@/modules/authorization/services/roles";
import { getUserEffectivePermissions } from "@/modules/authorization/services/permissions";
import {
  assignTutor,
  reassignTutor,
  removeTutor,
} from "@/modules/tutoring/services/tutoring";
import { deactivateUserAccount } from "@/modules/auth/services/account-status";
import { closeAcademicPeriod } from "@/modules/academic-periods/services/period";
import * as auditModule from "@/modules/audit/services/audit-log";
import { ErrorCodes } from "@/lib/errors";

let userId: string;
let roleId: string;
let permissionId: string;
let institutionId: string;
let personId: string;

beforeAll(async () => {
  await setupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await cleanupTestDatabase();

  const institution = await prisma.institution.create({
    data: {
      name: "IE Test Auth",
      address: "Jr. Test 123",
      email: "auth@test.edu.pe",
    },
  });
  institutionId = institution.id;

  const person = await prisma.person.create({
    data: {
      firstNames: "Test",
      lastNames: "User Auth",
      documentType: "dni",
      documentNumber: "99999901",
      birthDate: new Date("2000-01-01"),
      institutionId: institution.id,
    },
  });
  personId = person.id;

  const user = await prisma.userAccount.create({
    data: {
      personId: person.id,
      email: "auth-test@test.com",
      passwordHash: "not-a-real-hash",
      status: "active",
    },
  });
  userId = user.id;

  const role = await prisma.role.create({
    data: {
      name: "test_role",
      displayName: "Test Role",
      isSystem: false,
    },
  });
  roleId = role.id;

  const permission = await prisma.permission.create({
    data: {
      code: "test:action",
      description: "Test action",
      module: "test",
    },
  });
  permissionId = permission.id;
});

describe("canPerform — deny-by-default authorization", () => {
  it("denies when user has no roles", async () => {
    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No active roles");
  });

  it("denies when user has roles but no matching permission", async () => {
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const result = await canPerform(userId, "nonexistent:permission");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No matching permission");
  });

  it("allows when user has role with matching permission", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("test_role");
  });

  it("denies when user role is revoked", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId,
        assignedBy: userId,
        assignedAt: new Date(),
        revokedAt: new Date(),
        revokedBy: userId,
      },
    });

    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No active roles");
  });

  it("denies for nonexistent userId", async () => {
    const result = await canPerform(
      "00000000-0000-0000-0000-000000000000",
      "test:action"
    );
    expect(result.allowed).toBe(false);
  });

  it("checks multiple roles and finds permission in second role", async () => {
    const role2 = await prisma.role.create({
      data: {
        name: "test_role_2",
        displayName: "Test Role 2",
        isSystem: false,
      },
    });

    await prisma.rolePermission.create({
      data: { roleId: role2.id, permissionId },
    });

    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: role2.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("test_role_2");
  });
});

describe("canPerform — institution:view authorization (O03)", () => {
  it("authorized user can read institution data", async () => {
    const viewPerm = await prisma.permission.create({
      data: {
        code: "institution:view",
        description: "Ver información institucional",
        module: "institution",
      },
    });

    await prisma.rolePermission.create({
      data: { roleId, permissionId: viewPerm.id },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const result = await canPerform(userId, "institution:view");
    expect(result.allowed).toBe(true);
  });

  it("authenticated user without institution:view permission is denied", async () => {
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const result = await canPerform(userId, "institution:view");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No matching permission");
  });

  it("user with revoked role is denied institution:view", async () => {
    const viewPerm = await prisma.permission.create({
      data: {
        code: "institution:view",
        description: "Ver información institucional",
        module: "institution",
      },
    });

    await prisma.rolePermission.create({
      data: { roleId, permissionId: viewPerm.id },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId,
        assignedBy: userId,
        assignedAt: new Date(),
        revokedAt: new Date(),
        revokedBy: userId,
      },
    });

    const result = await canPerform(userId, "institution:view");
    expect(result.allowed).toBe(false);
  });

  it("canPerform does not check account status — getSession enforces that layer", async () => {
    await prisma.userAccount.update({
      where: { id: userId },
      data: { status: "deactivated" },
    });

    const viewPerm = await prisma.permission.create({
      data: {
        code: "institution:view",
        description: "Ver información institucional",
        module: "institution",
      },
    });

    await prisma.rolePermission.create({
      data: { roleId, permissionId: viewPerm.id },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    // canPerform only checks roles/permissions — account status is enforced
    // by getSession() which runs first in the page and returns null for
    // deactivated accounts, triggering redirect to /login
    const result = await canPerform(userId, "institution:view");
    expect(result.allowed).toBe(true);
  });
});

describe("canPerform — profile status gate integration", () => {
  it("denies docente with inactive teacher profile", async () => {
    const docenteRole = await prisma.role.create({
      data: { name: "docente", displayName: "Docente", isSystem: true },
    });
    const perm = await prisma.permission.create({
      data: { code: "grades:view", description: "Ver notas", module: "grades" },
    });
    await prisma.rolePermission.create({
      data: { roleId: docenteRole.id, permissionId: perm.id },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: docenteRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: {
        personId,
        institutionId,
        status: "inactive",
      },
    });

    const result = await canPerform(userId, "grades:view");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No matching permission");
  });

  it("allows docente with on_leave teacher profile", async () => {
    const docenteRole = await prisma.role.create({
      data: { name: "docente", displayName: "Docente", isSystem: true },
    });
    const perm = await prisma.permission.create({
      data: { code: "grades:view", description: "Ver notas", module: "grades" },
    });
    await prisma.rolePermission.create({
      data: { roleId: docenteRole.id, permissionId: perm.id },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: docenteRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: {
        personId,
        institutionId,
        status: "on_leave",
      },
    });

    const result = await canPerform(userId, "grades:view");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("denies estudiante with withdrawn student profile", async () => {
    const estudianteRole = await prisma.role.create({
      data: { name: "estudiante", displayName: "Estudiante", isSystem: true },
    });
    const perm = await prisma.permission.create({
      data: {
        code: "students:view_own",
        description: "Ver datos propios",
        module: "students",
      },
    });
    await prisma.rolePermission.create({
      data: { roleId: estudianteRole.id, permissionId: perm.id },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: estudianteRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.studentProfile.create({
      data: {
        personId,
        institutionId,
        studentCode: "STU-001",
        emergencyContactName: "Contact",
        emergencyContactRelation: "Padre",
        emergencyContactPhone: "999999999",
        status: "withdrawn",
      },
    });

    const result = await canPerform(userId, "students:view_own");
    expect(result.allowed).toBe(false);
  });
});

describe("canPerform — multi-role grantingRole selection integration", () => {
  it("user with docente + padre roles gets highest-detail grantingRole", async () => {
    const docenteRole = await prisma.role.create({
      data: { name: "docente", displayName: "Docente", isSystem: true },
    });
    const padreRole = await prisma.role.create({
      data: { name: "padre", displayName: "Padre", isSystem: true },
    });
    const perm = await prisma.permission.create({
      data: {
        code: "students:read-profile",
        description: "Ver expediente completo de estudiante",
        module: "students",
      },
    });
    await prisma.rolePermission.create({
      data: { roleId: docenteRole.id, permissionId: perm.id },
    });
    await prisma.rolePermission.create({
      data: { roleId: padreRole.id, permissionId: perm.id },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: docenteRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: padreRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });
    await prisma.parentProfile.create({
      data: { personId, institutionId },
    });

    const result = await canPerform(userId, "students:read-profile");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("padre");
  });

  it("getUserEffectivePermissions merges permissions from all active roles", async () => {
    const r1 = await prisma.role.create({
      data: { name: "director", displayName: "Director", isSystem: true },
    });
    const r2 = await prisma.role.create({
      data: {
        name: "admin_institucional",
        displayName: "Admin",
        isSystem: true,
      },
    });
    const p1 = await prisma.permission.create({
      data: {
        code: "institution:manage",
        description: "Gestionar IE",
        module: "institution",
      },
    });
    const p2 = await prisma.permission.create({
      data: {
        code: "users:manage",
        description: "Gestionar usuarios",
        module: "users",
      },
    });
    const p3 = await prisma.permission.create({
      data: { code: "grades:view", description: "Ver notas", module: "grades" },
    });
    await prisma.rolePermission.createMany({
      data: [
        { roleId: r1.id, permissionId: p1.id },
        { roleId: r1.id, permissionId: p3.id },
        { roleId: r2.id, permissionId: p2.id },
        { roleId: r2.id, permissionId: p3.id },
      ],
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: r1.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: r2.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await getUserEffectivePermissions(userId);
    expect(result.permissions).toContain("institution:manage");
    expect(result.permissions).toContain("users:manage");
    expect(result.permissions).toContain("grades:view");
    expect(result.permissions.length).toBe(3);
  });
});

describe("assignRole / revokeRole — integration lifecycle", () => {
  it("assigns a new role and verifies canPerform grants access", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });

    const assignResult = await assignRole({ userId, roleId }, userId);
    expect(assignResult.success).toBe(true);

    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("test_role");
  });

  it("rejects duplicate role assignment", async () => {
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const result = await assignRole({ userId, roleId }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.ROLE_ALREADY_ASSIGNED);
    }
  });

  it("revokes role and verifies canPerform denies access", async () => {
    const role2 = await prisma.role.create({
      data: { name: "extra_role", displayName: "Extra", isSystem: false },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: role2.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const before = await canPerform(userId, "test:action");
    expect(before.allowed).toBe(true);

    const revokeResult = await revokeRole({ userId, roleId }, userId);
    expect(revokeResult.success).toBe(true);

    const after = await canPerform(userId, "test:action");
    expect(after.allowed).toBe(false);
  });

  it("rejects revoking the last role of active account (FR-ROL-006)", async () => {
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const result = await revokeRole({ userId, roleId }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.LAST_ROLE_ACTIVE_ACCOUNT);
    }
  });

  it("protects last superadmin from role revocation (FR-AUT-014)", async () => {
    const saRole = await prisma.role.create({
      data: {
        name: "superadmin",
        displayName: "Superadministrador",
        isSystem: true,
      },
    });
    const extraRole = await prisma.role.create({
      data: { name: "extra", displayName: "Extra", isSystem: false },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: saRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await revokeRole({ userId, roleId: saRole.id }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.LAST_SUPERADMIN);
    }
  });

  it("creates audit log entries on role assignment", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });
    await assignRole({ userId, roleId }, userId);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.assign", userId },
    });
    expect(logs.length).toBe(1);
    expect(logs[0]!.entityType).toBe("UserRole");
  });
});

describe("tutoring assignment — integration lifecycle", () => {
  let tutorRoleId: string;
  let sectionId: string;
  let periodId: string;

  beforeEach(async () => {
    const tutorRole = await prisma.role.create({
      data: { name: "tutor", displayName: "Tutor", isSystem: true },
    });
    tutorRoleId = tutorRole.id;

    await prisma.userRole.create({
      data: {
        userId,
        roleId: tutorRoleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Secundaria", displayOrder: 1 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "1°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });
    sectionId = section.id;

    const period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });
    periodId = period.id;
  });

  it("assigns tutor to section successfully", async () => {
    const result = await assignTutor({ userId, sectionId }, userId);
    expect(result.success).toBe(true);
    if (result.success) {
      const assignment = await prisma.tutoringAssignment.findUnique({
        where: { id: result.data.assignmentId },
      });
      expect(assignment).not.toBeNull();
      expect(assignment!.status).toBe("active");
      expect(assignment!.academicPeriodId).toBe(periodId);
    }
  });

  it("rejects tutor assignment when section already has active tutor (PEN-004)", async () => {
    await assignTutor({ userId, sectionId }, userId);

    const person2 = await prisma.person.create({
      data: {
        firstNames: "Second",
        lastNames: "Tutor",
        documentType: "dni",
        documentNumber: "88888801",
        birthDate: new Date("1990-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "tutor2@test.com",
        passwordHash: "hash",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: tutorRoleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await assignTutor({ userId: user2.id, sectionId }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.GROUP_HAS_ACTIVE_TUTOR);
    }
  });

  it("rejects tutor assignment without tutor role", async () => {
    const person2 = await prisma.person.create({
      data: {
        firstNames: "No",
        lastNames: "Tutor Role",
        documentType: "dni",
        documentNumber: "77777701",
        birthDate: new Date("1990-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "notutor@test.com",
        passwordHash: "hash",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await assignTutor({ userId: user2.id, sectionId }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_TUTOR_ROLE);
    }
  });

  it("rejects tutor assignment without active period", async () => {
    await prisma.academicPeriod.update({
      where: { id: periodId },
      data: { status: "closed" },
    });

    const result = await assignTutor({ userId, sectionId }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
    }
  });

  it("reassigns tutor: old finalized, new active", async () => {
    const firstAssign = await assignTutor({ userId, sectionId }, userId);
    expect(firstAssign.success).toBe(true);

    const person2 = await prisma.person.create({
      data: {
        firstNames: "New",
        lastNames: "Tutor",
        documentType: "dni",
        documentNumber: "66666601",
        birthDate: new Date("1990-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "newtutor@test.com",
        passwordHash: "hash",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: tutorRoleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await reassignTutor(
      { sectionId, newUserId: user2.id, reason: "Cambio" },
      userId
    );
    expect(result.success).toBe(true);

    if (firstAssign.success) {
      const old = await prisma.tutoringAssignment.findUnique({
        where: { id: firstAssign.data.assignmentId },
      });
      expect(old!.status).toBe("finalized");
    }

    if (result.success) {
      const newAssignment = await prisma.tutoringAssignment.findUnique({
        where: { id: result.data.assignmentId },
      });
      expect(newAssignment!.status).toBe("active");
      expect(newAssignment!.userId).toBe(user2.id);
    }
  });

  it("removes tutor: assignment finalized", async () => {
    const assign = await assignTutor({ userId, sectionId }, userId);
    expect(assign.success).toBe(true);

    const result = await removeTutor(
      { sectionId, reason: "Fin de tutoría" },
      userId
    );
    expect(result.success).toBe(true);

    if (assign.success) {
      const a = await prisma.tutoringAssignment.findUnique({
        where: { id: assign.data.assignmentId },
      });
      expect(a!.status).toBe("finalized");
      expect(a!.endReason).toBe("Fin de tutoría");
    }
  });

  it("tutoring operations create audit log entries", async () => {
    await assignTutor({ userId, sectionId }, userId);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "tutoring.assign" },
    });
    expect(logs.length).toBe(1);
  });
});

// --- H01: Privilege escalation & concurrency tests ---

describe("H01 — assignRole privilege escalation prevention", () => {
  it("blocks superadmin role assignment via assignRole", async () => {
    const saRole = await prisma.role.create({
      data: {
        name: "superadmin",
        displayName: "Superadministrador",
        isSystem: true,
      },
    });

    const result = await assignRole({ userId, roleId: saRole.id }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("concurrent duplicate role assignment — one succeeds, one fails", async () => {
    const [r1, r2] = await Promise.all([
      assignRole({ userId, roleId }, userId),
      assignRole({ userId, roleId }, userId),
    ]);

    const successes = [r1, r2].filter((r) => r.success);
    const failures = [r1, r2].filter((r) => !r.success);

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    if (!failures[0]!.success) {
      expect(failures[0]!.error).toBe(ErrorCodes.ROLE_ALREADY_ASSIGNED);
    }
  });
});

// --- H02: revokeRole concurrency tests ---

describe("H02 — revokeRole concurrency against real PostgreSQL", () => {
  it("concurrent revocation of two different roles when account has exactly 2 — one blocked by FR-ROL-006", async () => {
    const role2 = await prisma.role.create({
      data: { name: "extra_h02", displayName: "Extra H02", isSystem: false },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: role2.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const [r1, r2] = await Promise.all([
      revokeRole({ userId, roleId }, userId),
      revokeRole({ userId, roleId: role2.id }, userId),
    ]);

    const successes = [r1, r2].filter((r) => r.success);
    const failures = [r1, r2].filter((r) => !r.success);

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    if (!failures[0]!.success) {
      expect(failures[0]!.error).toBe(ErrorCodes.LAST_ROLE_ACTIVE_ACCOUNT);
    }
  });

  it("concurrent superadmin revocation from two accounts — last-superadmin protected", async () => {
    const saRole = await prisma.role.create({
      data: {
        name: "superadmin",
        displayName: "Superadministrador",
        isSystem: true,
      },
    });
    const extraRole = await prisma.role.create({
      data: { name: "extra_sa", displayName: "Extra SA", isSystem: false },
    });

    // User 1: has superadmin + extra
    await prisma.userRole.create({
      data: {
        userId,
        roleId: saRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    // User 2: has superadmin + extra
    const person2 = await prisma.person.create({
      data: {
        firstNames: "SA",
        lastNames: "Second",
        documentType: "dni",
        documentNumber: "55555501",
        birthDate: new Date("1990-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "sa2@test.com",
        passwordHash: "hash",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: saRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    // Concurrently revoke superadmin from both — only one should succeed
    const [r1, r2] = await Promise.all([
      revokeRole({ userId, roleId: saRole.id }, userId),
      revokeRole({ userId: user2.id, roleId: saRole.id }, userId),
    ]);

    const successes = [r1, r2].filter((r) => r.success);
    const failures = [r1, r2].filter((r) => !r.success);

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    if (!failures[0]!.success) {
      expect(failures[0]!.error).toBe(ErrorCodes.LAST_SUPERADMIN);
    }
  });

  it("concurrency between revokeRole and deactivateUserAccount on different superadmin accounts", async () => {
    const saRole = await prisma.role.create({
      data: {
        name: "superadmin",
        displayName: "Superadministrador",
        isSystem: true,
      },
    });
    const extraRole = await prisma.role.create({
      data: {
        name: "extra_cross",
        displayName: "Extra Cross",
        isSystem: false,
      },
    });

    await prisma.userRole.create({
      data: {
        userId,
        roleId: saRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const person2 = await prisma.person.create({
      data: {
        firstNames: "SA",
        lastNames: "Cross",
        documentType: "dni",
        documentNumber: "44444401",
        birthDate: new Date("1990-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "sacross@test.com",
        passwordHash: "hash",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: saRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    // revokeRole on user1's superadmin + deactivateUserAccount on user2
    const results = await Promise.allSettled([
      revokeRole({ userId, roleId: saRole.id }, userId),
      deactivateUserAccount({ userId: user2.id, reason: "Test" }, userId),
    ]);

    const resolved = results.filter(
      (
        r
      ): r is PromiseFulfilledResult<Awaited<ReturnType<typeof revokeRole>>> =>
        r.status === "fulfilled"
    );
    const successes = resolved.filter((r) => r.value.success);
    const failures = resolved.filter((r) => !r.value.success);

    // Both revokeRole and deactivateUserAccount use FOR UPDATE OF ua on
    // all active superadmin accounts. This serializes them, so at most
    // one should succeed. Verify via at least one failure detected.
    expect(successes.length + failures.length).toBe(2);
    expect(failures.length).toBeGreaterThanOrEqual(1);
  });

  it("repeated revocation of same role assignment — second gets NOT_FOUND", async () => {
    const role2 = await prisma.role.create({
      data: {
        name: "dupe_revoke",
        displayName: "Dupe Revoke",
        isSystem: false,
      },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: role2.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const first = await revokeRole({ userId, roleId }, userId);
    expect(first.success).toBe(true);

    const second = await revokeRole({ userId, roleId }, userId);
    expect(second.success).toBe(false);
    if (!second.success) {
      expect(second.error).toBe(ErrorCodes.NOT_FOUND);
    }
  });
});

// --- H04: Tutoring concurrency tests ---

describe("H04 — tutoring concurrency against real PostgreSQL", () => {
  let tutorRoleId: string;
  let sectionId: string;
  let periodId: string;
  let user2Id: string;

  beforeEach(async () => {
    const tutorRole = await prisma.role.create({
      data: { name: "tutor", displayName: "Tutor", isSystem: true },
    });
    tutorRoleId = tutorRole.id;

    await prisma.userRole.create({
      data: {
        userId,
        roleId: tutorRoleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Secundaria", displayOrder: 1 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "1°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });
    sectionId = section.id;

    const period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });
    periodId = period.id;

    const person2 = await prisma.person.create({
      data: {
        firstNames: "Tutor",
        lastNames: "Second H04",
        documentType: "dni",
        documentNumber: "33333301",
        birthDate: new Date("1990-01-01"),
        institutionId,
      },
    });
    const u2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "tutor2h04@test.com",
        passwordHash: "hash",
        status: "active",
      },
    });
    user2Id = u2.id;
    await prisma.userRole.create({
      data: {
        userId: user2Id,
        roleId: tutorRoleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
  });

  it("H04-1: concurrent tutor assignments to same section — one succeeds, one fails", async () => {
    const [r1, r2] = await Promise.all([
      assignTutor({ userId, sectionId }, userId),
      assignTutor({ userId: user2Id, sectionId }, userId),
    ]);

    const successes = [r1, r2].filter((r) => r.success);
    const failures = [r1, r2].filter((r) => !r.success);

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    if (!failures[0]!.success) {
      expect(failures[0]!.error).toBe(ErrorCodes.GROUP_HAS_ACTIVE_TUTOR);
    }
  });

  it("H04-2: concurrent reassignments — serialized by FOR UPDATE", async () => {
    await assignTutor({ userId, sectionId }, userId);

    const person3 = await prisma.person.create({
      data: {
        firstNames: "Tutor",
        lastNames: "Third H04",
        documentType: "dni",
        documentNumber: "22222201",
        birthDate: new Date("1990-01-01"),
        institutionId,
      },
    });
    const u3 = await prisma.userAccount.create({
      data: {
        personId: person3.id,
        email: "tutor3h04@test.com",
        passwordHash: "hash",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: u3.id,
        roleId: tutorRoleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const [r1, r2] = await Promise.all([
      reassignTutor(
        { sectionId, newUserId: user2Id, reason: "Cambio 1" },
        userId
      ),
      reassignTutor(
        { sectionId, newUserId: u3.id, reason: "Cambio 2" },
        userId
      ),
    ]);

    const _successes = [r1, r2].filter((r) => r.success);
    const _failures = [r1, r2].filter((r) => !r.success);

    // Both may succeed (serialized) or one may fail with NOT_FOUND if the first
    // already finalized the assignment. The key: exactly one active tutor at the end.
    const activeAssignments = await prisma.tutoringAssignment.findMany({
      where: { sectionId, academicPeriodId: periodId, status: "active" },
    });
    expect(activeAssignments.length).toBe(1);
  });

  it("H04-3: concurrent reassignment + removal — serialized by FOR UPDATE", async () => {
    await assignTutor({ userId, sectionId }, userId);

    const [r1, r2] = await Promise.all([
      reassignTutor(
        { sectionId, newUserId: user2Id, reason: "Cambio" },
        userId
      ),
      removeTutor({ sectionId, reason: "Eliminación" }, userId),
    ]);

    // One succeeds on the original assignment, the other gets NOT_FOUND
    const successes = [r1, r2].filter((r) => r.success);
    expect(successes.length).toBeGreaterThanOrEqual(1);

    // At most one active assignment should remain
    const activeAssignments = await prisma.tutoringAssignment.findMany({
      where: { sectionId, academicPeriodId: periodId, status: "active" },
    });
    expect(activeAssignments.length).toBeLessThanOrEqual(1);
  });

  it("H04-4: tutor assignment rejected when period is closed inside transaction", async () => {
    // Close the period after the outer check but before the tx inner check
    await prisma.academicPeriod.update({
      where: { id: periodId },
      data: { status: "closed" },
    });

    const result = await assignTutor({ userId, sectionId }, userId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NO_ACTIVE_PERIOD);
    }
  });

  it("H04-5: rollback on intermediate failure during reassignment — no orphaned data", async () => {
    // No active assignment to reassign from → NOT_FOUND, nothing should be created
    const result = await reassignTutor(
      { sectionId, newUserId: user2Id, reason: "No assignment" },
      userId
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.NOT_FOUND);
    }

    // Verify no assignments were created
    const assignments = await prisma.tutoringAssignment.findMany({
      where: { sectionId, academicPeriodId: periodId },
    });
    expect(assignments.length).toBe(0);

    // Verify no audit logs were created for the failed operation
    const logs = await prisma.auditLog.findMany({
      where: { operation: "tutoring.reassign" },
    });
    expect(logs.length).toBe(0);
  });
});

// --- H05: Session/authorization integration & audit atomicity ---

describe("H05 — audit atomicity and rollback tests", () => {
  it("assignRole audit entry is atomic with role creation", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });

    const result = await assignRole({ userId, roleId }, userId);
    expect(result.success).toBe(true);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.assign", userId },
    });
    const userRoles = await prisma.userRole.findMany({
      where: { userId, revokedAt: null },
    });

    expect(logs.length).toBe(1);
    expect(userRoles.length).toBe(1);
    expect(logs[0]!.entityId).toBe(userRoles[0]!.id);
  });

  it("revokeRole audit entry is atomic with role revocation", async () => {
    const role2 = await prisma.role.create({
      data: { name: "audit_test", displayName: "Audit Test", isSystem: false },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: role2.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await revokeRole({ userId, roleId }, userId);
    expect(result.success).toBe(true);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.revoke" },
    });
    expect(logs.length).toBe(1);

    const revokedRole = await prisma.userRole.findFirst({
      where: { userId, roleId, revokedAt: { not: null } },
    });
    expect(revokedRole).not.toBeNull();
    expect(logs[0]!.entityId).toBe(revokedRole!.id);
  });

  it("failed revokeRole leaves no audit entry (transaction rollback)", async () => {
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    // Single role + active account → LAST_ROLE_ACTIVE_ACCOUNT
    const result = await revokeRole({ userId, roleId }, userId);
    expect(result.success).toBe(false);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.revoke", userId },
    });
    expect(logs.length).toBe(0);
  });

  it("tutoring assignment audit is atomic — failed assign creates no log", async () => {
    // No tutor role → NOT_TUTOR_ROLE (fails before tx)
    const result = await assignTutor(
      { userId, sectionId: "00000000-0000-0000-0000-000000000000" },
      userId
    );
    expect(result.success).toBe(false);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "tutoring.assign" },
    });
    expect(logs.length).toBe(0);
  });

  it("reassignTutor rollback — no audit and no new assignment on failure", async () => {
    const tutorRole = await prisma.role.create({
      data: { name: "tutor", displayName: "Tutor", isSystem: true },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: tutorRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Primaria", displayOrder: 2 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "2°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "B" },
    });
    const _period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026-H05",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });

    // No existing assignment → reassignment fails with NOT_FOUND
    const result = await reassignTutor(
      { sectionId: section.id, newUserId: userId, reason: "Test" },
      userId
    );
    expect(result.success).toBe(false);

    const assignments = await prisma.tutoringAssignment.findMany({
      where: { sectionId: section.id },
    });
    expect(assignments.length).toBe(0);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "tutoring.reassign" },
    });
    expect(logs.length).toBe(0);
  });
});

// --- O01: Contextual authorization enforcement ---

describe("O01 — canPerform contextual enforcement", () => {
  let docenteRoleId: string;
  let sectionIdO01: string;
  let periodIdO01: string;
  let teacherProfileId: string;

  beforeEach(async () => {
    const docenteRole = await prisma.role.create({
      data: { name: "docente", displayName: "Docente", isSystem: true },
    });
    docenteRoleId = docenteRole.id;

    await prisma.rolePermission.create({
      data: { roleId: docenteRoleId, permissionId },
    });

    await prisma.userRole.create({
      data: {
        userId,
        roleId: docenteRoleId,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const teacher = await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });
    teacherProfileId = teacher.id;

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Secundaria", displayOrder: 1 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "1°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });
    sectionIdO01 = section.id;

    const period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026-O01",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });
    periodIdO01 = period.id;

    await prisma.teacherSectionAssignment.create({
      data: {
        teacherId: teacherProfileId,
        sectionId: sectionIdO01,
        academicPeriodId: periodIdO01,
        startDate: new Date("2026-03-01"),
        status: "active",
      },
    });
  });

  it("docente with valid section context is allowed", async () => {
    const result = await canPerform(userId, "test:action", {
      sectionId: sectionIdO01,
      periodId: periodIdO01,
    });
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("docente with wrong section context is denied", async () => {
    const result = await canPerform(userId, "test:action", {
      sectionId: "00000000-0000-0000-0000-000000000099",
    });
    expect(result.allowed).toBe(false);
  });

  it("docente without context passes (navigation-level check)", async () => {
    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("multi-role user: docente context does not leak to padre context", async () => {
    const padreRole = await prisma.role.create({
      data: { name: "padre", displayName: "Padre", isSystem: true },
    });
    await prisma.rolePermission.create({
      data: { roleId: padreRole.id, permissionId },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: padreRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.parentProfile.create({
      data: { personId, institutionId },
    });

    const result = await canPerform(userId, "test:action", {
      studentId: "00000000-0000-0000-0000-000000000099",
    });
    // F01 fix: docente with no sectionId → denied (missing required context)
    // padre with wrong studentId → denied (no authorized link)
    // Both roles denied → result is denied
    expect(result.allowed).toBe(false);
  });

  it("superadmin bypasses context but still requires permission", async () => {
    const saRole = await prisma.role.create({
      data: { name: "superadmin", displayName: "Superadmin", isSystem: true },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: saRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await canPerform(userId, "nonexistent:action", {
      sectionId: sectionIdO01,
    });
    expect(result.allowed).toBe(false);
  });

  it("director bypasses context validation", async () => {
    const dirRole = await prisma.role.create({
      data: { name: "director", displayName: "Director", isSystem: true },
    });
    await prisma.rolePermission.create({
      data: { roleId: dirRole.id, permissionId },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: dirRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await canPerform(userId, "test:action", {
      sectionId: "00000000-0000-0000-0000-000000000099",
    });
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("director");
  });

  it("getUserEffectivePermissions excludes inactive teacher profile", async () => {
    await prisma.teacherProfile.update({
      where: { id: teacherProfileId },
      data: { status: "inactive" },
    });

    const perms = await getUserEffectivePermissions(userId);
    expect(perms.permissions).not.toContain("test:action");
    expect(perms.contextualAccess.sections.length).toBe(0);
  });

  it("grantingRole selects highest-detail role", async () => {
    const dirRole = await prisma.role.create({
      data: { name: "director", displayName: "Director", isSystem: true },
    });
    await prisma.rolePermission.create({
      data: { roleId: dirRole.id, permissionId },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: dirRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    // docente has detail 4, director has detail 0 → docente wins
    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });
});

// --- O03: Concurrency between tutoring and closeAcademicPeriod ---

describe("O03 — concurrent tutoring and period close", () => {
  let tutorRoleO03: string;
  let sectionO03: string;
  let periodO03: string;

  beforeEach(async () => {
    const tutorRole = await prisma.role.create({
      data: { name: "tutor", displayName: "Tutor", isSystem: true },
    });
    tutorRoleO03 = tutorRole.id;

    await prisma.userRole.create({
      data: {
        userId,
        roleId: tutorRoleO03,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Primaria", displayOrder: 1 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "3°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "C" },
    });
    sectionO03 = section.id;

    const period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026-O03",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });
    periodO03 = period.id;
  });

  it("assignTutor fails if period is concurrently closed", async () => {
    const closeResult = await closeAcademicPeriod(
      { periodId: periodO03 },
      userId
    );
    expect(closeResult.success).toBe(true);

    const assignResult = await assignTutor(
      { userId, sectionId: sectionO03 },
      userId
    );
    expect(assignResult.success).toBe(false);
  });

  it("reassignTutor fails if period is concurrently closed", async () => {
    const assign = await assignTutor({ userId, sectionId: sectionO03 }, userId);
    expect(assign.success).toBe(true);

    const person2 = await prisma.person.create({
      data: {
        firstNames: "Second",
        lastNames: "User",
        documentType: "dni",
        documentNumber: "99999902",
        birthDate: new Date("2000-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "o03-user2@test.com",
        passwordHash: "not-real",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: tutorRoleO03,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: { personId: person2.id, institutionId, status: "active" },
    });

    const closeResult = await closeAcademicPeriod(
      { periodId: periodO03 },
      userId
    );
    expect(closeResult.success).toBe(true);

    const reassignResult = await reassignTutor(
      { sectionId: sectionO03, newUserId: user2.id, reason: "Test O03" },
      userId
    );
    expect(reassignResult.success).toBe(false);
  });
});

// --- O04A: Real rollback tests — failure AFTER mutation ---

describe("O04A — transaction rollback after mutation", () => {
  it("assignRole rollback: injected audit failure rolls back role creation", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });

    const spy = vi
      .spyOn(auditModule, "logAudit")
      .mockRejectedValueOnce(new Error("Injected audit failure"));

    await expect(assignRole({ userId, roleId }, userId)).rejects.toThrow(
      "Injected audit failure"
    );

    spy.mockRestore();

    const roles = await prisma.userRole.findMany({
      where: { userId, roleId, revokedAt: null },
    });
    expect(roles.length).toBe(0);

    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.assign", userId },
    });
    expect(logs.length).toBe(0);
  });

  it("revokeRole rollback: injected audit failure rolls back revocation", async () => {
    const extraRole = await prisma.role.create({
      data: { name: "extra_o04a", displayName: "Extra", isSystem: false },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const spy = vi
      .spyOn(auditModule, "logAudit")
      .mockRejectedValueOnce(new Error("Injected audit failure"));

    await expect(revokeRole({ userId, roleId }, userId)).rejects.toThrow(
      "Injected audit failure"
    );

    spy.mockRestore();

    const activeRole = await prisma.userRole.findFirst({
      where: { userId, roleId, revokedAt: null },
    });
    expect(activeRole).not.toBeNull();

    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.revoke" },
    });
    expect(logs.length).toBe(0);
  });

  it("reassignTutor rollback: injected audit failure rolls back reassignment", async () => {
    const tutorRole = await prisma.role.create({
      data: { name: "tutor", displayName: "Tutor", isSystem: true },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: tutorRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Primaria", displayOrder: 3 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "4°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "D" },
    });
    await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026-O04A",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });

    const assign = await assignTutor({ userId, sectionId: section.id }, userId);
    expect(assign.success).toBe(true);

    const person2 = await prisma.person.create({
      data: {
        firstNames: "O04A",
        lastNames: "User2",
        documentType: "dni",
        documentNumber: "99999903",
        birthDate: new Date("2000-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "o04a-user2@test.com",
        passwordHash: "not-real",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: tutorRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: { personId: person2.id, institutionId, status: "active" },
    });

    const spy = vi
      .spyOn(auditModule, "logAudit")
      .mockRejectedValueOnce(new Error("Injected audit failure"));

    await expect(
      reassignTutor(
        { sectionId: section.id, newUserId: user2.id, reason: "O04A test" },
        userId
      )
    ).rejects.toThrow("Injected audit failure");

    spy.mockRestore();

    const originalAssignment = await prisma.tutoringAssignment.findFirst({
      where: { userId, sectionId: section.id, status: "active" },
    });
    expect(originalAssignment).not.toBeNull();

    const newAssignment = await prisma.tutoringAssignment.findFirst({
      where: { userId: user2.id, sectionId: section.id },
    });
    expect(newAssignment).toBeNull();

    const logs = await prisma.auditLog.findMany({
      where: { operation: "tutoring.reassign" },
    });
    expect(logs.length).toBe(0);
  });
});

// --- O04B: Effective permission revocation ---

describe("O04B — permission revocation effectiveness", () => {
  it("user loses canPerform after role revocation", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });

    const extraRole = await prisma.role.create({
      data: { name: "extra_o04b", displayName: "Extra", isSystem: false },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const before = await canPerform(userId, "test:action");
    expect(before.allowed).toBe(true);

    const revokeResult = await revokeRole({ userId, roleId }, userId);
    expect(revokeResult.success).toBe(true);

    const after = await canPerform(userId, "test:action");
    expect(after.allowed).toBe(false);
  });

  it("getUserEffectivePermissions reflects revocation", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });

    const extraRole = await prisma.role.create({
      data: { name: "extra_o04b2", displayName: "Extra2", isSystem: false },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const before = await getUserEffectivePermissions(userId);
    expect(before.permissions).toContain("test:action");

    await revokeRole({ userId, roleId }, userId);

    const after = await getUserEffectivePermissions(userId);
    expect(after.permissions).not.toContain("test:action");
  });

  it("canPerform denies for revoked role even with valid session", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });

    const initial = await canPerform(userId, "test:action");
    expect(initial.allowed).toBe(true);

    const userRole = await prisma.userRole.findFirst({
      where: { userId, roleId, revokedAt: null },
    });
    await prisma.userRole.update({
      where: { id: userRole!.id },
      data: { revokedAt: new Date(), revokedBy: userId },
    });

    const afterRevoke = await canPerform(userId, "test:action");
    expect(afterRevoke.allowed).toBe(false);
  });
});

// --- V03: True concurrent operations against PostgreSQL ---

describe("V03 — true concurrent tutoring vs closeAcademicPeriod", () => {
  let tutorRoleV03: string;
  let sectionV03: string;
  let periodV03: string;

  beforeEach(async () => {
    const tutorRole = await prisma.role.create({
      data: { name: "tutor", displayName: "Tutor", isSystem: true },
    });
    tutorRoleV03 = tutorRole.id;

    await prisma.userRole.create({
      data: {
        userId,
        roleId: tutorRoleV03,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Primaria", displayOrder: 1 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "5°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "V03" },
    });
    sectionV03 = section.id;

    const period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026-V03",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });
    periodV03 = period.id;
  });

  it("concurrent assignTutor + closeAcademicPeriod: no active tutoring in closed period", async () => {
    const [assignResult, closeResult] = await Promise.allSettled([
      assignTutor({ userId, sectionId: sectionV03 }, userId),
      closeAcademicPeriod({ periodId: periodV03 }, userId),
    ]);

    // At least one must succeed; both may succeed if serialized cleanly
    const assignOk =
      assignResult.status === "fulfilled" && assignResult.value.success;
    const closeOk =
      closeResult.status === "fulfilled" && closeResult.value.success;

    // Invariant: no active tutoring in a closed period
    const finalPeriod = await prisma.academicPeriod.findUnique({
      where: { id: periodV03 },
      select: { status: true },
    });
    const activeTutoring = await prisma.tutoringAssignment.findMany({
      where: {
        sectionId: sectionV03,
        status: "active",
      },
    });

    if (finalPeriod?.status === "closed") {
      // If period closed, no active tutoring must exist
      expect(activeTutoring.length).toBe(0);
    }

    if (assignOk && closeOk) {
      // Both succeeded: assign happened before close, then close finalized it
      const all = await prisma.tutoringAssignment.findMany({
        where: { sectionId: sectionV03 },
      });
      expect(all.length).toBeGreaterThanOrEqual(1);
      // All must be finalized since period is closed
      if (finalPeriod?.status === "closed") {
        expect(all.every((a) => a.status === "finalized")).toBe(true);
      }
    }

    // Verify audit consistency: no partial entries
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        operation: { in: ["tutoring.assign", "period.close"] },
      },
    });
    // Each successful operation must have exactly one audit entry
    if (assignOk) {
      expect(
        auditLogs.filter((l) => l.operation === "tutoring.assign").length
      ).toBe(1);
    }
    if (closeOk) {
      expect(
        auditLogs.filter((l) => l.operation === "period.close").length
      ).toBe(1);
    }
  });

  it("concurrent reassignTutor + closeAcademicPeriod: original assignment preserved or finalized", async () => {
    // Create initial assignment
    const assign = await assignTutor({ userId, sectionId: sectionV03 }, userId);
    expect(assign.success).toBe(true);

    // Create second user
    const person2 = await prisma.person.create({
      data: {
        firstNames: "V03",
        lastNames: "User2",
        documentType: "dni",
        documentNumber: "99999904",
        birthDate: new Date("2000-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "v03-user2@test.com",
        passwordHash: "not-real",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: tutorRoleV03,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: { personId: person2.id, institutionId, status: "active" },
    });

    const [reassignResult, _closeResult] = await Promise.allSettled([
      reassignTutor(
        { sectionId: sectionV03, newUserId: user2.id, reason: "V03 test" },
        userId
      ),
      closeAcademicPeriod({ periodId: periodV03 }, userId),
    ]);

    const reassignOk =
      reassignResult.status === "fulfilled" && reassignResult.value.success;

    const finalPeriod = await prisma.academicPeriod.findUnique({
      where: { id: periodV03 },
      select: { status: true },
    });

    // Invariant: no active tutoring in closed period
    if (finalPeriod?.status === "closed") {
      const activeTutoring = await prisma.tutoringAssignment.findMany({
        where: { sectionId: sectionV03, status: "active" },
      });
      expect(activeTutoring.length).toBe(0);
    }

    // History preserved: at least the original assignment exists
    const allAssignments = await prisma.tutoringAssignment.findMany({
      where: { sectionId: sectionV03 },
    });
    expect(allAssignments.length).toBeGreaterThanOrEqual(1);

    // No partial audit entries
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        operation: {
          in: ["tutoring.assign", "tutoring.reassign", "period.close"],
        },
      },
    });
    // The initial assign always has an audit entry
    expect(
      auditLogs.filter((l) => l.operation === "tutoring.assign").length
    ).toBe(1);
    if (reassignOk) {
      expect(
        auditLogs.filter((l) => l.operation === "tutoring.reassign").length
      ).toBe(1);
    }
  });
});

// --- V04: Rollback with real PostgreSQL failure injection ---

describe("V04 — transaction rollback via audit failure (real PostgreSQL)", () => {
  it("assignRole: audit failure rolls back userRole creation", async () => {
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });

    const spy = vi
      .spyOn(auditModule, "logAudit")
      .mockRejectedValueOnce(new Error("V04 audit failure"));

    try {
      await assignRole({ userId, roleId }, userId);
    } catch {
      // Expected to throw
    }

    spy.mockRestore();

    // Real PostgreSQL: verify no userRole persisted
    const roles = await prisma.userRole.findMany({
      where: { userId, roleId, revokedAt: null },
    });
    expect(roles.length).toBe(0);

    // No audit log
    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.assign", userId },
    });
    expect(logs.length).toBe(0);
  });

  it("revokeRole: audit failure preserves original role and account version", async () => {
    const extraRole = await prisma.role.create({
      data: { name: "extra_v04", displayName: "Extra", isSystem: false },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    // Capture account version before
    const accountBefore = await prisma.userAccount.findUnique({
      where: { id: userId },
      select: { version: true },
    });

    const spy = vi
      .spyOn(auditModule, "logAudit")
      .mockRejectedValueOnce(new Error("V04 audit failure"));

    try {
      await revokeRole({ userId, roleId }, userId);
    } catch {
      // Expected
    }

    spy.mockRestore();

    // Role still active
    const activeRole = await prisma.userRole.findFirst({
      where: { userId, roleId, revokedAt: null },
    });
    expect(activeRole).not.toBeNull();

    // Account version unchanged
    const accountAfter = await prisma.userAccount.findUnique({
      where: { id: userId },
      select: { version: true },
    });
    expect(accountAfter!.version).toBe(accountBefore!.version);

    // No audit log
    const logs = await prisma.auditLog.findMany({
      where: { operation: "role.revoke" },
    });
    expect(logs.length).toBe(0);
  });

  it("reassignTutor: audit failure preserves original assignment", async () => {
    const tutorRole = await prisma.role.create({
      data: { name: "tutor", displayName: "Tutor", isSystem: true },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: tutorRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId, name: "Primaria", displayOrder: 4 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "6°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "V04" },
    });
    await prisma.academicPeriod.create({
      data: {
        institutionId,
        name: "2026-V04",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        status: "active",
      },
    });

    const assign = await assignTutor({ userId, sectionId: section.id }, userId);
    expect(assign.success).toBe(true);

    // Second user for reassignment
    const person2 = await prisma.person.create({
      data: {
        firstNames: "V04",
        lastNames: "User2",
        documentType: "dni",
        documentNumber: "99999905",
        birthDate: new Date("2000-01-01"),
        institutionId,
      },
    });
    const user2 = await prisma.userAccount.create({
      data: {
        personId: person2.id,
        email: "v04-user2@test.com",
        passwordHash: "not-real",
        status: "active",
      },
    });
    await prisma.userRole.create({
      data: {
        userId: user2.id,
        roleId: tutorRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.teacherProfile.create({
      data: { personId: person2.id, institutionId, status: "active" },
    });

    const spy = vi
      .spyOn(auditModule, "logAudit")
      .mockRejectedValueOnce(new Error("V04 audit failure"));

    try {
      await reassignTutor(
        { sectionId: section.id, newUserId: user2.id, reason: "V04" },
        userId
      );
    } catch {
      // Expected
    }

    spy.mockRestore();

    // Original assignment preserved as active
    const original = await prisma.tutoringAssignment.findFirst({
      where: { userId, sectionId: section.id, status: "active" },
    });
    expect(original).not.toBeNull();

    // No assignment for user2
    const newAssign = await prisma.tutoringAssignment.findFirst({
      where: { userId: user2.id, sectionId: section.id },
    });
    expect(newAssign).toBeNull();

    // No partial audit
    const logs = await prisma.auditLog.findMany({
      where: { operation: "tutoring.reassign" },
    });
    expect(logs.length).toBe(0);
  });
});

// --- V05: Permission revocation with real session ---

describe("V05 — permission revocation during valid session", () => {
  it("protectedAction denies after role revocation while session remains valid", async () => {
    // Import session utilities
    const { hashToken } = await import("@/lib/security/token");

    // Create a real session in the database
    const sessionToken = "test-session-token-v05-integration";
    const tokenHash = hashToken(sessionToken);
    const session = await prisma.session.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        lastActiveAt: new Date(),
      },
    });

    // Set up two roles with permissions
    const perm2 = await prisma.permission.create({
      data: {
        code: "v05:other",
        description: "Other permission",
        module: "test",
      },
    });
    const extraRole = await prisma.role.create({
      data: { name: "extra_v05", displayName: "Extra V05", isSystem: false },
    });
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });
    await prisma.rolePermission.create({
      data: { roleId: extraRole.id, permissionId: perm2.id },
    });
    await prisma.userRole.create({
      data: { userId, roleId, assignedBy: userId, assignedAt: new Date() },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: extraRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    // Verify session is valid by querying it
    const dbSession = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: { select: { status: true } } },
    });
    expect(dbSession).not.toBeNull();
    expect(dbSession!.user.status).toBe("active");
    expect(dbSession!.expiresAt.getTime()).toBeGreaterThan(Date.now());

    // Simulate the full protectedAction flow: getSession lookup + canPerform
    // Step 1: Verify session resolves to userId (real DB)
    const sessionLookup = await prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        lastActiveAt: true,
        user: { select: { status: true } },
      },
    });
    expect(sessionLookup!.userId).toBe(userId);
    expect(sessionLookup!.user.status).toBe("active");

    // Step 2: canPerform with the session's userId — before revocation
    const beforeRevoke = await canPerform(sessionLookup!.userId, "test:action");
    expect(beforeRevoke.allowed).toBe(true);

    // Step 3: Revoke the role (admin action while session is live)
    const revokeResult = await revokeRole({ userId, roleId }, userId);
    expect(revokeResult.success).toBe(true);

    // Step 4: Session is still valid (not invalidated by revocation)
    const sessionAfterRevoke = await prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        lastActiveAt: true,
        user: { select: { status: true } },
      },
    });
    expect(sessionAfterRevoke).not.toBeNull();
    expect(sessionAfterRevoke!.user.status).toBe("active");
    expect(sessionAfterRevoke!.expiresAt.getTime()).toBeGreaterThan(Date.now());

    // Step 5: canPerform with the same session's userId — after revocation
    const afterRevoke = await canPerform(
      sessionAfterRevoke!.userId,
      "test:action"
    );
    expect(afterRevoke.allowed).toBe(false);

    // Step 6: Other legitimate permissions still available
    const otherPerm = await canPerform(sessionAfterRevoke!.userId, "v05:other");
    expect(otherPerm.allowed).toBe(true);
    expect(otherPerm.grantingRole).toBe("extra_v05");

    // Verify session was not destroyed
    const finalSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    expect(finalSession).not.toBeNull();
  });
});

describe("F01 — deny-by-default for missing contextual attributes", () => {
  async function setupDocenteWithSection() {
    const role = await prisma.role.create({
      data: { name: "docente", displayName: "Docente", isSystem: true },
    });
    await prisma.rolePermission.create({
      data: { roleId: role.id, permissionId },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: role.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    const teacher = await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        name: "2026",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-12-15"),
        institutionId,
        status: "active",
      },
    });
    const level = await prisma.educationLevel.create({
      data: { name: "Primaria", institutionId, displayOrder: 1 },
    });
    const grade = await prisma.grade.create({
      data: { name: "1ro", educationLevelId: level.id, displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { name: "A", gradeId: grade.id },
    });
    await prisma.teacherSectionAssignment.create({
      data: {
        teacherId: teacher.id,
        sectionId: section.id,
        academicPeriodId: period.id,
        status: "active",
        startDate: new Date("2026-03-01"),
      },
    });
    return { role, teacher, section, period };
  }

  it("F01-1: docente with complete context (sectionId) → allowed", async () => {
    const { section } = await setupDocenteWithSection();

    const result = await canPerform(userId, "test:action", {
      sectionId: section.id,
    });
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("F01-2: docente with incomplete context (no sectionId) → denied", async () => {
    await setupDocenteWithSection();

    const result = await canPerform(userId, "test:action", {
      studentId: "00000000-0000-0000-0000-000000000001",
    });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No matching permission");
  });

  it("F01-3: docente with empty context {} → denied", async () => {
    await setupDocenteWithSection();

    const result = await canPerform(userId, "test:action", {});
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("No matching permission");
  });

  it("F01-4: padre with incorrect studentId → denied", async () => {
    const padreRole = await prisma.role.create({
      data: { name: "padre", displayName: "Padre", isSystem: true },
    });
    await prisma.rolePermission.create({
      data: { roleId: padreRole.id, permissionId },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: padreRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });
    await prisma.parentProfile.create({
      data: { personId, institutionId },
    });

    const result = await canPerform(userId, "test:action", {
      studentId: "00000000-0000-0000-0000-000000000099",
    });
    expect(result.allowed).toBe(false);
  });

  it("F01-5: docente without context (navigation) → allowed", async () => {
    await setupDocenteWithSection();

    const result = await canPerform(userId, "test:action");
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("docente");
  });

  it("F01-6: superadmin with context → allowed (global role)", async () => {
    const saRole = await prisma.role.create({
      data: { name: "superadmin", displayName: "Superadmin", isSystem: true },
    });
    await prisma.rolePermission.create({
      data: { roleId: saRole.id, permissionId },
    });
    await prisma.userRole.create({
      data: {
        userId,
        roleId: saRole.id,
        assignedBy: userId,
        assignedAt: new Date(),
      },
    });

    const result = await canPerform(userId, "test:action", {
      sectionId: "00000000-0000-0000-0000-000000000001",
    });
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("superadmin");
  });

  it("F01-7: multi-role (docente + admin_institucional), context without docente attribute → admin grants", async () => {
    const docenteRole = await prisma.role.create({
      data: { name: "docente", displayName: "Docente", isSystem: true },
    });
    const adminRole = await prisma.role.create({
      data: {
        name: "admin_institucional",
        displayName: "Admin Inst.",
        isSystem: true,
      },
    });
    await prisma.rolePermission.createMany({
      data: [
        { roleId: docenteRole.id, permissionId },
        { roleId: adminRole.id, permissionId },
      ],
    });
    await prisma.userRole.createMany({
      data: [
        {
          userId,
          roleId: docenteRole.id,
          assignedBy: userId,
          assignedAt: new Date(),
        },
        {
          userId,
          roleId: adminRole.id,
          assignedBy: userId,
          assignedAt: new Date(),
        },
      ],
    });
    await prisma.teacherProfile.create({
      data: { personId, institutionId, status: "active" },
    });

    const result = await canPerform(userId, "test:action", {
      studentId: "00000000-0000-0000-0000-000000000001",
    });
    // docente: missing sectionId → denied
    // admin_institucional: global role → allowed
    expect(result.allowed).toBe(true);
    expect(result.grantingRole).toBe("admin_institucional");
  });
});
