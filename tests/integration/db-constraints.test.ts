import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import {
  getTestPrisma,
  setupTestDatabase,
  cleanupTestDatabase,
  disconnectTestDatabase,
} from "../helpers/db";

const prisma = getTestPrisma();

beforeAll(async () => {
  await setupTestDatabase();
}, 30000);

afterEach(async () => {
  await cleanupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

async function createInstitution(name = "IE Test") {
  return prisma.institution.create({
    data: {
      name,
      address: "Av. Test 123",
      phones: ["999999999"],
      email: `${name.replace(/\s/g, "").toLowerCase()}@test.edu.pe`,
    },
  });
}

async function createPerson(
  institutionId: string | null,
  documentNumber = "12345678"
) {
  return prisma.person.create({
    data: {
      institutionId,
      firstNames: "Test",
      lastNames: "User",
      documentType: "dni",
      documentNumber,
      birthDate: new Date("2000-01-01"),
    },
  });
}

async function createUserAccount(personId: string, email = "test@test.com") {
  return prisma.userAccount.create({
    data: {
      personId,
      email,
      status: "active",
    },
  });
}

async function createRole(name = "test_role") {
  return prisma.role.create({
    data: {
      name,
      displayName: `Test ${name}`,
      isSystem: false,
    },
  });
}

describe("Partial Unique Indexes", () => {
  it("Person: rejects duplicate document within same institution", async () => {
    const inst = await createInstitution();
    await createPerson(inst.id, "11111111");

    await expect(createPerson(inst.id, "11111111")).rejects.toThrow();
  });

  it("Person: allows same document in different institutions", async () => {
    const inst1 = await createInstitution("IE 1");
    const inst2 = await createInstitution("IE 2");

    await createPerson(inst1.id, "22222222");
    const person2 = await createPerson(inst2.id, "22222222");
    expect(person2).toBeDefined();
  });

  it("Person: allows NULL institution_id (superadmin) without conflict", async () => {
    const inst = await createInstitution();
    await createPerson(inst.id, "33333333");
    const superadmin = await createPerson(null, "33333333");
    expect(superadmin).toBeDefined();
  });

  it("UserRole: rejects duplicate active role for same user", async () => {
    const inst = await createInstitution();
    const person = await createPerson(inst.id, "44444444");
    const user = await createUserAccount(person.id, "ur1@test.com");
    const role = await createRole("ur_role");
    const assigner = user;

    await prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        assignedBy: assigner.id,
        assignedAt: new Date(),
      },
    });

    await expect(
      prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: role.id,
          assignedBy: assigner.id,
          assignedAt: new Date(),
        },
      })
    ).rejects.toThrow();
  });

  it("UserRole: allows re-assignment after revocation", async () => {
    const inst = await createInstitution();
    const person = await createPerson(inst.id, "55555555");
    const user = await createUserAccount(person.id, "ur2@test.com");
    const role = await createRole("ur2_role");

    const firstAssignment = await prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        assignedBy: user.id,
        assignedAt: new Date(),
      },
    });

    await prisma.userRole.update({
      where: { id: firstAssignment.id },
      data: { revokedAt: new Date(), revokedBy: user.id },
    });

    const secondAssignment = await prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        assignedBy: user.id,
        assignedAt: new Date(),
      },
    });
    expect(secondAssignment).toBeDefined();
  });

  it("StudentSectionAssociation: rejects two active associations for same student+period", async () => {
    const inst = await createInstitution();
    const person = await createPerson(inst.id, "66666666");
    const student = await prisma.studentProfile.create({
      data: {
        personId: person.id,
        institutionId: inst.id,
        studentCode: "STU-001",
        emergencyContactName: "Contact",
        emergencyContactRelation: "Padre",
        emergencyContactPhone: "999999999",
      },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId: inst.id, name: "Primaria", displayOrder: 1 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "1°", displayOrder: 1 },
    });
    const sectionA = await prisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });
    const sectionB = await prisma.section.create({
      data: { gradeId: grade.id, name: "B" },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
    });

    await prisma.studentSectionAssociation.create({
      data: {
        studentId: student.id,
        sectionId: sectionA.id,
        academicPeriodId: period.id,
        startDate: new Date("2027-03-01"),
      },
    });

    await expect(
      prisma.studentSectionAssociation.create({
        data: {
          studentId: student.id,
          sectionId: sectionB.id,
          academicPeriodId: period.id,
          startDate: new Date("2027-03-15"),
        },
      })
    ).rejects.toThrow();
  });

  it("TeacherSectionAssignment: rejects duplicate active assignment", async () => {
    const inst = await createInstitution();
    const person = await createPerson(inst.id, "77777777");
    const teacher = await prisma.teacherProfile.create({
      data: { personId: person.id, institutionId: inst.id },
    });

    const level = await prisma.educationLevel.create({
      data: { institutionId: inst.id, name: "Secundaria", displayOrder: 2 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "1°", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
    });

    await prisma.teacherSectionAssignment.create({
      data: {
        teacherId: teacher.id,
        sectionId: section.id,
        academicPeriodId: period.id,
        startDate: new Date("2027-03-01"),
      },
    });

    await expect(
      prisma.teacherSectionAssignment.create({
        data: {
          teacherId: teacher.id,
          sectionId: section.id,
          academicPeriodId: period.id,
          startDate: new Date("2027-03-15"),
        },
      })
    ).rejects.toThrow();
  });

  it("TutoringAssignment: rejects two active tutors for same section+period", async () => {
    const inst = await createInstitution();
    const person1 = await createPerson(inst.id, "88888881");
    const person2 = await createPerson(inst.id, "88888882");
    const user1 = await createUserAccount(person1.id, "tutor1@test.com");
    const user2 = await createUserAccount(person2.id, "tutor2@test.com");

    const level = await prisma.educationLevel.create({
      data: { institutionId: inst.id, name: "Inicial", displayOrder: 0 },
    });
    const grade = await prisma.grade.create({
      data: { educationLevelId: level.id, name: "5 años", displayOrder: 1 },
    });
    const section = await prisma.section.create({
      data: { gradeId: grade.id, name: "A" },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
    });

    await prisma.tutoringAssignment.create({
      data: {
        userId: user1.id,
        sectionId: section.id,
        academicPeriodId: period.id,
        startDate: new Date("2027-03-01"),
      },
    });

    await expect(
      prisma.tutoringAssignment.create({
        data: {
          userId: user2.id,
          sectionId: section.id,
          academicPeriodId: period.id,
          startDate: new Date("2027-03-01"),
        },
      })
    ).rejects.toThrow();
  });

  it("AcademicPeriod: rejects two active periods for same institution", async () => {
    const inst = await createInstitution();

    await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
        status: "active",
      },
    });

    await expect(
      prisma.academicPeriod.create({
        data: {
          institutionId: inst.id,
          name: "2028",
          startDate: new Date("2028-03-01"),
          endDate: new Date("2028-12-20"),
          status: "active",
        },
      })
    ).rejects.toThrow();
  });

  it("AcademicPeriod: allows multiple planned periods", async () => {
    const inst = await createInstitution();

    const p1 = await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
        status: "planned",
      },
    });
    const p2 = await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2028",
        startDate: new Date("2028-03-01"),
        endDate: new Date("2028-12-20"),
        status: "planned",
      },
    });

    expect(p1).toBeDefined();
    expect(p2).toBeDefined();
  });

  it("ParentStudentLink: rejects duplicate non-terminal links", async () => {
    const inst = await createInstitution();
    const parentPerson = await createPerson(inst.id, "99999991");
    const studentPerson = await createPerson(inst.id, "99999992");

    const parent = await prisma.parentProfile.create({
      data: { personId: parentPerson.id, institutionId: inst.id },
    });
    const student = await prisma.studentProfile.create({
      data: {
        personId: studentPerson.id,
        institutionId: inst.id,
        studentCode: "STU-002",
        emergencyContactName: "Contact",
        emergencyContactRelation: "Madre",
        emergencyContactPhone: "999999999",
      },
    });

    await prisma.parentStudentLink.create({
      data: {
        parentId: parent.id,
        studentId: student.id,
        relationshipType: "father",
        requestedAt: new Date(),
      },
    });

    await expect(
      prisma.parentStudentLink.create({
        data: {
          parentId: parent.id,
          studentId: student.id,
          relationshipType: "father",
          requestedAt: new Date(),
        },
      })
    ).rejects.toThrow();
  });

  it("ParentStudentLink: allows new link after rejection", async () => {
    const inst = await createInstitution();
    const parentPerson = await createPerson(inst.id, "10101010");
    const studentPerson = await createPerson(inst.id, "10101011");

    const parent = await prisma.parentProfile.create({
      data: { personId: parentPerson.id, institutionId: inst.id },
    });
    const student = await prisma.studentProfile.create({
      data: {
        personId: studentPerson.id,
        institutionId: inst.id,
        studentCode: "STU-003",
        emergencyContactName: "Contact",
        emergencyContactRelation: "Padre",
        emergencyContactPhone: "999999999",
      },
    });

    await prisma.parentStudentLink.create({
      data: {
        parentId: parent.id,
        studentId: student.id,
        relationshipType: "father",
        status: "rejected",
        requestedAt: new Date(),
        rejectionReason: "Documentos incompletos",
      },
    });

    const newLink = await prisma.parentStudentLink.create({
      data: {
        parentId: parent.id,
        studentId: student.id,
        relationshipType: "father",
        requestedAt: new Date(),
      },
    });
    expect(newLink).toBeDefined();
  });
});

