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

import { logAudit } from "@/modules/audit/services/audit-log";

beforeAll(async () => {
  await setupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await cleanupTestDatabase();
});

describe("Audit atomicity — transaction guarantees", () => {
  it("mutation and audit log are committed together in a transaction", async () => {
    const institution = await prisma.institution.create({
      data: {
        name: "IE Atomicity Test",
        address: "Jr. Test 100",
        email: "atom@test.edu.pe",
      },
    });

    const person = await prisma.person.create({
      data: {
        firstNames: "Atomic",
        lastNames: "User",
        documentType: "dni",
        documentNumber: "88880001",
        birthDate: new Date("1990-01-01"),
        institutionId: institution.id,
      },
    });

    await prisma.$transaction(async (tx) => {
      const user = await tx.userAccount.create({
        data: {
          personId: person.id,
          email: "atomic@test.com",
          passwordHash: "hash",
          status: "active",
        },
      });

      await logAudit({
        userId: user.id,
        operation: "CREATE",
        entityType: "UserAccount",
        entityId: user.id,
        afterValue: { email: "atomic@test.com", status: "active" },
        tx,
      });
    });

    const users = await prisma.userAccount.findMany();
    const logs = await prisma.auditLog.findMany();
    expect(users).toHaveLength(1);
    expect(logs).toHaveLength(1);
    expect(logs[0]!.entityType).toBe("UserAccount");
    expect(logs[0]!.operation).toBe("CREATE");
  });

  it("both mutation and audit log are rolled back on transaction failure", async () => {
    const institution = await prisma.institution.create({
      data: {
        name: "IE Rollback Test",
        address: "Jr. Test 200",
        email: "rollback@test.edu.pe",
      },
    });

    const person = await prisma.person.create({
      data: {
        firstNames: "Rollback",
        lastNames: "User",
        documentType: "dni",
        documentNumber: "88880002",
        birthDate: new Date("1990-01-01"),
        institutionId: institution.id,
      },
    });

    await expect(
      prisma.$transaction(async (tx) => {
        const user = await tx.userAccount.create({
          data: {
            personId: person.id,
            email: "rollback@test.com",
            passwordHash: "hash",
            status: "active",
          },
        });

        await logAudit({
          userId: user.id,
          operation: "CREATE",
          entityType: "UserAccount",
          entityId: user.id,
          afterValue: { email: "rollback@test.com" },
          tx,
        });

        throw new Error("Simulated transactional failure");
      })
    ).rejects.toThrow("Simulated transactional failure");

    const users = await prisma.userAccount.findMany();
    const logs = await prisma.auditLog.findMany();
    expect(users).toHaveLength(0);
    expect(logs).toHaveLength(0);
  });
});
