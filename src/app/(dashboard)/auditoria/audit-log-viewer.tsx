"use client";

import { useState, useTransition } from "react";
import { queryAuditLogAction } from "./actions";

interface AuditEntry {
  id: string;
  userId: string | null;
  operation: string;
  entityType: string;
  entityId: string | null;
  beforeValue: Record<string, unknown> | null;
  afterValue: Record<string, unknown> | null;
  reason: string | null;
  ipAddress: string | null;
  performedAt: string;
}

const OPERATIONS = [
  "system.initialize",
  "account.create",
  "account.activate",
  "account.deactivate",
  "account.reactivate",
  "account.password_reset",
  "person.document_update",
  "role.assign",
  "role.revoke",
  "teacher.section_assign",
  "teacher.section_reassign",
  "teacher.section_remove",
  "teacher.status_change",
  "staff.status_change",
  "tutoring.assign",
  "tutoring.reassign",
  "tutoring.remove",
  "parent.create",
  "parent_link.request",
  "parent_link.review",
  "parent_link.approve",
  "parent_link.reject",
  "parent_link.revoke",
  "student.create",
  "student.update",
  "student.associate_section",
  "student.reassign_section",
  "student.status_change",
  "institution.update_identity",
  "period.activate",
  "period.close",
];

const ENTITY_TYPES = [
  "Institution",
  "UserAccount",
  "Person",
  "InstitutionalProfile",
  "StudentProfile",
  "TeacherProfile",
  "StaffProfile",
  "ParentProfile",
  "ParentStudentLink",
  "AcademicPeriod",
  "StudentSectionAssociation",
  "TeacherSectionAssignment",
  "TutoringAssignment",
];

export function AuditLogViewer() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [filters, setFilters] = useState({
    operation: "",
    entityType: "",
    entityId: "",
    dateFrom: "",
    dateTo: "",
  });

  function search(pageNum: number = 1) {
    startTransition(async () => {
      setError("");
      const result = await queryAuditLogAction({
        operation: filters.operation || undefined,
        entityType: filters.entityType || undefined,
        entityId: filters.entityId || undefined,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
        page: pageNum,
        pageSize,
      });

      if (result.success) {
        setEntries(
          result.data.entries.map((e) => ({
            ...e,
            beforeValue: (e.beforeValue as Record<string, unknown>) ?? null,
            afterValue: (e.afterValue as Record<string, unknown>) ?? null,
            performedAt:
              typeof e.performedAt === "string"
                ? e.performedAt
                : new Date(e.performedAt as unknown as string).toISOString(),
          }))
        );
        setTotal(result.data.total);
        setPage(result.data.page);
        setLoaded(true);
      } else {
        setError(result.error);
      }
    });
  }

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Operación
            </label>
            <select
              value={filters.operation}
              onChange={(e) =>
                setFilters((f) => ({ ...f, operation: e.target.value }))
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Todas</option>
              {OPERATIONS.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Tipo de entidad
            </label>
            <select
              value={filters.entityType}
              onChange={(e) =>
                setFilters((f) => ({ ...f, entityType: e.target.value }))
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Todos</option>
              {ENTITY_TYPES.map((et) => (
                <option key={et} value={et}>
                  {et}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              ID de entidad
            </label>
            <input
              type="text"
              value={filters.entityId}
              onChange={(e) =>
                setFilters((f) => ({ ...f, entityId: e.target.value }))
              }
              placeholder="UUID"
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Desde
            </label>
            <input
              type="datetime-local"
              value={filters.dateFrom}
              onChange={(e) =>
                setFilters((f) => ({ ...f, dateFrom: e.target.value }))
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Hasta
            </label>
            <input
              type="datetime-local"
              value={filters.dateTo}
              onChange={(e) =>
                setFilters((f) => ({ ...f, dateTo: e.target.value }))
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={() => search(1)}
              disabled={isPending}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isPending ? "Buscando..." : "Buscar"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {error === "FORBIDDEN"
            ? "No tiene permisos para consultar el registro de auditoría."
            : error}
        </div>
      )}

      {loaded && (
        <div className="rounded-lg border border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <span className="text-sm text-gray-600">
              {total} registro{total !== 1 ? "s" : ""} encontrado
              {total !== 1 ? "s" : ""}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => search(page - 1)}
                  disabled={page <= 1 || isPending}
                  className="rounded px-2 py-1 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                >
                  Anterior
                </button>
                <span className="text-sm text-gray-500">
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => search(page + 1)}
                  disabled={page >= totalPages || isPending}
                  className="rounded px-2 py-1 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                >
                  Siguiente
                </button>
              </div>
            )}
          </div>

          {entries.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-500">
              No se encontraron registros con los filtros aplicados.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {entries.map((entry) => (
                <div key={entry.id} className="px-4 py-3">
                  <div
                    className="flex cursor-pointer items-center justify-between"
                    onClick={() =>
                      setExpandedId(expandedId === entry.id ? null : entry.id)
                    }
                  >
                    <div className="flex items-center gap-3">
                      <span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                        {entry.operation}
                      </span>
                      <span className="text-sm text-gray-700">
                        {entry.entityType}
                      </span>
                      {entry.entityId && (
                        <span className="font-mono text-xs text-gray-400">
                          {entry.entityId.slice(0, 8)}...
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-400">
                      {new Date(entry.performedAt).toLocaleString("es-PE")}
                    </span>
                  </div>

                  {expandedId === entry.id && (
                    <div className="mt-2 space-y-2 rounded bg-gray-50 p-3 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="font-medium text-gray-500">
                            ID registro:
                          </span>{" "}
                          <span className="font-mono text-gray-700">
                            {entry.id}
                          </span>
                        </div>
                        <div>
                          <span className="font-medium text-gray-500">
                            Usuario:
                          </span>{" "}
                          <span className="font-mono text-gray-700">
                            {entry.userId ?? "Sistema"}
                          </span>
                        </div>
                        {entry.reason && (
                          <div className="col-span-2">
                            <span className="font-medium text-gray-500">
                              Razón:
                            </span>{" "}
                            <span className="text-gray-700">
                              {entry.reason}
                            </span>
                          </div>
                        )}
                        {entry.ipAddress && (
                          <div>
                            <span className="font-medium text-gray-500">
                              IP:
                            </span>{" "}
                            <span className="text-gray-700">
                              {entry.ipAddress}
                            </span>
                          </div>
                        )}
                      </div>
                      {entry.beforeValue && (
                        <div>
                          <span className="font-medium text-gray-500">
                            Antes:
                          </span>
                          <pre className="mt-1 overflow-auto rounded bg-white p-2 text-gray-600">
                            {JSON.stringify(entry.beforeValue, null, 2)}
                          </pre>
                        </div>
                      )}
                      {entry.afterValue && (
                        <div>
                          <span className="font-medium text-gray-500">
                            Después:
                          </span>
                          <pre className="mt-1 overflow-auto rounded bg-white p-2 text-gray-600">
                            {JSON.stringify(entry.afterValue, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
