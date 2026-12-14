import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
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
  createAcademicPeriod,
  activateAcademicPeriod,
  closeAcademicPeriod,
} from "@/modules/academic-periods/services/period";
import { createSubPeriod } from "@/modules/academic-periods/services/sub-period";

let institutionId: string;
const userId = "00000000-0000-0000-0000-000000000001";

async function seedInstitution() {
  const inst = await testPrisma.institution.create({
    data: {
      name: "IE Test Periodos",
      address: "Jr. Test 123",
      phones: ["999999999"],
      email: "test@periodos.com",
    },
  });
  return inst.id;
}

beforeAll(async () => {
  await setupTestDatabase();
  await cleanupTestDatabase();
  institutionId = await seedInstitution();
}, 30000);

afterAll(async () => {
  await disconnectTestDatabase();
});

describe("Academic Period Lifecycle", () => {
  afterEach(async () => {
    await cleanupTestDatabase();
    institutionId = await seedInstitution();
  });

  it("creates a period in planned status", async () => {
    const result = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );

    expect(result.success).toBe(true);
    if (!result.success) return;

    const period = await testPrisma.academicPeriod.findUnique({
      where: { id: result.data.periodId },
    });
    expect(period).not.toBeNull();
    expect(period!.status).toBe("planned");
    expect(period!.version).toBe(1);
  });

  it("activates a planned period", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    const result = await activateAcademicPeriod(
      { periodId: created.data.periodId },
      userId
    );

    expect(result.success).toBe(true);

    const period = await testPrisma.academicPeriod.findUnique({
      where: { id: created.data.periodId },
    });
    expect(period!.status).toBe("active");
    expect(period!.version).toBe(2);
  });

  it("rejects activating when another period is already active (partial unique index)", async () => {
    const first = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!first.success) throw new Error("Setup failed");
    await activateAcademicPeriod({ periodId: first.data.periodId }, userId);

    const second = await createAcademicPeriod(
      {
        institutionId,
        name: "2028",
        startDate: new Date("2028-03-01"),
        endDate: new Date("2028-12-20"),
      },
      userId
    );
    if (!second.success) throw new Error("Setup failed");

    const result = await activateAcademicPeriod(
      { periodId: second.data.periodId },
      userId
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("ANOTHER_PERIOD_ACTIVE");
  });

  it("creates sub-periods within parent range", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    const sp1 = await createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      userId
    );
    expect(sp1.success).toBe(true);

    const sp2 = await createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "II Bimestre",
        startDate: new Date("2027-05-15"),
        endDate: new Date("2027-07-30"),
        displayOrder: 2,
      },
      userId
    );
    expect(sp2.success).toBe(true);

    const subs = await testPrisma.subPeriod.findMany({
      where: { academicPeriodId: created.data.periodId },
      orderBy: { displayOrder: "asc" },
    });
    expect(subs).toHaveLength(2);
    expect(subs[0]!.name).toBe("I Bimestre");
    expect(subs[1]!.name).toBe("II Bimestre");
  });

  it("rejects overlapping sub-periods", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      userId
    );

    const overlap = await createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "Overlap",
        startDate: new Date("2027-04-01"),
        endDate: new Date("2027-06-15"),
        displayOrder: 2,
      },
      userId
    );

    expect(overlap.success).toBe(false);
    if (!overlap.success) expect(overlap.error).toBe("SUBPERIOD_OVERLAP");
  });

  it("rejects sub-period outside parent date range", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    const result = await createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "Out of range",
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-03-15"),
        displayOrder: 1,
      },
      userId
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("SUBPERIOD_OUT_OF_RANGE");
  });

  it("close period auto-finalizes all associations and assignments", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await activateAcademicPeriod({ periodId: created.data.periodId }, userId);

    const person = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Test",
        lastNames: "Student",
        documentType: "dni",
        documentNumber: "90000001",
        birthDate: new Date("2015-01-01"),
      },
    });

    const studentProfile = await testPrisma.studentProfile.create({
      data: {
        personId: person.id,
        institutionId,
        studentCode: "STU-001",
        emergencyContactName: "Padre Test",
        emergencyContactRelation: "padre",
        emergencyContactPhone: "999999999",
      },
    });

    const level = await testPrisma.educationLevel.create({
      data: {
        institutionId,
        name: "Primaria",
        displayOrder: 1,
      },
    });

    const grade = await testPrisma.grade.create({
      data: {
        educationLevelId: level.id,
        name: "1er grado",
        displayOrder: 1,
      },
    });

    const section = await testPrisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });

    await testPrisma.studentSectionAssociation.create({
      data: {
        studentId: studentProfile.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
      },
    });

    const teacherPerson = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Prof",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "90000002",
        birthDate: new Date("1980-01-01"),
      },
    });

    const teacherProfile = await testPrisma.teacherProfile.create({
      data: {
        personId: teacherPerson.id,
        institutionId,
      },
    });

    await testPrisma.teacherSectionAssignment.create({
      data: {
        teacherId: teacherProfile.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
      },
    });

    const tutorPerson = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Tutor",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "90000003",
        birthDate: new Date("1985-01-01"),
      },
    });

    const tutorAccount = await testPrisma.userAccount.create({
      data: {
        personId: tutorPerson.id,
        email: "tutor@test.com",
        status: "active",
        passwordHash: "hash",
      },
    });

    await testPrisma.tutoringAssignment.create({
      data: {
        userId: tutorAccount.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
      },
    });

    const closeResult = await closeAcademicPeriod(
      { periodId: created.data.periodId },
      userId
    );

    expect(closeResult.success).toBe(true);
    if (!closeResult.success) return;
    expect(closeResult.data.studentAssociations).toBe(1);
    expect(closeResult.data.teacherAssignments).toBe(1);
    expect(closeResult.data.tutoringAssignments).toBe(1);

    const closedPeriod = await testPrisma.academicPeriod.findUnique({
      where: { id: created.data.periodId },
    });
    expect(closedPeriod!.status).toBe("closed");
    expect(closedPeriod!.closedAt).not.toBeNull();

    const studentAssoc = await testPrisma.studentSectionAssociation.findFirst({
      where: { academicPeriodId: created.data.periodId },
    });
    expect(studentAssoc!.endDate).not.toBeNull();
    expect(studentAssoc!.endReason).toBe("Cierre de periodo académico");

    const teacherAssign = await testPrisma.teacherSectionAssignment.findFirst({
      where: { academicPeriodId: created.data.periodId },
    });
    expect(teacherAssign!.status).toBe("finalized");
    expect(teacherAssign!.endReason).toBe("Cierre de periodo académico");

    const tutoringAssign = await testPrisma.tutoringAssignment.findFirst({
      where: { academicPeriodId: created.data.periodId },
    });
    expect(tutoringAssign!.status).toBe("finalized");
    expect(tutoringAssign!.endReason).toBe("Cierre de periodo académico");
  });

  it("audit log is created for activation and close", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await activateAcademicPeriod({ periodId: created.data.periodId }, userId);

    const activateLog = await testPrisma.auditLog.findFirst({
      where: {
        entityId: created.data.periodId,
        operation: "period.activate",
      },
    });
    expect(activateLog).not.toBeNull();
    expect(activateLog!.entityType).toBe("AcademicPeriod");

    await closeAcademicPeriod({ periodId: created.data.periodId }, userId);

    const closeLog = await testPrisma.auditLog.findFirst({
      where: {
        entityId: created.data.periodId,
        operation: "period.close",
      },
    });
    expect(closeLog).not.toBeNull();
  });

  it("rejects closing a planned period", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    const result = await closeAcademicPeriod(
      { periodId: created.data.periodId },
      userId
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("PERIOD_NOT_ACTIVE");
  });

  it("allows activating a new period after the previous one is closed", async () => {
    const first = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!first.success) throw new Error("Setup failed");
    await activateAcademicPeriod({ periodId: first.data.periodId }, userId);
    await closeAcademicPeriod({ periodId: first.data.periodId }, userId);

    const second = await createAcademicPeriod(
      {
        institutionId,
        name: "2028",
        startDate: new Date("2028-03-01"),
        endDate: new Date("2028-12-20"),
      },
      userId
    );
    if (!second.success) throw new Error("Setup failed");

    const result = await activateAcademicPeriod(
      { periodId: second.data.periodId },
      userId
    );
    expect(result.success).toBe(true);

    const period = await testPrisma.academicPeriod.findUnique({
      where: { id: second.data.periodId },
    });
    expect(period!.status).toBe("active");
  });

  it("rejects repeated close of already-closed period", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await activateAcademicPeriod({ periodId: created.data.periodId }, userId);
    const firstClose = await closeAcademicPeriod(
      { periodId: created.data.periodId },
      userId
    );
    expect(firstClose.success).toBe(true);

    const secondClose = await closeAcademicPeriod(
      { periodId: created.data.periodId },
      userId
    );
    expect(secondClose.success).toBe(false);
    if (!secondClose.success)
      expect(secondClose.error).toBe("PERIOD_NOT_ACTIVE");

    const period = await testPrisma.academicPeriod.findUnique({
      where: { id: created.data.periodId },
    });
    expect(period!.status).toBe("closed");
  });

  it("concurrent close attempts — only one succeeds, associations finalized once", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await activateAcademicPeriod({ periodId: created.data.periodId }, userId);

    const person = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Concurrent",
        lastNames: "Student",
        documentType: "dni",
        documentNumber: "90000010",
        birthDate: new Date("2015-01-01"),
      },
    });

    const studentProfile = await testPrisma.studentProfile.create({
      data: {
        personId: person.id,
        institutionId,
        studentCode: "STU-CONC",
        emergencyContactName: "Padre",
        emergencyContactRelation: "padre",
        emergencyContactPhone: "999999999",
      },
    });

    const level = await testPrisma.educationLevel.create({
      data: { institutionId, name: "Primaria", displayOrder: 1 },
    });

    const grade = await testPrisma.grade.create({
      data: { educationLevelId: level.id, name: "1er grado", displayOrder: 1 },
    });

    const section = await testPrisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });

    await testPrisma.studentSectionAssociation.create({
      data: {
        studentId: studentProfile.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
      },
    });

    const results = await Promise.allSettled([
      closeAcademicPeriod({ periodId: created.data.periodId }, userId),
      closeAcademicPeriod({ periodId: created.data.periodId }, userId),
    ]);

    const fulfilled = results.filter(
      (
        r
      ): r is PromiseFulfilledResult<
        Awaited<ReturnType<typeof closeAcademicPeriod>>
      > => r.status === "fulfilled"
    );
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );

    const successes = fulfilled.filter((r) => r.value.success);
    const controlledFailures = fulfilled.filter((r) => !r.value.success);

    expect(successes.length).toBe(1);
    expect(controlledFailures.length + rejected.length).toBe(1);

    if (successes.length === 1 && successes[0]!.value.success) {
      expect(successes[0]!.value.data.studentAssociations).toBe(1);
    }

    const period = await testPrisma.academicPeriod.findUnique({
      where: { id: created.data.periodId },
    });
    expect(period!.status).toBe("closed");

    const closeLogs = await testPrisma.auditLog.findMany({
      where: {
        entityId: created.data.periodId,
        operation: "period.close",
      },
    });
    expect(closeLogs).toHaveLength(1);
  });

  it("transaction rollback preserves all state on close failure", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "ROLLBACK-TEST",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await activateAcademicPeriod({ periodId: created.data.periodId }, userId);

    const person = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Rollback",
        lastNames: "Student",
        documentType: "dni",
        documentNumber: "90000020",
        birthDate: new Date("2015-01-01"),
      },
    });

    const studentProfile = await testPrisma.studentProfile.create({
      data: {
        personId: person.id,
        institutionId,
        studentCode: "STU-RB",
        emergencyContactName: "Padre",
        emergencyContactRelation: "padre",
        emergencyContactPhone: "999999999",
      },
    });

    const level = await testPrisma.educationLevel.create({
      data: { institutionId, name: "Primaria", displayOrder: 1 },
    });

    const grade = await testPrisma.grade.create({
      data: { educationLevelId: level.id, name: "1er grado", displayOrder: 1 },
    });

    const section = await testPrisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });

    await testPrisma.studentSectionAssociation.create({
      data: {
        studentId: studentProfile.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
      },
    });

    const teacherPerson = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Rollback",
        lastNames: "Teacher",
        documentType: "dni",
        documentNumber: "90000021",
        birthDate: new Date("1980-01-01"),
      },
    });

    const teacherProfile = await testPrisma.teacherProfile.create({
      data: { personId: teacherPerson.id, institutionId },
    });

    await testPrisma.teacherSectionAssignment.create({
      data: {
        teacherId: teacherProfile.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
      },
    });

    const tutorPerson = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Rollback",
        lastNames: "Tutor",
        documentType: "dni",
        documentNumber: "90000022",
        birthDate: new Date("1985-01-01"),
      },
    });

    const tutorAccount = await testPrisma.userAccount.create({
      data: {
        personId: tutorPerson.id,
        email: "rollback-tutor@test.com",
        status: "active",
        passwordHash: "hash",
      },
    });

    await testPrisma.tutoringAssignment.create({
      data: {
        userId: tutorAccount.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
      },
    });

    const alreadyFinalizedPerson = await testPrisma.person.create({
      data: {
        institutionId,
        firstNames: "Already",
        lastNames: "Finalized",
        documentType: "dni",
        documentNumber: "90000023",
        birthDate: new Date("2015-06-01"),
      },
    });

    const alreadyFinalizedProfile = await testPrisma.studentProfile.create({
      data: {
        personId: alreadyFinalizedPerson.id,
        institutionId,
        studentCode: "STU-AF",
        emergencyContactName: "Padre",
        emergencyContactRelation: "padre",
        emergencyContactPhone: "999999999",
      },
    });

    await testPrisma.studentSectionAssociation.create({
      data: {
        studentId: alreadyFinalizedProfile.id,
        sectionId: section.id,
        academicPeriodId: created.data.periodId,
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-06-01"),
        endReason: "Traslado",
      },
    });

    // Install trigger to block close on this specific period
    await testPrisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION block_close_rollback_test()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.status = 'closed' AND OLD.name = 'ROLLBACK-TEST' THEN
          RAISE EXCEPTION 'Injected failure for rollback test';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await testPrisma.$executeRawUnsafe(`
      CREATE TRIGGER block_close_rollback_trigger
        BEFORE UPDATE ON academic_periods
        FOR EACH ROW EXECUTE FUNCTION block_close_rollback_test();
    `);

    try {
      await expect(
        closeAcademicPeriod({ periodId: created.data.periodId }, userId)
      ).rejects.toThrow();

      const period = await testPrisma.academicPeriod.findUnique({
        where: { id: created.data.periodId },
      });
      expect(period!.status).toBe("active");
      expect(period!.version).toBe(2);
      expect(period!.closedAt).toBeNull();

      const studentAssoc = await testPrisma.studentSectionAssociation.findFirst(
        {
          where: {
            academicPeriodId: created.data.periodId,
            studentId: studentProfile.id,
          },
        }
      );
      expect(studentAssoc!.endDate).toBeNull();
      expect(studentAssoc!.endReason).toBeNull();

      const teacherAssign = await testPrisma.teacherSectionAssignment.findFirst(
        {
          where: {
            academicPeriodId: created.data.periodId,
            teacherId: teacherProfile.id,
          },
        }
      );
      expect(teacherAssign!.status).toBe("active");
      expect(teacherAssign!.endDate).toBeNull();

      const tutoringAssign = await testPrisma.tutoringAssignment.findFirst({
        where: {
          academicPeriodId: created.data.periodId,
          userId: tutorAccount.id,
        },
      });
      expect(tutoringAssign!.status).toBe("active");
      expect(tutoringAssign!.endDate).toBeNull();

      const closeLog = await testPrisma.auditLog.findFirst({
        where: {
          entityId: created.data.periodId,
          operation: "period.close",
        },
      });
      expect(closeLog).toBeNull();

      const alreadyFinalized =
        await testPrisma.studentSectionAssociation.findFirst({
          where: {
            academicPeriodId: created.data.periodId,
            studentId: alreadyFinalizedProfile.id,
          },
        });
      expect(alreadyFinalized!.endDate).not.toBeNull();
      expect(alreadyFinalized!.endReason).toBe("Traslado");
    } finally {
      await testPrisma.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS block_close_rollback_trigger ON academic_periods`
      );
      await testPrisma.$executeRawUnsafe(
        `DROP FUNCTION IF EXISTS block_close_rollback_test()`
      );
    }
  });

  it("rejects creating sub-period on closed period (server-side)", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await activateAcademicPeriod({ periodId: created.data.periodId }, userId);
    await closeAcademicPeriod({ periodId: created.data.periodId }, userId);

    const result = await createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      userId
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBe("PERIOD_NOT_ACTIVE");
  });

  it("concurrent overlapping sub-period creation — only one succeeds", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await Promise.allSettled([
      createSubPeriod(
        {
          academicPeriodId: created.data.periodId,
          name: "I Bimestre A",
          startDate: new Date("2027-03-01"),
          endDate: new Date("2027-05-15"),
          displayOrder: 1,
        },
        userId
      ),
      createSubPeriod(
        {
          academicPeriodId: created.data.periodId,
          name: "I Bimestre B",
          startDate: new Date("2027-04-01"),
          endDate: new Date("2027-06-15"),
          displayOrder: 2,
        },
        userId
      ),
    ]);

    const subs = await testPrisma.subPeriod.findMany({
      where: { academicPeriodId: created.data.periodId },
    });
    expect(subs).toHaveLength(1);
  });

  it("concurrent non-overlapping sub-period creation — both succeed", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    const sp1 = createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      userId
    );
    await new Promise((r) => setTimeout(r, 50));
    const sp2 = createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "II Bimestre",
        startDate: new Date("2027-05-15"),
        endDate: new Date("2027-07-30"),
        displayOrder: 2,
      },
      userId
    );

    const results = await Promise.allSettled([sp1, sp2]);
    const successes = results.filter(
      (r) =>
        r.status === "fulfilled" && (r.value as { success: boolean }).success
    );
    expect(successes.length).toBe(2);

    const subs = await testPrisma.subPeriod.findMany({
      where: { academicPeriodId: created.data.periodId },
    });
    expect(subs).toHaveLength(2);
  });

  it("concurrent sub-period creation vs close — no corruption", async () => {
    const created = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    if (!created.success) throw new Error("Setup failed");

    await activateAcademicPeriod({ periodId: created.data.periodId }, userId);

    const subPromise = createSubPeriod(
      {
        academicPeriodId: created.data.periodId,
        name: "I Bimestre",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-05-15"),
        displayOrder: 1,
      },
      userId
    );
    await new Promise((r) => setTimeout(r, 50));
    const closePromise = closeAcademicPeriod(
      { periodId: created.data.periodId },
      userId
    );

    await Promise.allSettled([subPromise, closePromise]);

    const period = await testPrisma.academicPeriod.findUnique({
      where: { id: created.data.periodId },
    });

    expect(["active", "closed"]).toContain(period!.status);
    if (period!.status === "closed") {
      expect(period!.closedAt).not.toBeNull();
    }

    if (period!.status === "active") {
      const retryClose = await closeAcademicPeriod(
        { periodId: created.data.periodId },
        userId
      );
      expect(retryClose.success).toBe(true);
      const afterRetry = await testPrisma.academicPeriod.findUnique({
        where: { id: created.data.periodId },
      });
      expect(afterRetry!.status).toBe("closed");
    }
  });

  it("concurrent activation attempts — only one succeeds", async () => {
    const p1 = await createAcademicPeriod(
      {
        institutionId,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
      userId
    );
    const p2 = await createAcademicPeriod(
      {
        institutionId,
        name: "2028",
        startDate: new Date("2028-03-01"),
        endDate: new Date("2028-12-20"),
      },
      userId
    );
    if (!p1.success || !p2.success) throw new Error("Setup failed");

    const results = await Promise.allSettled([
      activateAcademicPeriod({ periodId: p1.data.periodId }, userId),
      activateAcademicPeriod({ periodId: p2.data.periodId }, userId),
    ]);

    const fulfilled = results.filter(
      (
        r
      ): r is PromiseFulfilledResult<
        Awaited<ReturnType<typeof activateAcademicPeriod>>
      > => r.status === "fulfilled"
    );
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );

    const successes = fulfilled.filter((r) => r.value.success);
    const controlledFailures = fulfilled.filter((r) => !r.value.success);

    expect(successes.length).toBe(1);
    expect(controlledFailures.length + rejected.length).toBe(1);

    const activePeriods = await testPrisma.academicPeriod.findMany({
      where: { institutionId, status: "active" },
    });
    expect(activePeriods).toHaveLength(1);
  });
});
