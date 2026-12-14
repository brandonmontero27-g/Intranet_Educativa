import { z } from "zod";
import { passwordSchema } from "@/modules/auth/validators/initialize";

export const createUserAccountSchema = z.object({
  personId: z.string().uuid("ID de persona no válido"),
  email: z
    .string()
    .email("Correo electrónico no válido")
    .max(254, "El correo no debe exceder 254 caracteres"),
  roleIds: z
    .array(z.string().uuid("ID de rol no válido"))
    .min(1, "Debe asignar al menos un rol"),
});

export type CreateUserAccountInput = z.infer<typeof createUserAccountSchema>;

export const activateAccountSchema = z.object({
  token: z.string().min(1, "El token es obligatorio"),
  password: passwordSchema,
});

export type ActivateAccountInput = z.infer<typeof activateAccountSchema>;

export const deactivateAccountSchema = z.object({
  userId: z.string().uuid("ID de usuario no válido"),
  reason: z
    .string()
    .min(1, "El motivo es obligatorio")
    .max(200, "El motivo no debe exceder 200 caracteres"),
});

export type DeactivateAccountInput = z.infer<typeof deactivateAccountSchema>;

export const reactivateAccountSchema = z.object({
  userId: z.string().uuid("ID de usuario no válido"),
});

export type ReactivateAccountInput = z.infer<typeof reactivateAccountSchema>;

export const resendActivationSchema = z.object({
  userId: z.string().uuid("ID de usuario no válido"),
});

export type ResendActivationInput = z.infer<typeof resendActivationSchema>;
