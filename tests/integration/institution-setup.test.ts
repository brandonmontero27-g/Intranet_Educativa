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

vi.mock("@/lib/security/hash", () => ({
  hashPassword: vi.fn().mockResolvedValue("$argon2id$test-hash"),
  verifyPassword: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/lib/security/constant-time", () => ({
  constantTimeEqual: vi.fn((a: string, b: string) => a === b),
}));

import { initializeSuperAdmin } from "@/modules/auth/services/initialize";
import {
  createInstitution,
  updateInstitution,
  getInstitution,
} from "@/modules/institution/services/institution";
import { setEducationLevels } from "@/modules/institution/services/education-levels";
import {
  createGrade,
  deactivateGrade,
} from "@/modules/institution/services/grades";
import {
  createSection,
  deactivateSection,
} from "@/modules/institution/services/sections";

beforeAll(async () => {
  await setupTestDatabase();
  await cleanupTestDatabase();
}, 30000);

afterEach(async () => {
  await cleanupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

async function seedSuperadminRole() {
  return testPrisma.role.create({
    data: {
      name: "superadmin",
      displayName: "Superadministrador",
      isSystem: true,
    },
  });
}

let testUserCounter = 0;
async function createTestUser(institutionId: string | null) {
  testUserCounter++;
  const person = await testPrisma.person.create({
    data: {
      institutionId,
      firstNames: "Test",
      lastNames: "User",
      documentType: "dni",
      documentNumber: `0000000${testUserCounter}`,
      birthDate: new Date("1990-01-01"),
    },
  });
  const user = await testPrisma.userAccount.create({
    data: {
      personId: person.id,
      email: `testuser${testUserCounter}@test.com`,
      status: "active",
    },
  });
  return user.id;
}

const initInput = {
  initSecret: "test-secret",
  email: "admin@ie.edu.pe",
  password: "SecureP@ss123",
  firstName: "Admin",
  lastName: "Principal",
  documentType: "dni" as const,
  documentNumber: "12345678",
  birthDate: new Date("1985-06-15"),
};

describe("Institution Setup Flow (integration)", () => {
  it("full flow: init superadmin → create institution → levels → grades → sections → verify hierarchy", async () => {
    process.env.INIT_SECRET = "test-secret";
    await seedSuperadminRole();

    // Step 1: Initialize superadmin
    const initResult = await initializeSuperAdmin(initInput);
    if (!initResult.success) {
      throw new Error(`Init failed: ${initResult.error}`);
    }
    expect(initResult.success).toBe(true);

    const userId = initResult.data.userId;

    // Step 2: Create institution
    const instResult = await createInstitution(
      {
        name: "IE Mariscal Cáceres",
        address: "Jr. Asamblea 123, Ayacucho",
        phones: ["066-312456"],
        email: "mariscal@ugel.edu.pe",
      },
      userId
    );
    if (!instResult.success) {
      throw new Error(`Create institution failed: ${instResult.error}`);
    }

    const institutionId = instResult.data.institutionId;

    // Step 3: Set education levels
    const levelsResult = await setEducationLevels(
      {
        institutionId,
        levels: [
          { name: "Inicial", isEnabled: true, displayOrder: 0 },
          { name: "Primaria", isEnabled: true, displayOrder: 1 },
          { name: "Secundaria", isEnabled: false, displayOrder: 2 },
        ],
      },
      userId
    );
    expect(levelsResult.success).toBe(true);

    // Fetch levels to get IDs
    const institution = await getInstitution();
    expect(institution).not.toBeNull();
    const levels = institution!.educationLevels;
    expect(levels).toHaveLength(3);

    const inicial = levels.find((l) => l.name === "Inicial")!;
    const primaria = levels.find((l) => l.name === "Primaria")!;
    const secundaria = levels.find((l) => l.name === "Secundaria")!;

    expect(inicial.isEnabled).toBe(true);
    expect(secundaria.isEnabled).toBe(false);

    // Step 4: Create grades for Primaria
    const grade1Result = await createGrade(
      { educationLevelId: primaria.id, name: "1°", displayOrder: 0 },
      userId
    );
    expect(grade1Result.success).toBe(true);

    const grade2Result = await createGrade(
      { educationLevelId: primaria.id, name: "2°", displayOrder: 1 },
      userId
    );
    expect(grade2Result.success).toBe(true);

    // Step 4b: Grade for disabled level should fail
    const disabledGradeResult = await createGrade(
      { educationLevelId: secundaria.id, name: "1°", displayOrder: 0 },
      userId
    );
    expect(disabledGradeResult.success).toBe(false);
    if (!disabledGradeResult.success) {
      expect(disabledGradeResult.error).toBe("LEVEL_DISABLED");
    }

    // Step 5: Create sections
    if (!grade1Result.success) throw new Error("Grade 1 failed");
    const secAResult = await createSection(
      { gradeId: grade1Result.data.gradeId, name: "A" },
      userId
    );
    expect(secAResult.success).toBe(true);

    const secBResult = await createSection(
      { gradeId: grade1Result.data.gradeId, name: "B" },
      userId
    );
    expect(secBResult.success).toBe(true);

    // Step 5b: Duplicate section should fail
    const dupSecResult = await createSection(
      { gradeId: grade1Result.data.gradeId, name: "A" },
      userId
    );
    expect(dupSecResult.success).toBe(false);
    if (!dupSecResult.success) {
      expect(dupSecResult.error).toBe("DUPLICATE_SECTION");
    }

    // Step 6: Verify full hierarchy
    const fullInstitution = await getInstitution();
    expect(fullInstitution).not.toBeNull();
    expect(fullInstitution!.name).toBe("IE Mariscal Cáceres");

    const primariaFull = fullInstitution!.educationLevels.find(
      (l) => l.name === "Primaria"
    )!;
    expect(primariaFull.grades).toHaveLength(2);

    const grade1Full = primariaFull.grades.find((g) => g.name === "1°")!;
    expect(grade1Full.sections).toHaveLength(2);
    expect(grade1Full.sections.map((s) => s.name).sort()).toEqual(["A", "B"]);

    // Step 7: Verify AuditLog entries
    const auditLogs = await testPrisma.auditLog.findMany({
      orderBy: { performedAt: "asc" },
    });

    const operations = auditLogs.map((l) => l.operation);
    expect(operations).toContain("system.initialize");
    expect(operations).toContain("institution.create");
    expect(operations).toContain("institution.set_education_levels");
    expect(operations).toContain("institution.create_grade");
    expect(operations).toContain("institution.create_section");

    delete process.env.INIT_SECRET;
  });

  it("v1 restriction: rejects second institution", async () => {
    const inst = await testPrisma.institution.create({
      data: {
        name: "IE Existing",
        address: "Existing address",
        phones: ["999999999"],
        email: "existing@test.com",
      },
    });
    const userId = await createTestUser(inst.id);

    const result = await createInstitution(
      {
        name: "IE Second",
        address: "Second address",
        phones: ["888888888"],
        email: "second@test.com",
      },
      userId
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("INSTITUTION_ALREADY_EXISTS");
    }
  });

  it("deactivation: section with no history is physically deleted", async () => {
    const inst = await testPrisma.institution.create({
      data: {
        name: "IE Deactivation Test",
        address: "Test",
        phones: ["111111111"],
        email: "deact@test.com",
      },
    });
    const userId = await createTestUser(inst.id);
    const level = await testPrisma.educationLevel.create({
      data: {
        institutionId: inst.id,
        name: "Primaria",
        displayOrder: 0,
        isEnabled: true,
      },
    });
    const grade = await testPrisma.grade.create({
      data: { educationLevelId: level.id, name: "1°", displayOrder: 0 },
    });
    const section = await testPrisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });

    const result = await deactivateSection({ sectionId: section.id }, userId);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.operation).toBe("deleted");
    }

    const deleted = await testPrisma.section.findUnique({
      where: { id: section.id },
    });
    expect(deleted).toBeNull();
  });

  it("deactivation: section with history is set to isActive=false (FR-INS-005)", async () => {
    const inst = await testPrisma.institution.create({
      data: {
        name: "IE History Test",
        address: "Test",
        phones: ["222222222"],
        email: "history@test.com",
      },
    });
    const userId = await createTestUser(inst.id);
    const level = await testPrisma.educationLevel.create({
      data: {
        institutionId: inst.id,
        name: "Secundaria",
        displayOrder: 0,
        isEnabled: true,
      },
    });
    const grade = await testPrisma.grade.create({
      data: { educationLevelId: level.id, name: "1°", displayOrder: 0 },
    });
    const section = await testPrisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });

    const person2 = await testPrisma.person.create({
      data: {
        institutionId: inst.id,
        firstNames: "Test",
        lastNames: "Student",
        documentType: "dni",
        documentNumber: "99887766",
        birthDate: new Date("2010-01-01"),
      },
    });
    const student = await testPrisma.studentProfile.create({
      data: {
        personId: person2.id,
        institutionId: inst.id,
        studentCode: "STU-100",
        emergencyContactName: "Parent",
        emergencyContactRelation: "Padre",
        emergencyContactPhone: "999999999",
      },
    });
    const period = await testPrisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
    });
    await testPrisma.studentSectionAssociation.create({
      data: {
        studentId: student.id,
        sectionId: section.id,
        academicPeriodId: period.id,
        startDate: new Date("2027-03-01"),
      },
    });

    const result = await deactivateSection({ sectionId: section.id }, userId);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.operation).toBe("deactivated");
    }

    const deactivated = await testPrisma.section.findUnique({
      where: { id: section.id },
    });
    expect(deactivated).not.toBeNull();
    expect(deactivated!.isActive).toBe(false);
  });

  it("deactivation: grade with history is deactivated, not deleted", async () => {
    const inst = await testPrisma.institution.create({
      data: {
        name: "IE Grade Deact",
        address: "Test",
        phones: ["333333333"],
        email: "gradedeact@test.com",
      },
    });
    const userId = await createTestUser(inst.id);
    const level = await testPrisma.educationLevel.create({
      data: {
        institutionId: inst.id,
        name: "Primaria",
        displayOrder: 0,
        isEnabled: true,
      },
    });
    const grade = await testPrisma.grade.create({
      data: { educationLevelId: level.id, name: "3°", displayOrder: 2 },
    });
    const section = await testPrisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });

    const teacherPerson = await testPrisma.person.create({
      data: {
        institutionId: inst.id,
        firstNames: "Teacher",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "55443322",
        birthDate: new Date("1980-01-01"),
      },
    });
    const teacher = await testPrisma.teacherProfile.create({
      data: { personId: teacherPerson.id, institutionId: inst.id },
    });
    const period = await testPrisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
    });
    await testPrisma.teacherSectionAssignment.create({
      data: {
        teacherId: teacher.id,
        sectionId: section.id,
        academicPeriodId: period.id,
        startDate: new Date("2027-03-01"),
      },
    });

    const result = await deactivateGrade({ gradeId: grade.id }, userId);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.operation).toBe("deactivated");
    }

    const deactivated = await testPrisma.grade.findUnique({
      where: { id: grade.id },
    });
    expect(deactivated).not.toBeNull();
    expect(deactivated!.isActive).toBe(false);
  });

  it("duplicate grade within level is rejected", async () => {
    const inst = await testPrisma.institution.create({
      data: {
        name: "IE Duplicate Grade",
        address: "Test",
        phones: ["444444444"],
        email: "dupgrade@test.com",
      },
    });
    const userId = await createTestUser(inst.id);
    const level = await testPrisma.educationLevel.create({
      data: {
        institutionId: inst.id,
        name: "Primaria",
        displayOrder: 0,
        isEnabled: true,
      },
    });

    const first = await createGrade(
      { educationLevelId: level.id, name: "1°", displayOrder: 0 },
      userId
    );
    expect(first.success).toBe(true);

    const duplicate = await createGrade(
      { educationLevelId: level.id, name: "1°", displayOrder: 1 },
      userId
    );
    expect(duplicate.success).toBe(false);
    if (!duplicate.success) {
      expect(duplicate.error).toBe("DUPLICATE_GRADE");
    }
  });

  it("system already initialized is rejected on second init", async () => {
    process.env.INIT_SECRET = "test-secret";
    await seedSuperadminRole();

    const first = await initializeSuperAdmin(initInput);
    expect(first.success).toBe(true);

    const second = await initializeSuperAdmin({
      ...initInput,
      email: "second@ie.edu.pe",
      documentNumber: "87654321",
    });
    expect(second.success).toBe(false);
    if (!second.success) {
      expect(second.error).toBe("SYSTEM_ALREADY_INITIALIZED");
    }

    delete process.env.INIT_SECRET;
  });
});

