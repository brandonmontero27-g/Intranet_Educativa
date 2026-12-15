"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  updateStudentProfileAction,
  changeStudentStatusAction,
  associateStudentAction,
  reassignStudentSectionAction,
} from "../actions";

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  withdrawn: "Retirado",
  transferred: "Trasladado",
  graduated: "Egresado",
};

interface StudentDetailProps {
  student: {
    id: string;
    studentCode: string;
    person: {
      id: string;
      firstNames: string;
      lastNames: string;
      documentType: string;
      documentNumber: string;
      birthDate: string | Date;
    };
    gender: string | null;
    address: string | null;
    emergencyContactName: string;
    emergencyContactRelation: string;
    emergencyContactPhone: string;
    status: string;
    version: number;
    currentSection: {
      id: string;
      sectionName: string;
      gradeName: string;
      levelName: string;
      periodName: string;
    } | null;
    history: Array<{
      id: string;
      sectionName: string;
      gradeName: string;
      startDate: string | Date;
      endDate: string | Date | null;
      endReason: string | null;
    }>;
    transitions: Array<{
      fromStatus: string;
      toStatus: string;
      reason: string;
      changedAt: string | Date;
    }>;
  };
}

export function StudentDetail({ student }: StudentDetailProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showStatusForm, setShowStatusForm] = useState(false);
  const [showAssociateForm, setShowAssociateForm] = useState(false);
  const [showReassignForm, setShowReassignForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);

  async function handleStatusChange(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await changeStudentStatusAction({
      studentId: student.id,
      newStatus: form.get("newStatus") as
        "withdrawn" | "transferred" | "graduated",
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

  async function handleAssociate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await associateStudentAction({
      studentId: student.id,
      sectionId: form.get("sectionId") as string,
    });
    if (result.success) {
      setSuccess("Estudiante asociado a sección.");
      setShowAssociateForm(false);
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  async function handleReassign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await reassignStudentSectionAction({
      studentId: student.id,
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

  async function handleEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await updateStudentProfileAction({
      studentId: student.id,
      gender: (form.get("gender") as string) || undefined,
      address: (form.get("address") as string) || undefined,
      emergencyContact: {
        name: form.get("emergencyContactName") as string,
        relation: form.get("emergencyContactRelation") as string,
        phone: form.get("emergencyContactPhone") as string,
      },
      version: student.version,
    });
    if (result.success) {
      setSuccess("Perfil actualizado.");
      setShowEditForm(false);
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/estudiantes"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          &larr; Volver
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          {student.person.lastNames}, {student.person.firstNames}
        </h1>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
          {student.studentCode}
        </span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
          {STATUS_LABELS[student.status] ?? student.status}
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
              {student.person.documentType.toUpperCase()}{" "}
              {student.person.documentNumber}
            </dd>
            <dt className="text-muted-foreground">Nacimiento</dt>
            <dd>
              {new Date(student.person.birthDate).toLocaleDateString("es-PE")}
            </dd>
            {student.gender && (
              <>
                <dt className="text-muted-foreground">Género</dt>
                <dd>{student.gender}</dd>
              </>
            )}
            {student.address && (
              <>
                <dt className="text-muted-foreground">Dirección</dt>
                <dd>{student.address}</dd>
              </>
            )}
          </dl>
          {student.status === "active" && (
            <button
              onClick={() => setShowEditForm(!showEditForm)}
              className="mt-3 text-xs font-medium text-primary hover:underline"
            >
              {showEditForm ? "Cancelar edición" : "Editar perfil"}
            </button>
          )}
        </div>

        {student.emergencyContactName && (
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-semibold">Contacto de emergencia</h2>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">Nombre</dt>
              <dd>{student.emergencyContactName}</dd>
              <dt className="text-muted-foreground">Relación</dt>
              <dd>{student.emergencyContactRelation}</dd>
              <dt className="text-muted-foreground">Teléfono</dt>
              <dd>{student.emergencyContactPhone}</dd>
            </dl>
          </div>
        )}

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Sección actual</h2>
          {student.currentSection ? (
            <p className="text-sm">
              {student.currentSection.levelName} -{" "}
              {student.currentSection.gradeName} &quot;
              {student.currentSection.sectionName}&quot; (
              {student.currentSection.periodName})
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Sin sección asignada.
            </p>
          )}
          {student.status === "active" && (
            <div className="mt-3 flex gap-2">
              {!student.currentSection && (
                <button
                  onClick={() => setShowAssociateForm(!showAssociateForm)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Asignar sección
                </button>
              )}
              {student.currentSection && (
                <button
                  onClick={() => setShowReassignForm(!showReassignForm)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Cambiar sección
                </button>
              )}
            </div>
          )}
        </div>

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Estado</h2>
          <p className="text-sm">
            {STATUS_LABELS[student.status] ?? student.status}
          </p>
          {student.status === "active" && (
            <button
              onClick={() => setShowStatusForm(!showStatusForm)}
              className="mt-3 text-xs font-medium text-destructive hover:underline"
            >
              Cambiar estado
            </button>
          )}
        </div>
      </div>

      {showEditForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Editar perfil</h3>
          <form onSubmit={handleEdit} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Género</label>
              <input
                name="gender"
                defaultValue={student.gender ?? ""}
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Dirección</label>
              <input
                name="address"
                defaultValue={student.address ?? ""}
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Contacto emergencia</label>
              <input
                name="emergencyContactName"
                required
                defaultValue={student.emergencyContactName}
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Relación</label>
              <input
                name="emergencyContactRelation"
                required
                defaultValue={student.emergencyContactRelation}
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Teléfono</label>
              <input
                name="emergencyContactPhone"
                required
                defaultValue={student.emergencyContactPhone}
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="h-9 rounded-md bg-primary px-4 text-sm text-primary-foreground"
              >
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {showStatusForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Cambiar estado del estudiante</h3>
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
                <option value="withdrawn">Retirado</option>
                <option value="transferred">Trasladado</option>
                <option value="graduated">Egresado</option>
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

      {showAssociateForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Asignar sección</h3>
          <form
            onSubmit={handleAssociate}
            className="grid gap-3 sm:grid-cols-2"
          >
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
          <h3 className="mb-3 font-semibold">Cambiar sección</h3>
          <form onSubmit={handleReassign} className="grid gap-3 sm:grid-cols-2">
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
            <div>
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

      {student.history.length > 0 && (
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Historial de secciones</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-2 text-left font-medium">Grado</th>
                  <th className="p-2 text-left font-medium">Sección</th>
                  <th className="p-2 text-left font-medium">Inicio</th>
                  <th className="p-2 text-left font-medium">Fin</th>
                  <th className="p-2 text-left font-medium">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {student.history.map((h) => (
                  <tr key={h.id} className="border-b last:border-0">
                    <td className="p-2">{h.gradeName}</td>
                    <td className="p-2">{h.sectionName}</td>
                    <td className="p-2 text-xs">
                      {new Date(h.startDate).toLocaleDateString("es-PE")}
                    </td>
                    <td className="p-2 text-xs">
                      {h.endDate
                        ? new Date(h.endDate).toLocaleDateString("es-PE")
                        : "Vigente"}
                    </td>
                    <td className="p-2 text-xs">{h.endReason ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {student.transitions.length > 0 && (
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Historial de estados</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-2 text-left font-medium">De</th>
                  <th className="p-2 text-left font-medium">A</th>
                  <th className="p-2 text-left font-medium">Motivo</th>
                  <th className="p-2 text-left font-medium">Fecha</th>
                </tr>
              </thead>
              <tbody>
                {student.transitions.map((t, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="p-2">
                      {STATUS_LABELS[t.fromStatus] ?? t.fromStatus}
                    </td>
                    <td className="p-2">
                      {STATUS_LABELS[t.toStatus] ?? t.toStatus}
                    </td>
                    <td className="p-2 text-xs">{t.reason}</td>
                    <td className="p-2 text-xs">
                      {new Date(t.changedAt).toLocaleDateString("es-PE")}
                    </td>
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
