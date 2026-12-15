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

vi.mock("@/lib/actions/session", () => ({
  getSession: vi.fn(),
}));

import { getSession } from "@/lib/actions/session";
import {
  searchStudents,
  getStudentProfile,
} from "@/modules/students/services/query";
import { createStudentProfile } from "@/modules/students/services/student";
import { revokeRole } from "@/modules/authorization/services/roles";
import { canPerform } from "@/modules/authorization/services/can-perform";
import {
  createStudentProfileAction,
  changeStudentStatusAction,
  associateStudentAction,
  reassignStudentSectionAction,
  listStudentsBySectionAction,
} from "@/app/(dashboard)/estudiantes/actions";
import { ErrorCodes } from "@/lib/errors";

const mockGetSession = vi.mocked(getSession);

let institutionId: string;
let adminUserId: string;
let adminRoleId: string;
let docenteUserId: string;
let docenteRoleId: string;
let tutorUserId: string;
let tutorRoleId: string;
let padreUserId: string;
let padreRoleId: string;
let estudianteUserId: string;
let estudianteRoleId: string;
let personalAdminUserId: string;
let personalAdminRoleId: string;
let sectionAId: string;
let sectionBId: string;
let periodId: string;

async function createPermission(code: string) {
  return testPrisma.permission.upsert({
    where: { code },
    create: { code, description: code, module: "students" },
    update: {},
  });
}

async function createRoleWithPermissions(
  name: string,
  displayName: string,
  permissionCodes: string[]
) {
  const role = await testPrisma.role.create({
    data: { name, displayName, isSystem: name === "superadmin" },
  });
  for (const code of permissionCodes) {
    const perm = await createPermission(code);
    await testPrisma.rolePermission.create({
      data: { roleId: role.id, permissionId: perm.id },
    });
  }
  return role;
}

async function createUserWithRole(
  email: string,
  firstName: string,
  docNum: string,
  roleId: string,
  actorId: string
) {
  const person = await testPrisma.person.create({
    data: {
      firstNames: firstName,
      lastNames: "AuthTest",
      documentType: "dni",
      documentNumber: docNum,
      birthDate: new Date("1990-01-01"),
      institutionId,
    },
  });
  const user = await testPrisma.userAccount.create({
    data: {
      personId: person.id,
      email,
      passwordHash: "hash",
      status: "active",
    },
  });
  await testPrisma.userRole.create({
    data: {
      userId: user.id,
      roleId,
      assignedBy: actorId || user.id,
      assignedAt: new Date(),
    },
  });
  return { userId: user.id, personId: person.id };
}

