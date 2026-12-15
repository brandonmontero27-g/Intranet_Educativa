import { describe, it, expect } from "vitest";
import {
  createStudentProfileSchema,
  updateStudentProfileSchema,
  changeStudentStatusSchema,
  associateStudentSchema,
  reassignStudentSectionSchema,
  searchStudentsSchema,
} from "@/modules/students/validators";

const UUID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

describe("createStudentProfileSchema", () => {
  const valid = {
    personId: UUID,
    institutionId: UUID,
    emergencyContact: {
      name: "María López",
      relation: "Madre",
      phone: "987654321",
    },
  };

  it("accepts valid input without optional fields", () => {
    expect(createStudentProfileSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts valid input with optional gender and address", () => {
    const result = createStudentProfileSchema.safeParse({
      ...valid,
      gender: "M",
      address: "Jr. Test 123",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid personId UUID", () => {
    expect(
      createStudentProfileSchema.safeParse({ ...valid, personId: "bad" })
        .success
    ).toBe(false);
  });

  it("rejects missing emergency contact name", () => {
    expect(
      createStudentProfileSchema.safeParse({
        ...valid,
        emergencyContact: { name: "", relation: "Madre", phone: "123" },
      }).success
    ).toBe(false);
  });

  it("rejects gender exceeding 20 chars", () => {
    expect(
      createStudentProfileSchema.safeParse({
        ...valid,
        gender: "A".repeat(21),
      }).success
    ).toBe(false);
  });

  it("rejects emergency phone exceeding 20 chars", () => {
    expect(
      createStudentProfileSchema.safeParse({
        ...valid,
        emergencyContact: { name: "X", relation: "Y", phone: "9".repeat(21) },
      }).success
    ).toBe(false);
  });
});

describe("updateStudentProfileSchema", () => {
  it("accepts minimal valid update with version", () => {
    const result = updateStudentProfileSchema.safeParse({
      studentId: UUID,
      version: 1,
    });
    expect(result.success).toBe(true);
  });

  it("rejects version 0", () => {
    expect(
      updateStudentProfileSchema.safeParse({ studentId: UUID, version: 0 })
        .success
    ).toBe(false);
  });

  it("rejects negative version", () => {
    expect(
      updateStudentProfileSchema.safeParse({ studentId: UUID, version: -1 })
        .success
    ).toBe(false);
  });

  it("accepts full update with all fields", () => {
    const result = updateStudentProfileSchema.safeParse({
      studentId: UUID,
      version: 2,
      gender: "F",
      address: "New address",
      emergencyContact: { name: "Juan", relation: "Padre", phone: "111222" },
    });
    expect(result.success).toBe(true);
  });
});

describe("changeStudentStatusSchema", () => {
  it("accepts withdrawn", () => {
    expect(
      changeStudentStatusSchema.safeParse({
        studentId: UUID,
        newStatus: "withdrawn",
        reason: "Cambio de ciudad",
      }).success
    ).toBe(true);
  });

  it("accepts transferred", () => {
    expect(
      changeStudentStatusSchema.safeParse({
        studentId: UUID,
        newStatus: "transferred",
        reason: "Traslado",
      }).success
    ).toBe(true);
  });

  it("accepts graduated", () => {
    expect(
      changeStudentStatusSchema.safeParse({
        studentId: UUID,
        newStatus: "graduated",
        reason: "Completó estudios",
      }).success
    ).toBe(true);
  });

  it("rejects active as newStatus", () => {
    expect(
      changeStudentStatusSchema.safeParse({
        studentId: UUID,
        newStatus: "active",
        reason: "Some reason",
      }).success
    ).toBe(false);
  });

  it("rejects invalid status value", () => {
    expect(
      changeStudentStatusSchema.safeParse({
        studentId: UUID,
        newStatus: "expelled",
        reason: "Some reason",
      }).success
    ).toBe(false);
  });

  it("rejects empty reason", () => {
    expect(
      changeStudentStatusSchema.safeParse({
        studentId: UUID,
        newStatus: "withdrawn",
        reason: "",
      }).success
    ).toBe(false);
  });

  it("rejects reason exceeding 500 chars", () => {
    expect(
      changeStudentStatusSchema.safeParse({
        studentId: UUID,
        newStatus: "withdrawn",
        reason: "R".repeat(501),
      }).success
    ).toBe(false);
  });
});

describe("associateStudentSchema", () => {
  it("accepts valid UUIDs", () => {
    expect(
      associateStudentSchema.safeParse({
        studentId: UUID,
        sectionId: UUID,
      }).success
    ).toBe(true);
  });

  it("rejects non-UUID sectionId", () => {
    expect(
      associateStudentSchema.safeParse({
        studentId: UUID,
        sectionId: "not-uuid",
      }).success
    ).toBe(false);
  });
});

describe("reassignStudentSectionSchema", () => {
  it("accepts valid input", () => {
    expect(
      reassignStudentSectionSchema.safeParse({
        studentId: UUID,
        newSectionId: UUID,
        reason: "Cambio de sección",
      }).success
    ).toBe(true);
  });

  it("rejects empty reason", () => {
    expect(
      reassignStudentSectionSchema.safeParse({
        studentId: UUID,
        newSectionId: UUID,
        reason: "",
      }).success
    ).toBe(false);
  });
});

describe("searchStudentsSchema", () => {
  it("accepts valid query without status", () => {
    expect(searchStudentsSchema.safeParse({ query: "López" }).success).toBe(
      true
    );
  });

  it("accepts query with valid status filter", () => {
    expect(
      searchStudentsSchema.safeParse({ query: "Juan", status: "active" })
        .success
    ).toBe(true);
  });

  it("accepts empty query for listing all students", () => {
    expect(searchStudentsSchema.safeParse({ query: "" }).success).toBe(true);
  });

  it("rejects query exceeding 100 chars", () => {
    expect(
      searchStudentsSchema.safeParse({ query: "A".repeat(101) }).success
    ).toBe(false);
  });

  it("rejects invalid status filter", () => {
    expect(
      searchStudentsSchema.safeParse({ query: "test", status: "invalid" })
        .success
    ).toBe(false);
  });
});
