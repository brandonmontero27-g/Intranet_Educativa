"use client";

import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { resetPasswordAction } from "../actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

const ERROR_MESSAGES: Record<string, string> = {
  TOKEN_INVALID:
    "El enlace de recuperación no es válido o ya fue utilizado. Solicita uno nuevo.",
  TOKEN_EXPIRED: "El enlace de recuperación ha expirado. Solicita uno nuevo.",
  VALIDATION_ERROR: "La contraseña no cumple con los requisitos de seguridad.",
};

export function ResetForm() {
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const token = searchParams.get("token");

  if (!token) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-destructive">
          Enlace de recuperación no válido. Solicita uno nuevo.
        </p>
        <Link
          href="/recuperar-acceso"
          className="text-sm text-primary hover:underline"
        >
          Solicitar nuevo enlace
        </Link>
      </div>
    );
  }

  if (success) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-muted-foreground">
          Tu contraseña ha sido restablecida correctamente. Ya puedes iniciar
          sesión con tu nueva contraseña.
        </p>
        <Link href="/login" className="text-sm text-primary hover:underline">
          Iniciar sesión
        </Link>
      </div>
    );
  }

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await resetPasswordAction({
        token,
        newPassword: formData.get("newPassword"),
      });

      if (result.success) {
        setSuccess(true);
      } else {
        setError(
          ERROR_MESSAGES[result.error] ??
            "Ocurrió un error inesperado. Intenta de nuevo."
        );
      }
    });
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="newPassword">Nueva contraseña</Label>
        <Input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          disabled={isPending}
        />
        <p className="text-xs text-muted-foreground">
          Mínimo 8 caracteres, incluyendo mayúsculas, minúsculas, números y un
          carácter especial.
        </p>
      </div>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Restableciendo..." : "Restablecer contraseña"}
      </Button>
    </form>
  );
}
