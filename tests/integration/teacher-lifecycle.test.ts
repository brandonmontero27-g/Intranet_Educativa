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

import { createTeacherProfile } from "@/modules/teachers/services/teacher";
import { createStaffProfile } from "@/modules/teachers/services/staff";
import {
  changeTeacherStatus,
  changeStaffStatus,
} from "@/modules/teachers/services/status";
import {
  assignTeacherToSection,
  reassignTeacherSection,
  removeTeacherFromSection,
} from "@/modules/teachers/services/assignment";
import { ErrorCodes } from "@/lib/errors";

let institutionId: string;
let personId: string;
let staffPersonId: string;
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
      name: "IE Test Teachers",
      address: "Jr. Docente 123",
      email: "teachers@test.edu.pe",
    },
  });
  institutionId = institution.id;

  const person = await prisma.person.create({
    data: {
      firstNames: "Ana María",
      lastNames: "García Torres",
      documentType: "dni",
      documentNumber: "44556677",
      birthDate: new Date("1985-03-20"),
      institutionId,
    },
  });
  personId = person.id;

  const staffPerson = await prisma.person.create({
    data: {
      firstNames: "Carlos",
      lastNames: "Mendoza Ruiz",
      documentType: "dni",
      documentNumber: "55667788",
      birthDate: new Date("1980-07-10"),
      institutionId,
    },
  });
  staffPersonId = staffPerson.id;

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
      email: "admin-teachers@test.edu.pe",
      passwordHash: "hash",
      status: "active",
    },
  });
  userId = user.id;

  const level = await prisma.educationLevel.create({
    data: { name: "Secundaria", displayOrder: 1, institutionId },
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

describe("Teacher Profile Lifecycle", () => {
  it("creates a teacher profile", async () => {
    const result = await createTeacherProfile(
      { personId, institutionId, specialty: "Matemáticas" },
      userId
    );

    expect(result.success).toBe(true);
    if (!result.success) return;

    const teacher = await prisma.teacherProfile.findUnique({
      where: { id: result.data.teacherId },
    });
    expect(teacher).not.toBeNull();
    expect(teacher!.status).toBe("active");
    expect(teacher!.specialty).toBe("Matemáticas");
    expect(teacher!.version).toBe(1);
  });

  it("prevents duplicate teacher profile for same person+institution", async () => {
    const first = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    expect(first.success).toBe(true);

    const second = await createTeacherProfile(
      { personId, institutionId, specialty: "Ciencias" },
      userId
    );
    expect(second.success).toBe(false);
    if (!second.success) {
      expect(second.error).toBe(ErrorCodes.TEACHER_PROFILE_EXISTS);
    }
  });

  it("rejects teacher profile for person from different institution", async () => {
    const otherInst = await prisma.institution.create({
      data: {
        name: "IE Otra",
        address: "Jr. Otra 456",
        email: "otra@test.edu.pe",
      },
    });

    const result = await createTeacherProfile(
      { personId, institutionId: otherInst.id },
      userId
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
    }
  });
});

describe("Staff Profile Lifecycle", () => {
  it("creates a staff profile", async () => {
    const result = await createStaffProfile(
      { personId: staffPersonId, institutionId, position: "Secretaria" },
      userId
    );

    expect(result.success).toBe(true);
    if (!result.success) return;

    const staff = await prisma.staffProfile.findUnique({
      where: { id: result.data.staffId },
    });
    expect(staff).not.toBeNull();
    expect(staff!.status).toBe("active");
    expect(staff!.position).toBe("Secretaria");
    expect(staff!.version).toBe(1);
  });

  it("prevents duplicate staff profile for same person+institution", async () => {
    const first = await createStaffProfile(
      { personId: staffPersonId, institutionId, position: "Secretaria" },
      userId
    );
    expect(first.success).toBe(true);

    const second = await createStaffProfile(
      { personId: staffPersonId, institutionId, position: "Tesorería" },
      userId
    );
    expect(second.success).toBe(false);
    if (!second.success) {
      expect(second.error).toBe(ErrorCodes.STAFF_PROFILE_EXISTS);
    }
  });
});

describe("Teacher Status Machine", () => {
  it("transitions active → inactive and reports no active profiles", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    const result = await changeTeacherStatus(
      {
        teacherId: create.data.teacherId,
        newStatus: "inactive",
        reason: "Renuncia",
      },
      userId
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.noActiveProfiles).toBe(true);
    }

    const teacher = await prisma.teacherProfile.findUnique({
      where: { id: create.data.teacherId },
    });
    expect(teacher!.status).toBe("inactive");
    expect(teacher!.version).toBe(2);
  });

  it("transitions active → on_leave → active", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    const leave = await changeTeacherStatus(
      {
        teacherId: create.data.teacherId,
        newStatus: "on_leave",
        reason: "Licencia médica",
      },
      userId
    );
    expect(leave.success).toBe(true);

    const reactivate = await changeTeacherStatus(
      {
        teacherId: create.data.teacherId,
        newStatus: "active",
        reason: "Fin de licencia",
      },
      userId
    );
    expect(reactivate.success).toBe(true);

    const teacher = await prisma.teacherProfile.findUnique({
      where: { id: create.data.teacherId },
    });
    expect(teacher!.status).toBe("active");
    expect(teacher!.version).toBe(3);
  });

  it("rejects invalid transition inactive → on_leave", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    await changeTeacherStatus(
      {
        teacherId: create.data.teacherId,
        newStatus: "inactive",
        reason: "Renuncia",
      },
      userId
    );

    const result = await changeTeacherStatus(
      {
        teacherId: create.data.teacherId,
        newStatus: "on_leave",
        reason: "No debería funcionar",
      },
      userId
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INVALID_STATUS_TRANSITION);
    }
  });
});

