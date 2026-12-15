"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface LinkedStudent {
  id: string;
  studentCode: string;
  name: string;
  grade: string;
  section: string;
  educationLevel: string;
  status: string;
}

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  inactive: "Inactivo",
  withdrawn: "Retirado",
  transferred: "Trasladado",
  graduated: "Egresado",
};

export function LinkedStudentsList({
  students,
}: {
  students: LinkedStudent[];
}) {
  const router = useRouter();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nombre</TableHead>
          <TableHead>Código</TableHead>
          <TableHead>Nivel</TableHead>
          <TableHead>Grado</TableHead>
          <TableHead>Sección</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {students.length === 0 ? (
          <TableRow>
            <TableCell
              colSpan={7}
              className="text-center text-muted-foreground"
            >
              No tiene estudiantes vinculados con estado autorizado.
            </TableCell>
          </TableRow>
        ) : (
          students.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-medium">{s.name}</TableCell>
              <TableCell>{s.studentCode}</TableCell>
              <TableCell>{s.educationLevel}</TableCell>
              <TableCell>{s.grade}</TableCell>
              <TableCell>{s.section}</TableCell>
              <TableCell>{STATUS_LABELS[s.status] ?? s.status}</TableCell>
              <TableCell>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => router.push(`/padres/portal/${s.id}`)}
                >
                  Ver información
                </Button>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
