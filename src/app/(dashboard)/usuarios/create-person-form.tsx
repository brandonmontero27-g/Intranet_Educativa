"use client";

import { useState, useTransition } from "react";
import { createPersonAction } from "./actions";

export function CreatePersonForm({
  institutionId,
  onClose,
  onCreated,
}: {
  institutionId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const formData = new FormData(e.currentTarget);
    const data = {
      institutionId,
      firstNames: formData.get("firstNames") as string,
      lastNames: formData.get("lastNames") as string,
      documentType: formData.get("documentType") as string,
      documentNumber: formData.get("documentNumber") as string,
      birthDate: formData.get("birthDate") as string,
    };

    startTransition(async () => {
      const result = await createPersonAction(data);
      if (result.success) {
        onCreated();
      } else {
        if (result.details) {
          setFieldErrors(result.details);
        }
        setError(
          result.error === "DUPLICATE_DOCUMENT"
            ? "Ya existe una persona con este documento."
            : result.error === "VALIDATION_ERROR"
              ? "Revise los campos del formulario."
              : result.error === "FORBIDDEN"
                ? "No tiene permisos para registrar personas."
                : "Error al registrar persona."
        );
      }
    });
  }

  return (
    <div className="rounded-lg border bg-card p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Registrar nueva persona</h2>
        <button
          onClick={onClose}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          Cancelar
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="firstNames" className="text-sm font-medium">
              Nombres
            </label>
            <input
              id="firstNames"
              name="firstNames"
              type="text"
              required
              maxLength={150}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            />
            {fieldErrors.firstNames && (
              <p className="text-xs text-destructive">
                {fieldErrors.firstNames[0]}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lastNames" className="text-sm font-medium">
              Apellidos
            </label>
            <input
              id="lastNames"
              name="lastNames"
              type="text"
              required
              maxLength={150}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            />
            {fieldErrors.lastNames && (
              <p className="text-xs text-destructive">
                {fieldErrors.lastNames[0]}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="documentType" className="text-sm font-medium">
              Tipo de documento
            </label>
            <select
              id="documentType"
              name="documentType"
              required
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            >
              <option value="dni">DNI</option>
              <option value="foreign_id">Carnet de extranjería</option>
              <option value="passport">Pasaporte</option>
              <option value="birth_cert">Partida de nacimiento</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="documentNumber" className="text-sm font-medium">
              Número de documento
            </label>
            <input
              id="documentNumber"
              name="documentNumber"
              type="text"
              required
              maxLength={30}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            />
            {fieldErrors.documentNumber && (
              <p className="text-xs text-destructive">
                {fieldErrors.documentNumber[0]}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="birthDate" className="text-sm font-medium">
              Fecha de nacimiento
            </label>
            <input
              id="birthDate"
              name="birthDate"
              type="date"
              required
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            />
            {fieldErrors.birthDate && (
              <p className="text-xs text-destructive">
                {fieldErrors.birthDate[0]}
              </p>
            )}
          </div>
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
            disabled={isPending}
            className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? "Registrando..." : "Registrar persona"}
          </button>
        </div>
      </form>
    </div>
  );
}
