"use client";

import { useState, useTransition, useEffect } from "react";
import { createUserAccountAction } from "./actions";

interface PersonData {
  id: string;
  firstNames: string;
  lastNames: string;
  documentType: string;
  documentNumber: string;
}

interface RoleOption {
  id: string;
  displayName: string;
}

export function CreateAccountDialog({
  person,
  onClose,
  onCreated,
}: {
  person: PersonData;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [email, setEmail] = useState("");

  useEffect(() => {
    fetch("/api/roles")
      .then((r) => r.json())
      .then((data: RoleOption[]) => setRoles(data))
      .catch(() => setRoles([]));
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (selectedRoles.length === 0) {
      setError("Debe seleccionar al menos un rol.");
      return;
    }

    startTransition(async () => {
      const result = await createUserAccountAction({
        personId: person.id,
        email,
        roleIds: selectedRoles,
      });

      if (result.success) {
        onCreated();
      } else {
        setError(
          result.error === "PERSON_HAS_ACCOUNT"
            ? "Esta persona ya tiene una cuenta."
            : result.error === "EMAIL_EXISTS"
              ? "Este correo electrónico ya está en uso."
              : result.error === "FORBIDDEN"
                ? "No tiene permisos para crear cuentas."
                : "Error al crear cuenta."
        );
      }
    });
  }

  function toggleRole(roleId: string) {
    setSelectedRoles((prev) =>
      prev.includes(roleId)
        ? prev.filter((r) => r !== roleId)
        : [...prev, roleId]
    );
  }

  return (
    <div className="rounded-lg border bg-card p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Crear cuenta de acceso</h2>
        <button
          onClick={onClose}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          Cancelar
        </button>
      </div>

      <p className="mb-4 text-sm text-muted-foreground">
        Persona:{" "}
        <strong>
          {person.lastNames}, {person.firstNames}
        </strong>{" "}
        — {person.documentNumber}
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">
            Correo electrónico
          </label>
          <input
            id="email"
            type="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            placeholder="usuario@ejemplo.com"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">Roles</label>
          <div className="flex flex-wrap gap-2">
            {roles
              .filter((r) => r.displayName !== "Superadministrador")
              .map((role) => (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => toggleRole(role.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedRoles.includes(role.id)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-accent"
                  }`}
                >
                  {role.displayName}
                </button>
              ))}
          </div>
          {roles.length === 0 && (
            <p className="text-xs text-muted-foreground">Cargando roles...</p>
          )}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-md border px-4 text-sm hover:bg-accent"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending || selectedRoles.length === 0}
            className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? "Creando..." : "Crear cuenta"}
          </button>
        </div>
      </form>
    </div>
  );
}
