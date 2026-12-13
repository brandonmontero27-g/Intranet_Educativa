"use server";

import { headers } from "next/headers";
import { loginSchema } from "@/modules/auth/validators/auth";
import { login } from "@/modules/auth/services/login";
import { type ActionResult, fail, ErrorCodes } from "@/lib/errors";

export async function loginAction(
  rawInput: unknown
): Promise<ActionResult<void>> {
  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    const details: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".") || "_root";
      if (!details[path]) details[path] = [];
      details[path].push(issue.message);
    }
    return fail(ErrorCodes.VALIDATION_ERROR, details);
  }

  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  const ip = forwarded
    ? (forwarded.split(",")[0] ?? "").trim() || null
    : (headerStore.get("x-real-ip") ?? null);

  return login(parsed.data, ip);
}