async function seedAuthorization() {
  const institution = await testPrisma.institution.create({
    data: {
      name: "IE Auth Test",
      address: "Jr. Auth 1",
      email: "auth-st@test.pe",
    },
  });
  institutionId = institution.id;

  // Create roles with student permissions
  const adminRole = await createRoleWithPermissions(
    "admin_institucional",
    "Admin",
    [
      "students:create",
      "students:edit",
      "students:manage-status",
      "students:assign-section",
      "students:list",
      "students:read-profile",
      "roles:assign",
      "roles:revoke",
    ]
  );
  adminRoleId = adminRole.id;

  const docenteRole = await createRoleWithPermissions("docente", "Docente", [
    "students:list",
    "students:read-profile",
  ]);
  docenteRoleId = docenteRole.id;

  const tutorRole = await createRoleWithPermissions("tutor", "Tutor", [
    "students:list",
    "students:read-profile",
  ]);
  tutorRoleId = tutorRole.id;

  const padreRole = await createRoleWithPermissions("padre", "Padre", [
    "students:read-profile",
  ]);
  padreRoleId = padreRole.id;

  const estudianteRole = await createRoleWithPermissions(
    "estudiante",
    "Estudiante",
    ["institution:view"]
  );
  estudianteRoleId = estudianteRole.id;

  const personalAdminRole = await createRoleWithPermissions(
    "personal_administrativo",
    "Personal Administrativo",
    ["students:list", "students:read-profile"]
  );
  personalAdminRoleId = personalAdminRole.id;

  // Create admin user first (self-assigned)
  const adminPerson = await testPrisma.person.create({
    data: {
      firstNames: "Admin",
      lastNames: "Principal",
      documentType: "dni",
      documentNumber: "90000001",
      birthDate: new Date("1980-01-01"),
      institutionId,
    },
  });
  const adminUser = await testPrisma.userAccount.create({
    data: {
      personId: adminPerson.id,
      email: "admin-auth@test.pe",
      passwordHash: "hash",
      status: "active",
    },
  });
  adminUserId = adminUser.id;
  await testPrisma.userRole.create({
    data: {
      userId: adminUserId,
      roleId: adminRoleId,
      assignedBy: adminUserId,
      assignedAt: new Date(),
    },
  });

  // Create other users
  const docente = await createUserWithRole(
    "docente-auth@test.pe",
    "DocenteUser",
    "90000002",
    docenteRoleId,
    adminUserId
  );
  docenteUserId = docente.userId;

  const tutor = await createUserWithRole(
    "tutor-auth@test.pe",
    "TutorUser",
    "90000003",
    tutorRoleId,
    adminUserId
  );
  tutorUserId = tutor.userId;

  const padre = await createUserWithRole(
    "padre-auth@test.pe",
    "PadreUser",
    "90000004",
    padreRoleId,
    adminUserId
  );
  padreUserId = padre.userId;

  const estudiante = await createUserWithRole(
    "estudiante-auth@test.pe",
    "EstudianteUser",
    "90000005",
    estudianteRoleId,
    adminUserId
  );
  estudianteUserId = estudiante.userId;

  const personalAdmin = await createUserWithRole(
    "personal-auth@test.pe",
    "PersonalAdminUser",
    "90000006",
    personalAdminRoleId,
    adminUserId
  );
  personalAdminUserId = personalAdmin.userId;

  // Create academic structure
  const level = await testPrisma.educationLevel.create({
    data: { name: "Primaria", displayOrder: 1, institutionId },
  });
  const grade = await testPrisma.grade.create({
    data: { name: "1°", displayOrder: 1, educationLevelId: level.id },
  });
  const sectionA = await testPrisma.section.create({
    data: { name: "A", gradeId: grade.id, isActive: true },
  });
  sectionAId = sectionA.id;
  const sectionB = await testPrisma.section.create({
    data: { name: "B", gradeId: grade.id, isActive: true },
  });
  sectionBId = sectionB.id;

  const period = await testPrisma.academicPeriod.create({
    data: {
      name: "2026-AUTH",
      startDate: new Date("2026-03-01"),
      endDate: new Date("2026-12-31"),
      status: "active",
      institutionId,
    },
  });
  periodId = period.id;

  // Create teacher profile + section assignment for docente
  const docentePerson = await testPrisma.person.findFirst({
    where: { userAccount: { id: docenteUserId } },
  });
  await testPrisma.teacherProfile.create({
    data: {
      personId: docentePerson!.id,
      institutionId,
      specialty: "Math",
      status: "active",
    },
  });
  await testPrisma.teacherSectionAssignment.create({
    data: {
      teacherId: (await testPrisma.teacherProfile.findFirst({
        where: { personId: docentePerson!.id },
      }))!.id,
      sectionId: sectionAId,
      academicPeriodId: periodId,
      startDate: new Date(),
      status: "active",
    },
  });

  // Create teacher profile for tutor (tutor role requires teacherActive)
  const tutorPerson = await testPrisma.person.findFirst({
    where: { userAccount: { id: tutorUserId } },
  });
  await testPrisma.teacherProfile.create({
    data: {
      personId: tutorPerson!.id,
      institutionId,
      specialty: "Tutoring",
      status: "active",
    },
  });

  // Create tutoring assignment for tutor → section A only
  await testPrisma.tutoringAssignment.create({
    data: {
      userId: tutorUserId,
      sectionId: sectionAId,
      academicPeriodId: periodId,
      startDate: new Date(),
      status: "active",
    },
  });

  // Create staff profile for personal_administrativo
  const personalPerson = await testPrisma.person.findFirst({
    where: { userAccount: { id: personalAdminUserId } },
  });
  await testPrisma.staffProfile.create({
    data: {
      personId: personalPerson!.id,
      institutionId,
      position: "Secretaria",
      status: "active",
    },
  });

  // Create student profile for estudiante (needed for PROFILE_LINKED_ROLES check)
  const estudiantePerson = await testPrisma.person.findFirst({
    where: { userAccount: { id: estudianteUserId } },
  });
  await testPrisma.studentProfile.create({
    data: {
      personId: estudiantePerson!.id,
      institutionId,
      studentCode: "EST-2026-TSTAAA",
      gender: "M",
      address: "Av. Test 1",
      emergencyContactName: "Test",
      emergencyContactRelation: "Madre",
      emergencyContactPhone: "999",
      status: "active",
    },
  });
}

