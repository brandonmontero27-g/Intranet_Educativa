import { prisma } from "@/lib/db/client";
import { hashToken } from "@/lib/security/token";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok } from "@/lib/errors";
import { cookies } from "next/headers";

export async function logout(): Promise<ActionResult<void>> {
  const cookieStore = await cookies();
  const token = cookieStore.get("session_token")?.value;

  if (token) {
    const tokenHash = hashToken(token);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true },
    });

    if (session) {
      await prisma.$transaction(async (tx) => {
        await tx.session.delete({ where: { id: session.id } });

        await logAudit({
          userId: session.userId,
          operation: "account.logout",
          entityType: "Session",
          entityId: session.id,
          reason: "Cierre de sesión explícito",
          tx,
        });
      });
    }
  }

  cookieStore.delete("session_token");

  return ok(undefined);
}
