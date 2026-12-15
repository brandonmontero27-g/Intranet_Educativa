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

const testPrisma = getTestPrisma();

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
import { closeAcademicPeriod } from "@/modules/academic-periods/services/period";
import { ErrorCodes } from "@/lib/errors";

const NO_ACTIVE_PERIOD = ErrorCodes.NO_ACTIVE_PERIOD;
const PERIOD_NOT_ACTIVE = ErrorCodes.PERIOD_NOT_ACTIVE;

let institutionId: string;
let personId: string;
let userId: string;
let sectionId: string;
let sectionId2: string;
let periodId: string;

async function seedBase() {
  const institution = await testPrisma.institution.create({
    data: {
      name: "IE Concurrency",
      address: "Jr. Test 1",
      email: "conc@test.pe",
    },
  });
  institutionId = institution.id;

  const person = await testPrisma.person.create({
    data: {
      firstNames: "Concurrency",
      lastNames: "Student",
      documentType: "dni",
      documentNumber: "80000001",
      birthDate: new Date("2010-01-01"),
      institutionId,
    },
  });
  personId = person.id;

  const actorPerson = await testPrisma.person.create({
    data: {
      firstNames: "Actor",
      lastNames: "Admin",
      documentType: "dni",
      documentNumber: "80000002",
      birthDate: new Date("1985-01-01"),
      institutionId,
    },
  });
  const user = await testPrisma.userAccount.create({
    data: {
      personId: actorPerson.id,
      email: "admin-conc@test.pe",
      passwordHash: "hash",
      status: "active",
    },
  });
  userId = user.id;

  const level = await testPrisma.educationLevel.create({
    data: { name: "Primaria", displayOrder: 1, institutionId },
  });
  const grade = await testPrisma.grade.create({
    data: { name: "1°", displayOrder: 1, educationLevelId: level.id },
  });
  const section = await testPrisma.section.create({
    data: { name: "A", gradeId: grade.id, isActive: true },
  });
  sectionId = section.id;
  const section2 = await testPrisma.section.create({
    data: { name: "B", gradeId: grade.id, isActive: true },
  });
  sectionId2 = section2.id;

  const period = await testPrisma.academicPeriod.create({
    data: {
      name: "2026-CONC",
      startDate: new Date("2026-03-01"),
      endDate: new Date("2026-12-31"),
      status: "active",
      institutionId,
    },
  });
  periodId = period.id;
}

beforeAll(async () => {
  await setupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await cleanupTestDatabase();
  await seedBase();
});

describe("H01 — Concurrency: Student Identity", () => {
  it("H01-C1: concurrent duplicate profile creation — one succeeds, one fails", async () => {
    const input = {
      personId,
      institutionId,
      emergencyContact: {
        name: "María",
        relation: "Madre",
        phone: "987654321",
      },
    };

    const [r1, r2] = await Promise.all([
      createStudentProfile(input, userId),
      createStudentProfile(input, userId),
    ]);

    const successes = [r1, r2].filter((r) => r.success);
    const failures = [r1, r2].filter((r) => !r.success);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    if (!failures[0]!.success) {
      expect(failures[0]!.error).toBe(ErrorCodes.STUDENT_PROFILE_EXISTS);
    }

    const count = await testPrisma.studentProfile.count({
      where: { personId },
    });
    expect(count).toBe(1);
  });

  it("H01-C3: concurrent update with same version — one succeeds, one gets VERSION_CONFLICT", async () => {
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

    const [u1, u2] = await Promise.all([
      updateStudentProfile(
        { studentId: create.data.studentId, version: 1, gender: "M" },
        userId
      ),
      updateStudentProfile(
        { studentId: create.data.studentId, version: 1, address: "New addr" },
        userId
      ),
    ]);

    const successes = [u1, u2].filter((r) => r.success);
    const failures = [u1, u2].filter((r) => !r.success);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    if (!failures[0]!.success) {
      expect(failures[0]!.error).toBe(ErrorCodes.VERSION_CONFLICT);
    }

    const student = await testPrisma.studentProfile.findUnique({
      where: { id: create.data.studentId },
    });
    expect(student!.version).toBe(2);
  });

  it("H01-C4: creating student preserves existing person and other profiles", async () => {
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

    const person = await testPrisma.person.findUnique({
      where: { id: personId },
    });
    expect(person).not.toBeNull();
    expect(person!.firstNames).toBe("Concurrency");

    const userAccounts = await testPrisma.userAccount.findMany({
      where: { personId },
    });
    expect(userAccounts).toHaveLength(0);
  });
});

