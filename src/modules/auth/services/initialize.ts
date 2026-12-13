import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/lib/security/hash";
import { constantTimeEqual } from "@/lib/security/constant-time";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type { InitializeSuperAdminInput } from "@/modules/auth/validators/initialize";
import type { InitializeSuperAdminResult } from "@/modules/auth/types";

const ADVISORY_LOCK_ID = 1000001;

export async function initializeSuperAdmin(
  input: InitializeSuperAdminInput
): Promise<ActionResult<InitializeSuperAdminResult>> {
  const envSecret = process.env.INIT_SECRET;
  if (!envSecret) {
    return fail(ErrorCodes.INVALID_INIT_SECRET);
  }

  if (!constantTimeEqual(input.initSecret, envSecret)) {
    return fail(ErrorCodes.INVALID_INIT_SECRET);
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_ID}::bigint)`;

        const existingAccounts = await tx.userAccount.count();
        if (existingAccounts > 0) {
          throw new AlreadyInitializedError();
        }

        const person = await tx.person.create({
          data: {
            institutionId: null,
            firstNames: input.firstName,
            lastNames: input.lastName,
            documentType: input.documentType,
            documentNumber: input.documentNumber,
            birthDate: input.birthDate,
          },
        });

        const superadminRole = await tx.role.findUnique({
          where: { name: "superadmin" },
        });
        if (!superadminRole) {
          throw new Error("Role superadmin not found — run seed first");
        }

        const userAccount = await tx.userAccount.create({
          data: {
            personId: person.id,
            email: input.email,
            passwordHash,
            status: "active",
          },
        });

        await tx.userRole.create({
          data: {
            userId: userAccount.id,
            roleId: superadminRole.id,
            assignedBy: userAccount.id,
            assignedAt: new Date(),
          },
        });

        await logAudit({
          userId: userAccount.id,
          operation: "system.initialize",
          entityType: "UserAccount",
          entityId: userAccount.id,
          afterValue: {
            email: input.email,
            status: "active",
            role: "superadmin",
          },
          reason: "Inicialización del sistema — primer superadministrador",
          tx,
        });

        return { userId: userAccount.id };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 10000,
      }
    );

    return ok(result);
  } catch (error) {
    if (error instanceof AlreadyInitializedError) {
      return fail(ErrorCodes.SYSTEM_ALREADY_INITIALIZED);
    }
    throw error;
  }
}

class AlreadyInitializedError extends Error {
  constructor() {
    super("System already initialized");
    this.name = "AlreadyInitializedError";
  }
}
