import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  vi,
} from "vitest";
import {
  getTestPrisma,
  setupTestDatabase,
  cleanupTestDatabase,
  disconnectTestDatabase,
} from "../helpers/db";

const prisma = getTestPrisma();

vi.mock("@/lib/db/client", () => ({
  prisma: getTestPrisma(),
}));

import {
  createStudentProfile,
  updateStudentProfile,
} from "@/modules/students/services/student";
import { changeStudentStatus } from "@/modules/students/services/student-status";
import {
  associateStudentToSection,
  reassignStudentSection,
} from "@/modules/students/services/association";
import { ErrorCodes } from "@/lib/errors";

let institutionId: string;
let personId: string;
let userId: string;
let educationLevelId: string;
let gradeId: string;
let sectionId: string;
let sectionId2: string;
let periodId: string;

beforeAll(async () => {
  await setupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await cleanupTestDatabase();

  const institution = await prisma.institution.create({
    data: {
      name: "IE Test Students",
      address: "Jr. Test 123",
      email: "students@test.edu.pe",
    },
  });
  institutionId = institution.id;

  const person = await prisma.person.create({
    data: {
      firstNames: "Juan Carlos",
      lastNames: "Pérez López",
      documentType: "dni",
      documentNumber: "12345678",
      birthDate: new Date("2010-05-15"),
      institutionId,
    },
  });
  personId = person.id;

  const actorPerson = await prisma.person.create({
    data: {
      firstNames: "Admin",
      lastNames: "User",
      documentType: "dni",
      documentNumber: "99999999",
      birthDate: new Date("1985-01-01"),
      institutionId,
    },
  });

  const user = await prisma.userAccount.create({
    data: {
      personId: actorPerson.id,
      email: "admin@test.edu.pe",
      passwordHash: "hash",
      status: "active",
    },
  });
  userId = user.id;

  const level = await prisma.educationLevel.create({
    data: { name: "Primaria", displayOrder: 1, institutionId },
  });
  educationLevelId = level.id;

  const grade = await prisma.grade.create({
    data: { name: "1°", displayOrder: 1, educationLevelId },
  });
  gradeId = grade.id;

  const section = await prisma.section.create({
    data: { name: "A", gradeId, isActive: true },
  });
  sectionId = section.id;

  const section2 = await prisma.section.create({
    data: { name: "B", gradeId, isActive: true },
  });
  sectionId2 = section2.id;

  const period = await prisma.academicPeriod.create({
    data: {
      name: "2026-I",
      startDate: new Date("2026-03-01"),
      endDate: new Date("2026-07-31"),
      status: "active",
      institutionId,
    },
  });
  periodId = period.id;
});