describe("O01 — Student Code Collision", () => {
  it("O01-C1: collision detected via findUnique, retry succeeds with different code", async () => {
    const person2 = await testPrisma.person.create({
      data: {
        firstNames: "Collision",
        lastNames: "Target",
        documentType: "dni",
        documentNumber: "80000099",
        birthDate: new Date("2010-02-01"),
        institutionId,
      },
    });

    const collidingCode = `EST-${new Date().getFullYear()}-AAAAAA`;
    await testPrisma.studentProfile.create({
      data: {
        personId: person2.id,
        institutionId,
        studentCode: collidingCode,
        status: "active",
        emergencyContactName: "Test",
        emergencyContactRelation: "Test",
        emergencyContactPhone: "000",
      },
    });

    const originalRandom = Math.random.bind(Math);
    let callCount = 0;
    vi.spyOn(Math, "random").mockImplementation(() => {
      callCount++;
      if (callCount === 1) return 2 / 7;
      return originalRandom();
    });

    try {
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
      if (result.success) {
        expect(result.data.studentCode).not.toBe(collidingCode);
        expect(result.data.studentCode).toMatch(/^EST-\d{4}-.{6}$/);
      }
    } finally {
      vi.restoreAllMocks();
    }

    const count = await testPrisma.studentProfile.count();
    expect(count).toBe(2);
  });

  it("O01-C2: exhaustion of retries with no partial student record", async () => {
    const person2 = await testPrisma.person.create({
      data: {
        firstNames: "Exhaust",
        lastNames: "Target",
        documentType: "dni",
        documentNumber: "80000098",
        birthDate: new Date("2010-03-01"),
        institutionId,
      },
    });

    const collidingCode = `EST-${new Date().getFullYear()}-AAAAAA`;
    await testPrisma.studentProfile.create({
      data: {
        personId: person2.id,
        institutionId,
        studentCode: collidingCode,
        status: "active",
        emergencyContactName: "Test",
        emergencyContactRelation: "Test",
        emergencyContactPhone: "000",
      },
    });

    vi.spyOn(Math, "random").mockReturnValue(2 / 7);

    try {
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

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe(ErrorCodes.STUDENT_CODE_GENERATION_FAILED);
      }
    } finally {
      vi.restoreAllMocks();
    }

    const studentForPerson = await testPrisma.studentProfile.findMany({
      where: { personId },
    });
    expect(studentForPerson).toHaveLength(0);

    const auditLogs = await testPrisma.auditLog.count({
      where: { operation: "student.create", entityId: personId },
    });
    expect(auditLogs).toBe(0);
  });

  it("O01-C3: profile duplication and code collision produce distinct paths", async () => {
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

    const duplicate = await createStudentProfile(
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

    expect(duplicate.success).toBe(false);
    if (!duplicate.success) {
      expect(duplicate.error).toBe(ErrorCodes.STUDENT_PROFILE_EXISTS);
    }

    const count = await testPrisma.studentProfile.count({
      where: { personId },
    });
    expect(count).toBe(1);
  });
});

