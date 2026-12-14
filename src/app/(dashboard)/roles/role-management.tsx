"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  assignRoleAction,
  revokeRoleAction,
  assignTutorAction,
  removeTutorAction,
} from "./actions";

interface UserRole {
  id: string;
  roleId: string;
  roleName: string;
  roleDisplayName: string;
  assignedAt: string;
  assignedByName: string;
}

interface UserView {
  id: string;
  email: string;
  status: string;
  fullName: string;
  roles: UserRole[];
}

interface AvailableRole {
  id: string;
  name: string;
  displayName: string;
}

interface TutoringView {
  id: string;
  userId: string;
  userName: string;
  sectionId: string;
  sectionName: string;
  startDate: string;
}

interface SectionOption {
  id: string;
  label: string;
}

interface Props {
  users: UserView[];
  availableRoles: AvailableRole[];
  activePeriod: { id: string; name: string } | null;
  tutoringAssignments: TutoringView[];
  sections: SectionOption[];
}

export function RoleManagement({
  users,
  availableRoles,
  activePeriod,
  tutoringAssignments,
  sections,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [confirmRevoke, setConfirmRevoke] = useState<{
    userId: string;
    roleId: string;
    roleName: string;
  } | null>(null);
  const [tutoringUserId, setTutoringUserId] = useState("");
  const [tutoringSectionId, setTutoringSectionId] = useState("");
  const [confirmRemoveTutor, setConfirmRemoveTutor] = useState<{
    sectionId: string;
    name: string;
  } | null>(null);

  function handleAssignRole() {
    if (!selectedUserId || !selectedRoleId) return;
    setMessage(null);
    startTransition(async () => {
      const result = await assignRoleAction({
        userId: selectedUserId,
        roleId: selectedRoleId,
      });
      if (result.success) {
        setMessage({ type: "success", text: "Rol asignado correctamente." });
        setSelectedUserId("");
        setSelectedRoleId("");
        router.refresh();
      } else {
        const errorMessages: Record<string, string> = {
          ROLE_ALREADY_ASSIGNED: "El usuario ya tiene este rol asignado.",
          NOT_FOUND: "Usuario o rol no encontrado.",
          FORBIDDEN: "No tiene permiso para realizar esta operación.",
        };
        setMessage({
          type: "error",
          text: errorMessages[result.error] ?? `Error: ${result.error}`,
        });
      }
    });
  }

  function handleRevokeRole(userId: string, roleId: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await revokeRoleAction({ userId, roleId });
      if (result.success) {
        setMessage({ type: "success", text: "Rol revocado correctamente." });
        setConfirmRevoke(null);
        router.refresh();
      } else {
        const errorMessages: Record<string, string> = {
          LAST_ROLE_ACTIVE_ACCOUNT:
            "No se puede revocar el último rol de una cuenta activa.",
          LAST_SUPERADMIN:
            "No se puede revocar el rol del último superadministrador.",
          NOT_FOUND: "Asignación de rol no encontrada.",
        };
        setMessage({
          type: "error",
          text: errorMessages[result.error] ?? `Error: ${result.error}`,
        });
        setConfirmRevoke(null);
      }
    });
  }

  function handleAssignTutor() {
    if (!tutoringUserId || !tutoringSectionId) return;
    setMessage(null);
    startTransition(async () => {
      const result = await assignTutorAction({
        userId: tutoringUserId,
        sectionId: tutoringSectionId,
      });
      if (result.success) {
        setMessage({
          type: "success",
          text: "Tutor asignado correctamente.",
        });
        setTutoringUserId("");
        setTutoringSectionId("");
        router.refresh();
      } else {
        const errorMessages: Record<string, string> = {
          GROUP_HAS_ACTIVE_TUTOR: "Esta sección ya tiene un tutor asignado.",
          NOT_TUTOR_ROLE: "El usuario no tiene el rol de Tutor.",
          NO_ACTIVE_PERIOD: "No hay un periodo académico activo.",
          NOT_FOUND: "Usuario o sección no encontrado.",
        };
        setMessage({
          type: "error",
          text: errorMessages[result.error] ?? `Error: ${result.error}`,
        });
      }
    });
  }

  function handleRemoveTutor(sectionId: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await removeTutorAction({
        sectionId,
        reason: "Remoción administrativa",
      });
      if (result.success) {
        setMessage({
          type: "success",
          text: "Tutor removido correctamente.",
        });
        setConfirmRemoveTutor(null);
        router.refresh();
      } else {
        setMessage({
          type: "error",
          text: `Error: ${result.error}`,
        });
        setConfirmRemoveTutor(null);
      }
    });
  }

  const tutorUsers = users.filter((u) =>
    u.roles.some((r) => r.roleName === "tutor")
  );

  return (
    <div className="space-y-8">
      {message && (
        <div
          className={`rounded-md border px-4 py-3 text-sm ${
            message.type === "success"
              ? "border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Assign role */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Asignar rol</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="assign-user"
              className="text-sm font-medium text-muted-foreground"
            >
              Usuario
            </label>
            <select
              id="assign-user"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Seleccionar usuario...</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="assign-role"
              className="text-sm font-medium text-muted-foreground"
            >
              Rol
            </label>
            <select
              id="assign-role"
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Seleccionar rol...</option>
              {availableRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.displayName}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleAssignRole}
            disabled={isPending || !selectedUserId || !selectedRoleId}
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
          >
            {isPending ? "Asignando..." : "Asignar rol"}
          </button>
        </div>
      </section>

      {/* User roles list */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Roles asignados por usuario</h2>
        {users.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay usuarios registrados.
          </p>
        ) : (
          <div className="space-y-3">
            {users.map((user) => (
              <div
                key={user.id}
                className="rounded-lg border bg-card p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-medium">{user.fullName}</span>
                    <span className="ml-2 text-sm text-muted-foreground">
                      {user.email}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                      user.status === "active"
                        ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
                        : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300"
                    }`}
                  >
                    {user.status === "active"
                      ? "Activa"
                      : "Pendiente de activación"}
                  </span>
                </div>
                {user.roles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Sin roles asignados
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {user.roles.map((role) => (
                      <div
                        key={role.id}
                        className="inline-flex items-center gap-1.5 rounded-md border bg-muted/50 px-2.5 py-1"
                      >
                        <span className="text-xs font-medium">
                          {role.roleDisplayName}
                        </span>
                        {confirmRevoke?.userId === user.id &&
                        confirmRevoke?.roleId === role.roleId ? (
                          <span className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleRevokeRole(user.id, role.roleId)
                              }
                              disabled={isPending}
                              className="text-xs text-red-600 hover:underline dark:text-red-400"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRevoke(null)}
                              className="text-xs text-muted-foreground hover:underline"
                            >
                              Cancelar
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmRevoke({
                                userId: user.id,
                                roleId: role.roleId,
                                roleName: role.roleDisplayName,
                              })
                            }
                            disabled={isPending}
                            className="text-xs text-muted-foreground hover:text-red-600 dark:hover:text-red-400"
                            title={`Revocar rol ${role.roleDisplayName}`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tutoring section */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Asignaciones de tutoría</h2>
        {!activePeriod ? (
          <p className="text-sm text-muted-foreground">
            No hay un periodo académico activo. Las asignaciones de tutoría
            requieren un periodo activo.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Periodo activo: {activePeriod.name}
            </p>

            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="tutor-user"
                  className="text-sm font-medium text-muted-foreground"
                >
                  Tutor
                </label>
                <select
                  id="tutor-user"
                  value={tutoringUserId}
                  onChange={(e) => setTutoringUserId(e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Seleccionar tutor...</option>
                  {tutorUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="tutor-section"
                  className="text-sm font-medium text-muted-foreground"
                >
                  Sección
                </label>
                <select
                  id="tutor-section"
                  value={tutoringSectionId}
                  onChange={(e) => setTutoringSectionId(e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Seleccionar sección...</option>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleAssignTutor}
                disabled={isPending || !tutoringUserId || !tutoringSectionId}
                className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
              >
                {isPending ? "Asignando..." : "Asignar tutor"}
              </button>
            </div>

            {tutoringAssignments.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No hay asignaciones de tutoría vigentes.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/50">
                    <tr>
                      <th className="px-4 py-2 text-left font-medium">Tutor</th>
                      <th className="px-4 py-2 text-left font-medium">
                        Sección
                      </th>
                      <th className="px-4 py-2 text-left font-medium">Desde</th>
                      <th className="px-4 py-2 text-right font-medium">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {tutoringAssignments.map((ta) => (
                      <tr key={ta.id} className="border-b last:border-0">
                        <td className="px-4 py-2">{ta.userName}</td>
                        <td className="px-4 py-2">{ta.sectionName}</td>
                        <td className="px-4 py-2">
                          {new Date(ta.startDate).toLocaleDateString("es-PE", {
                            timeZone: "UTC",
                          })}
                        </td>
                        <td className="px-4 py-2 text-right">
                          {confirmRemoveTutor?.sectionId === ta.sectionId ? (
                            <span className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleRemoveTutor(ta.sectionId)}
                                disabled={isPending}
                                className="text-xs text-red-600 hover:underline dark:text-red-400"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveTutor(null)}
                                className="text-xs text-muted-foreground hover:underline"
                              >
                                Cancelar
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmRemoveTutor({
                                  sectionId: ta.sectionId,
                                  name: ta.userName,
                                })
                              }
                              disabled={isPending}
                              className="text-xs text-red-600 hover:underline dark:text-red-400"
                            >
                              Remover
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
