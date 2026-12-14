"use server";

import { activateAccountSchema } from "@/modules/identity/validators/account";
import {
  activateAccount,
  TokenInvalidError,
  TokenExpiredError,
} from "@/modules/auth/services/activate";
import { type ActionResult, fail, ErrorCodes } from "@/lib/errors";

export async function activateAccountAction(
  rawInput: unknown
): Promise<ActionResult<void>> {
  const parsed = activateAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    const details: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".") || "_root";
      if (!details[path]) details[path] = [];
      details[path].push(issue.message);
    }
    return fail(ErrorCodes.VALIDATION_ERROR, details);
  }

  try {
    return await activateAccount(parsed.data);
  } catch (error) {
    if (error instanceof TokenExpiredError) {
      return fail(ErrorCodes.TOKEN_EXPIRED);
    }
    if (error instanceof TokenInvalidError) {
      return fail(ErrorCodes.TOKEN_INVALID);
    }
    throw error;
  }
}
