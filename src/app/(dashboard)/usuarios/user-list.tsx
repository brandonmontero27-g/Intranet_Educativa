"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreatePersonForm } from "./create-person-form";
import { CreateAccountDialog } from "./create-account-dialog";
import { AccountActions } from "./account-actions";

interface PersonData {
  id: string;
  firstNames: string;
  lastNames: string;
  documentType: string;
  documentNumber: string;
  birthDate: string;
  account: {
    id: string;
    email: string;
    status: string;
  } | null;
}

const DOC_TYPE_LABELS: Record<string, string> = {
  dni: "DNI",
  foreign_id: "Carnet de extranjería",
  passport: "Pasaporte",
  birth_cert: "Partida de nacimiento",
};

const STATUS_LABELS: Record<string, string> = {
  pending_activation: "Pendiente de activación",
  active: "Activa",
  deactivated: "Desactivada",
};

const STATUS_COLORS: Record<string, string> = {
  pending_activation:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
  active: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  deactivated: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
};

export function UserList({
  persons,
  institutionId,
  currentQuery,
  currentStatus,
}: {
  persons: PersonData[];
  institutionId: string | null;
  currentQuery: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showCreatePerson, setShowCreatePerson] = useState(false);
  const [accountTarget, setAccountTarget] = useState<PersonData | null>(null);
  const [search, setSearch] = useState(currentQuery);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (currentStatus) params.set("status", currentStatus);
    startTransition(() => {
      router.push(`/usuarios?${params.toString()}`);
    });
  }

  function handleFilterStatus(status: string) {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    startTransition(() => {
      router.push(`/usuarios?${params.toString()}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o documento..."
            className="h-9 rounded-md border bg-background px-3 text-sm"
          />
          <button
            type="submit"
            disabled={isPending}
            className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            Buscar
          </button>
        </form>
        <div className="flex gap-1">
          {[
            { value: "", label: "Todos" },
            { value: "sin_cuenta", label: "Sin cuenta" },
            { value: "pending_activation", label: "Pendiente" },
            { value: "active", label: "Activa" },
            { value: "deactivated", label: "Desactivada" },
          ].map((f) => (
            <button
              key={f.value}
              onClick={() => handleFilterStatus(f.value)}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                currentStatus === f.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-accent"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowCreatePerson(true)}
          className="ml-auto h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Registrar persona
        </button>
      </div>

      {showCreatePerson && institutionId && (
        <CreatePersonForm
          institutionId={institutionId}
          onClose={() => setShowCreatePerson(false)}
          onCreated={() => {
            setShowCreatePerson(false);
            startTransition(() => router.refresh());
          }}
        />
      )}

      {accountTarget && (
        <CreateAccountDialog
          person={accountTarget}
          onClose={() => setAccountTarget(null)}
          onCreated={() => {
            setAccountTarget(null);
            startTransition(() => router.refresh());
          }}
        />
      )}

      <div className="rounded-md border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-medium">Nombre</th>
              <th className="px-4 py-3 text-left font-medium">Documento</th>
              <th className="px-4 py-3 text-left font-medium">Correo</th>
              <th className="px-4 py-3 text-left font-medium">Estado</th>
              <th className="px-4 py-3 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {persons.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  No se encontraron personas.
                </td>
              </tr>
            )}
            {persons.map((person) => (
              <tr key={person.id} className="border-b last:border-0">
                <td className="px-4 py-3">
                  <div className="font-medium">
                    {person.lastNames}, {person.firstNames}
                  </div>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {DOC_TYPE_LABELS[person.documentType] ?? person.documentType}{" "}
                  {person.documentNumber}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {person.account?.email ?? "—"}
                </td>
                <td className="px-4 py-3">
                  {person.account ? (
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[person.account.status] ?? ""}`}
                    >
                      {STATUS_LABELS[person.account.status] ??
                        person.account.status}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Sin cuenta
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-2">
                    {!person.account && (
                      <button
                        onClick={() => setAccountTarget(person)}
                        className="rounded-md border px-2 py-1 text-xs hover:bg-accent"
                      >
                        Crear cuenta
                      </button>
                    )}
                    {person.account && (
                      <AccountActions
                        userId={person.account.id}
                        status={person.account.status}
                        onUpdated={() =>
                          startTransition(() => router.refresh())
                        }
                      />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