describe("Staff Status Machine", () => {
  it("transitions active → inactive → active", async () => {
    const create = await createStaffProfile(
      { personId: staffPersonId, institutionId, position: "Secretaria" },
      userId
    );
    if (!create.success) return;

    const inact = await changeStaffStatus(
      {
        staffId: create.data.staffId,
        newStatus: "inactive",
        reason: "Renuncia",
      },
      userId
    );
    expect(inact.success).toBe(true);

    const react = await changeStaffStatus(
      {
        staffId: create.data.staffId,
        newStatus: "active",
        reason: "Reincorporación",
      },
      userId
    );
    expect(react.success).toBe(true);

    const staff = await prisma.staffProfile.findUnique({
      where: { id: create.data.staffId },
    });
    expect(staff!.status).toBe("active");
    expect(staff!.version).toBe(3);
  });
});

describe("Teacher Section Assignment", () => {
  it("assigns teacher to section in active period", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    const assign = await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId },
      userId
    );
    expect(assign.success).toBe(true);
    if (!assign.success) return;

    const assignment = await prisma.teacherSectionAssignment.findUnique({
      where: { id: assign.data.assignmentId },
    });
    expect(assignment).not.toBeNull();
    expect(assignment!.teacherId).toBe(create.data.teacherId);
    expect(assignment!.sectionId).toBe(sectionId);
    expect(assignment!.academicPeriodId).toBe(periodId);
    expect(assignment!.status).toBe("active");
  });

  it("prevents duplicate active assignment for same teacher+section+period", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    const first = await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId },
      userId
    );
    expect(first.success).toBe(true);

    const duplicate = await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId },
      userId
    );
    expect(duplicate.success).toBe(false);
    if (!duplicate.success) {
      expect(duplicate.error).toBe(ErrorCodes.ALREADY_ASSIGNED);
    }
  });

  it("allows assigning teacher to multiple different sections", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    const assign1 = await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId },
      userId
    );
    expect(assign1.success).toBe(true);

    const assign2 = await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId: sectionId2 },
      userId
    );
    expect(assign2.success).toBe(true);

    const assignments = await prisma.teacherSectionAssignment.findMany({
      where: { teacherId: create.data.teacherId, status: "active" },
    });
    expect(assignments).toHaveLength(2);
  });

  it("rejects assignment for inactive teacher", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    await changeTeacherStatus(
      {
        teacherId: create.data.teacherId,
        newStatus: "inactive",
        reason: "Test",
      },
      userId
    );

    const assign = await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId },
      userId
    );
    expect(assign.success).toBe(false);
    if (!assign.success) {
      expect(assign.error).toBe(ErrorCodes.TEACHER_NOT_ACTIVE);
    }
  });

  it("reassigns teacher from one section to another", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId },
      userId
    );

    const reassign = await reassignTeacherSection(
      {
        teacherId: create.data.teacherId,
        currentSectionId: sectionId,
        newSectionId: sectionId2,
        reason: "Cambio de horario",
      },
      userId
    );
    expect(reassign.success).toBe(true);

    const assignments = await prisma.teacherSectionAssignment.findMany({
      where: { teacherId: create.data.teacherId },
      orderBy: { startDate: "asc" },
    });
    expect(assignments).toHaveLength(2);
    expect(assignments[0]!.status).toBe("finalized");
    expect(assignments[0]!.endReason).toBe("Cambio de horario");
    expect(assignments[1]!.status).toBe("active");
    expect(assignments[1]!.sectionId).toBe(sectionId2);
  });

  it("removes teacher from section", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    await assignTeacherToSection(
      { teacherId: create.data.teacherId, sectionId },
      userId
    );

    const remove = await removeTeacherFromSection(
      {
        teacherId: create.data.teacherId,
        sectionId,
        reason: "Fin de periodo",
      },
      userId
    );
    expect(remove.success).toBe(true);

    const assignment = await prisma.teacherSectionAssignment.findFirst({
      where: { teacherId: create.data.teacherId },
    });
    expect(assignment!.status).toBe("finalized");
    expect(assignment!.endReason).toBe("Fin de periodo");
    expect(assignment!.endDate).not.toBeNull();
  });

  it("fails removal when no active assignment", async () => {
    const create = await createTeacherProfile(
      { personId, institutionId },
      userId
    );
    if (!create.success) return;

    const remove = await removeTeacherFromSection(
      { teacherId: create.data.teacherId, sectionId, reason: "Test" },
      userId
    );
    expect(remove.success).toBe(false);
    if (!remove.success) {
      expect(remove.error).toBe(ErrorCodes.NO_ACTIVE_ASSIGNMENT);
    }
  });
});

