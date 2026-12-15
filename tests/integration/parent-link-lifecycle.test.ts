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

import { createParentProfile } from "@/modules/parents/services/parent";
import {
  requestLink,
  reviewLink,
  approveLink,
  rejectLink,
  revokeLink,
} from "@/modules/parents/services/link";
import { ErrorCodes } from "@/lib/errors";

let institutionId: string;
let parentPersonId: string;
let studentPersonId: string;
let studentProfileId: string;
let userId: string;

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
      name: "IE Test Parents",
      address: "Jr. Padre 123",
      email: "parents@test.edu.pe",
    },
  });
  institutionId = institution.id;

  const parentPerson = await prisma.person.create({
    data: {
      firstNames: "María",
      lastNames: "López García",
      documentType: "dni",
      documentNumber: "11223344",
      birthDate: new Date("1980-05-15"),
      institutionId,
    },
  });
  parentPersonId = parentPerson.id;

  const studentPerson = await prisma.person.create({
    data: {
      firstNames: "Carlos",
      lastNames: "López Mendoza",
      documentType: "dni",
      documentNumber: "77889900",
      birthDate: new Date("2010-08-20"),
      institutionId,
    },
  });
  studentPersonId = studentPerson.id;

  const student = await prisma.studentProfile.create({
    data: {
      personId: studentPersonId,
      institutionId,
      studentCode: "EST-TEST-001",
      status: "active",
      emergencyContactName: "María López",
      emergencyContactRelation: "Madre",
      emergencyContactPhone: "999888777",
    },
  });
  studentProfileId = student.id;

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
      email: "admin-parents@test.edu.pe",
      passwordHash: "hash",
      status: "active",
    },
  });
  userId = user.id;
});

describe("Parent Profile", () => {
  it("creates a parent profile", async () => {
    const result = await createParentProfile(
      { personId: parentPersonId, institutionId },
      userId
    );
    expect(result.success).toBe(true);
    if (!result.success) return;

    const parent = await prisma.parentProfile.findUnique({
      where: { id: result.data.parentId },
    });
    expect(parent).not.toBeNull();
    expect(parent!.personId).toBe(parentPersonId);
  });

  it("prevents duplicate parent profile for same person+institution", async () => {
    const first = await createParentProfile(
      { personId: parentPersonId, institutionId },
      userId
    );
    expect(first.success).toBe(true);

    const second = await createParentProfile(
      { personId: parentPersonId, institutionId },
      userId
    );
    expect(second.success).toBe(false);
    if (!second.success) {
      expect(second.error).toBe(ErrorCodes.PARENT_PROFILE_EXISTS);
    }
  });
});

describe("Link Lifecycle: request → review → approve → revoke", () => {
  let parentId: string;

  beforeEach(async () => {
    const result = await createParentProfile(
      { personId: parentPersonId, institutionId },
      userId
    );
    if (!result.success) throw new Error("Setup failed");
    parentId = result.data.parentId;
  });

  it("completes full approve lifecycle", async () => {
    const req = await requestLink(
      { parentId, studentId: studentProfileId, relationshipType: "mother" },
      userId
    );
    expect(req.success).toBe(true);
    if (!req.success) return;
    const linkId = req.data.linkId;

    const rev = await reviewLink({ linkId }, userId);
    expect(rev.success).toBe(true);

    const app = await approveLink({ linkId }, userId);
    expect(app.success).toBe(true);

    const link = await prisma.parentStudentLink.findUnique({
      where: { id: linkId },
    });
    expect(link!.status).toBe("authorized");
    expect(link!.resolvedAt).not.toBeNull();
    expect(link!.resolvedBy).toBe(userId);

    const revk = await revokeLink(
      { linkId, reason: "Pérdida de custodia" },
      userId
    );
    expect(revk.success).toBe(true);

    const revoked = await prisma.parentStudentLink.findUnique({
      where: { id: linkId },
    });
    expect(revoked!.status).toBe("revoked");
    expect(revoked!.revokedAt).not.toBeNull();
    expect(revoked!.revocationReason).toBe("Pérdida de custodia");
  });

  it("completes reject lifecycle and allows new request", async () => {
    const req = await requestLink(
      { parentId, studentId: studentProfileId, relationshipType: "father" },
      userId
    );
    expect(req.success).toBe(true);
    if (!req.success) return;

    await reviewLink({ linkId: req.data.linkId }, userId);

    const rej = await rejectLink(
      { linkId: req.data.linkId, reason: "Documentación insuficiente" },
      userId
    );
    expect(rej.success).toBe(true);

    const rejected = await prisma.parentStudentLink.findUnique({
      where: { id: req.data.linkId },
    });
    expect(rejected!.status).toBe("rejected");
    expect(rejected!.rejectionReason).toBe("Documentación insuficiente");

    // After rejection, a new request should be allowed (FR-APO-003)
    const newReq = await requestLink(
      { parentId, studentId: studentProfileId, relationshipType: "father" },
      userId
    );
    expect(newReq.success).toBe(true);
  });

  it("prevents duplicate active link for same parent-student pair", async () => {
    const first = await requestLink(
      { parentId, studentId: studentProfileId, relationshipType: "mother" },
      userId
    );
    expect(first.success).toBe(true);

    const second = await requestLink(
      { parentId, studentId: studentProfileId, relationshipType: "father" },
      userId
    );
    expect(second.success).toBe(false);
    if (!second.success) {
      expect(second.error).toBe(ErrorCodes.ACTIVE_LINK_EXISTS);
    }
  });

  it("validates institution match between parent and student", async () => {
    const otherInst = await prisma.institution.create({
      data: {
        name: "IE Otra",
        address: "Jr. Otra 456",
        email: "otra@test.edu.pe",
      },
    });
    const otherPerson = await prisma.person.create({
      data: {
        firstNames: "Otro",
        lastNames: "Estudiante",
        documentType: "dni",
        documentNumber: "55443322",
        birthDate: new Date("2012-01-01"),
        institutionId: otherInst.id,
      },
    });
    const otherStudent = await prisma.studentProfile.create({
      data: {
        personId: otherPerson.id,
        institutionId: otherInst.id,
        studentCode: "EST-OTHER-001",
        status: "active",
        emergencyContactName: "Contacto",
        emergencyContactRelation: "Padre",
        emergencyContactPhone: "999111222",
      },
    });

    const result = await requestLink(
      {
        parentId,
        studentId: otherStudent.id,
        relationshipType: "father",
      },
      userId
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.INSTITUTION_MISMATCH);
    }
  });
});

describe("Audit Trail", () => {
  it("generates audit logs for link operations", async () => {
    const parent = await createParentProfile(
      { personId: parentPersonId, institutionId },
      userId
    );
    if (!parent.success) return;

    const req = await requestLink(
      {
        parentId: parent.data.parentId,
        studentId: studentProfileId,
        relationshipType: "mother",
      },
      userId
    );
    if (!req.success) return;

    await reviewLink({ linkId: req.data.linkId }, userId);
    await approveLink({ linkId: req.data.linkId }, userId);
    await revokeLink(
      { linkId: req.data.linkId, reason: "Test revocación" },
      userId
    );

    const logs = await prisma.auditLog.findMany({
      where: { operation: { startsWith: "parent" } },
      orderBy: { performedAt: "asc" },
    });
    const ops = logs.map((l) => l.operation);
    expect(ops).toContain("parent.create");
    expect(ops).toContain("parent_link.request");
    expect(ops).toContain("parent_link.review");
    expect(ops).toContain("parent_link.approve");
    expect(ops).toContain("parent_link.revoke");
  });
});
