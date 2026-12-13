import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/security/hash";

describe("Argon2id — hashPassword / verifyPassword", () => {
  it("produces a hash that starts with $argon2id$", async () => {
    const hashed = await hashPassword("SecureP@ss123");
    expect(hashed).toMatch(/^\$argon2id\$/);
  });

  it("produces different hashes for the same password (unique salt)", async () => {
    const a = await hashPassword("SamePassword");
    const b = await hashPassword("SamePassword");
    expect(a).not.toBe(b);
  });

  it("verifies correct password", async () => {
    const hashed = await hashPassword("MyPassword!");
    const result = await verifyPassword(hashed, "MyPassword!");
    expect(result).toBe(true);
  });

  it("rejects incorrect password", async () => {
    const hashed = await hashPassword("MyPassword!");
    const result = await verifyPassword(hashed, "WrongPassword");
    expect(result).toBe(false);
  });

  it("rejects empty password against a hash", async () => {
    const hashed = await hashPassword("MyPassword!");
    const result = await verifyPassword(hashed, "");
    expect(result).toBe(false);
  });

  it("hashes empty string without throwing", async () => {
    const hashed = await hashPassword("");
    expect(hashed).toMatch(/^\$argon2id\$/);
  });
});
