"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { createAcademicPeriodAction } from "./actions";

const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "Debe iniciar sesión para realizar esta operación.",
  FORBIDDEN: "No tiene permisos para gestionar periodos académicos.",
  NOT_FOUND: "No se encontró la institución.",
  VALIDATION_ERROR: "Datos no válidos.",
};

export function CreatePeriodForm({ institutionId }: { institutionId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  function handleSubmit(formData: FormData) {
    setError(null);

    const data = {
      institutionId,
      name: formData.get("name") as string,
      startDate: formData.get("startDate") as string,
      endDate: formData.get("endDate") as string,
    };

    startTransition(async () => {
      const result = await createAcademicPeriodAction(data);

      if (!result.success) {
        if (result.error === "VALIDATION_ERROR" && result.details) {
          setError(Object.values(result.details).flat().join(". "));
        } else {
          setError(
            ERROR_MESSAGES[result.error] ?? "Ocurrió un error inesperado."
          );
        }
        return;
      }

      setIsOpen(false);
      router.refresh();
    });
  }

  if (!isOpen) {
    return (
      <Button onClick={() => setIsOpen(true)} variant="default">
        Nuevo periodo académico
      </Button>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Crear periodo académico</CardTitle>
      </CardHeader>
      <form action={handleSubmit}>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              name="name"
              placeholder="Ej. 2027"
              required
              maxLength={50}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="startDate">Fecha de inicio</Label>
              <Input id="startDate" name="startDate" type="date" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endDate">Fecha de fin</Label>
              <Input id="endDate" name="endDate" type="date" required />
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex gap-2">
          <Button type="submit" disabled={isPending}>
            {isPending ? "Creando…" : "Crear periodo"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setIsOpen(false);
              setError(null);
            }}
          >
            Cancelar
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
