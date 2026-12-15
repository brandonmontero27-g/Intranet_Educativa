"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  changeTeacherStatusAction,
  assignTeacherToSectionAction,
  reassignTeacherSectionAction,
  removeTeacherFromSectionAction,
} from "../actions";

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  inactive: "Inactivo",
  on_leave: "Con licencia",
};

const ASSIGNMENT_STATUS_LABELS: Record<string, string> = {
  active: "Vigente",
  finalized: "Finalizada",
};

interface TeacherDetailProps {
  teacher: {
    id: string;
    person: {
      id: string;
      firstNames: string;
      lastNames: string;
      documentType: string;
      documentNumber: string;
    };
    email: string | null;
    phone: string | null;
    specialty: string | null;
    status: string;
    version: number;
    assignments: Array<{
      id: string;
      sectionName: string;
      gradeName: string;
      levelName: string;
      periodName: string;
      startDate: string | Date;
      endDate: string | Date | null;
      endReason: string | null;
      status: string;
    }>;
  };
}

export function TeacherDetail({ teacher }: TeacherDetailProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showStatusForm, setShowStatusForm] = useState(false);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [showReassignForm, setShowReassignForm] = useState(false);
  const [showRemoveForm, setShowRemoveForm] = useState(false);

  const activeAssignments = teacher.assignments.filter(
    (a) => a.status === "active"
  );

  async function handleStatusChange(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await changeTeacherStatusAction({
      teacherId: teacher.id,
      newStatus: form.get("newStatus") as "inactive" | "on_leave" | "active",
      reason: form.get("reason") as string,
    });
    if (result.success) {
      setSuccess("Estado actualizado correctamente.");
      setShowStatusForm(false);
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  async function handleAssign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await assignTeacherToSectionAction({
      teacherId: teacher.id,
      sectionId: form.get("sectionId") as string,
    });
    if (result.success) {
      setSuccess("Docente asignado a sección.");
      setShowAssignForm(false);
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  async function handleReassign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await reassignTeacherSectionAction({
      teacherId: teacher.id,
      currentSectionId: form.get("currentSectionId") as string,
      newSectionId: form.get("newSectionId") as string,
      reason: form.get("reason") as string,
    });
    if (result.success) {
      setSuccess("Sección reasignada correctamente.");
      setShowReassignForm(false);
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  async function handleRemove(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await removeTeacherFromSectionAction({
      teacherId: teacher.id,
      sectionId: form.get("sectionId") as string,
      reason: form.get("reason") as string,
    });
    if (result.success) {
      setSuccess("Docente removido de sección.");
      setShowRemoveForm(false);
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  const statusOptions =
    teacher.status === "active"
      ? [
          { value: "inactive", label: "Inactivo" },
          { value: "on_leave", label: "Con licencia" },
        ]
      : teacher.status === "inactive"
        ? [{ value: "active", label: "Activo" }]
        : [{ value: "active", label: "Activo" }];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/docentes"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          &larr; Volver
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          {teacher.person.lastNames}, {teacher.person.firstNames}
        </h1>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
          {STATUS_LABELS[teacher.status] ?? teacher.status}
        </span>
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-md bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Datos personales</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Documento</dt>
            <dd>
              {teacher.person.documentType.toUpperCase()}{" "}
              {teacher.person.documentNumber}
            </dd>
            {teacher.specialty && (
              <>
                <dt className="text-muted-foreground">Especialidad</dt>
                <dd>{teacher.specialty}</dd>
              </>
            )}
            {teacher.email && (
              <>
                <dt className="text-muted-foreground">Email</dt>
                <dd>{teacher.email}</dd>
              </>
            )}
            {teacher.phone && (
              <>
                <dt className="text-muted-foreground">Teléfono</dt>
                <dd>{teacher.phone}</dd>
              </>
            )}
          </dl>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Estado</h2>
          <p className="text-sm">
            {STATUS_LABELS[teacher.status] ?? teacher.status}
          </p>
          <button
            onClick={() => setShowStatusForm(!showStatusForm)}
            className="mt-3 text-xs font-medium text-primary hover:underline"
          >
            Cambiar estado
          </button>
        </div>

        <div className="rounded-lg border bg-card p-4 md:col-span-2">
          <h2 className="mb-3 font-semibold">Secciones asignadas</h2>
          {activeAssignments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin secciones asignadas activas.
            </p>
          ) : (
            <ul className="space-y-1 text-sm">
              {activeAssignments.map((a) => (
                <li key={a.id}>
                  {a.levelName} - {a.gradeName} &quot;{a.sectionName}&quot; (
                  {a.periodName})
                </li>
              ))}
            </ul>
          )}
          {teacher.status === "active" && (
            <div className="mt-3 flex gap-3">
              <button
                onClick={() => setShowAssignForm(!showAssignForm)}
                className="text-xs font-medium text-primary hover:underline"
              >
                Asignar sección
              </button>
              {activeAssignments.length > 0 && (
                <>
                  <button
                    onClick={() => setShowReassignForm(!showReassignForm)}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Reasignar sección
                  </button>
                  <button
                    onClick={() => setShowRemoveForm(!showRemoveForm)}
                    className="text-xs font-medium text-destructive hover:underline"
                  >
                    Remover de sección
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {showStatusForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Cambiar estado del docente</h3>
          <form
            onSubmit={handleStatusChange}
            className="grid gap-3 sm:grid-cols-2"
          >
            <div>
              <label className="text-sm font-medium">Nuevo estado</label>
              <select
                name="newStatus"
                required
                className="mt-1 h-9 w-full rounded-md border px-2 text-sm"
              >
                <option value="">Seleccionar...</option>
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Motivo</label>
              <input
                name="reason"
                required
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <button
                type="submit"
                className="h-9 rounded-md bg-destructive px-4 text-sm text-destructive-foreground"
              >
                Confirmar cambio
              </button>
            </div>
          </form>
        </div>
      )}

      {showAssignForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Asignar sección</h3>
          <form onSubmit={handleAssign} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">ID de sección</label>
              <input
                name="sectionId"
                required
                placeholder="UUID de la sección"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="h-9 rounded-md bg-primary px-4 text-sm text-primary-foreground"
              >
                Asignar
              </button>
            </div>
          </form>
        </div>
      )}

      {showReassignForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Reasignar sección</h3>
          <form onSubmit={handleReassign} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Sección actual (ID)</label>
              <input
                name="currentSectionId"
                required
                placeholder="UUID de la sección actual"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Nueva sección (ID)</label>
              <input
                name="newSectionId"
                required
                placeholder="UUID de la nueva sección"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Motivo</label>
              <input
                name="reason"
                required
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="h-9 rounded-md bg-primary px-4 text-sm text-primary-foreground"
              >
                Reasignar
              </button>
            </div>
          </form>
        </div>
      )}

      {showRemoveForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Remover de sección</h3>
          <form onSubmit={handleRemove} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">ID de sección</label>
              <input
                name="sectionId"
                required
                placeholder="UUID de la sección"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Motivo</label>
              <input
                name="reason"
                required
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <button
                type="submit"
                className="h-9 rounded-md bg-destructive px-4 text-sm text-destructive-foreground"
              >
                Remover
              </button>
            </div>
          </form>
        </div>
      )}

      {teacher.assignments.length > 0 && (
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Historial de asignaciones</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-2 text-left font-medium">Nivel</th>
                  <th className="p-2 text-left font-medium">Grado</th>
                  <th className="p-2 text-left font-medium">Sección</th>
                  <th className="p-2 text-left font-medium">Periodo</th>
                  <th className="p-2 text-left font-medium">Inicio</th>
                  <th className="p-2 text-left font-medium">Fin</th>
                  <th className="p-2 text-left font-medium">Estado</th>
                  <th className="p-2 text-left font-medium">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {teacher.assignments.map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className="p-2">{a.levelName}</td>
                    <td className="p-2">{a.gradeName}</td>
                    <td className="p-2">{a.sectionName}</td>
                    <td className="p-2 text-xs">{a.periodName}</td>
                    <td className="p-2 text-xs">
                      {new Date(a.startDate).toLocaleDateString("es-PE")}
                    </td>
                    <td className="p-2 text-xs">
                      {a.endDate
                        ? new Date(a.endDate).toLocaleDateString("es-PE")
                        : "Vigente"}
                    </td>
                    <td className="p-2 text-xs">
                      {ASSIGNMENT_STATUS_LABELS[a.status] ?? a.status}
                    </td>
                    <td className="p-2 text-xs">{a.endReason ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
