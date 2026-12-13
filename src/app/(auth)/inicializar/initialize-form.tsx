"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { initializeAction } from "./actions";

const DOCUMENT_TYPES = [
  { value: "dni", label: "DNI" },
  { value: "foreign_id", label: "Carné de extranjería" },
  { value: "passport", label: "Pasaporte" },
  { value: "birth_cert", label: "Partida de nacimiento" },
] as const;

export function InitializeForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  function handleSubmit(formData: FormData) {
    setError(null);
    setFieldErrors({});

    const data = {
      initSecret: formData.get("initSecret") as string,
      email: formData.get("email") as string,
      password: formData.get("password") as string,
      firstName: formData.get("firstName") as string,
      lastName: formData.get("lastName") as string,
      documentType: formData.get("documentType") as string,
      documentNumber: formData.get("documentNumber") as string,
      birthDate: formData.get("birthDate") as string,
    };

    startTransition(async () => {
      const result = await initializeAction(data);

      if (!result.success) {
        if (result.details) {
          setFieldErrors(result.details);
        } else if (result.error === "SYSTEM_ALREADY_INITIALIZED") {
          setError("El sistema ya fue inicializado.");
        } else if (result.error === "INVALID_INIT_SECRET") {
          setError("El secreto de inicialización es incorrecto.");
        } else {
          setError("Ocurrió un error inesperado.");
        }
        return;
      }

      router.push("/login");
    });
  }

  return (
    <form action={handleSubmit}>
      <div className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Secreto de inicialización
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label htmlFor="initSecret">Secreto</Label>
              <Input
                id="initSecret"
                name="initSecret"
                type="password"
                required
                autoComplete="off"
              />
              {fieldErrors.initSecret && (
                <p className="text-sm text-destructive">
                  {fieldErrors.initSecret[0]}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos personales</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="firstName">Nombres</Label>
                <Input id="firstName" name="firstName" required />
                {fieldErrors.firstName && (
                  <p className="text-sm text-destructive">
                    {fieldErrors.firstName[0]}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Apellidos</Label>
                <Input id="lastName" name="lastName" required />
                {fieldErrors.lastName && (
                  <p className="text-sm text-destructive">
                    {fieldErrors.lastName[0]}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="documentType">Tipo de documento</Label>
                <Select name="documentType" required>
                  <SelectTrigger id="documentType">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPES.map((dt) => (
                      <SelectItem key={dt.value} value={dt.value}>
                        {dt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.documentType && (
                  <p className="text-sm text-destructive">
                    {fieldErrors.documentType[0]}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="documentNumber">Número de documento</Label>
                <Input id="documentNumber" name="documentNumber" required />
                {fieldErrors.documentNumber && (
                  <p className="text-sm text-destructive">
                    {fieldErrors.documentNumber[0]}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="birthDate">Fecha de nacimiento</Label>
              <Input id="birthDate" name="birthDate" type="date" required />
              {fieldErrors.birthDate && (
                <p className="text-sm text-destructive">
                  {fieldErrors.birthDate[0]}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cuenta de acceso</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input id="email" name="email" type="email" required />
              {fieldErrors.email && (
                <p className="text-sm text-destructive">
                  {fieldErrors.email[0]}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input id="password" name="password" type="password" required />
              {fieldErrors.password && (
                <p className="text-sm text-destructive">
                  {fieldErrors.password[0]}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Mínimo 8 caracteres, con mayúsculas, minúsculas, números y
                caracteres especiales.
              </p>
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? "Inicializando..." : "Inicializar sistema"}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </form>
  );
}
