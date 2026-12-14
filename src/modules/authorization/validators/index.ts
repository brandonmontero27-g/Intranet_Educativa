import { z } from "zod";

export const assignRoleSchema = z.object({
  userId: z.string().uuid("ID de usuario inválido"),
  roleId: z.string().uuid("ID de rol inválido"),
});

export const revokeRoleSchema = z.object({
  userId: z.string().uuid("ID de usuario inválido"),
  roleId: z.string().uuid("ID de rol inválido"),
});
