"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { activateAccountAction } from "./actions";

export function ActivateAccountForm({ token }: { token: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!token) {
    return (
      <div className="rounded-lg border bg-card p-6 text-center">
        <p className="text-sm text-destructive">
          Token de activación no proporcionado. Verifique el enlace recibido por
          correo electrónico.
        </p>
      </div>
    );
  }

  if (success) {
    return (
      <div className="rounded-lg border bg-card p-6 text-center space-y-4">
        <p className="text-sm text-green-600 dark:text-green-400">
          Su cuenta ha sido activada exitosamente.
        </p>
        <button
          onClick={() => router.push("/login")}
          className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Iniciar sesión
        </button>
      </div>
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const formData = new FormData(e.currentTarget);
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    startTransition(async () => {
      const result = await activateAccountAction({ token, password });
      if (result.success) {
        setSuccess(true);
      } else {
        setError(
          result.error === "TOKEN_INVALID"
            ? "El token de activación no es válido o ya fue utilizado."
            : result.error === "TOKEN_EXPIRED"
              ? "El token de activación ha expirado. Solicite un nuevo enlace al administrador."
              : result.error === "VALIDATION_ERROR"
                ? "La contraseña no cumple los requisitos."
                : "Error al activar la cuenta."
        );
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border bg-card p-6"
    >
      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          className="h-9 w-full rounded-md border bg-background px-3 text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Mínimo 8 caracteres, una mayúscula, una minúscula, un número y un
          carácter especial.
        </p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="confirmPassword" className="text-sm font-medium">
          Confirmar contraseña
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          minLength={8}
          maxLength={128}
          className="h-9 w-full rounded-md border bg-background px-3 text-sm"
        />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <button
        type="submit"
        disabled={isPending}
        className="h-9 w-full rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {isPending ? "Activando..." : "Activar cuenta"}
      </button>
    </form>
  );
}