async function createStudentInSection(
  personFirstName: string,
  docNum: string,
  sectionId: string
) {
  const person = await testPrisma.person.create({
    data: {
      firstNames: personFirstName,
      lastNames: "Student",
      documentType: "dni",
      documentNumber: docNum,
      birthDate: new Date("2010-01-01"),
      institutionId,
    },
  });
  const result = await createStudentProfile(
    {
      personId: person.id,
      institutionId,
      emergencyContact: { name: "Test", relation: "Madre", phone: "999" },
      gender: "M",
      address: "Av. Test 123",
    },
    adminUserId
  );
  if (!result.success) throw new Error("Failed to create student");

  const { associateStudentToSection } =
    await import("@/modules/students/services/association");
  await associateStudentToSection(
    { studentId: result.data.studentId, sectionId },
    adminUserId
  );

  return { studentId: result.data.studentId, personId: person.id };
}

beforeAll(async () => {
  await setupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await cleanupTestDatabase();
  await seedAuthorization();
  mockGetSession.mockReset();
});

describe("O02 — Privacy and contextual authorization", () => {
  it("O02-R1: docente only sees students in assigned section A, not section B", async () => {
    const studentA = await createStudentInSection(
      "AlumnoA",
      "70000001",
      sectionAId
    );
    await createStudentInSection("AlumnoB", "70000002", sectionBId);

    const result = await searchStudents("", undefined, docenteUserId);
    expect(result.success).toBe(true);
    if (result.success) {
      const ids = result.data.results.map((s) => s.id);
      expect(ids).toContain(studentA.studentId);
      expect(ids).toHaveLength(1);
    }
  });

  it("O02-R2: tutor only sees students in assigned section A", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);
    await createStudentInSection("AlumnoB", "70000002", sectionBId);

    const result = await searchStudents("", undefined, tutorUserId);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.results).toHaveLength(1);
    }
  });

  it("O02-R3: padre is FORBIDDEN from searchStudents", async () => {
    const result = await searchStudents("", undefined, padreUserId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("O02-R4: personal_administrativo sees all students (no section filter)", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);
    await createStudentInSection("AlumnoB", "70000002", sectionBId);

    const result = await searchStudents("", undefined, personalAdminUserId);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.results.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("O02-R5: estudiante is denied searchStudents (no search permission)", async () => {
    const result = await searchStudents("", undefined, estudianteUserId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("O02-R6: data minimization — non-admin roles get null for PII fields", async () => {
    const student = await createStudentInSection(
      "AlumnoA",
      "70000001",
      sectionAId
    );

    const adminView = await getStudentProfile(student.studentId, adminUserId);
    expect(adminView.success).toBe(true);
    if (adminView.success) {
      expect(adminView.data.student.gender).toBe("M");
      expect(adminView.data.student.address).toBe("Av. Test 123");
      expect(adminView.data.student.emergencyContactName).toBe("Test");
    }

    const docenteView = await getStudentProfile(
      student.studentId,
      docenteUserId
    );
    expect(docenteView.success).toBe(true);
    if (docenteView.success) {
      expect(docenteView.data.student.gender).toBeNull();
      expect(docenteView.data.student.address).toBeNull();
      expect(docenteView.data.student.emergencyContactName).toBe("");
      expect(docenteView.data.student.emergencyContactPhone).toBe("");
    }
  });

  it("O02-R7: docente cannot create/edit students (no mutation permission)", async () => {
    const createResult = await canPerform(docenteUserId, "students:create");
    expect(createResult.allowed).toBe(false);

    const editResult = await canPerform(docenteUserId, "students:edit");
    expect(editResult.allowed).toBe(false);

    const statusResult = await canPerform(
      docenteUserId,
      "students:manage-status"
    );
    expect(statusResult.allowed).toBe(false);

    const associateResult = await canPerform(
      docenteUserId,
      "students:assign-section"
    );
    expect(associateResult.allowed).toBe(false);
  });

  it("O02-R8: admin has all five mutation permissions", async () => {
    const perms = [
      "students:create",
      "students:edit",
      "students:manage-status",
      "students:assign-section",
      "students:list",
    ];
    for (const perm of perms) {
      const result = await canPerform(adminUserId, perm);
      expect(result.allowed).toBe(true);
    }
  });

  it("O02-R9: searchStudents with documentNumber query does not leak to docente", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);
    await createStudentInSection("AlumnoB", "70000002", sectionBId);

    const result = await searchStudents("70000002", undefined, docenteUserId);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.results).toHaveLength(0);
    }
  });

  it("O02-R10: searchStudents result does not include documentNumber or address", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);

    const result = await searchStudents("", undefined, adminUserId);
    expect(result.success).toBe(true);
    if (result.success && result.data.results.length > 0) {
      const item = result.data.results[0]!;
      expect(Object.keys(item)).toEqual(
        expect.arrayContaining(["id", "studentCode", "personName", "status"])
      );
      expect(item).not.toHaveProperty("documentNumber");
      expect(item).not.toHaveProperty("address");
      expect(item).not.toHaveProperty("gender");
    }
  });
});

