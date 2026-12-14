"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  activateAcademicPeriodAction,
  closeAcademicPeriodAction,
} from "./actions";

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
};

const STATUS_CONFIG = {
  active: { label: "Activo", variant: "default" as const },
  planned: { label: "Planificado", variant: "secondary" as const },
  closed: { label: "Cerrado", variant: "outline" as const },
} as const;

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function PeriodList({
  periods,
  canManage,
}: {
  periods: PeriodData[];
  canManage: boolean;
}) {
  return (
    <div className="space-y-4">
      {periods.map((period) => (
        <PeriodCard key={period.id} period={period} canManage={canManage} />
      ))}
    </div>
  );
}

function PeriodCard({
  period,
  canManage,
}: {
  period: PeriodData;
  canManage: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "activate" | "close" | null
  >(null);

  const statusConfig = STATUS_CONFIG[period.status];

  function handleActivate() {
    setError(null);
    startTransition(async () => {
      const result = await activateAcademicPeriodAction({
        periodId: period.id,
      });
      if (!result.success) {
        if (result.error === "ANOTHER_PERIOD_ACTIVE") {
          setError("Ya existe otro periodo académico activo.");
        } else if (result.error === "INVALID_STATUS_TRANSITION") {
          setError("Solo se pueden activar periodos en estado planificado.");
        } else {
          setError(result.error);
        }
        setConfirmAction(null);
        return;
      }
      setConfirmAction(null);
      router.refresh();
    });
  }

  function handleClose() {
    setError(null);
    startTransition(async () => {
      const result = await closeAcademicPeriodAction({
        periodId: period.id,
      });
      if (!result.success) {
        setError(result.error);
        setConfirmAction(null);
        return;
      }
      setConfirmAction(null);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-lg font-semibold">{period.name}</CardTitle>
        <Badge variant={statusConfig.variant}>{statusConfig.label}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-sm text-muted-foreground">
          {formatDate(period.startDate)} — {formatDate(period.endDate)}
          {period.closedAt && (
            <span className="ml-2">
              · Cerrado el {formatDate(period.closedAt)}
            </span>
          )}
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {confirmAction && (
          <Alert>
            <AlertDescription className="flex items-center justify-between">
              <span>
                {confirmAction === "activate"
                  ? "¿Confirma la activación de este periodo?"
                  : "¿Confirma el cierre? Se finalizarán todas las asignaciones vigentes."}
              </span>
              <span className="flex gap-2">
                <Button
                  size="sm"
                  disabled={isPending}
                  onClick={
                    confirmAction === "activate" ? handleActivate : handleClose
                  }
                >
                  {isPending ? "Procesando…" : "Confirmar"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmAction(null)}
                >
                  Cancelar
                </Button>
              </span>
            </AlertDescription>
          </Alert>
        )}

        {canManage && !confirmAction && (
          <div className="flex gap-2">
            {period.status === "planned" && (
              <Button
                size="sm"
                onClick={() => setConfirmAction("activate")}
                disabled={isPending}
              >
                Activar
              </Button>
            )}
            {period.status === "active" && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setConfirmAction("close")}
                disabled={isPending}
              >
                Cerrar periodo
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push(`/periodos/${period.id}`)}
            >
              Ver detalle
            </Button>
          </div>
        )}

        {!canManage && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.push(`/periodos/${period.id}`)}
          >
            Ver detalle
          </Button>
        )}

        {period.subPeriods.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Subperiodos
            </p>
            <div className="grid gap-1">
              {period.subPeriods.map((sp) => (
                <div
                  key={sp.id}
                  className="flex items-center justify-between rounded-md border px-3 py-1.5 text-sm"
                >
                  <span>{sp.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {formatDate(sp.startDate)} — {formatDate(sp.endDate)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
