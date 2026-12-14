import { z } from "zod";

export const assignTutorSchema = z.object({
  userId: z.string().uuid("ID de usuario inválido"),
  sectionId: z.string().uuid("ID de sección inválido"),
});

export const reassignTutorSchema = z.object({
  sectionId: z.string().uuid("ID de sección inválido"),
  newUserId: z.string().uuid("ID de nuevo tutor inválido"),
  reason: z.string().min(1, "El motivo es obligatorio").max(100),
});

export const removeTutorSchema = z.object({
  sectionId: z.string().uuid("ID de sección inválido"),
  reason: z.string().min(1, "El motivo es obligatorio").max(100),
});
