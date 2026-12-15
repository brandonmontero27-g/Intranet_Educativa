import { z } from "zod";

export const createTeacherProfileSchema = z.object({
  personId: z.string().uuid("ID de persona inválido"),
  institutionId: z.string().uuid("ID de institución inválido"),
  email: z.string().email("Email inválido").max(254).optional(),
  phone: z.string().max(20).optional(),
  specialty: z.string().max(100).optional(),
});

export const createStaffProfileSchema = z.object({
  personId: z.string().uuid("ID de persona inválido"),
  institutionId: z.string().uuid("ID de institución inválido"),
  email: z.string().email("Email inválido").max(254).optional(),
  phone: z.string().max(20).optional(),
  position: z.string().min(1, "Cargo requerido").max(100),
});

export const changeTeacherStatusSchema = z.object({
  teacherId: z.string().uuid("ID de docente inválido"),
  newStatus: z.enum(["inactive", "on_leave", "active"], {
    error: "Estado no válido",
  }),
  reason: z.string().min(1, "Motivo requerido").max(500),
});

export const changeStaffStatusSchema = z.object({
  staffId: z.string().uuid("ID de personal inválido"),
  newStatus: z.enum(["inactive", "on_leave", "active"], {
    error: "Estado no válido",
  }),
  reason: z.string().min(1, "Motivo requerido").max(500),
});

export const assignTeacherToSectionSchema = z.object({
  teacherId: z.string().uuid("ID de docente inválido"),
  sectionId: z.string().uuid("ID de sección inválido"),
});

export const reassignTeacherSectionSchema = z.object({
  teacherId: z.string().uuid("ID de docente inválido"),
  currentSectionId: z.string().uuid("ID de sección actual inválido"),
  newSectionId: z.string().uuid("ID de nueva sección inválido"),
  reason: z.string().min(1, "Motivo requerido").max(500),
});

export const removeTeacherFromSectionSchema = z.object({
  teacherId: z.string().uuid("ID de docente inválido"),
  sectionId: z.string().uuid("ID de sección inválido"),
  reason: z.string().min(1, "Motivo requerido").max(500),
});

export const getTeacherProfileSchema = z.object({
  teacherId: z.string().uuid("ID de docente inválido"),
});

export const getStaffProfileSchema = z.object({
  staffId: z.string().uuid("ID de personal inválido"),
});

export const searchTeachersSchema = z.object({
  query: z.string().max(100).default(""),
  status: z.enum(["active", "inactive", "on_leave"]).optional(),
});

export const searchStaffSchema = z.object({
  query: z.string().max(100).default(""),
  status: z.enum(["active", "inactive", "on_leave"]).optional(),
});
