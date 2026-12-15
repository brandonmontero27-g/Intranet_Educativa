import { z } from "zod";

export const createStudentProfileSchema = z.object({
  personId: z.string().uuid("ID de persona inválido"),
  institutionId: z.string().uuid("ID de institución inválido"),
  gender: z.string().max(20).optional(),
  address: z.string().optional(),
  emergencyContact: z.object({
    name: z.string().min(1, "Nombre del contacto requerido").max(150),
    relation: z.string().min(1, "Relación requerida").max(50),
    phone: z.string().min(1, "Teléfono requerido").max(20),
  }),
});

export const updateStudentProfileSchema = z.object({
  studentId: z.string().uuid("ID de estudiante inválido"),
  gender: z.string().max(20).optional(),
  address: z.string().optional(),
  emergencyContact: z
    .object({
      name: z.string().min(1).max(150),
      relation: z.string().min(1).max(50),
      phone: z.string().min(1).max(20),
    })
    .optional(),
  version: z.number().int().positive("Versión requerida"),
});

export const changeStudentStatusSchema = z.object({
  studentId: z.string().uuid("ID de estudiante inválido"),
  newStatus: z.enum(["withdrawn", "transferred", "graduated"], {
    error: "Estado no válido",
  }),
  reason: z.string().min(1, "Motivo requerido").max(500),
});

export const associateStudentSchema = z.object({
  studentId: z.string().uuid("ID de estudiante inválido"),
  sectionId: z.string().uuid("ID de sección inválido"),
});

export const reassignStudentSectionSchema = z.object({
  studentId: z.string().uuid("ID de estudiante inválido"),
  newSectionId: z.string().uuid("ID de sección inválido"),
  reason: z.string().min(1, "Motivo requerido").max(500),
});

export const listStudentsBySectionSchema = z.object({
  sectionId: z.string().uuid("ID de sección inválido"),
  periodId: z.string().uuid("ID de periodo inválido").optional(),
});

export const getStudentProfileSchema = z.object({
  studentId: z.string().uuid("ID de estudiante inválido"),
});

export const searchStudentsSchema = z.object({
  query: z.string().max(100).default(""),
  status: z
    .enum(["active", "withdrawn", "transferred", "graduated"])
    .optional(),
});
