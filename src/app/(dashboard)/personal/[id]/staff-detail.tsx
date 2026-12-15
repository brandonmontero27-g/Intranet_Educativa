"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { changeStaffStatusAction } from "../actions";

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  inactive: "Inactivo",
  on_leave: "Con licencia",
};

interface StaffDetailProps {
  staff: {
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
    position: string;
    status: string;
    version: number;
  };
}

export function StaffDetail({ staff }: StaffDetailProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showStatusForm, setShowStatusForm] = useState(false);

  async function handleStatusChange(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const result = await changeStaffStatusAction({
      staffId: staff.id,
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

  const statusOptions =
    staff.status === "active"
      ? [
          { value: "inactive", label: "Inactivo" },
          { value: "on_leave", label: "Con licencia" },
        ]
      : staff.status === "inactive"
        ? [{ value: "active", label: "Activo" }]
        : [{ value: "active", label: "Activo" }];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/personal"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          &larr; Volver
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          {staff.person.lastNames}, {staff.person.firstNames}
        </h1>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
          {STATUS_LABELS[staff.status] ?? staff.status}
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
              {staff.person.documentType.toUpperCase()}{" "}
              {staff.person.documentNumber}
            </dd>
            <dt className="text-muted-foreground">Cargo</dt>
            <dd>{staff.position}</dd>
            {staff.email && (
              <>
                <dt className="text-muted-foreground">Email</dt>
                <dd>{staff.email}</dd>
              </>
            )}
            {staff.phone && (
              <>
                <dt className="text-muted-foreground">Teléfono</dt>
                <dd>{staff.phone}</dd>
              </>
            )}
          </dl>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-semibold">Estado</h2>
          <p className="text-sm">
            {STATUS_LABELS[staff.status] ?? staff.status}
          </p>
          <button
            onClick={() => setShowStatusForm(!showStatusForm)}
            className="mt-3 text-xs font-medium text-primary hover:underline"
          >
            Cambiar estado
          </button>
        </div>
      </div>

      {showStatusForm && (
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-semibold">Cambiar estado del personal</h3>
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
    </div>
  );
}
