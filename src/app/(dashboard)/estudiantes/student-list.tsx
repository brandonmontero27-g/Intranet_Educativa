"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createStudentProfileAction } from "./actions";

interface StudentRow {
  id: string;
  studentCode: string;
  personName: string;
  documentNumber: string;
  status: string;
  currentSection: string | null;
}

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  withdrawn: "Retirado",
  transferred: "Trasladado",
  graduated: "Egresado",
};

const STATUS_COLORS: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  withdrawn: "bg-red-100 text-red-800",
  transferred: "bg-yellow-100 text-yellow-800",
  graduated: "bg-blue-100 text-blue-800",
};

export function StudentList({
  students,
  institutionId,
  currentQuery,
  currentStatus,
}: {
  students: StudentRow[];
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
    router.push(`/estudiantes?${params.toString()}`);
  }

  function handleFilterStatus(status: string) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (status) params.set("status", status);
    router.push(`/estudiantes?${params.toString()}`);
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateError("");
    setCreateSuccess("");
    const form = new FormData(e.currentTarget);

    const result = await createStudentProfileAction({
      personId: form.get("personId") as string,
      institutionId: institutionId ?? "",
      gender: (form.get("gender") as string) || undefined,
      address: (form.get("address") as string) || undefined,
      emergencyContact: {
        name: form.get("emergencyContactName") as string,
        relation: form.get("emergencyContactRelation") as string,
        phone: form.get("emergencyContactPhone") as string,
      },
    });

    if (result.success) {
      setCreateSuccess(
        `Estudiante registrado. Código: ${result.data.studentCode}`
      );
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
            placeholder="Buscar por nombre, código o documento..."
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
            <option value="withdrawn">Retirados</option>
            <option value="transferred">Trasladados</option>
            <option value="graduated">Egresados</option>
          </select>

          <button
            onClick={() => setShowCreate(!showCreate)}
            className="h-9 rounded-md bg-primary px-4 text-sm text-primary-foreground"
          >
            {showCreate ? "Cancelar" : "Registrar estudiante"}
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-lg font-semibold">Nuevo estudiante</h2>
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
              <label className="text-sm font-medium">Género (opcional)</label>
              <input
                name="gender"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-sm font-medium">
                Dirección (opcional)
              </label>
              <input
                name="address"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">
                Contacto de emergencia
              </label>
              <input
                name="emergencyContactName"
                required
                placeholder="Nombre"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Relación</label>
              <input
                name="emergencyContactRelation"
                required
                placeholder="Ej: Madre, Padre"
                className="mt-1 h-9 w-full rounded-md border px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Teléfono</label>
              <input
                name="emergencyContactPhone"
                required
                placeholder="Teléfono de emergencia"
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

      {students.length === 0 ? (
        <div className="rounded-lg border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
          No se encontraron estudiantes.
        </div>
      ) : (
        <div className="rounded-lg border">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-3 text-left font-medium">Código</th>
                  <th className="p-3 text-left font-medium">Nombre</th>
                  <th className="p-3 text-left font-medium">Documento</th>
                  <th className="p-3 text-left font-medium">Sección</th>
                  <th className="p-3 text-left font-medium">Estado</th>
                  <th className="p-3 text-left font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="p-3 font-mono text-xs">{s.studentCode}</td>
                    <td className="p-3">{s.personName}</td>
                    <td className="p-3 font-mono text-xs">
                      {s.documentNumber}
                    </td>
                    <td className="p-3 text-xs">
                      {s.currentSection ?? (
                        <span className="text-muted-foreground">
                          Sin sección
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[s.status] ?? ""}`}
                      >
                        {STATUS_LABELS[s.status] ?? s.status}
                      </span>
                    </td>
                    <td className="p-3">
                      <Link
                        href={`/estudiantes/${s.id}`}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Ver expediente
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
