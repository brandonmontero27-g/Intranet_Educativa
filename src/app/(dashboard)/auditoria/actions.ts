"use server";

import { z } from "zod";
import { protectedAction } from "@/lib/actions/protected";
import { queryAuditLog } from "@/modules/audit/services/query";

const queryAuditLogSchema = z.object({
  entityType: z.string().optional(),
  entityId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  operation: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(50),
});

export const queryAuditLogAction = protectedAction(
  queryAuditLogSchema,
  "audit:read",
  async (input, session) => {
    return queryAuditLog(
      {
        entityType: input.entityType || undefined,
        entityId: input.entityId || undefined,
        userId: input.userId || undefined,
        dateFrom: input.dateFrom ? new Date(input.dateFrom) : undefined,
        dateTo: input.dateTo ? new Date(input.dateTo) : undefined,
        operation: input.operation || undefined,
      },
      { page: input.page, pageSize: input.pageSize },
      session.userId
    );
  }
);
