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
import { randomBytes } from "crypto";
import type { EmailAdapter } from "@/lib/email/adapter";
import { processEmailRetries } from "@/lib/email/retry-job";
import {
  encryptTokenPayload,
  generateToken,
  hashToken,
} from "@/lib/security/token";

const testPrisma = getTestPrisma();

beforeAll(async () => {
  process.env.EMAIL_TOKEN_KEY = randomBytes(32).toString("hex");
  process.env.RETRY_INTERVAL_MS = "60000";
  process.env.BASE_URL = "http://localhost:3000";
  await setupTestDatabase();
  await cleanupTestDatabase();
}, 30000);

afterEach(async () => {
  await cleanupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

function createMockAdapter(
  overrides?: Partial<EmailAdapter>
): EmailAdapter & { sendEmail: ReturnType<typeof vi.fn> } {
  return {
    sendEmail: vi.fn().mockResolvedValue({ externalId: "ext-mock-123" }),
    ...overrides,
  } as EmailAdapter & { sendEmail: ReturnType<typeof vi.fn> };
}

async function seedRole(name: string): Promise<string> {
  const role = await testPrisma.role.create({
    data: { name, displayName: name },
  });
  return role.id;
}

async function seedAccountWithDelivery(opts: {
  roleId: string;
  email: string;
  documentNumber: string;
  emailType?: "activation" | "recovery";
  deliveryStatus?: "pending" | "failed";
  retryCount?: number;
  maxRetries?: number;
  lastAttemptAt?: Date | null;
  tokenExpired?: boolean;
  tokenConsumed?: boolean;
  accountStatus?: string;
}) {
  const person = await testPrisma.person.create({
    data: {
      firstNames: "Retry",
      lastNames: "Test",
      documentType: "dni",
      documentNumber: opts.documentNumber,
      birthDate: new Date("2000-01-01"),
    },
  });

  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = opts.tokenExpired
    ? new Date(Date.now() - 3600000)
    : new Date(Date.now() + 48 * 60 * 60 * 1000);

  const account = await testPrisma.userAccount.create({
    data: {
      personId: person.id,
      email: opts.email,
      status:
        (opts.accountStatus as "pending_activation") ?? "pending_activation",
      activationTokenHash: opts.tokenConsumed ? null : tokenHash,
      activationExpiresAt: expiresAt,
    },
  });

  await testPrisma.userRole.create({
    data: {
      userId: account.id,
      roleId: opts.roleId,
      assignedBy: account.id,
      assignedAt: new Date(),
    },
  });

  const encrypted = opts.tokenConsumed
    ? null
    : (() => {
        const buf = encryptTokenPayload(rawToken);
        const ab = new ArrayBuffer(buf.byteLength);
        new Uint8Array(ab).set(buf);
        return new Uint8Array(ab);
      })();

  const delivery = await testPrisma.emailDelivery.create({
    data: {
      userId: account.id,
      emailType: opts.emailType ?? "activation",
      recipientEmail: opts.email,
      status: opts.deliveryStatus ?? "pending",
      retryCount: opts.retryCount ?? 0,
      maxRetries: opts.maxRetries ?? 3,
      idempotencyKey: crypto.randomUUID(),
      tokenPayloadEncrypted: encrypted,
      lastAttemptAt: opts.lastAttemptAt ?? null,
    },
  });

  return { person, account, delivery, rawToken };
}

async function seedRecoveryDelivery(opts: {
  roleId: string;
  email: string;
  documentNumber: string;
  deliveryStatus?: "pending" | "failed";
  retryCount?: number;
  maxRetries?: number;
  lastAttemptAt?: Date | null;
  tokenExpired?: boolean;
  tokenUsed?: boolean;
}) {
  const person = await testPrisma.person.create({
    data: {
      firstNames: "Recovery",
      lastNames: "Test",
      documentType: "dni",
      documentNumber: opts.documentNumber,
      birthDate: new Date("2000-01-01"),
    },
  });

  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = opts.tokenExpired
    ? new Date(Date.now() - 3600000)
    : new Date(Date.now() + 3600000);

  const account = await testPrisma.userAccount.create({
    data: {
      personId: person.id,
      email: opts.email,
      status: "active",
      activationTokenHash: null,
      activationExpiresAt: null,
    },
  });

  await testPrisma.userRole.create({
    data: {
      userId: account.id,
      roleId: opts.roleId,
      assignedBy: account.id,
      assignedAt: new Date(),
    },
  });

  await testPrisma.passwordResetToken.create({
    data: {
      userId: account.id,
      tokenHash,
      expiresAt,
      usedAt: opts.tokenUsed ? new Date() : null,
    },
  });

  const encrypted = (() => {
    const buf = encryptTokenPayload(rawToken);
    const ab = new ArrayBuffer(buf.byteLength);
    new Uint8Array(ab).set(buf);
    return new Uint8Array(ab);
  })();

  const delivery = await testPrisma.emailDelivery.create({
    data: {
      userId: account.id,
      emailType: "recovery",
      recipientEmail: opts.email,
      status: (opts.deliveryStatus as "pending") ?? "pending",
      retryCount: opts.retryCount ?? 0,
      maxRetries: opts.maxRetries ?? 3,
      idempotencyKey: crypto.randomUUID(),
      tokenPayloadEncrypted: encrypted,
      lastAttemptAt: opts.lastAttemptAt ?? null,
    },
  });

  return { person, account, delivery, rawToken, tokenHash };
}

describe("processEmailRetries — integration with PostgreSQL", () => {
  it("selects and sends eligible pending delivery", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "eligible@test.com",
      documentNumber: "80000001",
    });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.processed).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(adapter.sendEmail).toHaveBeenCalledOnce();
    expect(adapter.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "eligible@test.com",
        idempotencyKey: delivery.idempotencyKey,
        html: expect.stringContaining("activar-cuenta?token="),
      })
    );

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).toBe("sent");
    expect(updated!.externalId).toBe("ext-mock-123");
    expect(updated!.retryCount).toBe(1);
    expect(updated!.lastError).toBeNull();
  });

  it("excludes deliveries within retry interval (last_attempt_at too recent)", async () => {
    const roleId = await seedRole("admin");
    await seedAccountWithDelivery({
      roleId,
      email: "recent@test.com",
      documentNumber: "80000002",
      lastAttemptAt: new Date(),
    });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.processed).toBe(0);
    expect(adapter.sendEmail).not.toHaveBeenCalled();
  });

  it("excludes deliveries at max retries", async () => {
    const roleId = await seedRole("admin");
    await seedAccountWithDelivery({
      roleId,
      email: "maxed@test.com",
      documentNumber: "80000003",
      retryCount: 3,
      maxRetries: 3,
    });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.processed).toBe(0);
  });

  it("skips delivery with expired activation token and marks permanently failed", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "expired@test.com",
      documentNumber: "80000004",
      tokenExpired: true,
    });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.skipped).toBe(1);
    expect(result.processed).toBe(0);
    expect(adapter.sendEmail).not.toHaveBeenCalled();

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).toBe("failed");
    expect(updated!.lastError).toBe("Activation token expired");
    expect(updated!.retryCount).toBe(3);
  });

  it("skips delivery with consumed token (null payload) and marks permanently failed", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "consumed@test.com",
      documentNumber: "80000005",
      tokenConsumed: true,
    });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.skipped).toBe(1);

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).toBe("failed");
    expect(updated!.lastError).toContain("consumed");
  });

  it("handles provider failure — retries on next cycle", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "fail@test.com",
      documentNumber: "80000006",
    });
    const adapter = createMockAdapter({
      sendEmail: vi.fn().mockRejectedValue(new Error("Provider timeout")),
    });

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.failed).toBe(1);

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).toBe("failed");
    expect(updated!.lastError).toBe("Provider timeout");
    expect(updated!.retryCount).toBe(1);
    expect(updated!.lastAttemptAt).not.toBeNull();
  });

  it("exhaustion of retries — delivery stays failed permanently", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "exhaust@test.com",
      documentNumber: "80000007",
      retryCount: 2,
      maxRetries: 3,
      lastAttemptAt: new Date(Date.now() - 600000),
    });
    const adapter = createMockAdapter({
      sendEmail: vi.fn().mockRejectedValue(new Error("Still failing")),
    });

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.failed).toBe(1);

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.retryCount).toBe(3);
  });

  it("preserves idempotency key across retries (stable key)", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "idem@test.com",
      documentNumber: "80000008",
      deliveryStatus: "failed",
      retryCount: 1,
      lastAttemptAt: new Date(Date.now() - 600000),
    });
    const adapter = createMockAdapter();

    await processEmailRetries(adapter, testPrisma);

    expect(adapter.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: delivery.idempotencyKey,
      })
    );
  });

  it("concurrent processing — advisory lock ensures at most one processor wins", async () => {
    const roleId = await seedRole("admin");
    await seedAccountWithDelivery({
      roleId,
      email: "concurrent1@test.com",
      documentNumber: "80000009",
    });

    const secondPrisma = new (await import("@prisma/client")).PrismaClient({
      datasourceUrl: process.env.DATABASE_URL_TEST,
    });

    try {
      const adapter1 = createMockAdapter();
      const adapter2 = createMockAdapter();

      const [result1, result2] = await Promise.all([
        processEmailRetries(adapter1, testPrisma),
        processEmailRetries(adapter2, secondPrisma),
      ]);

      const totalProcessed = result1.processed + result2.processed;
      const totalSent = result1.succeeded + result2.succeeded;

      expect(totalProcessed).toBe(1);
      expect(totalSent).toBe(1);

      const sentDeliveries = await testPrisma.emailDelivery.findMany({
        where: { status: "sent" },
      });
      expect(sentDeliveries).toHaveLength(1);
    } finally {
      await secondPrisma.$disconnect();
    }
  });

  it("recovery after interruption — delivery reserved in Phase 1 is re-eligible after interval", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "interrupt@test.com",
      documentNumber: "80000011",
    });

    await testPrisma.emailDelivery.update({
      where: { id: delivery.id },
      data: { lastAttemptAt: new Date(Date.now() - 10000) },
    });

    const adapter1 = createMockAdapter();
    const result1 = await processEmailRetries(adapter1, testPrisma);
    expect(result1.processed).toBe(0);

    await testPrisma.emailDelivery.update({
      where: { id: delivery.id },
      data: { lastAttemptAt: new Date(Date.now() - 600000) },
    });

    const adapter2 = createMockAdapter();
    const result2 = await processEmailRetries(adapter2, testPrisma);
    expect(result2.processed).toBe(1);
    expect(result2.succeeded).toBe(1);
  });

  it("skips already-activated account delivery", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "activated@test.com",
      documentNumber: "80000012",
      accountStatus: "active",
    });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.skipped).toBe(1);

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).toBe("failed");
    expect(updated!.lastError).toContain("active");
    expect(updated!.lastError).toContain("no longer applicable");
  });

  it("L1: stale update prevention — delivery re-reserved during send", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "stale@test.com",
      documentNumber: "80000020",
    });

    const adapter = createMockAdapter({
      sendEmail: vi.fn().mockImplementation(async () => {
        await testPrisma.emailDelivery.update({
          where: { id: delivery.id },
          data: { lastAttemptAt: new Date(Date.now() + 60000) },
        });
        return { externalId: "ext-stale-123" };
      }),
    });

    const result = await processEmailRetries(adapter, testPrisma);

    expect(adapter.sendEmail).toHaveBeenCalledOnce();
    expect(result.succeeded).toBe(0);
    expect(result.skipped).toBe(1);

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).not.toBe("sent");
  });

  it("L2: superseded activation token — old delivery not sent after resend", async () => {
    const roleId = await seedRole("admin");
    const { delivery, account } = await seedAccountWithDelivery({
      roleId,
      email: "superseded@test.com",
      documentNumber: "80000021",
    });

    const newToken = generateToken();
    const newTokenHash = hashToken(newToken);
    await testPrisma.userAccount.update({
      where: { id: account.id },
      data: {
        activationTokenHash: newTokenHash,
        activationExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    });

    const adapter = createMockAdapter();
    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.skipped).toBe(1);
    expect(result.processed).toBe(0);
    expect(adapter.sendEmail).not.toHaveBeenCalled();

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).toBe("failed");
    expect(updated!.lastError).toBe(
      "Activation token superseded by newer token"
    );
    expect(updated!.retryCount).toBe(3);
  });

  it("L3: provider timeout — delivery stays retryable with idempotency key", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedAccountWithDelivery({
      roleId,
      email: "timeout@test.com",
      documentNumber: "80000022",
    });

    const adapter = createMockAdapter({
      sendEmail: vi
        .fn()
        .mockRejectedValue(
          new Error(
            "Resend API request timed out after 30s (delivery status uncertain)"
          )
        ),
    });

    const result = await processEmailRetries(adapter, testPrisma);
    expect(result.failed).toBe(1);

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.status).toBe("failed");
    expect(updated!.lastError).toContain("timed out");
    expect(updated!.retryCount).toBe(1);
    expect(updated!.idempotencyKey).toBe(delivery.idempotencyKey);

    await testPrisma.emailDelivery.update({
      where: { id: delivery.id },
      data: { lastAttemptAt: new Date(Date.now() - 600000) },
    });

    const adapter2 = createMockAdapter();
    const result2 = await processEmailRetries(adapter2, testPrisma);
    expect(result2.succeeded).toBe(1);

    expect(adapter2.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: delivery.idempotencyKey,
      })
    );
  });

  it("L4: recovery with multiple tokens — no duplicate processing", async () => {
    const roleId = await seedRole("admin");
    const { account, delivery: _delivery } = await seedRecoveryDelivery({
      roleId,
      email: "multitoken@test.com",
      documentNumber: "80000030",
    });

    const extraToken = generateToken();
    await testPrisma.passwordResetToken.create({
      data: {
        userId: account.id,
        tokenHash: hashToken(extraToken),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    const adapter = createMockAdapter();
    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.processed).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(adapter.sendEmail).toHaveBeenCalledOnce();
  });

  it("L4: recovery — specific token expired while others valid", async () => {
    const roleId = await seedRole("admin");
    const { account, delivery } = await seedRecoveryDelivery({
      roleId,
      email: "specificexp@test.com",
      documentNumber: "80000031",
      tokenExpired: true,
    });

    const freshToken = generateToken();
    await testPrisma.passwordResetToken.create({
      data: {
        userId: account.id,
        tokenHash: hashToken(freshToken),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    const adapter = createMockAdapter();
    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.skipped).toBe(1);
    expect(adapter.sendEmail).not.toHaveBeenCalled();

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.lastError).toBe("Recovery token expired");
  });

  it("L4: recovery — consumed token (used_at set)", async () => {
    const roleId = await seedRole("admin");
    const { delivery } = await seedRecoveryDelivery({
      roleId,
      email: "usedtoken@test.com",
      documentNumber: "80000032",
      tokenUsed: true,
    });

    const adapter = createMockAdapter();
    const result = await processEmailRetries(adapter, testPrisma);

    expect(result.skipped).toBe(1);

    const updated = await testPrisma.emailDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(updated!.lastError).toBe("Recovery token consumed or not found");
  });
});
