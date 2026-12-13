"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { loginAction } from "./actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS:
    "Correo electrónico o contraseña incorrectos. Verifica tus datos e intenta de nuevo.",
  VALIDATION_ERROR: "Por favor, completa todos los campos correctamente.",
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const callbackUrl = searchParams.get("callbackUrl");

  function getRedirectUrl(): string {
    if (!callbackUrl) return "/dashboard";
    try {
      const url = new URL(callbackUrl, window.location.origin);
      if (url.origin !== window.location.origin) return "/dashboard";
      return url.pathname + url.search;
    } catch {
      return "/dashboard";
    }
  }

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await loginAction({
        email: formData.get("email"),
        password: formData.get("password"),
      });

      if (result.success) {
        router.push(getRedirectUrl());
        router.refresh();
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
        <Label htmlFor="email">Correo electrónico</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={isPending}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={isPending}
        />
      </div>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Iniciando sesión..." : "Iniciar sesión"}
      </Button>
      <div className="text-center">
        <Link
          href="/recuperar-acceso"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ¿Olvidaste tu contraseña?
        </Link>
      </div>
    </form>
  );
}
