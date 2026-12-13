import { describe, it, expect } from "vitest";
import {
  createInstitutionSchema,
  updateInstitutionSchema,
  createGradeSchema,
  createSectionSchema,
  setEducationLevelsSchema,
} from "@/modules/institution/validators";
import { initializeSuperAdminSchema } from "@/modules/auth/validators/initialize";

const UUID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

describe("createInstitutionSchema", () => {
  it("accepts valid input", () => {
    const result = createInstitutionSchema.safeParse({
      name: "IE Mariscal",
      address: "Jr. Test 123",
      phones: ["987654321"],
      email: "ie@test.com",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty name", () => {
    const result = createInstitutionSchema.safeParse({
      name: "",
      address: "Jr. Test 123",
      phones: ["987654321"],
      email: "ie@test.com",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty phones array", () => {
    const result = createInstitutionSchema.safeParse({
      name: "IE Mariscal",
      address: "Jr. Test 123",
      phones: [],
      email: "ie@test.com",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid email", () => {
    const result = createInstitutionSchema.safeParse({
      name: "IE Mariscal",
      address: "Jr. Test 123",
      phones: ["987654321"],
      email: "not-an-email",
    });
    expect(result.success).toBe(false);
  });
});

describe("updateInstitutionSchema", () => {
  it("requires version as positive integer", () => {
    const result = updateInstitutionSchema.safeParse({
      institutionId: UUID,
      version: 0,
    });
    expect(result.success).toBe(false);
  });

  it("accepts partial update with just name", () => {
    const result = updateInstitutionSchema.safeParse({
      institutionId: UUID,
      version: 1,
      name: "New Name",
    });
    expect(result.success).toBe(true);
  });
});

describe("createGradeSchema", () => {
  it("accepts valid grade input", () => {
    const result = createGradeSchema.safeParse({
      educationLevelId: UUID,
      name: "1°",
      displayOrder: 0,
    });
    expect(result.success).toBe(true);
  });

  it("rejects name exceeding 20 chars", () => {
    const result = createGradeSchema.safeParse({
      educationLevelId: UUID,
      name: "A".repeat(21),
      displayOrder: 0,
    });
    expect(result.success).toBe(false);
  });
});

describe("createSectionSchema", () => {
  it("accepts valid section input", () => {
    const result = createSectionSchema.safeParse({
      gradeId: UUID,
      name: "A",
    });
    expect(result.success).toBe(true);
  });

  it("rejects name exceeding 10 chars", () => {
    const result = createSectionSchema.safeParse({
      gradeId: UUID,
      name: "A".repeat(11),
    });
    expect(result.success).toBe(false);
  });
});

describe("setEducationLevelsSchema", () => {
  it("requires at least one level", () => {
    const result = setEducationLevelsSchema.safeParse({
      institutionId: UUID,
      levels: [],
    });
    expect(result.success).toBe(false);
  });
});

describe("initializeSuperAdminSchema", () => {
  const validInput = {
    initSecret: "some-secret",
    email: "admin@test.com",
    password: "SecureP@ss123",
    firstName: "Admin",
    lastName: "User",
    documentType: "dni",
    documentNumber: "12345678",
    birthDate: "1990-01-01",
  };

  it("accepts valid input with date coercion", () => {
    const result = initializeSuperAdminSchema.safeParse(validInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.birthDate).toBeInstanceOf(Date);
    }
  });

  it("rejects invalid document type", () => {
    const result = initializeSuperAdminSchema.safeParse({
      ...validInput,
      documentType: "invalid_type",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid email", () => {
    const result = initializeSuperAdminSchema.safeParse({
      ...validInput,
      email: "not-email",
    });
    expect(result.success).toBe(false);
  });

  it("accepts all valid document types", () => {
    for (const docType of ["dni", "foreign_id", "passport", "birth_cert"]) {
      const result = initializeSuperAdminSchema.safeParse({
        ...validInput,
        documentType: docType,
      });
      expect(result.success).toBe(true);
    }
  });
});