describe("O03 — Role revocation through real Server Action", () => {
  it("O03-R1: role revocation denies previously allowed Server Action", async () => {
    // Create a session in the database
    const { hashToken } = await import("@/lib/security/token");
    const fakeToken = "test-session-token-" + Date.now();
    const tokenHash = hashToken(fakeToken);

    await testPrisma.session.create({
      data: {
        userId: adminUserId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
        lastActiveAt: new Date(),
        ipAddress: "127.0.0.1",
      },
    });

    // Mock getSession to return the admin user session
    mockGetSession.mockResolvedValue({
      userId: adminUserId,
      sessionId: "test-session",
    });

    // Create a person to use for student creation
    const person = await testPrisma.person.create({
      data: {
        firstNames: "Revocation",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "70000099",
        birthDate: new Date("2010-01-01"),
        institutionId,
      },
    });

    // Step 2: Call Server Action — should succeed
    const successResult = await createStudentProfileAction({
      personId: person.id,
      institutionId,
      emergencyContact: { name: "Test", relation: "Madre", phone: "999" },
    });
    expect(successResult.success).toBe(true);

    // Step 3: Assign a secondary role so revocation doesn't hit LAST_ROLE guard
    const viewerRole = await testPrisma.role.create({
      data: { name: "viewer_fallback", displayName: "Viewer", isSystem: false },
    });
    const viewerPerm = await createPermission("institution:view");
    await testPrisma.rolePermission.create({
      data: { roleId: viewerRole.id, permissionId: viewerPerm.id },
    });
    await testPrisma.userRole.create({
      data: {
        userId: adminUserId,
        roleId: viewerRole.id,
        assignedBy: adminUserId,
        assignedAt: new Date(),
      },
    });

    // Revoke admin role
    const userRole = await testPrisma.userRole.findFirst({
      where: { userId: adminUserId, roleId: adminRoleId, revokedAt: null },
    });
    expect(userRole).not.toBeNull();

    const revokeResult = await revokeRole(
      { userId: adminUserId, roleId: adminRoleId },
      adminUserId
    );
    expect(revokeResult.success).toBe(true);

    // Step 4: Verify the role is actually revoked
    const revokedRole = await testPrisma.userRole.findUnique({
      where: { id: userRole!.id },
    });
    expect(revokedRole!.revokedAt).not.toBeNull();

    // Step 5: Call same Server Action — should fail with FORBIDDEN
    const person2 = await testPrisma.person.create({
      data: {
        firstNames: "Revocation2",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "70000098",
        birthDate: new Date("2010-02-01"),
        institutionId,
      },
    });

    const deniedResult = await createStudentProfileAction({
      personId: person2.id,
      institutionId,
      emergencyContact: { name: "Test", relation: "Madre", phone: "999" },
    });
    expect(deniedResult.success).toBe(false);
    if (!deniedResult.success) {
      expect(deniedResult.error).toBe(ErrorCodes.FORBIDDEN);
    }

    // Step 6: Verify the session itself is still valid
    const session = await testPrisma.session.findFirst({
      where: { userId: adminUserId, tokenHash },
    });
    expect(session).not.toBeNull();
    expect(session!.expiresAt.getTime()).toBeGreaterThan(Date.now());

    // Step 7: Verify a different legitimate permission still works via viewer role
    const viewerPermResult = await canPerform(adminUserId, "institution:view");
    expect(viewerPermResult.allowed).toBe(true);
  });
});