describe("CHECK Constraints", () => {
  it("AcademicPeriod: rejects end_date <= start_date", async () => {
    const inst = await createInstitution();

    await expect(
      prisma.academicPeriod.create({
        data: {
          institutionId: inst.id,
          name: "Invalid",
          startDate: new Date("2027-12-20"),
          endDate: new Date("2027-03-01"),
        },
      })
    ).rejects.toThrow();
  });

  it("AcademicPeriod: rejects equal dates", async () => {
    const inst = await createInstitution();

    await expect(
      prisma.academicPeriod.create({
        data: {
          institutionId: inst.id,
          name: "Equal",
          startDate: new Date("2027-03-01"),
          endDate: new Date("2027-03-01"),
        },
      })
    ).rejects.toThrow();
  });

  it("SubPeriod: rejects end_date <= start_date", async () => {
    const inst = await createInstitution();
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        name: "2027",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-12-20"),
      },
    });

    await expect(
      prisma.subPeriod.create({
        data: {
          academicPeriodId: period.id,
          name: "Invalid Bimestre",
          startDate: new Date("2027-06-01"),
          endDate: new Date("2027-04-01"),
          displayOrder: 1,
        },
      })
    ).rejects.toThrow();
  });
});

describe("AuditLog Immutability", () => {
  it("rejects UPDATE on audit_logs", async () => {
    const log = await prisma.auditLog.create({
      data: {
        operation: "test.operation",
        entityType: "Test",
      },
    });

    await expect(
      prisma.$executeRaw`UPDATE audit_logs SET operation = 'modified' WHERE id = ${log.id}::uuid`
    ).rejects.toThrow(/inmutables/);
  });

  it("rejects DELETE on audit_logs", async () => {
    const log = await prisma.auditLog.create({
      data: {
        operation: "test.delete",
        entityType: "Test",
      },
    });

    await expect(
      prisma.$executeRaw`DELETE FROM audit_logs WHERE id = ${log.id}::uuid`
    ).rejects.toThrow(/inmutables/);
  });

  it("allows INSERT on audit_logs", async () => {
    const log = await prisma.auditLog.create({
      data: {
        operation: "test.insert",
        entityType: "Test",
        entityId: "00000000-0000-0000-0000-000000000001",
      },
    });
    expect(log.id).toBeDefined();
    expect(log.operation).toBe("test.insert");
  });
});

describe("Referential Integrity", () => {
  it("rejects deleting institution with education levels (RESTRICT)", async () => {
    const inst = await createInstitution();
    await prisma.educationLevel.create({
      data: { institutionId: inst.id, name: "Primaria", displayOrder: 1 },
    });

    await expect(
      prisma.institution.delete({ where: { id: inst.id } })
    ).rejects.toThrow();
  });

  it("rejects deleting person with user account (RESTRICT)", async () => {
    const inst = await createInstitution();
    const person = await createPerson(inst.id, "20202020");
    await createUserAccount(person.id, "ref1@test.com");

    await expect(
      prisma.person.delete({ where: { id: person.id } })
    ).rejects.toThrow();
  });

  it("rejects deleting role with assigned user roles (RESTRICT)", async () => {
    const inst = await createInstitution();
    const person = await createPerson(inst.id, "30303030");
    const user = await createUserAccount(person.id, "ref2@test.com");
    const role = await createRole("ref_role");

    await prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        assignedBy: user.id,
        assignedAt: new Date(),
      },
    });

    await expect(
      prisma.role.delete({ where: { id: role.id } })
    ).rejects.toThrow();
  });
});
