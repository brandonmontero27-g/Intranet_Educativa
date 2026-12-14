import { describe, it, expect } from "vitest";
import {
  createAcademicPeriodSchema,
  activateAcademicPeriodSchema,
  closeAcademicPeriodSchema,
  createSubPeriodSchema,
} from "@/modules/academic-periods/validators";

const UUID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

describe("createAcademicPeriodSchema", () => {
  it("accepts valid input", () => {
    const result = createAcademicPeriodSchema.safeParse({
      institutionId: UUID,
      name: "2027",
      startDate: "2027-03-01",
      endDate: "2027-12-20",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty name", () => {
    const result = createAcademicPeriodSchema.safeParse({
      institutionId: UUID,
      name: "",
      startDate: "2027-03-01",
      endDate: "2027-12-20",
    });
    expect(result.success).toBe(false);
  });

  it("rejects name exceeding 50 characters", () => {
    const result = createAcademicPeriodSchema.safeParse({
      institutionId: UUID,
      name: "a".repeat(51),
      startDate: "2027-03-01",
      endDate: "2027-12-20",
    });
    expect(result.success).toBe(false);
  });

  it("rejects endDate not after startDate", () => {
    const result = createAcademicPeriodSchema.safeParse({
      institutionId: UUID,
      name: "2027",
      startDate: "2027-12-20",
      endDate: "2027-03-01",
    });
    expect(result.success).toBe(false);
  });

  it("rejects equal start and end dates", () => {
    const result = createAcademicPeriodSchema.safeParse({
      institutionId: UUID,
      name: "2027",
      startDate: "2027-03-01",
      endDate: "2027-03-01",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid UUID for institutionId", () => {
    const result = createAcademicPeriodSchema.safeParse({
      institutionId: "not-a-uuid",
      name: "2027",
      startDate: "2027-03-01",
      endDate: "2027-12-20",
    });
    expect(result.success).toBe(false);
  });
});

describe("activateAcademicPeriodSchema", () => {
  it("accepts valid UUID", () => {
    const result = activateAcademicPeriodSchema.safeParse({ periodId: UUID });
    expect(result.success).toBe(true);
  });

  it("rejects invalid UUID", () => {
    const result = activateAcademicPeriodSchema.safeParse({
      periodId: "bad",
    });
    expect(result.success).toBe(false);
  });
});

describe("closeAcademicPeriodSchema", () => {
  it("accepts valid UUID", () => {
    const result = closeAcademicPeriodSchema.safeParse({ periodId: UUID });
    expect(result.success).toBe(true);
  });
});

describe("createSubPeriodSchema", () => {
  it("accepts valid input", () => {
    const result = createSubPeriodSchema.safeParse({
      academicPeriodId: UUID,
      name: "I Bimestre",
      startDate: "2027-03-01",
      endDate: "2027-05-15",
      displayOrder: 1,
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty name", () => {
    const result = createSubPeriodSchema.safeParse({
      academicPeriodId: UUID,
      name: "",
      startDate: "2027-03-01",
      endDate: "2027-05-15",
      displayOrder: 1,
    });
    expect(result.success).toBe(false);
  });

  it("rejects endDate not after startDate", () => {
    const result = createSubPeriodSchema.safeParse({
      academicPeriodId: UUID,
      name: "I Bimestre",
      startDate: "2027-05-15",
      endDate: "2027-03-01",
      displayOrder: 1,
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative displayOrder", () => {
    const result = createSubPeriodSchema.safeParse({
      academicPeriodId: UUID,
      name: "I Bimestre",
      startDate: "2027-03-01",
      endDate: "2027-05-15",
      displayOrder: -1,
    });
    expect(result.success).toBe(false);
  });

  it("accepts displayOrder of 0", () => {
    const result = createSubPeriodSchema.safeParse({
      academicPeriodId: UUID,
      name: "I Bimestre",
      startDate: "2027-03-01",
      endDate: "2027-05-15",
      displayOrder: 0,
    });
    expect(result.success).toBe(true);
  });
});
