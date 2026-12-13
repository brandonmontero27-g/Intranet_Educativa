"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { InstitutionWithLevels } from "@/modules/institution/types";
import {
  setEducationLevelsAction,
  createGradeAction,
  createSectionAction,
  deactivateGradeAction,
  deactivateSectionAction,
} from "./actions";

const EDUCATION_LEVELS = ["Inicial", "Primaria", "Secundaria"] as const;

export function InstitutionView({
  institution,
}: {
  institution: InstitutionWithLevels;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function clearMessages() {
    setError(null);
    setSuccess(null);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {institution.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          Gestión de la estructura institucional
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert>
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Información general</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <span className="font-medium">Código modular:</span>{" "}
              {institution.modularCode ?? "No asignado"}
            </div>
            <div>
              <span className="font-medium">Correo:</span> {institution.email}
            </div>
            <div>
              <span className="font-medium">Dirección:</span>{" "}
              {institution.address}
            </div>
            <div>
              <span className="font-medium">Teléfonos:</span>{" "}
              {institution.phones.join(", ")}
            </div>
          </div>
        </CardContent>
      </Card>

      <EducationLevelsSection
        institution={institution}
        isPending={isPending}
        startTransition={startTransition}
        onError={setError}
        onSuccess={(msg) => {
          setSuccess(msg);
          setError(null);
          router.refresh();
        }}
        clearMessages={clearMessages}
      />

      {institution.educationLevels
        .filter((l) => l.isEnabled)
        .map((level) => (
          <LevelGradesSection
            key={level.id}
            level={level}
            isPending={isPending}
            startTransition={startTransition}
            onError={setError}
            onSuccess={(msg) => {
              setSuccess(msg);
              setError(null);
              router.refresh();
            }}
            clearMessages={clearMessages}
          />
        ))}
    </div>
  );
}

function EducationLevelsSection({
  institution,
  isPending,
  startTransition,
  onError,
  onSuccess,
  clearMessages,
}: {
  institution: InstitutionWithLevels;
  isPending: boolean;
  startTransition: React.TransitionStartFunction;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  clearMessages: () => void;
}) {
  const currentStates = new Map(
    institution.educationLevels.map((l) => [l.name, l.isEnabled])
  );

  function handleToggle(levelName: string, enabled: boolean) {
    clearMessages();
    const levels = EDUCATION_LEVELS.map((name, idx) => ({
      name,
      isEnabled:
        name === levelName ? enabled : (currentStates.get(name) ?? false),
      displayOrder: idx + 1,
    }));

    startTransition(async () => {
      const result = await setEducationLevelsAction({
        institutionId: institution.id,
        levels,
      });

      if (!result.success) {
        onError("No se pudieron actualizar los niveles educativos.");
        return;
      }

      onSuccess(
        `Nivel "${levelName}" ${enabled ? "habilitado" : "deshabilitado"}.`
      );
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Niveles educativos</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {EDUCATION_LEVELS.map((name) => (
            <div
              key={name}
              className="flex items-center justify-between rounded-md border p-3"
            >
              <span className="text-sm font-medium">{name}</span>
              <Switch
                checked={currentStates.get(name) ?? false}
                onCheckedChange={(checked) => handleToggle(name, checked)}
                disabled={isPending}
                aria-label={`${currentStates.get(name) ? "Deshabilitar" : "Habilitar"} ${name}`}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function LevelGradesSection({
  level,
  isPending,
  startTransition,
  onError,
  onSuccess,
  clearMessages,
}: {
  level: InstitutionWithLevels["educationLevels"][number];
  isPending: boolean;
  startTransition: React.TransitionStartFunction;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  clearMessages: () => void;
}) {
  const [newGradeName, setNewGradeName] = useState("");

  function handleCreateGrade() {
    if (!newGradeName.trim()) return;
    clearMessages();

    const nextOrder =
      level.grades.length > 0
        ? Math.max(...level.grades.map((g) => g.displayOrder)) + 1
        : 1;

    startTransition(async () => {
      const result = await createGradeAction({
        educationLevelId: level.id,
        name: newGradeName.trim(),
        displayOrder: nextOrder,
      });

      if (!result.success) {
        if (result.error === "DUPLICATE_GRADE") {
          onError(`Ya existe un grado "${newGradeName}" en ${level.name}.`);
        } else {
          onError("No se pudo crear el grado.");
        }
        return;
      }

      setNewGradeName("");
      onSuccess(`Grado "${newGradeName}" creado en ${level.name}.`);
    });
  }

  const [confirmGrade, setConfirmGrade] = useState<{
    id: string;
    name: string;
  } | null>(null);

  function executeDeactivateGrade(gradeId: string, gradeName: string) {
    clearMessages();
    setConfirmGrade(null);
    startTransition(async () => {
      const result = await deactivateGradeAction({ gradeId });
      if (!result.success) {
        onError(`No se pudo desactivar el grado "${gradeName}".`);
        return;
      }
      if (result.data.operation === "deactivated") {
        onSuccess(
          `Grado "${gradeName}" desactivado. Las secciones y registros históricos se conservan.`
        );
      } else {
        onSuccess(
          `Grado "${gradeName}" y sus secciones fueron eliminados permanentemente.`
        );
      }
    });
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{level.name}</CardTitle>
          <Badge variant={level.isEnabled ? "default" : "secondary"}>
            {level.isEnabled ? "Habilitado" : "Deshabilitado"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Nombre del grado (ej. 1°)"
              value={newGradeName}
              onChange={(e) => setNewGradeName(e.target.value)}
              maxLength={20}
              className="max-w-xs"
            />
            <Button
              size="sm"
              onClick={handleCreateGrade}
              disabled={isPending || !newGradeName.trim()}
            >
              Agregar grado
            </Button>
          </div>

          {level.grades.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay grados configurados.
            </p>
          ) : (
            <div className="space-y-2">
              {level.grades
                .filter((g) => g.isActive)
                .map((grade) => (
                  <GradeRow
                    key={grade.id}
                    grade={grade}
                    isPending={isPending}
                    startTransition={startTransition}
                    onError={onError}
                    onSuccess={onSuccess}
                    clearMessages={clearMessages}
                    onDeactivate={() =>
                      setConfirmGrade({ id: grade.id, name: grade.name })
                    }
                  />
                ))}
              {level.grades.filter((g) => !g.isActive).length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {level.grades.filter((g) => !g.isActive).length} grado(s)
                  desactivado(s)
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={confirmGrade !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmGrade(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar operación</DialogTitle>
            <DialogDescription>
              Esta acción desactivará o eliminará el grado &quot;
              {confirmGrade?.name}&quot; y puede afectar sus secciones. Si
              existen registros históricos de estudiantes, docentes o tutores,
              el grado será desactivado. De lo contrario, será eliminado
              permanentemente junto con sus secciones.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmGrade(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={() => {
                if (confirmGrade) {
                  executeDeactivateGrade(confirmGrade.id, confirmGrade.name);
                }
              }}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function GradeRow({
  grade,
  isPending,
  startTransition,
  onError,
  onSuccess,
  clearMessages,
  onDeactivate,
}: {
  grade: InstitutionWithLevels["educationLevels"][number]["grades"][number];
  isPending: boolean;
  startTransition: React.TransitionStartFunction;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  clearMessages: () => void;
  onDeactivate: () => void;
}) {
  const [newSectionName, setNewSectionName] = useState("");
  const [showSections, setShowSections] = useState(false);

  function handleCreateSection() {
    if (!newSectionName.trim()) return;
    clearMessages();

    startTransition(async () => {
      const result = await createSectionAction({
        gradeId: grade.id,
        name: newSectionName.trim(),
      });

      if (!result.success) {
        if (result.error === "DUPLICATE_SECTION") {
          onError(`Ya existe la sección "${newSectionName}" en ${grade.name}.`);
        } else {
          onError("No se pudo crear la sección.");
        }
        return;
      }

      setNewSectionName("");
      onSuccess(`Sección "${newSectionName}" creada en ${grade.name}.`);
    });
  }

  const [confirmSection, setConfirmSection] = useState<{
    id: string;
    name: string;
  } | null>(null);

  function executeDeactivateSection(sectionId: string, sectionName: string) {
    clearMessages();
    setConfirmSection(null);
    startTransition(async () => {
      const result = await deactivateSectionAction({ sectionId });
      if (!result.success) {
        onError(`No se pudo desactivar la sección "${sectionName}".`);
        return;
      }
      if (result.data.operation === "deactivated") {
        onSuccess(
          `Sección "${sectionName}" desactivada. Los registros históricos se conservan.`
        );
      } else {
        onSuccess(`Sección "${sectionName}" eliminada permanentemente.`);
      }
    });
  }

  const activeSections = grade.sections.filter((s) => s.isActive);
  const inactiveSections = grade.sections.filter((s) => !s.isActive);

  return (
    <>
      <div className="rounded-md border p-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            className="flex items-center gap-2 text-sm font-medium hover:underline"
            onClick={() => setShowSections(!showSections)}
          >
            {grade.name}
            <Badge variant="outline" className="text-xs">
              {activeSections.length} sección(es)
            </Badge>
          </button>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={onDeactivate}
            >
              Desactivar
            </Button>
          </div>
        </div>

        {showSections && (
          <div className="mt-3 space-y-2 pl-4">
            <div className="flex gap-2">
              <Input
                placeholder="Nombre de la sección (ej. A)"
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                maxLength={10}
                className="max-w-[200px]"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={handleCreateSection}
                disabled={isPending || !newSectionName.trim()}
              >
                Agregar
              </Button>
            </div>

            {activeSections.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No hay secciones configuradas.
              </p>
            )}

            {activeSections.map((section) => (
              <div
                key={section.id}
                className="flex items-center justify-between rounded border px-3 py-1.5 text-sm"
              >
                <span>{section.name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isPending}
                  onClick={() =>
                    setConfirmSection({ id: section.id, name: section.name })
                  }
                >
                  Desactivar
                </Button>
              </div>
            ))}

            {inactiveSections.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {inactiveSections.length} sección(es) inactiva(s)
              </p>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={confirmSection !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmSection(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar operación</DialogTitle>
            <DialogDescription>
              Esta acción desactivará o eliminará la sección &quot;
              {confirmSection?.name}&quot;. Si existen registros históricos de
              estudiantes, docentes o tutores, la sección será desactivada. De
              lo contrario, será eliminada permanentemente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmSection(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={() => {
                if (confirmSection) {
                  executeDeactivateSection(
                    confirmSection.id,
                    confirmSection.name
                  );
                }
              }}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