describe("F03 — Privacy completeness", () => {
  it("F03-1: searchStudents scoped to authorized sections (page regression)", async () => {
    const studentA = await createStudentInSection(
      "AlumnoA",
      "70000001",
      sectionAId
    );
    const studentB = await createStudentInSection(
      "AlumnoB",
      "70000002",
      sectionBId
    );

    const docenteResult = await searchStudents("", undefined, docenteUserId);
    expect(docenteResult.success).toBe(true);
    if (docenteResult.success) {
      const ids = docenteResult.data.results.map((s) => s.id);
      expect(ids).toContain(studentA.studentId);
      expect(ids).not.toContain(studentB.studentId);
    }

    const adminResult = await searchStudents("", undefined, adminUserId);
    expect(adminResult.success).toBe(true);
    if (adminResult.success) {
      const ids = adminResult.data.results.map((s) => s.id);
      expect(ids).toContain(studentA.studentId);
      expect(ids).toContain(studentB.studentId);
    }
  });

  it("F03-2: docente cannot deduce documentNumber via search query match", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);
    await createStudentInSection("AlumnoB", "70000002", sectionBId);

    const byDoc = await searchStudents("70000001", undefined, docenteUserId);
    expect(byDoc.success).toBe(true);
    if (byDoc.success && byDoc.data.results.length > 0) {
      expect(byDoc.data.results[0]).not.toHaveProperty("documentNumber");
    }

    const crossSection = await searchStudents(
      "70000002",
      undefined,
      docenteUserId
    );
    expect(crossSection.success).toBe(true);
    if (crossSection.success) {
      expect(crossSection.data.results).toHaveLength(0);
    }
  });

  it("F03-3: multi-role user gets grantingRole-based field projection", async () => {
    const student = await createStudentInSection(
      "AlumnoA",
      "70000001",
      sectionAId
    );

    const docenteView = await getStudentProfile(
      student.studentId,
      docenteUserId
    );
    expect(docenteView.success).toBe(true);
    if (docenteView.success) {
      expect(docenteView.data.student.gender).toBeNull();
      expect(docenteView.data.student.address).toBeNull();
    }

    const adminView = await getStudentProfile(student.studentId, adminUserId);
    expect(adminView.success).toBe(true);
    if (adminView.success) {
      expect(adminView.data.student.gender).toBe("M");
      expect(adminView.data.student.address).toBe("Av. Test 123");
    }
  });

  it("F03-4: historical associations returned, only current endDate is null", async () => {
    const student = await createStudentInSection(
      "AlumnoA",
      "70000001",
      sectionAId
    );

    const { reassignStudentSection } =
      await import("@/modules/students/services/association");
    await reassignStudentSection(
      {
        studentId: student.studentId,
        newSectionId: sectionBId,
        reason: "Cambio de sección",
      },
      adminUserId
    );

    const result = await getStudentProfile(student.studentId, adminUserId);
    expect(result.success).toBe(true);
    if (result.success) {
      const { history } = result.data.student;
      expect(history.length).toBe(2);

      const closed = history.find((h) => h.endDate !== null);
      expect(closed).toBeDefined();
      expect(closed!.endReason).toBe("Cambio de sección");

      const current = history.find((h) => h.endDate === null);
      expect(current).toBeDefined();
    }
  });

  it("F03-5: inconsistent context — student not in section is rejected", async () => {
    const studentA = await createStudentInSection(
      "AlumnoA",
      "70000001",
      sectionAId
    );

    const result = await getStudentProfile(studentA.studentId, docenteUserId);
    expect(result.success).toBe(true);

    await createStudentInSection("AlumnoB", "70000002", sectionBId);
    const profileB = await testPrisma.studentProfile.findFirst({
      where: { person: { documentNumber: "70000002" } },
    });

    const unauthorized = await getStudentProfile(profileB!.id, docenteUserId);
    expect(unauthorized.success).toBe(false);
    if (!unauthorized.success) {
      expect(unauthorized.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("F03-6: direct access to unauthorized student detail is denied", async () => {
    await createStudentInSection("AlumnoB", "70000002", sectionBId);
    const profileB = await testPrisma.studentProfile.findFirst({
      where: { person: { documentNumber: "70000002" } },
    });

    const tutorResult = await getStudentProfile(profileB!.id, tutorUserId);
    expect(tutorResult.success).toBe(false);
    if (!tutorResult.success) {
      expect(tutorResult.error).toBe(ErrorCodes.FORBIDDEN);
    }

    const padreResult = await getStudentProfile(profileB!.id, padreUserId);
    expect(padreResult.success).toBe(false);
    if (!padreResult.success) {
      expect(padreResult.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("F03-7: search results contain only display-safe fields (no PII leak to client)", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);

    const result = await searchStudents("", undefined, docenteUserId);
    expect(result.success).toBe(true);
    if (result.success && result.data.results.length > 0) {
      const keys = Object.keys(result.data.results[0]!);
      const forbiddenKeys = [
        "documentNumber",
        "address",
        "gender",
        "emergencyContactName",
        "emergencyContactPhone",
        "emergencyContactRelation",
        "birthDate",
      ];
      for (const key of forbiddenKeys) {
        expect(keys).not.toContain(key);
      }
    }
  });

  it("F03-8: documentNumber is never projected in search results for any role", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);

    for (const uid of [adminUserId, docenteUserId, personalAdminUserId]) {
      const result = await searchStudents("", undefined, uid);
      expect(result.success).toBe(true);
      if (result.success && result.data.results.length > 0) {
        expect(result.data.results[0]).not.toHaveProperty("documentNumber");
      }
    }
  });
});

describe("C01 — Server Actions with real canonical permissions", () => {
  async function setupSession(userId: string) {
    const { hashToken } = await import("@/lib/security/token");
    const token = "c01-session-" + Date.now();
    const tokenHash = hashToken(token);
    await testPrisma.session.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
        lastActiveAt: new Date(),
        ipAddress: "127.0.0.1",
      },
    });
    mockGetSession.mockResolvedValue({ userId, sessionId: "c01-session" });
  }

  it("C01-1: changeStudentStatusAction succeeds for admin, FORBIDDEN for docente", async () => {
    const student = await createStudentInSection(
      "AlumnoC01",
      "70001001",
      sectionAId
    );

    await setupSession(adminUserId);
    const success = await changeStudentStatusAction({
      studentId: student.studentId,
      newStatus: "withdrawn",
      reason: "Retiro voluntario",
    });
    expect(success.success).toBe(true);

    await setupSession(docenteUserId);
    const denied = await changeStudentStatusAction({
      studentId: student.studentId,
      newStatus: "transferred",
      reason: "Traslado",
    });
    expect(denied.success).toBe(false);
    if (!denied.success) {
      expect(denied.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("C01-2: associateStudentAction succeeds for admin, FORBIDDEN for docente", async () => {
    const person = await testPrisma.person.create({
      data: {
        firstNames: "AsocC01",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "70001002",
        birthDate: new Date("2010-01-01"),
        institutionId,
      },
    });
    const createResult = await createStudentProfile(
      {
        personId: person.id,
        institutionId,
        emergencyContact: { name: "Test", relation: "Madre", phone: "999" },
      },
      adminUserId
    );
    expect(createResult.success).toBe(true);
    if (!createResult.success) return;

    await setupSession(adminUserId);
    const success = await associateStudentAction({
      studentId: createResult.data.studentId,
      sectionId: sectionAId,
    });
    expect(success.success).toBe(true);

    await setupSession(docenteUserId);
    const denied = await associateStudentAction({
      studentId: createResult.data.studentId,
      sectionId: sectionBId,
    });
    expect(denied.success).toBe(false);
    if (!denied.success) {
      expect(denied.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("C01-3: reassignStudentSectionAction succeeds for admin, FORBIDDEN for tutor", async () => {
    const student = await createStudentInSection(
      "ReassignC01",
      "70001003",
      sectionAId
    );

    await setupSession(adminUserId);
    const success = await reassignStudentSectionAction({
      studentId: student.studentId,
      newSectionId: sectionBId,
      reason: "Cambio de sección",
    });
    expect(success.success).toBe(true);

    await setupSession(tutorUserId);
    const denied = await reassignStudentSectionAction({
      studentId: student.studentId,
      newSectionId: sectionAId,
      reason: "Intento no autorizado",
    });
    expect(denied.success).toBe(false);
    if (!denied.success) {
      expect(denied.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });
});

describe("C02 — INSERT-level code collision (P2002 race)", () => {
  it("C02-1: concurrent creates for different persons — P2002 on studentCode handled", async () => {
    const person2 = await testPrisma.person.create({
      data: {
        firstNames: "RaceA",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "80002001",
        birthDate: new Date("2010-01-01"),
        institutionId,
      },
    });
    const person3 = await testPrisma.person.create({
      data: {
        firstNames: "RaceB",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "80002002",
        birthDate: new Date("2010-02-01"),
        institutionId,
      },
    });

    const results = await Promise.all([
      createStudentProfile(
        {
          personId: person2.id,
          institutionId,
          emergencyContact: { name: "Test", relation: "Madre", phone: "999" },
        },
        adminUserId
      ),
      createStudentProfile(
        {
          personId: person3.id,
          institutionId,
          emergencyContact: { name: "Test", relation: "Padre", phone: "888" },
        },
        adminUserId
      ),
    ]);

    const successes = results.filter((r) => r.success);
    const failures = results.filter((r) => !r.success);

    expect(successes.length).toBeGreaterThanOrEqual(1);

    if (successes.length === 2) {
      const codes = successes.map((r) => r.success && r.data.studentCode);
      expect(codes[0]).not.toBe(codes[1]);
    }

    if (failures.length > 0) {
      for (const f of failures) {
        if (!f.success) {
          expect([
            ErrorCodes.STUDENT_CODE_GENERATION_FAILED,
            ErrorCodes.STUDENT_PROFILE_EXISTS,
          ]).toContain(f.error);
        }
      }
    }

    const totalStudents = await testPrisma.studentProfile.count({
      where: {
        personId: { in: [person2.id, person3.id] },
      },
    });
    expect(totalStudents).toBe(successes.length);

    const auditCount = await testPrisma.auditLog.count({
      where: { operation: "student.create" },
    });
    expect(auditCount).toBe(successes.length);
  });

  it("C02-2: P2002 on studentCode returns STUDENT_CODE_GENERATION_FAILED, not STUDENT_PROFILE_EXISTS", async () => {
    const person2 = await testPrisma.person.create({
      data: {
        firstNames: "P2002",
        lastNames: "Target",
        documentType: "dni",
        documentNumber: "80002003",
        birthDate: new Date("2010-01-01"),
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

    const person3 = await testPrisma.person.create({
      data: {
        firstNames: "P2002New",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "80002004",
        birthDate: new Date("2010-02-01"),
        institutionId,
      },
    });

    vi.spyOn(Math, "random").mockReturnValue(2 / 7);

    try {
      const result = await createStudentProfile(
        {
          personId: person3.id,
          institutionId,
          emergencyContact: { name: "Test", relation: "Madre", phone: "999" },
        },
        adminUserId
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe(ErrorCodes.STUDENT_CODE_GENERATION_FAILED);
      }
    } finally {
      vi.restoreAllMocks();
    }

    const student3 = await testPrisma.studentProfile.findMany({
      where: { personId: person3.id },
    });
    expect(student3).toHaveLength(0);
  });

  it("C02-3: profile duplication P2002 returns STUDENT_PROFILE_EXISTS", async () => {
    const person2 = await testPrisma.person.create({
      data: {
        firstNames: "DupePerson",
        lastNames: "Test",
        documentType: "dni",
        documentNumber: "80002005",
        birthDate: new Date("2010-01-01"),
        institutionId,
      },
    });

    const first = await createStudentProfile(
      {
        personId: person2.id,
        institutionId,
        emergencyContact: { name: "Test", relation: "Madre", phone: "999" },
      },
      adminUserId
    );
    expect(first.success).toBe(true);

    const duplicate = await createStudentProfile(
      {
        personId: person2.id,
        institutionId,
        emergencyContact: { name: "Test", relation: "Padre", phone: "888" },
      },
      adminUserId
    );
    expect(duplicate.success).toBe(false);
    if (!duplicate.success) {
      expect(duplicate.error).toBe(ErrorCodes.STUDENT_PROFILE_EXISTS);
    }
  });
});

describe("C03 — Protected entry points", () => {
  it("C03-1: /estudiantes page path uses searchStudents scoped by role", async () => {
    await createStudentInSection("AlumnoA", "70000001", sectionAId);
    await createStudentInSection("AlumnoB", "70000002", sectionBId);

    const docenteResult = await searchStudents("", undefined, docenteUserId);
    expect(docenteResult.success).toBe(true);
    if (docenteResult.success) {
      expect(docenteResult.data.results).toHaveLength(1);
      expect(docenteResult.data.results[0]!.personName).toContain("AlumnoA");
    }

    const padreResult = await searchStudents("", undefined, padreUserId);
    expect(padreResult.success).toBe(false);
    if (!padreResult.success) {
      expect(padreResult.error).toBe(ErrorCodes.FORBIDDEN);
    }
  });

  it("C03-2: after revokeRole, remaining permission works via protected Server Action", async () => {
    const { hashToken } = await import("@/lib/security/token");
    const token = "c03-session-" + Date.now();
    const tokenHash = hashToken(token);
    await testPrisma.session.create({
      data: {
        userId: adminUserId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
        lastActiveAt: new Date(),
        ipAddress: "127.0.0.1",
      },
    });
    mockGetSession.mockResolvedValue({
      userId: adminUserId,
      sessionId: "c03-session",
    });

    const student = await createStudentInSection(
      "AlumnoC03",
      "70003001",
      sectionAId
    );

    const beforeResult = await listStudentsBySectionAction({
      sectionId: sectionAId,
    });
    expect(beforeResult.success).toBe(true);

    const viewerRole = await testPrisma.role.create({
      data: {
        name: "viewer_c03",
        displayName: "Viewer C03",
        isSystem: false,
      },
    });
    const listPerm = await createPermission("students:list");
    const readPerm = await createPermission("students:read-profile");
    await testPrisma.rolePermission.createMany({
      data: [
        { roleId: viewerRole.id, permissionId: listPerm.id },
        { roleId: viewerRole.id, permissionId: readPerm.id },
      ],
    });
    await testPrisma.userRole.create({
      data: {
        userId: adminUserId,
        roleId: viewerRole.id,
        assignedBy: adminUserId,
        assignedAt: new Date(),
      },
    });

    const revokeResult = await revokeRole(
      { userId: adminUserId, roleId: adminRoleId },
      adminUserId
    );
    expect(revokeResult.success).toBe(true);

    const deniedCreate = await createStudentProfileAction({
      personId: student.personId,
      institutionId,
      emergencyContact: { name: "X", relation: "X", phone: "0" },
    });
    expect(deniedCreate.success).toBe(false);
    if (!deniedCreate.success) {
      expect(deniedCreate.error).toBe(ErrorCodes.FORBIDDEN);
    }

    const afterList = await listStudentsBySectionAction({
      sectionId: sectionAId,
    });
    expect(afterList.success).toBe(true);
    if (afterList.success) {
      expect(afterList.data.students.length).toBeGreaterThanOrEqual(1);
    }
  });
});