describe("Concurrency (H01 — real DB)", () => {
  it("concurrent initializeSuperAdmin: only one succeeds, advisory lock prevents race", async () => {
    process.env.INIT_SECRET = "test-secret";
    await seedSuperadminRole();

    const results = await Promise.allSettled([
      initializeSuperAdmin({
        ...initInput,
        email: "admin-a@ie.edu.pe",
        documentNumber: "11111111",
      }),
      initializeSuperAdmin({
        ...initInput,
        email: "admin-b@ie.edu.pe",
        documentNumber: "22222222",
      }),
      initializeSuperAdmin({
        ...initInput,
        email: "admin-c@ie.edu.pe",
        documentNumber: "33333333",
      }),
    ]);

    const fulfilled = results
      .filter(
        (
          r
        ): r is PromiseFulfilledResult<
          Awaited<ReturnType<typeof initializeSuperAdmin>>
        > => r.status === "fulfilled"
      )
      .map((r) => r.value);
    const rejected = results.filter((r) => r.status === "rejected");

    const successes = fulfilled.filter((r) => r.success);
    const appFailures = fulfilled.filter((r) => !r.success);

    expect(successes).toHaveLength(1);
    expect(appFailures.length + rejected.length).toBeGreaterThanOrEqual(2);
    appFailures.forEach((f) => {
      if (!f.success) expect(f.error).toBe("SYSTEM_ALREADY_INITIALIZED");
    });

    const accounts = await testPrisma.userAccount.count();
    expect(accounts).toBe(1);

    const auditLogs = await testPrisma.auditLog.findMany({
      where: { operation: "system.initialize" },
    });
    expect(auditLogs).toHaveLength(1);

    delete process.env.INIT_SECRET;
  }, 20000);

  it("concurrent createInstitution: only one succeeds under serializable tx", async () => {
    const userId = await createTestUser(null);

    const results = await Promise.allSettled([
      createInstitution(
        {
          name: "IE Alpha",
          address: "Dir A",
          phones: ["111"],
          email: "a@test.com",
        },
        userId
      ),
      createInstitution(
        {
          name: "IE Beta",
          address: "Dir B",
          phones: ["222"],
          email: "b@test.com",
        },
        userId
      ),
      createInstitution(
        {
          name: "IE Gamma",
          address: "Dir C",
          phones: ["333"],
          email: "c@test.com",
        },
        userId
      ),
    ]);

    const fulfilled = results
      .filter(
        (
          r
        ): r is PromiseFulfilledResult<
          Awaited<ReturnType<typeof createInstitution>>
        > => r.status === "fulfilled"
      )
      .map((r) => r.value);
    const rejected = results.filter((r) => r.status === "rejected");

    const successes = fulfilled.filter((r) => r.success);
    const appFailures = fulfilled.filter((r) => !r.success);

    expect(successes).toHaveLength(1);
    expect(appFailures.length + rejected.length).toBeGreaterThanOrEqual(2);

    const institutions = await testPrisma.institution.count();
    expect(institutions).toBe(1);

    const auditLogs = await testPrisma.auditLog.findMany({
      where: { operation: "institution.create" },
    });
    expect(auditLogs).toHaveLength(1);
  }, 20000);

  it("concurrent updateInstitution with same version: one succeeds, others get VERSION_CONFLICT", async () => {
    const inst = await testPrisma.institution.create({
      data: {
        name: "IE Concurrency Update",
        address: "Addr",
        phones: ["999"],
        email: "conc@test.com",
        version: 1,
      },
    });
    const userId = await createTestUser(inst.id);

    const results = await Promise.allSettled([
      updateInstitution(
        { institutionId: inst.id, name: "Updated-A", version: 1 },
        userId
      ),
      updateInstitution(
        { institutionId: inst.id, name: "Updated-B", version: 1 },
        userId
      ),
      updateInstitution(
        { institutionId: inst.id, name: "Updated-C", version: 1 },
        userId
      ),
    ]);

    const fulfilled = results
      .filter(
        (
          r
        ): r is PromiseFulfilledResult<
          Awaited<ReturnType<typeof updateInstitution>>
        > => r.status === "fulfilled"
      )
      .map((r) => r.value);
    const rejected = results.filter((r) => r.status === "rejected");

    const successes = fulfilled.filter((r) => r.success);
    const appConflicts = fulfilled.filter((r) => !r.success);

    expect(successes).toHaveLength(1);
    expect(appConflicts.length + rejected.length).toBeGreaterThanOrEqual(1);
    appConflicts.forEach((f) => {
      if (!f.success) expect(f.error).toBe("VERSION_CONFLICT");
    });

    const updated = await testPrisma.institution.findUnique({
      where: { id: inst.id },
    });
    expect(updated!.version).toBe(2);
  }, 20000);
});
