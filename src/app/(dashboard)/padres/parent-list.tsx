"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createParentProfileAction } from "./actions";

interface ParentItem {
  id: string;
  personName: string;
  email: string | null;
  phone: string | null;
  linkCount: number;
}

export function ParentList({
  parents,
  institutionId,
  currentQuery,
}: {
  parents: ParentItem[];
  institutionId: string | null;
  currentQuery: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showCreate, setShowCreate] = useState(false);
  const [personId, setPersonId] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState(currentQuery);

  async function handleCreate() {
    if (!institutionId || !personId) return;
    setError("");

    const result = await createParentProfileAction({
      personId,
      institutionId,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
    });

    if (!result.success) {
      setError(result.error);
      return;
    }

    setShowCreate(false);
    setPersonId("");
    setEmail("");
    setPhone("");
    startTransition(() => router.refresh());
  }

  function handleSearch() {
    const params = new URLSearchParams();
    if (searchQuery) params.set("q", searchQuery);
    startTransition(() => router.push(`/padres?${params.toString()}`));
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input
          placeholder="Buscar por nombre o documento..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          className="max-w-sm"
        />
        <Button onClick={handleSearch} variant="secondary" disabled={isPending}>
          Buscar
        </Button>
        <Button onClick={() => setShowCreate(!showCreate)} className="ml-auto">
          {showCreate ? "Cancelar" : "Registrar padre"}
        </Button>
      </div>

      {showCreate && (
        <div className="rounded-md border p-4 space-y-3">
          <h3 className="font-semibold">Registrar perfil de padre/apoderado</h3>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="personId">ID Persona</Label>
              <Input
                id="personId"
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                placeholder="UUID de la persona"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Opcional"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="phone">Teléfono</Label>
              <Input
                id="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Opcional"
              />
            </div>
          </div>
          <Button onClick={handleCreate}>Crear perfil</Button>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nombre</TableHead>
            <TableHead>Correo</TableHead>
            <TableHead>Teléfono</TableHead>
            <TableHead>Vínculos</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {parents.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={5}
                className="text-center text-muted-foreground"
              >
                No se encontraron padres/apoderados.
              </TableCell>
            </TableRow>
          ) : (
            parents.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.personName}</TableCell>
                <TableCell>{p.email ?? "—"}</TableCell>
                <TableCell>{p.phone ?? "—"}</TableCell>
                <TableCell>{p.linkCount}</TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push(`/padres/${p.id}`)}
                  >
                    Ver detalle
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
