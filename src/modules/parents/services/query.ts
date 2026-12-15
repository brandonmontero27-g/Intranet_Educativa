import { type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";

interface ParentListItem {
  id: string;
  personName: string;
  email: string | null;
  phone: string | null;
  linkCount: number;
}

interface ParentDetail {
  id: string;
  person: {
    id: string;
    firstNames: string;
    lastNames: string;
    documentType: string;
    documentNumber: string;
  };
  email: string | null;
  phone: string | null;
  version: number;
  links: Array<{
    id: string;
    studentName: string;
    studentCode: string;
    relationshipType: string;
    status: string;
    requestedAt: Date;
    resolvedAt: Date | null;
    revokedAt: Date | null;
  }>;
}

export async function searchParents(
  query: string,
  userId: string
): Promise<ActionResult<{ results: ParentListItem[] }>> {
  const authResult = await canPerform(userId, "parents:list");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const where: Record<string, unknown> = {};

  if (query) {
    where.OR = [
      { person: { firstNames: { contains: query, mode: "insensitive" } } },
      { person: { lastNames: { contains: query, mode: "insensitive" } } },
      { person: { documentNumber: { contains: query } } },
    ];
  }

  const parents = await prisma.parentProfile.findMany({
    where: where as Prisma.ParentProfileWhereInput,
    include: {
      person: { select: { firstNames: true, lastNames: true } },
      _count: { select: { studentLinks: true } },
    },
    take: 50,
    orderBy: { person: { lastNames: "asc" } },
  });

  return ok({
    results: parents.map((p) => ({
      id: p.id,
      personName: `${p.person.lastNames}, ${p.person.firstNames}`,
      email: p.email,
      phone: p.phone,
      linkCount: p._count.studentLinks,
    })),
  });
}

export async function getParentProfile(
  parentId: string,
  userId: string
): Promise<ActionResult<{ parent: ParentDetail }>> {
  const authResult = await canPerform(userId, "parents:list");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const parent = await prisma.parentProfile.findUnique({
    where: { id: parentId },
    include: {
      person: {
        select: {
          id: true,
          firstNames: true,
          lastNames: true,
          documentType: true,
          documentNumber: true,
        },
      },
      studentLinks: {
        include: {
          student: {
            select: {
              studentCode: true,
              person: { select: { firstNames: true, lastNames: true } },
            },
          },
        },
        orderBy: { requestedAt: "desc" },
      },
    },
  });

  if (!parent) return fail(ErrorCodes.NOT_FOUND);

  return ok({
    parent: {
      id: parent.id,
      person: parent.person,
      email: parent.email,
      phone: parent.phone,
      version: parent.version,
      links: parent.studentLinks.map((l) => ({
        id: l.id,
        studentName: `${l.student.person.lastNames}, ${l.student.person.firstNames}`,
        studentCode: l.student.studentCode,
        relationshipType: l.relationshipType,
        status: l.status,
        requestedAt: l.requestedAt,
        resolvedAt: l.resolvedAt,
        revokedAt: l.revokedAt,
      })),
    },
  });
}

export async function getPendingLinks(userId: string): Promise<
  ActionResult<{
    links: Array<{
      id: string;
      parentName: string;
      studentName: string;
      studentCode: string;
      relationshipType: string;
      status: string;
      requestedAt: Date;
    }>;
  }>
> {
  const authResult = await canPerform(userId, "parents:review-link");
  if (!authResult.allowed) return fail(ErrorCodes.FORBIDDEN);

  const links = await prisma.parentStudentLink.findMany({
    where: { status: { in: ["requested", "under_review"] } },
    include: {
      parent: {
        select: {
          person: { select: { firstNames: true, lastNames: true } },
        },
      },
      student: {
        select: {
          studentCode: true,
          person: { select: { firstNames: true, lastNames: true } },
        },
      },
    },
    orderBy: { requestedAt: "asc" },
  });

  return ok({
    links: links.map((l) => ({
      id: l.id,
      parentName: `${l.parent.person.lastNames}, ${l.parent.person.firstNames}`,
      studentName: `${l.student.person.lastNames}, ${l.student.person.firstNames}`,
      studentCode: l.student.studentCode,
      relationshipType: l.relationshipType,
      status: l.status,
      requestedAt: l.requestedAt,
    })),
  });
}
