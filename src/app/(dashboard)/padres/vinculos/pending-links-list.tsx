"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  reviewLinkAction,
  approveLinkAction,
  rejectLinkAction,
} from "../actions";

interface LinkItem {
  id: string;
  parentName: string;
  studentName: string;
  studentCode: string;
  relationshipType: string;
  status: string;
  requestedAt: Date;
}

const RELATIONSHIP_LABELS: Record<string, string> = {
  father: "Padre",
  mother: "Madre",
  legal_guardian: "Apoderado legal",
  other: "Otro",
};

export function PendingLinksList({ links }: { links: LinkItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [error, setError] = useState("");

  async function handleReview(linkId: string) {
    setError("");
    const result = await reviewLinkAction({ linkId });
    if (!result.success) {
      setError(result.error);
      return;
    }
    startTransition(() => router.refresh());
  }

  async function handleApprove(linkId: string) {
    setError("");
    const result = await approveLinkAction({ linkId });
    if (!result.success) {
      setError(result.error);
      return;
    }
    startTransition(() => router.refresh());
  }

  async function handleReject(linkId: string) {
    if (!rejectReason) {
      setError("El motivo de rechazo es obligatorio.");
      return;
    }
    setError("");
    const result = await rejectLinkAction({ linkId, reason: rejectReason });
    if (!result.success) {
      setError(result.error);
      return;
    }
    setRejectingId(null);
    setRejectReason("");
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Padre/Apoderado</TableHead>
            <TableHead>Estudiante</TableHead>
            <TableHead>Código</TableHead>
            <TableHead>Relación</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {links.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={7}
                className="text-center text-muted-foreground"
              >
                No hay vinculaciones pendientes.
              </TableCell>
            </TableRow>
          ) : (
            links.map((link) => (
              <TableRow key={link.id}>
                <TableCell className="font-medium">{link.parentName}</TableCell>
                <TableCell>{link.studentName}</TableCell>
                <TableCell>{link.studentCode}</TableCell>
                <TableCell>
                  {RELATIONSHIP_LABELS[link.relationshipType] ??
                    link.relationshipType}
                </TableCell>
                <TableCell>
                  {link.status === "requested"
                    ? "Solicitada"
                    : "En verificación"}
                </TableCell>
                <TableCell>
                  {new Date(link.requestedAt).toLocaleDateString("es-PE")}
                </TableCell>
                <TableCell className="space-y-1">
                  {link.status === "requested" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleReview(link.id)}
                    >
                      Iniciar revisión
                    </Button>
                  )}
                  {link.status === "under_review" && (
                    <div className="flex gap-1 flex-wrap">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => handleApprove(link.id)}
                      >
                        Aprobar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => setRejectingId(link.id)}
                      >
                        Rechazar
                      </Button>
                    </div>
                  )}
                  {rejectingId === link.id && (
                    <div className="flex gap-1 mt-1">
                      <Input
                        placeholder="Motivo"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        className="max-w-[200px]"
                      />
                      <Button size="sm" onClick={() => handleReject(link.id)}>
                        Confirmar
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
