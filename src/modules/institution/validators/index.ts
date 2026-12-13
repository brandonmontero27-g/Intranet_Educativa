import { z } from "zod";

export const createInstitutionSchema = z.object({
  name: z.string().min(1, "El nombre es obligatorio").max(200),
  modularCode: z.string().max(20).nullable().optional(),
  address: z.string().min(1, "La dirección es obligatoria"),
  phones: z
    .array(z.string().min(1).max(100))
    .min(1, "Debe incluir al menos un teléfono"),
  email: z.string().email("Correo electrónico no válido").max(254),
  logoUrl: z.string().url().max(500).nullable().optional(),
});

export const updateInstitutionSchema = z.object({
  institutionId: z.string().uuid(),
  name: z.string().min(1).max(200).optional(),
  modularCode: z.string().max(20).nullable().optional(),
  address: z.string().min(1).optional(),
  phones: z.array(z.string().min(1).max(100)).min(1).optional(),
  email: z.string().email().max(254).optional(),
  logoUrl: z.string().url().max(500).nullable().optional(),
  version: z.number().int().positive(),
});

export const setEducationLevelsSchema = z.object({
  institutionId: z.string().uuid(),
  levels: z
    .array(
      z.object({
        name: z.string().min(1, "El nombre del nivel es obligatorio").max(50),
        isEnabled: z.boolean(),
        displayOrder: z.number().int().nonnegative(),
      })
    )
    .min(1, "Debe incluir al menos un nivel educativo"),
});

export const createGradeSchema = z.object({
  educationLevelId: z.string().uuid(),
  name: z.string().min(1, "El nombre del grado es obligatorio").max(20),
  displayOrder: z.number().int().nonnegative(),
});

export const deactivateGradeSchema = z.object({
  gradeId: z.string().uuid(),
});

export const createSectionSchema = z.object({
  gradeId: z.string().uuid(),
  name: z.string().min(1, "El nombre de la sección es obligatorio").max(10),
});

export const deactivateSectionSchema = z.object({
  sectionId: z.string().uuid(),
});
