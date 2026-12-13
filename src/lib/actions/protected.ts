import type { z } from "zod";
import { getSession, type SessionData } from "./session";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { type ActionResult, fail, ErrorCodes } from "@/lib/errors";

export function protectedAction<TInput, TOutput>(
  schema: z.ZodType<TInput>,
  permission: string,
  handler: (
    input: TInput,
    session: SessionData
  ) => Promise<ActionResult<TOutput>>
): (rawInput: unknown) => Promise<ActionResult<TOutput>> {
  return async (rawInput: unknown): Promise<ActionResult<TOutput>> => {
    const session = await getSession();
    if (!session) {
      return fail(ErrorCodes.UNAUTHORIZED);
    }

    const parsed = schema.safeParse(rawInput);
    if (!parsed.success) {
      const details: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join(".") || "_root";
        if (!details[path]) details[path] = [];
        details[path].push(issue.message);
      }
      return fail(ErrorCodes.VALIDATION_ERROR, details);
    }

    const authResult = await canPerform(session.userId, permission);
    if (!authResult.allowed) {
      return fail(ErrorCodes.FORBIDDEN);
    }

    return handler(parsed.data, session);
  };
}
