"use server";

import { logout } from "@/modules/auth/services/logout";
import { type ActionResult } from "@/lib/errors";

export async function logoutAction(): Promise<ActionResult<void>> {
  return logout();
}
