"use server";

import { initializeSuperAdminSchema } from "@/modules/auth/validators/initialize";
import { initializeSuperAdmin } from "@/modules/auth/services/initialize";
import { type ActionResult, fail, ErrorCodes } from "@/lib/errors";
import type { InitializeSuperAdminResult } from "@/modules/auth/types";

export async function initializeAction(
  rawInput: unknown
): Promise<ActionResult<InitializeSuperAdminResult>> {
  const parsed = initializeSuperAdminSchema.safeParse(rawInput);
  if (!parsed.success) {
    const details: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".") || "_root";
      if (!details[path]) details[path] = [];
      details[path].push(issue.message);
    }
    return fail(ErrorCodes.VALIDATION_ERROR, details);
  }

  return initializeSuperAdmin(parsed.data);
}
