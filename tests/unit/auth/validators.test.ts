import { describe, it, expect } from "vitest";
import {
  loginSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
} from "@/modules/auth/validators/auth";

describe("loginSchema", () => {
  it("accepts valid email and password", () => {
    const result = loginSchema.safeParse({
      email: "user@example.com",
      password: "SecureP@ss1",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid email", () => {
    const result = loginSchema.safeParse({
      email: "not-an-email",
      password: "SecureP@ss1",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty password", () => {
    const result = loginSchema.safeParse({
      email: "user@example.com",
      password: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects email longer than 254 characters", () => {
    const longEmail = `${"a".repeat(243)}@example.com`;
    const result = loginSchema.safeParse({
      email: longEmail,
      password: "SecureP@ss1",
    });
    expect(result.success).toBe(false);
  });
});

describe("requestPasswordResetSchema", () => {
  it("accepts valid email", () => {
    const result = requestPasswordResetSchema.safeParse({
      email: "user@example.com",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid email", () => {
    const result = requestPasswordResetSchema.safeParse({
      email: "bad-email",
    });
    expect(result.success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("accepts valid token and strong password", () => {
    const result = resetPasswordSchema.safeParse({
      token: "some-token-value",
      newPassword: "SecureP@ss1",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty token", () => {
    const result = resetPasswordSchema.safeParse({
      token: "",
      newPassword: "SecureP@ss1",
    });
    expect(result.success).toBe(false);
  });

  it("rejects weak password (no uppercase)", () => {
    const result = resetPasswordSchema.safeParse({
      token: "some-token",
      newPassword: "weakpass1!",
    });
    expect(result.success).toBe(false);
  });

  it("rejects weak password (no number)", () => {
    const result = resetPasswordSchema.safeParse({
      token: "some-token",
      newPassword: "WeakPass!",
    });
    expect(result.success).toBe(false);
  });

  it("rejects password shorter than 8 characters", () => {
    const result = resetPasswordSchema.safeParse({
      token: "some-token",
      newPassword: "Aa1!",
    });
    expect(result.success).toBe(false);
  });
});
