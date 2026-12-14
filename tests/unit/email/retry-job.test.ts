import { describe, it, expect, vi, beforeEach } from "vitest";
import type { EmailAdapter } from "@/lib/email/adapter";

const {
  mockQueryRaw,
  mockTransaction,
  mockUpdateMany,
  mockFindUnique,
  mockFindFirstToken,
} = vi.hoisted(() => {
  const fn = vi.fn;
  return {
    mockQueryRaw: fn(),
    mockTransaction: fn(),
    mockUpdateMany: fn(),
    mockFindUnique: fn(),
    mockFindFirstToken: fn(),
  };
});

const mockPrisma = {
  $transaction: (...args: unknown[]) => mockTransaction(...args),
  $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
  emailDelivery: {
    updateMany: (...args: unknown[]) => mockUpdateMany(...args),
  },
  userAccount: {
    findUnique: (...args: unknown[]) => mockFindUnique(...args),
  },
  passwordResetToken: {
    findFirst: (...args: unknown[]) => mockFindFirstToken(...args),
  },
};

vi.mock("@/lib/security/token", () => ({
  decryptTokenPayload: vi.fn().mockReturnValue("raw-token-hex"),
  hashToken: vi.fn().mockReturnValue("hashed-raw-token-hex"),
}));

import { processEmailRetries } from "@/lib/email/retry-job";
import type { PrismaClient } from "@prisma/client";

function createMockAdapter(overrides?: Partial<EmailAdapter>): EmailAdapter {
  return {
    sendEmail: vi.fn().mockResolvedValue({ externalId: "ext-123" }),
    ...overrides,
  };
}

function makeDeliveryRow(overrides?: Record<string, unknown>) {
  return {
    id: "del-1",
    user_id: "user-1",
    email_type: "activation",
    recipient_email: "test@example.com",
    retry_count: 0,
    max_retries: 3,
    idempotency_key: "idem-key-1",
    token_payload_encrypted: Buffer.from("encrypted-data"),
    ...overrides,
  };
}

function mockAccountState(overrides?: Record<string, unknown>) {
  return {
    status: "pending_activation",
    activationTokenHash: "hashed-raw-token-hex",
    activationExpiresAt: new Date(Date.now() + 3600000),
    ...overrides,
  };
}

