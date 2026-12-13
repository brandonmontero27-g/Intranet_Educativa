import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db/client", () => ({
  prisma: {
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: "mock-audit-id" }),
    },
  },
}));

import { logAudit } from "@/modules/audit/services/audit-log";
import { prisma } from "@/lib/db/client";

const mockCreate = vi.mocked(prisma.auditLog.create);

describe("AuditLog sanitization", () => {
  beforeEach(() => {
    mockCreate.mockClear();
    mockCreate.mockResolvedValue({ id: "mock-audit-id" } as never);
  });

  it("strips password_hash from beforeValue and afterValue", async () => {
    await logAudit({
      operation: "UPDATE",
      entityType: "User",
      entityId: "u1",
      beforeValue: { email: "old@test.com", password_hash: "oldhash" },
      afterValue: { email: "new@test.com", password_hash: "newhash" },
    });

    const call = mockCreate.mock.calls[0]![0];
    const before = call.data.beforeValue as Record<string, unknown>;
    const after = call.data.afterValue as Record<string, unknown>;
    expect(before).not.toHaveProperty("password_hash");
    expect(after).not.toHaveProperty("password_hash");
    expect(before).toHaveProperty("email", "old@test.com");
    expect(after).toHaveProperty("email", "new@test.com");
  });

  it("strips passwordHash (camelCase variant)", async () => {
    await logAudit({
      operation: "UPDATE",
      entityType: "User",
      entityId: "u1",
      beforeValue: { passwordHash: "hash1" },
      afterValue: { passwordHash: "hash2" },
    });

    const call = mockCreate.mock.calls[0]![0];
    const before = call.data.beforeValue as Record<string, unknown>;
    const after = call.data.afterValue as Record<string, unknown>;
    expect(before).not.toHaveProperty("passwordHash");
    expect(after).not.toHaveProperty("passwordHash");
  });

  it("strips tokenHash and token_hash", async () => {
    await logAudit({
      operation: "CREATE",
      entityType: "Session",
      entityId: "s1",
      afterValue: {
        tokenHash: "abc",
        token_hash: "def",
        userId: "u1",
      },
    });

    const call = mockCreate.mock.calls[0]![0];
    const after = call.data.afterValue as Record<string, unknown>;
    expect(after).not.toHaveProperty("tokenHash");
    expect(after).not.toHaveProperty("token_hash");
    expect(after).toHaveProperty("userId", "u1");
  });

  it("strips activationTokenHash and tokenPayloadEncrypted", async () => {
    await logAudit({
      operation: "UPDATE",
      entityType: "User",
      entityId: "u1",
      afterValue: {
        activationTokenHash: "hash",
        activation_token_hash: "hash",
        tokenPayloadEncrypted: "enc",
        token_payload_encrypted: "enc",
        email: "test@test.com",
      },
    });

    const call = mockCreate.mock.calls[0]![0];
    const after = call.data.afterValue as Record<string, unknown>;
    expect(after).not.toHaveProperty("activationTokenHash");
    expect(after).not.toHaveProperty("activation_token_hash");
    expect(after).not.toHaveProperty("tokenPayloadEncrypted");
    expect(after).not.toHaveProperty("token_payload_encrypted");
    expect(after).toHaveProperty("email");
  });

  it("excludes unchanged minor personal fields for StudentProfile", async () => {
    await logAudit({
      operation: "UPDATE",
      entityType: "StudentProfile",
      entityId: "sp1",
      beforeValue: {
        status: "active",
        address: "Calle 123",
        emergencyContactName: "Juan",
      },
      afterValue: {
        status: "inactive",
        address: "Calle 123",
        emergencyContactName: "Juan",
      },
    });

    const call = mockCreate.mock.calls[0]![0];
    const before = call.data.beforeValue as Record<string, unknown>;
    const after = call.data.afterValue as Record<string, unknown>;
    expect(before).toHaveProperty("status");
    expect(before).not.toHaveProperty("address");
    expect(before).not.toHaveProperty("emergencyContactName");
    expect(after).toHaveProperty("status");
    expect(after).not.toHaveProperty("address");
  });

  it("includes changed minor personal fields for StudentProfile", async () => {
    await logAudit({
      operation: "UPDATE",
      entityType: "StudentProfile",
      entityId: "sp1",
      beforeValue: { address: "Calle 123", status: "active" },
      afterValue: { address: "Calle 456", status: "active" },
    });

    const call = mockCreate.mock.calls[0]![0];
    const before = call.data.beforeValue as Record<string, unknown>;
    const after = call.data.afterValue as Record<string, unknown>;
    expect(before).toHaveProperty("address", "Calle 123");
    expect(after).toHaveProperty("address", "Calle 456");
  });

  it("does not exclude minor personal fields for non-minor entities", async () => {
    await logAudit({
      operation: "UPDATE",
      entityType: "TeacherProfile",
      entityId: "tp1",
      beforeValue: { address: "Calle 123", status: "active" },
      afterValue: { address: "Calle 123", status: "inactive" },
    });

    const call = mockCreate.mock.calls[0]![0];
    const before = call.data.beforeValue as Record<string, unknown>;
    expect(before).toHaveProperty("address");
  });

  it("throws when operation is missing", async () => {
    await expect(
      logAudit({
        operation: "",
        entityType: "User",
      })
    ).rejects.toThrow("operation and entityType are required");
  });

  it("throws when entityType is missing", async () => {
    await expect(
      logAudit({
        operation: "CREATE",
        entityType: "",
      })
    ).rejects.toThrow("operation and entityType are required");
  });
});
