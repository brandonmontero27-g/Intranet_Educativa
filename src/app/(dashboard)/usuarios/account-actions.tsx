"use client";

import { useState, useTransition } from "react";
import {
  deactivateUserAccountAction,
  reactivateUserAccountAction,
  resendActivationAction,
} from "./actions";

export function AccountActions({
  userId,
  status,
  onUpdated,
}: {
  userId: string;
  status: string;
  onUpdated: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<string | null>(null);

  function handleDeactivate() {
    setError(null);
    startTransition(async () => {
      const result = await deactivateUserAccountAction({
        userId,
        reason: "admin",
      });
      if (result.success) {
        setConfirmAction(null);
        onUpdated();
      } else {
        setError(
          result.error === "LAST_SUPERADMIN"
            ? "No se puede desactivar al último superadministrador."
            : "Error al desactivar cuenta."
        );
      }
    });
  }

  function handleReactivate() {
    setError(null);
    startTransition(async () => {
      const result = await reactivateUserAccountAction({ userId });
      if (result.success) {
        setConfirmAction(null);
        onUpdated();
      } else {
        setError("Error al reactivar cuenta.");
      }
    });
  }

  function handleResend() {
    setError(null);
    startTransition(async () => {
      const result = await resendActivationAction({ userId });
      if (result.success) {
        setConfirmAction(null);
        onUpdated();
      } else {
        setError("Error al reenviar correo de activación.");
      }
    });
  }

  if (confirmAction) {
    const labels: Record<string, { title: string; action: () => void }> = {
      deactivate: {
        title: "¿Desactivar esta cuenta?",
        action: handleDeactivate,
      },
      reactivate: {
        title: "¿Reactivar esta cuenta?",
        action: handleReactivate,
      },
      resend: {
        title: "¿Reenviar correo de activación?",
        action: handleResend,
      },
    };
    const cfg = labels[confirmAction]!;

    return (
      <div className="flex items-center gap-2">
        <span className="text-xs">{cfg.title}</span>
        <button
          onClick={cfg.action}
          disabled={isPending}
          className="rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground disabled:opacity-50"
        >
          {isPending ? "..." : "Confirmar"}
        </button>
        <button
          onClick={() => {
            setConfirmAction(null);
            setError(null);
          }}
          className="rounded-md border px-2 py-1 text-xs"
        >
          No
        </button>
        {error && <span className="text-xs text-destructive">{error}</span>}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {status === "active" && (
        <button
          onClick={() => setConfirmAction("deactivate")}
          className="rounded-md border px-2 py-1 text-xs text-destructive hover:bg-destructive/10"
        >
          Desactivar
        </button>
      )}
      {status === "deactivated" && (
        <button
          onClick={() => setConfirmAction("reactivate")}
          className="rounded-md border px-2 py-1 text-xs hover:bg-accent"
        >
          Reactivar
        </button>
      )}
      {status === "pending_activation" && (
        <button
          onClick={() => setConfirmAction("resend")}
          className="rounded-md border px-2 py-1 text-xs hover:bg-accent"
        >
          Reenviar activación
        </button>
      )}
    </div>
  );
}
