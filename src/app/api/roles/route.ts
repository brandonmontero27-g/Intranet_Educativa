import { NextResponse } from "next/server";
import { getSession } from "@/lib/actions/session";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { prisma } from "@/lib/db/client";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json([], { status: 401 });
  }

  const auth = await canPerform(session.userId, "accounts:create");
  if (!auth.allowed) {
    return NextResponse.json([], { status: 403 });
  }

  const roles = await prisma.role.findMany({
    where: { name: { not: "superadmin" } },
    select: { id: true, displayName: true, name: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json(roles);
}