describe("H03 — Concurrency: Section Association", () => {
  it("H03-C1: concurrent association of same student to same period — one succeeds, one fails", async () => {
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

    const [a1, a2] = await Promise.all([
      associateStudentToSection(
        { studentId: create.data.studentId, sectionId },
        userId
      ),
      associateStudentToSection(
        { studentId: create.data.studentId, sectionId: sectionId2 },
        userId
      ),
    ]);

    const successes = [a1, a2].filter((r) => r.success);
    const failures = [a1, a2].filter((r) => !r.success);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    if (!failures[0]!.success) {
      expect(failures[0]!.error).toBe(ErrorCodes.ALREADY_ASSOCIATED);
    }

    const activeAssociations = await testPrisma.studentSectionAssociation.count(
      {
        where: { studentId: create.data.studentId, endDate: null },
      }
    );
    expect(activeAssociations).toBe(1);
  });

  it("H03-C2: concurrent reassignments — one succeeds, one fails", async () => {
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

    const section3 = await testPrisma.section.create({
      data: {
        name: "C",
        gradeId: (await testPrisma.section.findUnique({
          where: { id: sectionId },
          select: { gradeId: true },
        }))!.gradeId,
        isActive: true,
      },
    });

    const [r1, r2] = await Promise.all([
      reassignStudentSection(
        {
          studentId: create.data.studentId,
          newSectionId: sectionId2,
          reason: "Cambio 1",
        },
        userId
      ),
      reassignStudentSection(
        {
          studentId: create.data.studentId,
          newSectionId: section3.id,
          reason: "Cambio 2",
        },
        userId
      ),
    ]);

    const successes = [r1, r2].filter((r) => r.success);
    expect(successes.length).toBeGreaterThanOrEqual(1);

    const activeAssociations = await testPrisma.studentSectionAssociation.count(
      {
        where: { studentId: create.data.studentId, endDate: null },
      }
    );
    expect(activeAssociations).toBe(1);
  });

  it("H03-C3: association concurrent with closeAcademicPeriod", async () => {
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

    const [assocResult, closeResult] = await Promise.all([
      associateStudentToSection(
        { studentId: create.data.studentId, sectionId },
        userId
      ),
      closeAcademicPeriod({ periodId }, userId),
    ]);

    if (assocResult.success && closeResult.success) {
      const assoc = await testPrisma.studentSectionAssociation.findFirst({
        where: { studentId: create.data.studentId },
      });
      expect(assoc).not.toBeNull();
      expect(assoc!.endDate).not.toBeNull();
    } else if (!assocResult.success) {
      expect([NO_ACTIVE_PERIOD, PERIOD_NOT_ACTIVE]).toContain(
        assocResult.error
      );
    }

    const period = await testPrisma.academicPeriod.findUnique({
      where: { id: periodId },
    });
    expect(period!.status).toBe("closed");
  });

  it("H03-C4: reassignment concurrent with closeAcademicPeriod", async () => {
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

    const [reassignResult, closeResult] = await Promise.all([
      reassignStudentSection(
        {
          studentId: create.data.studentId,
          newSectionId: sectionId2,
          reason: "Race",
        },
        userId
      ),
      closeAcademicPeriod({ periodId }, userId),
    ]);

    const openAssociations = await testPrisma.studentSectionAssociation.count({
      where: { studentId: create.data.studentId, endDate: null },
    });

    if (reassignResult.success && closeResult.success) {
      expect(openAssociations).toBe(0);
    } else if (!reassignResult.success) {
      expect([
        NO_ACTIVE_PERIOD,
        PERIOD_NOT_ACTIVE,
        ErrorCodes.NO_ACTIVE_ASSOCIATION,
        ErrorCodes.STUDENT_NOT_ACTIVE,
      ]).toContain(reassignResult.error);
    }
  });

  it("H03-C5: association concurrent with terminal status change", async () => {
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

    const [assocResult, statusResult] = await Promise.all([
      associateStudentToSection(
        { studentId: create.data.studentId, sectionId },
        userId
      ),
      changeStudentStatus(
        {
          studentId: create.data.studentId,
          newStatus: "withdrawn",
          reason: "Race test",
        },
        userId
      ),
    ]);

    if (assocResult.success && statusResult.success) {
      const openAssoc = await testPrisma.studentSectionAssociation.count({
        where: { studentId: create.data.studentId, endDate: null },
      });
      expect(openAssoc).toBe(0);
    } else if (!assocResult.success) {
      expect(assocResult.error).toBe(ErrorCodes.STUDENT_NOT_ACTIVE);
    }

    const student = await testPrisma.studentProfile.findUnique({
      where: { id: create.data.studentId },
    });
    expect(student!.status).toBe("withdrawn");
  });

  it("H03-C6: reassignment concurrent with terminal status change", async () => {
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

    const [reassignResult, _statusResult] = await Promise.all([
      reassignStudentSection(
        {
          studentId: create.data.studentId,
          newSectionId: sectionId2,
          reason: "Race",
        },
        userId
      ),
      changeStudentStatus(
        {
          studentId: create.data.studentId,
          newStatus: "graduated",
          reason: "Completó",
        },
        userId
      ),
    ]);

    const student = await testPrisma.studentProfile.findUnique({
      where: { id: create.data.studentId },
    });
    expect(student!.status).toBe("graduated");

    if (!reassignResult.success) {
      expect([
        ErrorCodes.STUDENT_NOT_ACTIVE,
        ErrorCodes.NO_ACTIVE_ASSOCIATION,
      ]).toContain(reassignResult.error);
    }

    const openAssoc = await testPrisma.studentSectionAssociation.count({
      where: { studentId: create.data.studentId, endDate: null },
    });
    expect(openAssoc).toBe(0);
  });
});

