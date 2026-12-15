import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
  vi,
} from "vitest";
import {
  getTestPrisma,
  setupTestDatabase,
  cleanupTestDatabase,
  disconnectTestDatabase,
} from "../helpers/db";

const testPrisma = getTestPrisma();

vi.mock("@/lib/db/client", () => ({
  prisma: getTestPrisma(),
}));

vi.mock("@/lib/security/hash", async () => {
  const actual = await vi.importActual<typeof import("@/lib/security/hash")>(
    "@/lib/security/hash"
  );
  return actual;
});

const mockCookieStore = vi.hoisted(() => {
  const fn = vi.fn;
  return { set: fn(), get: fn(), delete: fn() };
});

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(mockCookieStore),
  headers: vi.fn().mockResolvedValue(new Map()),
}));

import {
  createPerson,
  updatePersonDocument,
} from "@/modules/identity/services/person";
import { createUserAccount } from "@/modules/auth/services/user-account";
import { activateAccount } from "@/modules/auth/services/activate";
import {
  deactivateUserAccount,
  reactivateUserAccount,
} from "@/modules/auth/services/account-status";
import { resendActivationEmail } from "@/modules/auth/services/resend-activation";
import { login } from "@/modules/auth/services/login";
import { hashPassword } from "@/lib/security/hash";
import {
  generateToken,
  hashToken,
  encryptTokenPayload,
} from "@/lib/security/token";
import { randomBytes } from "crypto";

beforeAll(async () => {
  await setupTestDatabase();
  await cleanupTestDatabase();
}, 30000);

