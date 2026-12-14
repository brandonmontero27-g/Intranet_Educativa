import { z } from "zod";

export const createAcademicPeriodSchema = z
  .object({
    institutionId: z.string().uuid(),
    name: z
      .string()
      .min(1, "El nombre es obligatorio")
      .max(50, "El nombre no debe exceder 50 caracteres"),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
  })
  .refine((data) => data.endDate > data.startDate, {
    message: "La fecha de fin debe ser posterior a la fecha de inicio",
    path: ["endDate"],
  });

export const activateAcademicPeriodSchema = z.object({
  periodId: z.string().uuid(),
});

export const closeAcademicPeriodSchema = z.object({
  periodId: z.string().uuid(),
});

export const createSubPeriodSchema = z
  .object({
    academicPeriodId: z.string().uuid(),
    name: z
      .string()
      .min(1, "El nombre es obligatorio")
      .max(50, "El nombre no debe exceder 50 caracteres"),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    displayOrder: z.number().int().nonnegative(),
  })
  .refine((data) => data.endDate > data.startDate, {
    message: "La fecha de fin debe ser posterior a la fecha de inicio",
    path: ["endDate"],
  });