describe("H05 — Audit Rollback: Student Operations", () => {
  async function createTestStudent() {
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
    if (!result.success) throw new Error("Failed to create student");
    return result.data;
  }

  async function installAuditFailureTrigger() {
    await testPrisma.$executeRaw`
      CREATE OR REPLACE FUNCTION test_fail_audit_insert()
      RETURNS TRIGGER AS $$
      BEGIN
        RAISE EXCEPTION 'Simulated mid-transaction failure for student rollback test';
      END;
      $$ LANGUAGE plpgsql
    `;
    await testPrisma.$executeRaw`
      CREATE TRIGGER test_student_rollback_trigger
      BEFORE INSERT ON audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION test_fail_audit_insert()
    `;
  }

  async function removeAuditFailureTrigger() {
    await testPrisma.$executeRaw`DROP TRIGGER IF EXISTS test_student_rollback_trigger ON audit_logs`;
    await testPrisma.$executeRaw`DROP FUNCTION IF EXISTS test_fail_audit_insert()`;
  }

  it("H05-R1: status change rollback preserves student, association, and transition", async () => {
    const { studentId } = await createTestStudent();

    await associateStudentToSection({ studentId, sectionId }, userId);

    await removeAuditFailureTrigger();
    await installAuditFailureTrigger();

    try {
      await expect(
        changeStudentStatus(
          { studentId, newStatus: "withdrawn", reason: "Should rollback" },
          userId
        )
      ).rejects.toThrow();
    } finally {
      await removeAuditFailureTrigger();
    }

    const student = await testPrisma.studentProfile.findUnique({
      where: { id: studentId },
    });
    expect(student!.status).toBe("active");

    const openAssoc = await testPrisma.studentSectionAssociation.count({
      where: { studentId, endDate: null },
    });
    expect(openAssoc).toBe(1);

    const transitions = await testPrisma.studentStateTransition.count({
      where: { studentId },
    });
    expect(transitions).toBe(0);

    const auditLogs = await testPrisma.auditLog.count({
      where: { operation: "student.status_change", entityId: studentId },
    });
    expect(auditLogs).toBe(0);
  });

  it("H05-R2: association rollback preserves no orphaned association", async () => {
    const { studentId } = await createTestStudent();

    await removeAuditFailureTrigger();
    await installAuditFailureTrigger();

    try {
      await expect(
        associateStudentToSection({ studentId, sectionId }, userId)
      ).rejects.toThrow();
    } finally {
      await removeAuditFailureTrigger();
    }

    const associations = await testPrisma.studentSectionAssociation.count({
      where: { studentId },
    });
    expect(associations).toBe(0);
  });

  it("H05-R3: reassignment rollback preserves original association intact", async () => {
    const { studentId } = await createTestStudent();

    await removeAuditFailureTrigger();
    await associateStudentToSection({ studentId, sectionId }, userId);

    const originalAssoc = await testPrisma.studentSectionAssociation.findFirst({
      where: { studentId, endDate: null },
    });

    await installAuditFailureTrigger();

    try {
      await expect(
        reassignStudentSection(
          { studentId, newSectionId: sectionId2, reason: "Should rollback" },
          userId
        )
      ).rejects.toThrow();
    } finally {
      await removeAuditFailureTrigger();
    }

    const currentAssoc = await testPrisma.studentSectionAssociation.findFirst({
      where: { studentId, endDate: null },
    });
    expect(currentAssoc).not.toBeNull();
    expect(currentAssoc!.id).toBe(originalAssoc!.id);
    expect(currentAssoc!.sectionId).toBe(sectionId);

    const totalAssociations = await testPrisma.studentSectionAssociation.count({
      where: { studentId },
    });
    expect(totalAssociations).toBe(1);
  });

  it("H05-R4: profile creation rollback leaves no student record", async () => {
    await removeAuditFailureTrigger();
    await installAuditFailureTrigger();

    try {
      await expect(
        createStudentProfile(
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
        )
      ).rejects.toThrow();
    } finally {
      await removeAuditFailureTrigger();
    }

    const count = await testPrisma.studentProfile.count({
      where: { personId },
    });
    expect(count).toBe(0);
  });

  it("H05-R5: profile update rollback preserves original version and data", async () => {
    const { studentId } = await createTestStudent();

    const before = await testPrisma.studentProfile.findUnique({
      where: { id: studentId },
    });

    await removeAuditFailureTrigger();
    await installAuditFailureTrigger();

    try {
      await expect(
        updateStudentProfile(
          { studentId, version: 1, gender: "F", address: "Changed" },
          userId
        )
      ).rejects.toThrow();
    } finally {
      await removeAuditFailureTrigger();
    }

    const after = await testPrisma.studentProfile.findUnique({
      where: { id: studentId },
    });
    expect(after!.version).toBe(before!.version);
    expect(after!.gender).toBe(before!.gender);
    expect(after!.address).toBe(before!.address);
  });
});
