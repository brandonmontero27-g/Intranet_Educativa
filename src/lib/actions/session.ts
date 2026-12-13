import { cookies } from "next/headers";
import { prisma } from "@/lib/db/client";
import { hashToken } from "@/lib/security/token";

export interface SessionData {
  userId: string;
  sessionId: string;
}

export async function getSession(): Promise<SessionData | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("session_token")?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);

  const session = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      lastActiveAt: true,
      user: {
        select: {
          status: true,
        },
      },
    },
  });

  if (!session) return null;

  if (session.user.status !== "active") return null;

  const now = new Date();
  if (session.expiresAt <= now) return null;

  const inactivityLimit = 30 * 60 * 1000;
  if (now.getTime() - session.lastActiveAt.getTime() > inactivityLimit) {
    return null;
  }

  await prisma.session.update({
    where: { id: session.id },
    data: { lastActiveAt: now },
  });

  return { userId: session.userId, sessionId: session.id };
}