describe("Audit Trail", () => {
  it("generates audit logs for all teacher and staff operations", async () => {
    const teacher = await createTeacherProfile(
      { personId, institutionId, specialty: "Ciencias" },
      userId
    );
    if (!teacher.success) return;

    await assignTeacherToSection(
      { teacherId: teacher.data.teacherId, sectionId },
      userId
    );

    await reassignTeacherSection(
      {
        teacherId: teacher.data.teacherId,
        currentSectionId: sectionId,
        newSectionId: sectionId2,
        reason: "Reorganización",
      },
      userId
    );

    await removeTeacherFromSection(
      {
        teacherId: teacher.data.teacherId,
        sectionId: sectionId2,
        reason: "Cierre",
      },
      userId
    );

    await changeTeacherStatus(
      {
        teacherId: teacher.data.teacherId,
        newStatus: "on_leave",
        reason: "Licencia",
      },
      userId
    );

    const staff = await createStaffProfile(
      { personId: staffPersonId, institutionId, position: "Secretaria" },
      userId
    );
    if (!staff.success) return;

    await changeStaffStatus(
      {
        staffId: staff.data.staffId,
        newStatus: "inactive",
        reason: "Renuncia",
      },
      userId
    );

    const teacherLogs = await prisma.auditLog.findMany({
      where: { operation: { startsWith: "teacher." } },
      orderBy: { performedAt: "asc" },
    });
    const teacherOps = teacherLogs.map((l) => l.operation);
    expect(teacherOps).toContain("teacher.create");
    expect(teacherOps).toContain("teacher.section_assign");
    expect(teacherOps).toContain("teacher.section_reassign");
    expect(teacherOps).toContain("teacher.section_remove");
    expect(teacherOps).toContain("teacher.status_change");

    const staffLogs = await prisma.auditLog.findMany({
      where: { operation: { startsWith: "staff." } },
      orderBy: { performedAt: "asc" },
    });
    const staffOps = staffLogs.map((l) => l.operation);
    expect(staffOps).toContain("staff.create");
    expect(staffOps).toContain("staff.status_change");
  });
});
