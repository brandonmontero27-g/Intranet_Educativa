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

let userId: string;
let roleId: string;
let permissionId: string;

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
