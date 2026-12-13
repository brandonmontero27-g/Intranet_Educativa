import { z } from "zod";

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

const passwordSchema = z
  .string()
  .min(
    PASSWORD_MIN_LENGTH,
    `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`
  )
  .max(PASSWORD_MAX_LENGTH)
  .regex(/[A-Z]/, "La contraseña debe incluir al menos una mayúscula")
  .regex(/[a-z]/, "La contraseña debe incluir al menos una minúscula")
  .regex(/[0-9]/, "La contraseña debe incluir al menos un número")
  .regex(
    /[^A-Za-z0-9]/,
    "La contraseña debe incluir al menos un carácter especial"
  );

export { passwordSchema };

export const initializeSuperAdminSchema = z.object({
  initSecret: z.string().min(1, "El secreto de inicialización es obligatorio"),
  email: z.string().email("Correo electrónico no válido").max(254),
  password: passwordSchema,
  firstName: z.string().min(1, "Los nombres son obligatorios").max(150),
  lastName: z.string().min(1, "Los apellidos son obligatorios").max(150),
  documentType: z.enum(["dni", "foreign_id", "passport", "birth_cert"], {
    error: "Tipo de documento no válido",
  }),
  documentNumber: z
    .string()
    .min(1, "El número de documento es obligatorio")
    .max(30),
  birthDate: z.coerce.date({ error: "Fecha de nacimiento no válida" }),
});

export type InitializeSuperAdminInput = z.infer<
  typeof initializeSuperAdminSchema
>;