describe("processEmailRetries — two-phase processing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RETRY_INTERVAL_MS = "300000";
    process.env.BASE_URL = "http://localhost:3000";
    mockUpdateMany.mockResolvedValue({ count: 1 });
    mockFindUnique.mockResolvedValue(mockAccountState());
  });

  function setupTransaction(deliveries: ReturnType<typeof makeDeliveryRow>[]) {
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => Promise<unknown>) => {
        const txMock = {
          $queryRaw: vi.fn(),
        };
        txMock.$queryRaw
          .mockResolvedValueOnce([{ locked: true }])
          .mockResolvedValueOnce(deliveries);
        for (let i = 0; i < deliveries.length; i++) {
          txMock.$queryRaw.mockResolvedValueOnce(undefined);
        }
        return fn(txMock as unknown as typeof mockPrisma);
      }
    );
  }

  it("selects eligible deliveries with advisory lock and FOR UPDATE SKIP LOCKED", async () => {
    setupTransaction([makeDeliveryRow()]);
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.processed).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(adapter.sendEmail).toHaveBeenCalledOnce();
  });

  it("returns empty when advisory lock is not acquired", async () => {
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => Promise<unknown>) => {
        const txMock = {
          $queryRaw: vi.fn().mockResolvedValueOnce([{ locked: false }]),
        };
        return fn(txMock as unknown as typeof mockPrisma);
      }
    );
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.processed).toBe(0);
    expect(adapter.sendEmail).not.toHaveBeenCalled();
  });

  it("skips delivery with expired activation token", async () => {
    setupTransaction([makeDeliveryRow()]);
    mockFindUnique.mockResolvedValue(
      mockAccountState({
        activationExpiresAt: new Date(Date.now() - 1000),
      })
    );
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
    expect(result.processed).toBe(0);
    expect(adapter.sendEmail).not.toHaveBeenCalled();
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "failed",
          lastError: "Activation token expired",
          retryCount: 3,
        }),
      })
    );
  });

  it("skips delivery with consumed activation token", async () => {
    setupTransaction([makeDeliveryRow()]);
    mockFindUnique.mockResolvedValue(
      mockAccountState({ activationTokenHash: null })
    );
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastError: "Activation token consumed",
        }),
      })
    );
  });

  it("skips delivery for account no longer in pending_activation", async () => {
    setupTransaction([makeDeliveryRow()]);
    mockFindUnique.mockResolvedValue(mockAccountState({ status: "active" }));
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
  });

  it("skips delivery with null token_payload_encrypted", async () => {
    setupTransaction([makeDeliveryRow({ token_payload_encrypted: null })]);
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastError: "Token payload missing (consumed or cleared)",
        }),
      })
    );
  });

  it("preserves existing idempotency key on retry", async () => {
    setupTransaction([makeDeliveryRow({ idempotency_key: "stable-key" })]);
    const adapter = createMockAdapter();

    await processEmailRetries(adapter, mockPrisma as unknown as PrismaClient);

    expect(adapter.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: "stable-key" })
    );
  });

  it("handles send failure — increments retry, sets failed status", async () => {
    setupTransaction([makeDeliveryRow()]);
    const adapter = createMockAdapter({
      sendEmail: vi.fn().mockRejectedValue(new Error("Provider timeout")),
    });

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.failed).toBe(1);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { not: "sent" },
        }),
        data: expect.objectContaining({
          status: "failed",
          lastError: "Provider timeout",
          retryCount: { increment: 1 },
        }),
      })
    );
  });

  it("handles successful send — sets sent status via conditional update", async () => {
    setupTransaction([makeDeliveryRow()]);
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.succeeded).toBe(1);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "del-1",
          lastAttemptAt: expect.any(Date),
        }),
        data: expect.objectContaining({
          status: "sent",
          externalId: "ext-123",
          lastError: null,
        }),
      })
    );
  });

  it("processes multiple deliveries sequentially", async () => {
    setupTransaction([
      makeDeliveryRow({ id: "del-1" }),
      makeDeliveryRow({ id: "del-2", idempotency_key: "key-2" }),
    ]);
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.processed).toBe(2);
    expect(result.succeeded).toBe(2);
    expect(adapter.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("builds correct URL for activation email", async () => {
    setupTransaction([makeDeliveryRow({ email_type: "activation" })]);
    const adapter = createMockAdapter();

    await processEmailRetries(adapter, mockPrisma as unknown as PrismaClient);

    expect(adapter.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Activación de cuenta — Intranet Educativa",
        html: expect.stringContaining("activar-cuenta?token=raw-token-hex"),
      })
    );
  });

  it("builds correct URL for recovery email", async () => {
    setupTransaction([makeDeliveryRow({ email_type: "recovery" })]);
    mockFindUnique.mockResolvedValue(mockAccountState({ status: "active" }));
    mockFindFirstToken.mockResolvedValue({
      expiresAt: new Date(Date.now() + 3600000),
    });
    const adapter = createMockAdapter();

    await processEmailRetries(adapter, mockPrisma as unknown as PrismaClient);

    expect(adapter.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Recuperación de contraseña — Intranet Educativa",
        html: expect.stringContaining(
          "recuperar-acceso/restablecer?token=raw-token-hex"
        ),
      })
    );
  });

  it("rejects invalid RETRY_INTERVAL_MS", async () => {
    process.env.RETRY_INTERVAL_MS = "500";
    const adapter = createMockAdapter();

    await expect(
      processEmailRetries(adapter, mockPrisma as unknown as PrismaClient)
    ).rejects.toThrow("RETRY_INTERVAL_MS must be a finite number >= 10000");
  });

  it("skips recovery delivery when recovery token expired", async () => {
    setupTransaction([makeDeliveryRow({ email_type: "recovery" })]);
    mockFindUnique.mockResolvedValue(mockAccountState({ status: "active" }));
    mockFindFirstToken.mockResolvedValue({
      expiresAt: new Date(Date.now() - 1000),
    });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastError: "Recovery token expired",
        }),
      })
    );
  });

  it("skips recovery delivery for deactivated account", async () => {
    setupTransaction([makeDeliveryRow({ email_type: "recovery" })]);
    mockFindUnique.mockResolvedValue(
      mockAccountState({ status: "deactivated" })
    );
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
  });

  it("L2: skips delivery with superseded activation token", async () => {
    setupTransaction([makeDeliveryRow()]);
    mockFindUnique.mockResolvedValue(
      mockAccountState({ activationTokenHash: "different-hash-from-resend" })
    );
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
    expect(adapter.sendEmail).not.toHaveBeenCalled();
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastError: "Activation token superseded by newer token",
          retryCount: 3,
        }),
      })
    );
  });

  it("L1: stale update returns count 0 — not counted as succeeded", async () => {
    setupTransaction([makeDeliveryRow()]);
    mockUpdateMany.mockResolvedValue({ count: 0 });
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(adapter.sendEmail).toHaveBeenCalledOnce();
    expect(result.succeeded).toBe(0);
    expect(result.skipped).toBe(1);
  });

  it("L3: handles provider timeout — marks as failed with uncertain status", async () => {
    setupTransaction([makeDeliveryRow()]);
    mockUpdateMany.mockResolvedValue({ count: 1 });
    const adapter = createMockAdapter({
      sendEmail: vi
        .fn()
        .mockRejectedValue(
          new Error(
            "Resend API request timed out after 30s (delivery status uncertain)"
          )
        ),
    });

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.failed).toBe(1);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "failed",
          lastError: expect.stringContaining("timed out"),
        }),
      })
    );
  });

  it("L4: recovery token lookup uses specific hash, not any token", async () => {
    setupTransaction([makeDeliveryRow({ email_type: "recovery" })]);
    mockFindUnique.mockResolvedValue(mockAccountState({ status: "active" }));
    mockFindFirstToken.mockResolvedValue(null);
    const adapter = createMockAdapter();

    const result = await processEmailRetries(
      adapter,
      mockPrisma as unknown as PrismaClient
    );

    expect(result.skipped).toBe(1);
    expect(mockFindFirstToken).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenHash: "hashed-raw-token-hex", usedAt: null },
      })
    );
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastError: "Recovery token consumed or not found",
        }),
      })
    );
  });
});
