"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { createInstitutionAction } from "./actions";

export function CreateInstitutionForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);

    const data = {
      name: formData.get("name") as string,
      modularCode: (formData.get("modularCode") as string) || null,
      address: formData.get("address") as string,
      phones: (formData.get("phones") as string)
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean),
      email: formData.get("email") as string,
      logoUrl: (formData.get("logoUrl") as string) || null,
    };

    startTransition(async () => {
      const result = await createInstitutionAction(data);

      if (!result.success) {
        if (result.error === "INSTITUTION_ALREADY_EXISTS") {
          setError("Ya existe una institución registrada.");
        } else if (result.error === "UNAUTHORIZED") {
          setError("Debe iniciar sesión para realizar esta operación.");
        } else if (result.error === "FORBIDDEN") {
          setError("No tiene permisos para crear la institución.");
        } else if (result.error === "VALIDATION_ERROR") {
          const msgs = result.details
            ? Object.values(result.details).flat().join(". ")
            : "Datos no válidos.";
          setError(msgs);
        } else {
          setError("Ocurrió un error inesperado.");
        }
        return;
      }

      router.refresh();
    });
  }

  return (
    <form action={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Información institucional</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="name">Nombre de la institución</Label>
            <Input id="name" name="name" required maxLength={200} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="modularCode">Código modular (opcional)</Label>
            <Input id="modularCode" name="modularCode" maxLength={20} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Dirección</Label>
            <Textarea id="address" name="address" required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="phones">Teléfonos (separados por coma)</Label>
            <Input
              id="phones"
              name="phones"
              required
              placeholder="999888777, 044-123456"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Correo electrónico</Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              maxLength={254}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="logoUrl">URL del logotipo (opcional)</Label>
            <Input
              id="logoUrl"
              name="logoUrl"
              type="url"
              placeholder="https://..."
            />
          </div>
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Registrando..." : "Registrar institución"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
