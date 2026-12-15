import { prisma } from "@/lib/db/client";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";

const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 50;

interface AuditFilters {
  entityType?: string;
  entityId?: string;
  userId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  operation?: string;
}

interface AuditPagination {
  page: number;
  pageSize: number;
}

interface AuditEntry {
  id: string;
  userId: string | null;
  operation: string;
  entityType: string;
  entityId: string | null;
  beforeValue: unknown;
  afterValue: unknown;
  reason: string | null;
  ipAddress: string | null;
  performedAt: Date;
}

export async function queryAuditLog(
  filters: AuditFilters,
  pagination: AuditPagination,
  requestUserId: string
): Promise<
  ActionResult<{ entries: AuditEntry[]; total: number; page: number }>
> {
  const authResult = await canPerform(requestUserId, "audit:read");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const pageSize = Math.min(
    Math.max(1, pagination.pageSize || DEFAULT_PAGE_SIZE),
    MAX_PAGE_SIZE
  );
  const page = Math.max(1, pagination.page || 1);

  const where: Record<string, unknown> = {};

  if (filters.entityType) where.entityType = filters.entityType;
  if (filters.entityId) where.entityId = filters.entityId;
  if (filters.userId) where.userId = filters.userId;
  if (filters.operation) where.operation = filters.operation;

  if (filters.dateFrom || filters.dateTo) {
    const performedAt: Record<string, Date> = {};
    if (filters.dateFrom) performedAt.gte = filters.dateFrom;
    if (filters.dateTo) performedAt.lte = filters.dateTo;
    where.performedAt = performedAt;
  }

  const [entries, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { performedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return ok({
    entries: entries.map((e) => ({
      id: e.id,
      userId: e.userId,
      operation: e.operation,
      entityType: e.entityType,
      entityId: e.entityId,
      beforeValue: e.beforeValue,
      afterValue: e.afterValue,
      reason: e.reason,
      ipAddress: e.ipAddress,
      performedAt: e.performedAt,
    })),
    total,
    page,
  });
}
