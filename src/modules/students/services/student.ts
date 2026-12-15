import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logAudit } from "@/modules/audit/services/audit-log";
import { type ActionResult, ok, fail, ErrorCodes } from "@/lib/errors";
import type {
  CreateStudentProfileInput,
  UpdateStudentProfileInput,
} from "../types";

function generateStudentCode(): string {
  const year = new Date().getFullYear();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `EST-${year}-${random}`;
}

export async function createStudentProfile(
  input: CreateStudentProfileInput,
  actorUserId: string
): Promise<ActionResult<{ studentId: string; studentCode: string }>> {
  const [person, institution] = await Promise.all([
    prisma.person.findUnique({
      where: { id: input.personId },
      select: { id: true, institutionId: true },
    }),
    prisma.institution.findUnique({
      where: { id: input.institutionId },
      select: { id: true },
    }),
  ]);

  if (!person) return fail(ErrorCodes.NOT_FOUND);
  if (!institution) return fail(ErrorCodes.NOT_FOUND);
  if (person.institutionId !== input.institutionId) {
    return fail(ErrorCodes.INSTITUTION_MISMATCH);
  }

  type TxResult =
    | { ok: true; studentId: string; studentCode: string }
    | { ok: false; error: string };

  let txResult: TxResult;
  try {
    txResult = await prisma.$transaction(
      async (tx): Promise<TxResult> => {
        const existing = await tx.studentProfile.findUnique({
          where: {
            personId_institutionId: {
              personId: input.personId,
              institutionId: input.institutionId,
            },
          },
          select: { id: true },
        });
        if (existing) {
          return { ok: false, error: ErrorCodes.STUDENT_PROFILE_EXISTS };
        }

        let studentCode = "";
        let codeVerified = false;
        for (let attempt = 0; attempt < 5; attempt++) {
          studentCode = generateStudentCode();
          const codeExists = await tx.studentProfile.findUnique({
            where: { studentCode },
            select: { id: true },
          });
          if (!codeExists) {
            codeVerified = true;
            break;
          }
        }
        if (!codeVerified) {
          return {
            ok: false,
            error: ErrorCodes.STUDENT_CODE_GENERATION_FAILED,
          };
        }

        const student = await tx.studentProfile.create({
          data: {
            personId: input.personId,
            institutionId: input.institutionId,
            studentCode,
            gender: input.gender,
            address: input.address,
            emergencyContactName: input.emergencyContact.name,
            emergencyContactRelation: input.emergencyContact.relation,
            emergencyContactPhone: input.emergencyContact.phone,
            status: "active",
          },
        });

        await logAudit({
          userId: actorUserId,
          operation: "student.create",
          entityType: "StudentProfile",
          entityId: student.id,
          afterValue: {
            studentCode: student.studentCode,
            personId: input.personId,
            status: "active",
          },
          tx,
        });

        return {
          ok: true,
          studentId: student.id,
          studentCode: student.studentCode,
        };
      },
      { timeout: 10000 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = (error.meta?.target as string[]) ?? [];
      if (target.includes("student_code")) {
        return fail(ErrorCodes.STUDENT_CODE_GENERATION_FAILED);
      }
      return fail(ErrorCodes.STUDENT_PROFILE_EXISTS);
    }
    throw error;
  }

  if (!txResult.ok) return fail(txResult.error);
  return ok({
    studentId: txResult.studentId,
    studentCode: txResult.studentCode,
  });
}

export async function updateStudentProfile(
  input: UpdateStudentProfileInput,
  actorUserId: string
): Promise<ActionResult<void>> {
  const student = await prisma.studentProfile.findUnique({
    where: { id: input.studentId },
    select: { id: true, version: true },
  });

  if (!student) return fail(ErrorCodes.NOT_FOUND);
  if (student.version !== input.version) {
    return fail(ErrorCodes.VERSION_CONFLICT);
  }

  const updateData: Prisma.StudentProfileUpdateInput = {
    version: { increment: 1 },
  };
  const changedFields: string[] = [];

  if (input.gender !== undefined) {
    updateData.gender = input.gender;
    changedFields.push("gender");
  }
  if (input.address !== undefined) {
    updateData.address = input.address;
    changedFields.push("address");
  }
  if (input.emergencyContact) {
    updateData.emergencyContactName = input.emergencyContact.name;
    updateData.emergencyContactRelation = input.emergencyContact.relation;
    updateData.emergencyContactPhone = input.emergencyContact.phone;
    changedFields.push(
      "emergencyContactName",
      "emergencyContactRelation",
      "emergencyContactPhone"
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.studentProfile.update({
        where: { id: input.studentId, version: input.version },
        data: updateData,
      });

      await logAudit({
        userId: actorUserId,
        operation: "student.update",
        entityType: "StudentProfile",
        entityId: input.studentId,
        afterValue: changedFields.length > 0 ? { changedFields } : undefined,
        tx,
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return fail(ErrorCodes.VERSION_CONFLICT);
    }
    throw error;
  }

  return ok(undefined);
}
