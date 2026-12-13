"use server";

import {
  requestPasswordResetSchema,
  resetPasswordSchema,
} from "@/modules/auth/validators/auth";
import { requestPasswordReset } from "@/modules/auth/services/password-reset";
import { resetPassword } from "@/modules/auth/services/reset-password";
import { ResendAdapter } from "@/lib/email/adapter";
import { type ActionResult, fail, ErrorCodes } from "@/lib/errors";

function getEmailAdapter() {
  try {
    return new ResendAdapter();
  } catch {
    return null;
  }
}

export async function requestPasswordResetAction(
  rawInput: unknown
): Promise<ActionResult<void>> {
  const parsed = requestPasswordResetSchema.safeParse(rawInput);
  if (!parsed.success) {
    const details: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".") || "_root";
      if (!details[path]) details[path] = [];
      details[path].push(issue.message);
    }
    return fail(ErrorCodes.VALIDATION_ERROR, details);
  }

  const adapter = getEmailAdapter();
  return requestPasswordReset(parsed.data, adapter);
}

export async function resetPasswordAction(
  rawInput: unknown
): Promise<ActionResult<void>> {
  const parsed = resetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    const details: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".") || "_root";
      if (!details[path]) details[path] = [];
      details[path].push(issue.message);
    }
    return fail(ErrorCodes.VALIDATION_ERROR, details);
  }

  return resetPassword(parsed.data);
}