describe("Student Lifecycle Integration", () => {
  it("creates a student profile with auto-generated code", async () => {
    const result = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.studentCode).toMatch(/^EST-\d{4}-[A-Z0-9]{6}$/);

    const student = await prisma.studentProfile.findUnique({
      where: { id: result.data.studentId },
    });
    expect(student).not.toBeNull();
    expect(student!.status).toBe("active");
    expect(student!.version).toBe(1);
  });

  it("prevents duplicate student profile for same person+institution", async () => {
    const first = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    expect(first.success).toBe(true);

    const second = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "Juan",
          relation: "Padre",
          phone: "111222333",
        },
      },
      userId
    );
    expect(second.success).toBe(false);
    if (!second.success) {
      expect(second.error).toBe(ErrorCodes.STUDENT_PROFILE_EXISTS);
    }
  });

  it("updates student profile with optimistic locking", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    expect(create.success).toBe(true);
    if (!create.success) return;

    const updateResult = await updateStudentProfile(
      {
        studentId: create.data.studentId,
        version: 1,
        gender: "M",
        address: "Jr. Nueva 456",
        emergencyContact: { name: "Juan", relation: "Padre", phone: "111222" },
      },
      userId
    );
    expect(updateResult.success).toBe(true);

    const updated = await prisma.studentProfile.findUnique({
      where: { id: create.data.studentId },
    });
    expect(updated!.version).toBe(2);
    expect(updated!.gender).toBe("M");
    expect(updated!.address).toBe("Jr. Nueva 456");
  });

  it("rejects update with stale version", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    expect(create.success).toBe(true);
    if (!create.success) return;

    await updateStudentProfile(
      { studentId: create.data.studentId, version: 1, gender: "M" },
      userId
    );

    const staleUpdate = await updateStudentProfile(
      { studentId: create.data.studentId, version: 1, gender: "F" },
      userId
    );
    expect(staleUpdate.success).toBe(false);
    if (!staleUpdate.success) {
      expect(staleUpdate.error).toBe(ErrorCodes.VERSION_CONFLICT);
    }
  });

  it("associates student to section and validates active period requirement", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    expect(create.success).toBe(true);
    if (!create.success) return;

    const assoc = await associateStudentToSection(
      { studentId: create.data.studentId, sectionId },
      userId
    );
    expect(assoc.success).toBe(true);

    const record = await prisma.studentSectionAssociation.findFirst({
      where: { studentId: create.data.studentId, endDate: null },
    });
    expect(record).not.toBeNull();
    expect(record!.sectionId).toBe(sectionId);
    expect(record!.academicPeriodId).toBe(periodId);
  });

  it("prevents duplicate active association in same period", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    if (!create.success) return;

    const first = await associateStudentToSection(
      { studentId: create.data.studentId, sectionId },
      userId
    );
    expect(first.success).toBe(true);

    const duplicate = await associateStudentToSection(
      { studentId: create.data.studentId, sectionId: sectionId2 },
      userId
    );
    expect(duplicate.success).toBe(false);
    if (!duplicate.success) {
      expect(duplicate.error).toBe(ErrorCodes.ALREADY_ASSOCIATED);
    }
  });

  it("reassigns student to a different section", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    if (!create.success) return;

    await associateStudentToSection(
      { studentId: create.data.studentId, sectionId },
      userId
    );

    const reassign = await reassignStudentSection(
      {
        studentId: create.data.studentId,
        newSectionId: sectionId2,
        reason: "Cambio de sección",
      },
      userId
    );
    expect(reassign.success).toBe(true);

    const associations = await prisma.studentSectionAssociation.findMany({
      where: { studentId: create.data.studentId },
      orderBy: { startDate: "asc" },
    });
    expect(associations).toHaveLength(2);
    expect(associations[0]!.endDate).not.toBeNull();
    expect(associations[0]!.endReason).toBe("Cambio de sección");
    expect(associations[1]!.endDate).toBeNull();
    expect(associations[1]!.sectionId).toBe(sectionId2);
  });

  it("changes student status and auto-closes active association", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    if (!create.success) return;

    await associateStudentToSection(
      { studentId: create.data.studentId, sectionId },
      userId
    );

    const status = await changeStudentStatus(
      {
        studentId: create.data.studentId,
        newStatus: "withdrawn",
        reason: "Cambio de ciudad",
      },
      userId
    );
    expect(status.success).toBe(true);
    if (status.success) {
      expect(status.data.closedAssociation).toBeDefined();
      expect(status.data.closedAssociation!.sectionName).toBe("A");
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: create.data.studentId },
    });
    expect(student!.status).toBe("withdrawn");

    const openAssociations = await prisma.studentSectionAssociation.findMany({
      where: { studentId: create.data.studentId, endDate: null },
    });
    expect(openAssociations).toHaveLength(0);

    const transition = await prisma.studentStateTransition.findFirst({
      where: { studentId: create.data.studentId },
    });
    expect(transition).not.toBeNull();
    expect(transition!.fromStatus).toBe("active");
    expect(transition!.toStatus).toBe("withdrawn");
    expect(transition!.reason).toBe("Cambio de ciudad");
  });

  it("rejects state transitions from terminal states", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    if (!create.success) return;

    await changeStudentStatus(
      {
        studentId: create.data.studentId,
        newStatus: "graduated",
        reason: "Completó estudios",
      },
      userId
    );

    const invalid = await changeStudentStatus(
      {
        studentId: create.data.studentId,
        newStatus: "withdrawn",
        reason: "No debería funcionar",
      },
      userId
    );
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
    }
  });

  it("rejects association for non-active student", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    if (!create.success) return;

    await changeStudentStatus(
      {
        studentId: create.data.studentId,
        newStatus: "withdrawn",
        reason: "Retiro",
      },
      userId
    );

    const assoc = await associateStudentToSection(
      { studentId: create.data.studentId, sectionId },
      userId
    );
    expect(assoc.success).toBe(false);
    if (!assoc.success) {
      expect(assoc.error).toBe(ErrorCodes.STUDENT_NOT_ACTIVE);
    }
  });

  it("generates audit logs for all student operations", async () => {
    const create = await createStudentProfile(
      {
        personId,
        institutionId,
        emergencyContact: {
          name: "María",
          relation: "Madre",
          phone: "987654321",
        },
      },
      userId
    );
    if (!create.success) return;

    await updateStudentProfile(
      {
        studentId: create.data.studentId,
        version: 1,
        gender: "M",
      },
      userId
    );

    await associateStudentToSection(
      { studentId: create.data.studentId, sectionId },
      userId
    );

    await changeStudentStatus(
      {
        studentId: create.data.studentId,
        newStatus: "withdrawn",
        reason: "Retiro",
      },
      userId
    );

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        operation: { startsWith: "student." },
      },
      orderBy: { performedAt: "asc" },
    });

    const operations = auditLogs.map((l) => l.operation);
    expect(operations).toContain("student.create");
    expect(operations).toContain("student.update");
    expect(operations).toContain("student.associate_section");
    expect(operations).toContain("student.status_change");
  });
});
