"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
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
import { createSubPeriodAction } from "../actions";

type SubPeriodData = {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  displayOrder: number;
};

type PeriodData = {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  status: "active" | "closed" | "planned";
  closedAt: Date | null;
  version: number;
  subPeriods: SubPeriodData[];
  institution: { id: string; name: string };
};

const STATUS_CONFIG = {
  active: { label: "Activo", variant: "default" as const },
  planned: { label: "Planificado", variant: "secondary" as const },
  closed: { label: "Cerrado", variant: "outline" as const },
} as const;

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function PeriodDetail({
  period,
  canManage,
}: {
  period: PeriodData;
  canManage: boolean;
}) {
  const statusConfig = STATUS_CONFIG[period.status];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => window.history.back()}
        >
          ← Volver
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{period.name}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(period.startDate)} — {formatDate(period.endDate)}
          </p>
        </div>
        <Badge variant={statusConfig.variant}>{statusConfig.label}</Badge>
      </div>

      {period.closedAt && (
        <p className="text-sm text-muted-foreground">
          Cerrado el {formatDate(period.closedAt)}
        </p>
      )}

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Subperiodos</h2>
        </div>

        {canManage && period.status !== "closed" && (
          <CreateSubPeriodForm periodId={period.id} />
        )}

        {period.subPeriods.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center">
            <p className="text-sm text-muted-foreground">
              No hay subperiodos configurados.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {period.subPeriods.map((sp) => (
              <Card key={sp.id}>
                <CardContent className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-medium text-sm">{sp.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(sp.startDate)} — {formatDate(sp.endDate)}
                    </p>
                  </div>
                  <Badge variant="outline">Orden: {sp.displayOrder}</Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "Debe iniciar sesión.",
  FORBIDDEN: "No tiene permisos.",
  NOT_FOUND: "No se encontró el periodo.",
  SUBPERIOD_OVERLAP: "El subperiodo se solapa con otro existente.",
  SUBPERIOD_OUT_OF_RANGE:
    "Las fechas del subperiodo deben estar dentro del periodo académico.",
};

function CreateSubPeriodForm({ periodId }: { periodId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  function handleSubmit(formData: FormData) {
    setError(null);

    const data = {
      academicPeriodId: periodId,
      name: formData.get("name") as string,
      startDate: formData.get("startDate") as string,
      endDate: formData.get("endDate") as string,
      displayOrder: Number(formData.get("displayOrder")),
    };

    startTransition(async () => {
      const result = await createSubPeriodAction(data);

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
      <Button size="sm" onClick={() => setIsOpen(true)}>
        Agregar subperiodo
      </Button>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Nuevo subperiodo</CardTitle>
      </CardHeader>
      <form action={handleSubmit}>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="sp-name">Nombre</Label>
              <Input
                id="sp-name"
                name="name"
                placeholder="Ej. I Bimestre"
                required
                maxLength={50}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sp-order">Orden</Label>
              <Input
                id="sp-order"
                name="displayOrder"
                type="number"
                min={0}
                defaultValue={0}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="sp-start">Fecha de inicio</Label>
              <Input id="sp-start" name="startDate" type="date" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sp-end">Fecha de fin</Label>
              <Input id="sp-end" name="endDate" type="date" required />
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex gap-2">
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Creando…" : "Crear subperiodo"}
          </Button>
          <Button
            type="button"
            size="sm"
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
