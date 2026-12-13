import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma as globalPrisma } from "@/lib/db/client";

type PrismaTransactionClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

const SANITIZED_FIELDS = new Set([
  "password_hash",
  "passwordHash",
  "token_hash",
  "tokenHash",
  "activation_token_hash",
  "activationTokenHash",
  "token_payload_encrypted",
  "tokenPayloadEncrypted",
]);

const MINOR_PERSONAL_FIELDS = new Set([
  "address",
  "emergency_contact_name",
  "emergencyContactName",
  "emergency_contact_relation",
  "emergencyContactRelation",
  "emergency_contact_phone",
  "emergencyContactPhone",
]);

const MINOR_ENTITIES = new Set(["StudentProfile", "StudentSectionAssociation"]);

function sanitizeValue(
  value: Prisma.InputJsonValue | undefined,
  entityType: string,
  changedFields?: Set<string>
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) return value;

  const record = value as Record<string, unknown>;
  const sanitized: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(record)) {
    if (SANITIZED_FIELDS.has(key)) continue;

    if (
      MINOR_ENTITIES.has(entityType) &&
      MINOR_PERSONAL_FIELDS.has(key) &&
      changedFields &&
      !changedFields.has(key)
    ) {
      continue;
    }

    sanitized[key] = val;
  }

  return sanitized as Prisma.InputJsonValue;
}

export interface AuditLogInput {
  userId?: string;
  operation: string;
  entityType: string;
  entityId?: string;
  beforeValue?: Record<string, unknown>;
  afterValue?: Record<string, unknown>;
  reason?: string;
  ipAddress?: string;
  tx?: PrismaTransactionClient;
}

export async function logAudit(
  input: AuditLogInput
): Promise<{ auditId: string }> {
  if (!input.operation || !input.entityType) {
    throw new Error("operation and entityType are required for audit logging");
  }

  const changedFields = new Set<string>();
  if (input.beforeValue && input.afterValue) {
    const allKeys = new Set([
      ...Object.keys(input.beforeValue),
      ...Object.keys(input.afterValue),
    ]);
    for (const key of allKeys) {
      if (input.beforeValue[key] !== input.afterValue[key]) {
        changedFields.add(key);
      }
    }
  }

  const client = input.tx ?? globalPrisma;
  const record = await client.auditLog.create({
    data: {
      userId: input.userId,
      operation: input.operation,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeValue: sanitizeValue(
        input.beforeValue as Prisma.InputJsonValue,
        input.entityType,
        changedFields
      ) as Prisma.InputJsonValue,
      afterValue: sanitizeValue(
        input.afterValue as Prisma.InputJsonValue,
        input.entityType,
        changedFields
      ) as Prisma.InputJsonValue,
      reason: input.reason,
      ipAddress: input.ipAddress,
    },
  });

  return { auditId: record.id };
}
