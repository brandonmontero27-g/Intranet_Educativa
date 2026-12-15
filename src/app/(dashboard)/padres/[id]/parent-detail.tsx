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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  requestLinkAction,
  reviewLinkAction,
  approveLinkAction,
  rejectLinkAction,
  revokeLinkAction,
} from "../actions";

interface ParentDetailData {
  id: string;
  person: {
    id: string;
    firstNames: string;
    lastNames: string;
    documentType: string;
    documentNumber: string;
  };
  email: string | null;
  phone: string | null;
  version: number;
  links: Array<{
    id: string;
    studentName: string;
    studentCode: string;
    relationshipType: string;
    status: string;
    requestedAt: Date;
    resolvedAt: Date | null;
    revokedAt: Date | null;
  }>;
}

const STATUS_LABELS: Record<string, string> = {
  requested: "Solicitada",
  under_review: "En verificación",
  authorized: "Autorizada",
  rejected: "Rechazada",
  revoked: "Revocada",
};

const RELATIONSHIP_LABELS: Record<string, string> = {
  father: "Padre",
  mother: "Madre",
  legal_guardian: "Apoderado legal",
  other: "Otro",
};

export function ParentDetail({ parent }: { parent: ParentDetailData }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showRequestLink, setShowRequestLink] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [relationshipType, setRelationshipType] = useState("father");
  const [rejectReason, setRejectReason] = useState("");
  const [revokeReason, setRevokeReason] = useState("");
  const [actionLinkId, setActionLinkId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleRequestLink() {
    if (!studentId) return;
    setError("");
    const result = await requestLinkAction({
      parentId: parent.id,
      studentId,
      relationshipType: relationshipType as
        "father" | "mother" | "legal_guardian" | "other",
    });
    if (!result.success) {
      setError(result.error);
      return;
    }
    setShowRequestLink(false);
    setStudentId("");
    startTransition(() => router.refresh());
  }

  async function handleLinkAction(linkId: string, action: string) {
    setError("");
    let result;
    switch (action) {
      case "review":
        result = await reviewLinkAction({ linkId });
        break;
      case "approve":
        result = await approveLinkAction({ linkId });
        break;
      case "reject":
        if (!rejectReason) {
          setError("El motivo de rechazo es obligatorio.");
          return;
        }
        result = await rejectLinkAction({ linkId, reason: rejectReason });
        break;
      case "revoke":
        if (!revokeReason) {
          setError("El motivo de revocación es obligatorio.");
          return;
        }
        result = await revokeLinkAction({ linkId, reason: revokeReason });
        break;
      default:
        return;
    }
    if (!result.success) {
      setError(result.error);
      return;
    }
    setActionLinkId(null);
    setActionType(null);
    setRejectReason("");
    setRevokeReason("");
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-6">
      <div className="rounded-md border p-4 space-y-2">
        <h3 className="font-semibold">Información personal</h3>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <span className="text-muted-foreground">Nombre:</span>{" "}
            {parent.person.firstNames} {parent.person.lastNames}
          </div>
          <div>
            <span className="text-muted-foreground">Documento:</span>{" "}
            {parent.person.documentType.toUpperCase()}{" "}
            {parent.person.documentNumber}
          </div>
          <div>
            <span className="text-muted-foreground">Correo:</span>{" "}
            {parent.email ?? "—"}
          </div>
          <div>
            <span className="text-muted-foreground">Teléfono:</span>{" "}
            {parent.phone ?? "—"}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Vinculaciones</h3>
          <Button
            size="sm"
            onClick={() => setShowRequestLink(!showRequestLink)}
          >
            {showRequestLink ? "Cancelar" : "Solicitar vinculación"}
          </Button>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {showRequestLink && (
          <div className="rounded-md border p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="studentId">ID Estudiante</Label>
                <Input
                  id="studentId"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="UUID del estudiante"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="relType">Tipo de relación</Label>
                <Select
                  value={relationshipType}
                  onValueChange={(v) => v && setRelationshipType(v)}
                >
                  <SelectTrigger id="relType">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="father">Padre</SelectItem>
                    <SelectItem value="mother">Madre</SelectItem>
                    <SelectItem value="legal_guardian">
                      Apoderado legal
                    </SelectItem>
                    <SelectItem value="other">Otro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button onClick={handleRequestLink}>Solicitar</Button>
          </div>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Estudiante</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Relación</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Fecha solicitud</TableHead>
              <TableHead>Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {parent.links.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center text-muted-foreground"
                >
                  Sin vinculaciones registradas.
                </TableCell>
              </TableRow>
            ) : (
              parent.links.map((link) => (
                <TableRow key={link.id}>
                  <TableCell className="font-medium">
                    {link.studentName}
                  </TableCell>
                  <TableCell>{link.studentCode}</TableCell>
                  <TableCell>
                    {RELATIONSHIP_LABELS[link.relationshipType] ??
                      link.relationshipType}
                  </TableCell>
                  <TableCell>
                    {STATUS_LABELS[link.status] ?? link.status}
                  </TableCell>
                  <TableCell>
                    {new Date(link.requestedAt).toLocaleDateString("es-PE")}
                  </TableCell>
                  <TableCell className="space-x-1">
                    {link.status === "requested" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => handleLinkAction(link.id, "review")}
                      >
                        Revisar
                      </Button>
                    )}
                    {link.status === "under_review" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleLinkAction(link.id, "approve")}
                        >
                          Aprobar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => {
                            setActionLinkId(link.id);
                            setActionType("reject");
                          }}
                        >
                          Rechazar
                        </Button>
                      </>
                    )}
                    {link.status === "authorized" && (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isPending}
                        onClick={() => {
                          setActionLinkId(link.id);
                          setActionType("revoke");
                        }}
                      >
                        Revocar
                      </Button>
                    )}
                    {actionLinkId === link.id && actionType === "reject" && (
                      <div className="mt-2 flex gap-2">
                        <Input
                          placeholder="Motivo de rechazo"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          className="max-w-xs"
                        />
                        <Button
                          size="sm"
                          onClick={() => handleLinkAction(link.id, "reject")}
                        >
                          Confirmar
                        </Button>
                      </div>
                    )}
                    {actionLinkId === link.id && actionType === "revoke" && (
                      <div className="mt-2 flex gap-2">
                        <Input
                          placeholder="Motivo de revocación"
                          value={revokeReason}
                          onChange={(e) => setRevokeReason(e.target.value)}
                          className="max-w-xs"
                        />
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleLinkAction(link.id, "revoke")}
                        >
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
    </div>
  );
}
