"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createStaffProfileAction } from "./actions";

interface StaffRow {
  id: string;
  personName: string;
  position: string;
  status: string;
}

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  inactive: "Inactivo",
  on_leave: "Con licencia",
};

const STATUS_COLORS: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  inactive: "bg-red-100 text-red-800",
  on_leave: "bg-yellow-100 text-yellow-800",
};

export function StaffList({
  staff,
  institutionId,
  currentQuery,
  currentStatus,
}: {
  staff: StaffRow[];
  institutionId: string | null;
  currentQuery: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");
  const [query, setQuery] = useState(currentQuery);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (currentStatus) params.set("status", currentStatus);
    router.push(`/personal?${params.toString()}`);
  }

  function handleFilterStatus(status: string) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (status) params.set("status", status);
    router.push(`/personal?${params.toString()}`);
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateError("");
    setCreateSuccess("");
    const form = new FormData(e.currentTarget);

    const result = await createStaffProfileAction({
      personId: form.get("personId") as string,
      institutionId: institutionId ?? "",
      email: (form.get("email") as string) || undefined,
      phone: (form.get("phone") as string) || undefined,
      position: form.get("position") as string,
    });

    if (result.success) {
      setCreateSuccess("Personal registrado correctamente.");
      setShowCreate(false);
      startTransition(() => router.refresh());
    } else {
      setCreateError(result.error);
    }
  }

  return (
    <div className="space-y-4">
      {createSuccess && (
        <div className="rounded-md bg-green-50 p-3 text-sm text-green-700">
          {createSuccess}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o cargo..."
            className="h-9 w-64 rounded-md border px-3 text-sm"
          />
          <button
            type="submit"
            className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground"
          >
            Buscar
          </button>
        </form>

        <div className="flex gap-2">
          <select
            value={currentStatus}
            onChange={(e) => handleFilterStatus(e.target.value)}
            className="h-9 rounded-md border px-2 text-sm"
          >
            <option value="">Todos los estados</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
            <option value="on_leave">Con licencia</option>
          </select>

          <button
            onClick={() => setShowCreate(!showCreate)}
            className="h-9 rounded-md bg-primary px-4 text-sm text-primary-foreground"
          >
            {showCreate ? "Cancelar" : "Registrar personal"}
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-lg font-semibold">Nuevo personal</h2>
          {createError && (
            <div className="mb-3 rounded-md bg-destructive/10 p-2 text-sm text-destructive">
              {createError}
            </div>
          )}
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">ID de persona</label>
              <input
                name="personId"
                required
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
                placeholder="UUID de la persona"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Cargo</label>
              <input
                name="position"
                required
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
                placeholder="Ej: Secretaria académica"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Email (opcional)</label>
              <input
                name="email"
                type="email"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Teléfono (opcional)</label>
              <input
                name="phone"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="h-9 rounded-md bg-primary px-4 text-sm text-primary-foreground"
              >
                Registrar
              </button>
            </div>
          </form>
        </div>
      )}

      {staff.length === 0 ? (
        <div className="rounded-lg border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
          No se encontró personal administrativo.
        </div>
      ) : (
        <div className="rounded-lg border">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-3 text-left font-medium">Nombre</th>
                  <th className="p-3 text-left font-medium">Cargo</th>
                  <th className="p-3 text-left font-medium">Estado</th>
                  <th className="p-3 text-left font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="p-3">{s.personName}</td>
                    <td className="p-3 text-xs">{s.position}</td>
                    <td className="p-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[s.status] ?? ""}`}
                      >
                        {STATUS_LABELS[s.status] ?? s.status}
                      </span>
                    </td>
                    <td className="p-3">
                      <Link
                        href={`/personal/${s.id}`}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Ver perfil
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isPending && (
        <div className="text-center text-sm text-muted-foreground">
          Actualizando...
        </div>
      )}
    </div>
  );
}
