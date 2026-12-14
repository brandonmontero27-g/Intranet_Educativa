import { z } from "zod";

export const documentTypeEnum = z.enum(
  ["dni", "foreign_id", "passport", "birth_cert"],
  { error: "Tipo de documento no válido" }
);

export const createPersonSchema = z.object({
  institutionId: z.string().uuid("ID de institución no válido"),
  firstNames: z
    .string()
    .min(1, "Los nombres son obligatorios")
    .max(150, "Los nombres no deben exceder 150 caracteres"),
  lastNames: z
    .string()
    .min(1, "Los apellidos son obligatorios")
    .max(150, "Los apellidos no deben exceder 150 caracteres"),
  documentType: documentTypeEnum,
  documentNumber: z
    .string()
    .min(1, "El número de documento es obligatorio")
    .max(30, "El número de documento no debe exceder 30 caracteres"),
  birthDate: z.coerce.date({ error: "Fecha de nacimiento no válida" }),
});

export type CreatePersonInput = z.infer<typeof createPersonSchema>;

export const updatePersonDocumentSchema = z.object({
  personId: z.string().uuid("ID de persona no válido"),
  newDocumentType: documentTypeEnum,
  newDocumentNumber: z
    .string()
    .min(1, "El nuevo número de documento es obligatorio")
    .max(30, "El número de documento no debe exceder 30 caracteres"),
  reason: z
    .string()
    .min(1, "El motivo del cambio es obligatorio")
    .max(500, "El motivo no debe exceder 500 caracteres"),
  version: z.number().int().positive("Versión no válida"),
});

export type UpdatePersonDocumentInput = z.infer<
  typeof updatePersonDocumentSchema
>;