afterEach(async () => {
  await cleanupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

async function seedSuperadminRole(): Promise<string> {
  const role = await testPrisma.role.create({
    data: { name: "superadmin", displayName: "Superadministrador" },
  });
  return role.id;
}

async function seedAdminRole(): Promise<string> {
  const role = await testPrisma.role.create({
    data: { name: "admin", displayName: "Administrador" },
  });
  return role.id;
}

function encryptTokenSafe(rawToken: string): Uint8Array<ArrayBuffer> | null {
  try {
    const buf = encryptTokenPayload(rawToken);
    const ab = new ArrayBuffer(buf.byteLength);
    new Uint8Array(ab).set(buf);
    return new Uint8Array(ab);
  } catch {
    return null;
  }
}

async function createActor(roleId: string, suffix: string) {
  const person = await testPrisma.person.create({
    data: {
      firstNames: "Actor",
      lastNames: `Admin${suffix}`,
      documentType: "dni",
      documentNumber: `0000000${suffix}`,
      birthDate: new Date("1985-01-01"),
    },
  });
  const passwordHash = await hashPassword("ActorP@ss1");
  const account = await testPrisma.userAccount.create({
    data: {
      personId: person.id,
      email: `actor${suffix}@example.com`,
      passwordHash,
      status: "active",
    },
  });
  await testPrisma.userRole.create({
    data: {
      userId: account.id,
      roleId,
      assignedBy: account.id,
      assignedAt: new Date(),
    },
  });
  return account;
}

describe("Account lifecycle integration (real PostgreSQL + real audit)", () => {
  it("H01: full lifecycle with real audit persistence and rollback verification", async () => {
    const superadminRoleId = await seedSuperadminRole();
    const adminRoleId = await seedAdminRole();
    const actor = await createActor(superadminRoleId, "1");

    // Step 1: createPerson — real logAudit writes to audit_logs
    const personResult = await createPerson(
      {
        institutionId: null as unknown as string,
        firstNames: "Juan",
        lastNames: "Pérez",
        documentType: "dni",
        documentNumber: "12345678",
        birthDate: new Date("2000-05-15"),
      },
      actor.id
    );
    expect(personResult.success).toBe(true);
    if (!personResult.success) return;
    const personId = personResult.data.personId;

    // Verify audit record persisted in DB
    const personAudit = await testPrisma.auditLog.findFirst({
      where: { operation: "person.create", entityId: personId },
    });
    expect(personAudit).not.toBeNull();
    expect(personAudit!.userId).toBe(actor.id);
    expect(personAudit!.entityType).toBe("Person");

    // Step 2: Create user account with activation token
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const tokenPayloadEncrypted = encryptTokenSafe(rawToken);

    const userAccount = await testPrisma.userAccount.create({
      data: {
        personId,
        email: "juan@example.com",
        status: "pending_activation",
        activationTokenHash: tokenHash,
        activationExpiresAt: expiresAt,
      },
    });
    await testPrisma.userRole.create({
      data: {
        userId: userAccount.id,
        roleId: adminRoleId,
        assignedBy: actor.id,
        assignedAt: new Date(),
      },
    });

    // Create EmailDelivery (simulating what createUserAccount would do)
    const idempotencyKey = crypto.randomUUID();
    await testPrisma.emailDelivery.create({
      data: {
        userId: userAccount.id,
        emailType: "activation",
        recipientEmail: "juan@example.com",
        status: "pending",
        maxRetries: 3,
        idempotencyKey,
        tokenPayloadEncrypted,
      },
    });

    // Step 3: Activate account
    const activateResult = await activateAccount({
      token: rawToken,
      password: "NewSecure@1",
    });
    expect(activateResult.success).toBe(true);

    const activated = await testPrisma.userAccount.findUnique({
      where: { id: userAccount.id },
    });
    expect(activated!.status).toBe("active");
    expect(activated!.activationTokenHash).toBeNull();
    expect(activated!.passwordHash).not.toBeNull();

    // Verify activation audit record persisted
    const activateAudit = await testPrisma.auditLog.findFirst({
      where: { operation: "account.activate", entityId: userAccount.id },
    });
    expect(activateAudit).not.toBeNull();
    expect(activateAudit!.entityType).toBe("UserAccount");
    const afterVal = activateAudit!.afterValue as Record<string, unknown>;
    expect(afterVal.status).toBe("active");

    // Verify token payload cleaned from EmailDelivery
    const cleanedDelivery = await testPrisma.emailDelivery.findFirst({
      where: { userId: userAccount.id, emailType: "activation" },
    });
    expect(cleanedDelivery!.tokenPayloadEncrypted).toBeNull();

    // Step 4: Login with new password
    const loginResult = await login(
      { email: "juan@example.com", password: "NewSecure@1" },
      "127.0.0.1"
    );
    expect(loginResult.success).toBe(true);

    // Verify login audit record persisted
    const loginAudit = await testPrisma.auditLog.findFirst({
      where: { operation: "account.login", entityId: userAccount.id },
    });
    expect(loginAudit).not.toBeNull();

    // Step 5: Deactivate account
    const deactivateResult = await deactivateUserAccount(
      { userId: userAccount.id, reason: "admin" },
      actor.id
    );
    expect(deactivateResult.success).toBe(true);

    const deactivated = await testPrisma.userAccount.findUnique({
      where: { id: userAccount.id },
    });
    expect(deactivated!.status).toBe("deactivated");

    // Verify sessions invalidated
    const sessions = await testPrisma.session.findMany({
      where: { userId: userAccount.id },
    });
    expect(sessions).toHaveLength(0);

    // Verify deactivation audit record persisted
    const deactivateAudit = await testPrisma.auditLog.findFirst({
      where: { operation: "account.deactivate", entityId: userAccount.id },
    });
    expect(deactivateAudit).not.toBeNull();
    expect(deactivateAudit!.userId).toBe(actor.id);
    const deactAfter = deactivateAudit!.afterValue as Record<string, unknown>;
    expect(deactAfter.status).toBe("deactivated");

    // Step 6: Login fails while deactivated
    const failedLogin = await login(
      { email: "juan@example.com", password: "NewSecure@1" },
      "127.0.0.1"
    );
    expect(failedLogin.success).toBe(false);

    // Step 7: Reactivate account
    const reactivateResult = await reactivateUserAccount(
      { userId: userAccount.id },
      actor.id
    );
    expect(reactivateResult.success).toBe(true);

    const reactivated = await testPrisma.userAccount.findUnique({
      where: { id: userAccount.id },
    });
    expect(reactivated!.status).toBe("active");
    expect(reactivated!.failedLoginAttempts).toBe(0);
    expect(reactivated!.lockedUntil).toBeNull();

    // Verify reactivation audit record persisted
    const reactivateAudit = await testPrisma.auditLog.findFirst({
      where: { operation: "account.reactivate", entityId: userAccount.id },
    });
    expect(reactivateAudit).not.toBeNull();

    // Step 8: Login works again after reactivation
    const loginAgain = await login(
      { email: "juan@example.com", password: "NewSecure@1" },
      "127.0.0.1"
    );
    expect(loginAgain.success).toBe(true);

    // Verify total audit trail completeness
    const allAudits = await testPrisma.auditLog.findMany({
      orderBy: { performedAt: "asc" },
    });
    const ops = allAudits.map((a) => a.operation);
    expect(ops).toContain("person.create");
    expect(ops).toContain("account.activate");
    expect(ops).toContain("account.login");
    expect(ops).toContain("account.deactivate");
    expect(ops).toContain("account.reactivate");
  });

  it("H01: audit atomicity — failed activation does not leave orphan audit records", async () => {
    await seedAdminRole();

    // Try to activate with an invalid token
    await expect(
      activateAccount({ token: "nonexistent-token", password: "Test@1234" })
    ).rejects.toThrow("Token invalid");

    // Verify NO audit record was created (transaction rolled back)
    const orphanAudits = await testPrisma.auditLog.findMany({
      where: { operation: "account.activate" },
    });
    expect(orphanAudits).toHaveLength(0);
  });

  it("O01: rollback — mid-transaction failure preserves account, token, password, audit, and delivery", async () => {
    const savedTokenKey = process.env.EMAIL_TOKEN_KEY;
    process.env.EMAIL_TOKEN_KEY = randomBytes(32).toString("hex");

    const adminRoleId = await seedAdminRole();

    const person = await testPrisma.person.create({
      data: {
        firstNames: "Rollback",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "70000001",
        birthDate: new Date("2000-01-01"),
      },
    });

    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const tokenPayload = encryptTokenSafe(rawToken);

    const account = await testPrisma.userAccount.create({
      data: {
        personId: person.id,
        email: "rollback@example.com",
        status: "pending_activation",
        activationTokenHash: tokenHash,
        activationExpiresAt: expiresAt,
      },
    });

    await testPrisma.userRole.create({
      data: {
        userId: account.id,
        roleId: adminRoleId,
        assignedBy: account.id,
        assignedAt: new Date(),
      },
    });

    const idempotencyKey = crypto.randomUUID();
    await testPrisma.emailDelivery.create({
      data: {
        userId: account.id,
        emailType: "activation",
        recipientEmail: "rollback@example.com",
        status: "pending",
        maxRetries: 3,
        idempotencyKey,
        tokenPayloadEncrypted: tokenPayload,
      },
    });

    // Install DB trigger that causes failure when logAudit tries to INSERT into audit_logs.
    // This simulates a mid-transaction failure AFTER the UPDATE and emailDelivery changes.
    await testPrisma.$executeRaw`
      CREATE OR REPLACE FUNCTION test_fail_audit_insert()
      RETURNS TRIGGER AS $$
      BEGIN
        RAISE EXCEPTION 'Simulated mid-transaction failure for rollback test';
      END;
      $$ LANGUAGE plpgsql
    `;
    await testPrisma.$executeRaw`
      CREATE TRIGGER test_rollback_trigger
      BEFORE INSERT ON audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION test_fail_audit_insert()
    `;

    try {
      await expect(
        activateAccount({ token: rawToken, password: "Rollback@1" })
      ).rejects.toThrow();
    } finally {
      await testPrisma.$executeRaw`DROP TRIGGER IF EXISTS test_rollback_trigger ON audit_logs`;
      await testPrisma.$executeRaw`DROP FUNCTION IF EXISTS test_fail_audit_insert()`;
    }

    // Account preserves original state (UPDATE was rolled back)
    const afterAccount = await testPrisma.userAccount.findUnique({
      where: { id: account.id },
    });
    expect(afterAccount!.status).toBe("pending_activation");
    expect(afterAccount!.activationTokenHash).toBe(tokenHash);
    expect(afterAccount!.passwordHash).toBeNull();

    // No audit records (INSERT was prevented, transaction rolled back)
    const audits = await testPrisma.auditLog.findMany({
      where: { operation: "account.activate" },
    });
    expect(audits).toHaveLength(0);

    // EmailDelivery token payload unchanged (updateMany was rolled back)
    const delivery = await testPrisma.emailDelivery.findFirst({
      where: { userId: account.id },
    });
    expect(delivery!.tokenPayloadEncrypted).not.toBeNull();
    expect(delivery!.status).toBe("pending");

    if (savedTokenKey !== undefined) {
      process.env.EMAIL_TOKEN_KEY = savedTokenKey;
    } else {
      delete process.env.EMAIL_TOKEN_KEY;
    }
  });

  it("H02: concurrent activation — exactly one succeeds, token is single-use", async () => {
    const adminRoleId = await seedAdminRole();

    const person = await testPrisma.person.create({
      data: {
        firstNames: "Concurrent",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "99000001",
        birthDate: new Date("2000-01-01"),
      },
    });

    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const account = await testPrisma.userAccount.create({
      data: {
        personId: person.id,
        email: "concurrent@example.com",
        status: "pending_activation",
        activationTokenHash: tokenHash,
        activationExpiresAt: expiresAt,
      },
    });
    await testPrisma.userRole.create({
      data: {
        userId: account.id,
        roleId: adminRoleId,
        assignedBy: account.id,
        assignedAt: new Date(),
      },
    });

    await testPrisma.emailDelivery.create({
      data: {
        userId: account.id,
        emailType: "activation",
        recipientEmail: "concurrent@example.com",
        status: "pending",
        maxRetries: 3,
        idempotencyKey: crypto.randomUUID(),
      },
    });

    // Fire 3 concurrent activations with the same token
    const results = await Promise.allSettled([
      activateAccount({ token: rawToken, password: "ConcA@1234" }),
      activateAccount({ token: rawToken, password: "ConcB@1234" }),
      activateAccount({ token: rawToken, password: "ConcC@1234" }),
    ]);

    const successes = results.filter(
      (r) => r.status === "fulfilled" && r.value.success
    );
    const failures = results.filter(
      (r) =>
        r.status === "rejected" ||
        (r.status === "fulfilled" && !r.value.success)
    );

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(2);

    // Verify exactly one audit record for activation
    const activationAudits = await testPrisma.auditLog.findMany({
      where: { operation: "account.activate", entityId: account.id },
    });
    expect(activationAudits).toHaveLength(1);

    // Verify account is active
    const final = await testPrisma.userAccount.findUnique({
      where: { id: account.id },
    });
    expect(final!.status).toBe("active");
    expect(final!.activationTokenHash).toBeNull();
  });

  it("H03: last superadmin protection under concurrent deactivation attempts", async () => {
    const superadminRoleId = await seedSuperadminRole();

    // Create the ONLY superadmin
    const actor = await createActor(superadminRoleId, "S");

    // Fire concurrent deactivation attempts
    const results = await Promise.allSettled([
      deactivateUserAccount({ userId: actor.id, reason: "admin" }, actor.id),
      deactivateUserAccount({ userId: actor.id, reason: "admin" }, actor.id),
      deactivateUserAccount({ userId: actor.id, reason: "admin" }, actor.id),
    ]);

    // ALL must fail — cannot deactivate last superadmin
    for (const r of results) {
      if (r.status === "fulfilled") {
        expect(r.value.success).toBe(false);
      }
    }

    // Verify account still active
    const account = await testPrisma.userAccount.findUnique({
      where: { id: actor.id },
    });
    expect(account!.status).toBe("active");

    // Verify no deactivation audit records
    const deactivateAudits = await testPrisma.auditLog.findMany({
      where: { operation: "account.deactivate" },
    });
    expect(deactivateAudits).toHaveLength(0);
  });

  it("H03: deactivation succeeds when another superadmin exists, sessions are invalidated", async () => {
    const superadminRoleId = await seedSuperadminRole();

    const actor1 = await createActor(superadminRoleId, "A");
    const actor2 = await createActor(superadminRoleId, "B");

    // Create a session for actor2 (simulating a login)
    await testPrisma.session.create({
      data: {
        userId: actor2.id,
        tokenHash: hashToken(generateToken()),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        lastActiveAt: new Date(),
      },
    });

    const sessionsBefore = await testPrisma.session.findMany({
      where: { userId: actor2.id },
    });
    expect(sessionsBefore).toHaveLength(1);

    // Deactivate actor2 — should succeed since actor1 remains
    const result = await deactivateUserAccount(
      { userId: actor2.id, reason: "security" },
      actor1.id
    );
    expect(result.success).toBe(true);

    // Verify sessions invalidated
    const sessionsAfter = await testPrisma.session.findMany({
      where: { userId: actor2.id },
    });
    expect(sessionsAfter).toHaveLength(0);

    // Verify audit record with correct actor and reason
    const audit = await testPrisma.auditLog.findFirst({
      where: { operation: "account.deactivate", entityId: actor2.id },
    });
    expect(audit).not.toBeNull();
    expect(audit!.userId).toBe(actor1.id);
    expect(audit!.reason).toBe("security");
  });

  it("O02: concurrent deactivation of two different superadmins — at most one succeeds", async () => {
    const superadminRoleId = await seedSuperadminRole();

    const sa1 = await createActor(superadminRoleId, "X");
    const sa2 = await createActor(superadminRoleId, "Y");

    await testPrisma.session.create({
      data: {
        userId: sa1.id,
        tokenHash: hashToken(generateToken()),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        lastActiveAt: new Date(),
      },
    });
    await testPrisma.session.create({
      data: {
        userId: sa2.id,
        tokenHash: hashToken(generateToken()),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        lastActiveAt: new Date(),
      },
    });

    const results = await Promise.allSettled([
      deactivateUserAccount({ userId: sa1.id, reason: "admin" }, sa2.id),
      deactivateUserAccount({ userId: sa2.id, reason: "admin" }, sa1.id),
    ]);

    const successes = results.filter(
      (r) => r.status === "fulfilled" && r.value.success
    );

    expect(successes.length).toBeLessThanOrEqual(1);

    const activeSuperadmins = await testPrisma.userAccount.findMany({
      where: {
        status: "active",
        userRoles: {
          some: {
            revokedAt: null,
            role: { name: "superadmin" },
          },
        },
      },
    });
    expect(activeSuperadmins.length).toBeGreaterThanOrEqual(1);

    if (successes.length === 1) {
      const deactivatedAccounts = await testPrisma.userAccount.findMany({
        where: { status: "deactivated" },
      });
      expect(deactivatedAccounts).toHaveLength(1);

      const deactivatedId = deactivatedAccounts[0]!.id;
      const sessionsForDeactivated = await testPrisma.session.findMany({
        where: { userId: deactivatedId },
      });
      expect(sessionsForDeactivated).toHaveLength(0);

      const remainingId = deactivatedId === sa1.id ? sa2.id : sa1.id;
      const sessionsForRemaining = await testPrisma.session.findMany({
        where: { userId: remainingId },
      });
      expect(sessionsForRemaining).toHaveLength(1);

      const deactivateAudits = await testPrisma.auditLog.findMany({
        where: { operation: "account.deactivate" },
      });
      expect(deactivateAudits).toHaveLength(1);
    }
  });

  it("H01: resend activation creates new delivery with new idempotency_key and audit record", async () => {
    await seedAdminRole();

    const person = await testPrisma.person.create({
      data: {
        firstNames: "Maria",
        lastNames: "Garcia",
        documentType: "dni",
        documentNumber: "87654321",
        birthDate: new Date("1995-03-20"),
      },
    });

    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const tokenPayloadEncrypted = encryptTokenSafe(rawToken);

    const user = await testPrisma.userAccount.create({
      data: {
        personId: person.id,
        email: "maria@example.com",
        status: "pending_activation",
        activationTokenHash: tokenHash,
        activationExpiresAt: expiresAt,
      },
    });

    await testPrisma.emailDelivery.create({
      data: {
        userId: user.id,
        emailType: "activation",
        recipientEmail: "maria@example.com",
        status: "sent",
        maxRetries: 3,
        idempotencyKey: crypto.randomUUID(),
        tokenPayloadEncrypted,
      },
    });

    const actorPerson = await testPrisma.person.create({
      data: {
        firstNames: "Actor",
        lastNames: "Two",
        documentType: "dni",
        documentNumber: "00000002",
        birthDate: new Date("1985-01-01"),
      },
    });
    const actorPassword = await hashPassword("ActorP@ss1");
    const actor = await testPrisma.userAccount.create({
      data: {
        personId: actorPerson.id,
        email: "actor2@example.com",
        passwordHash: actorPassword,
        status: "active",
      },
    });

    const resendResult = await resendActivationEmail(
      { userId: user.id },
      actor.id,
      null
    );
    expect(resendResult.success).toBe(true);

    // Verify two deliveries with different idempotency keys
    const deliveries = await testPrisma.emailDelivery.findMany({
      where: { userId: user.id, emailType: "activation" },
      orderBy: { createdAt: "asc" },
    });
    expect(deliveries.length).toBe(2);
    expect(deliveries[0]!.idempotencyKey).not.toBe(
      deliveries[1]!.idempotencyKey
    );

    // Verify audit record persisted in DB (not a mock assertion)
    const resendAudit = await testPrisma.auditLog.findFirst({
      where: { operation: "account.resend_activation" },
    });
    expect(resendAudit).not.toBeNull();
    expect(resendAudit!.userId).toBe(actor.id);
    expect(resendAudit!.entityType).toBe("EmailDelivery");
  });

  it("H07: createPerson returns existing person on duplicate document (FR-AUT-017)", async () => {
    const superadminRoleId = await seedSuperadminRole();
    const actor = await createActor(superadminRoleId, "3");

    const institution = await testPrisma.institution.create({
      data: {
        name: "Test School",
        address: "Av. Test 123",
        email: "test@school.edu.pe",
      },
    });

    const first = await createPerson(
      {
        institutionId: institution.id,
        firstNames: "Pedro",
        lastNames: "López",
        documentType: "dni",
        documentNumber: "11111111",
        birthDate: new Date("2005-06-10"),
      },
      actor.id
    );
    expect(first.success).toBe(true);
    if (!first.success) return;
    expect(first.data.existing).toBeUndefined();

    const second = await createPerson(
      {
        institutionId: institution.id,
        firstNames: "Pedro Distinto",
        lastNames: "López Otro",
        documentType: "dni",
        documentNumber: "11111111",
        birthDate: new Date("2005-06-10"),
      },
      actor.id
    );
    expect(second.success).toBe(true);
    if (!second.success) return;
    expect(second.data.existing).toBe(true);
    expect(second.data.personId).toBe(first.data.personId);

    // Verify only ONE person record exists (no silent overwrite)
    const persons = await testPrisma.person.findMany({
      where: { documentNumber: "11111111", institutionId: institution.id },
    });
    expect(persons).toHaveLength(1);
    expect(persons[0]!.firstNames).toBe("Pedro");
  });

  it("H07: concurrent createPerson with same document does not create duplicates", async () => {
    const superadminRoleId = await seedSuperadminRole();
    const actor = await createActor(superadminRoleId, "4");

    const institution = await testPrisma.institution.create({
      data: {
        name: "Concurrency School",
        address: "Av. Concurrency 456",
        email: "concurrent@school.edu.pe",
      },
    });

    const results = await Promise.allSettled([
      createPerson(
        {
          institutionId: institution.id,
          firstNames: "Ana",
          lastNames: "Torres",
          documentType: "dni",
          documentNumber: "22222222",
          birthDate: new Date("2005-01-01"),
        },
        actor.id
      ),
      createPerson(
        {
          institutionId: institution.id,
          firstNames: "Ana Duplicada",
          lastNames: "Torres Otra",
          documentType: "dni",
          documentNumber: "22222222",
          birthDate: new Date("2005-01-01"),
        },
        actor.id
      ),
    ]);

    // Both should succeed
    for (const r of results) {
      expect(r.status).toBe("fulfilled");
      if (r.status === "fulfilled") {
        expect(r.value.success).toBe(true);
      }
    }

    // Both must reference the same person
    const personIds = results
      .filter(
        (
          r
        ): r is PromiseFulfilledResult<{
          success: true;
          data: { personId: string };
        }> => r.status === "fulfilled" && r.value.success === true
      )
      .map((r) => r.value.data.personId);

    expect(new Set(personIds).size).toBe(1);

    // Verify exactly one person in DB
    const persons = await testPrisma.person.findMany({
      where: { documentNumber: "22222222", institutionId: institution.id },
    });
    expect(persons).toHaveLength(1);
  });

  it("H07: maximum one account per person enforced", async () => {
    await seedAdminRole();
    const superadminRoleId = await seedSuperadminRole();
    await createActor(superadminRoleId, "5");

    const person = await testPrisma.person.create({
      data: {
        firstNames: "Single",
        lastNames: "Account",
        documentType: "dni",
        documentNumber: "33333333",
        birthDate: new Date("2000-01-01"),
      },
    });

    // Create first account
    await testPrisma.userAccount.create({
      data: {
        personId: person.id,
        email: "first@example.com",
        status: "pending_activation",
      },
    });

    // Attempting to create a second account for the same person should fail
    // at the DB level (unique constraint on person_id)
    await expect(
      testPrisma.userAccount.create({
        data: {
          personId: person.id,
          email: "second@example.com",
          status: "pending_activation",
        },
      })
    ).rejects.toThrow();

    // Verify only one account exists
    const accounts = await testPrisma.userAccount.findMany({
      where: { personId: person.id },
    });
    expect(accounts).toHaveLength(1);
  });

  it("O05: concurrent createUserAccount for same person — max one account, no orphan deliveries", async () => {
    const superadminRoleId = await seedSuperadminRole();
    const adminRoleId = await seedAdminRole();
    const actor = await createActor(superadminRoleId, "6");

    const person = await testPrisma.person.create({
      data: {
        firstNames: "ConcurrentAcct",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "44444444",
        birthDate: new Date("2000-01-01"),
      },
    });

    const results = await Promise.allSettled([
      createUserAccount(
        {
          personId: person.id,
          email: "concurrent-acct1@example.com",
          roleIds: [adminRoleId],
        },
        actor.id,
        null
      ),
      createUserAccount(
        {
          personId: person.id,
          email: "concurrent-acct2@example.com",
          roleIds: [adminRoleId],
        },
        actor.id,
        null
      ),
    ]);

    const successes = results.filter(
      (r) => r.status === "fulfilled" && r.value.success
    );
    expect(successes).toHaveLength(1);

    const accounts = await testPrisma.userAccount.findMany({
      where: { personId: person.id },
    });
    expect(accounts).toHaveLength(1);

    const deliveries = await testPrisma.emailDelivery.findMany({
      where: { userId: accounts[0]!.id },
    });
    expect(deliveries).toHaveLength(1);

    const createAudits = await testPrisma.auditLog.findMany({
      where: { operation: "account.create" },
    });
    expect(createAudits).toHaveLength(1);

    const failed = results.find(
      (r) => r.status === "fulfilled" && !r.value.success
    );
    if (failed && failed.status === "fulfilled" && !failed.value.success) {
      expect(failed.value.error).toBe("PERSON_HAS_ACCOUNT");
    }
  });

  it("O05: updatePersonDocument — optimistic lock, audit trail, and duplicate detection (FR-AUT-019)", async () => {
    const superadminRoleId = await seedSuperadminRole();
    const actor = await createActor(superadminRoleId, "7");

    const institution = await testPrisma.institution.create({
      data: {
        name: "Update School",
        address: "Av. Update 789",
        email: "update@school.edu.pe",
      },
    });

    const person1 = await testPrisma.person.create({
      data: {
        institutionId: institution.id,
        firstNames: "Person",
        lastNames: "One",
        documentType: "dni",
        documentNumber: "55555555",
        birthDate: new Date("2000-01-01"),
      },
    });

    const person2 = await testPrisma.person.create({
      data: {
        institutionId: institution.id,
        firstNames: "Person",
        lastNames: "Two",
        documentType: "dni",
        documentNumber: "66666666",
        birthDate: new Date("2000-01-01"),
      },
    });

    // Successful update with audit trail
    const updateResult = await updatePersonDocument(
      {
        personId: person1.id,
        newDocumentType: "passport",
        newDocumentNumber: "ABC123456",
        version: person1.version,
        reason: "Document correction",
      },
      actor.id
    );
    expect(updateResult.success).toBe(true);

    const audit = await testPrisma.auditLog.findFirst({
      where: { operation: "person.document_update", entityId: person1.id },
    });
    expect(audit).not.toBeNull();
    expect(audit!.reason).toBe("Document correction");
    const before = audit!.beforeValue as Record<string, unknown>;
    const after = audit!.afterValue as Record<string, unknown>;
    expect(before.documentNumber).toBe("55555555");
    expect(after.documentNumber).toBe("ABC123456");

    // Version conflict: stale version fails
    const staleResult = await updatePersonDocument(
      {
        personId: person1.id,
        newDocumentType: "dni",
        newDocumentNumber: "77777777",
        version: person1.version,
        reason: "Should fail — stale version",
      },
      actor.id
    );
    expect(staleResult.success).toBe(false);
    if (!staleResult.success) {
      expect(staleResult.error).toBe("VERSION_CONFLICT");
    }

    // Document uniqueness: update person2 to match person1's new document
    const conflictResult = await updatePersonDocument(
      {
        personId: person2.id,
        newDocumentType: "passport",
        newDocumentNumber: "ABC123456",
        version: person2.version,
        reason: "Should fail — duplicate",
      },
      actor.id
    );
    expect(conflictResult.success).toBe(false);
    if (!conflictResult.success) {
      expect(conflictResult.error).toBe("DOCUMENT_CONFLICT");
    }
  });
});
