import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  generateToken,
  hashToken,
  encryptTokenPayload,
  decryptTokenPayload,
} from "@/lib/security/token";
import { randomBytes } from "crypto";

describe("Token generation — generateToken", () => {
  it("produces hex string of expected length (default 32 bytes = 64 chars)", () => {
    const token = generateToken();
    expect(token).toHaveLength(64);
    expect(token).toMatch(/^[a-f0-9]+$/);
  });

  it("produces different tokens on each call", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
  });

  it("respects custom byte length", () => {
    const token = generateToken(16);
    expect(token).toHaveLength(32);
  });
});

describe("SHA-256 — hashToken", () => {
  it("returns 64-char hex hash", () => {
    const hash = hashToken("test-token");
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[a-f0-9]+$/);
  });

  it("is deterministic for same input", () => {
    const a = hashToken("same-token");
    const b = hashToken("same-token");
    expect(a).toBe(b);
  });

  it("produces different hashes for different inputs", () => {
    const a = hashToken("token-one");
    const b = hashToken("token-two");
    expect(a).not.toBe(b);
  });
});

describe("AES-256-GCM — encryptTokenPayload / decryptTokenPayload", () => {
  const TEST_KEY = randomBytes(32).toString("hex");
  let originalKey: string | undefined;

  beforeAll(() => {
    originalKey = process.env.EMAIL_TOKEN_KEY;
    process.env.EMAIL_TOKEN_KEY = TEST_KEY;
  });

  afterAll(() => {
    if (originalKey !== undefined) {
      process.env.EMAIL_TOKEN_KEY = originalKey;
    } else {
      delete process.env.EMAIL_TOKEN_KEY;
    }
  });

  it("round-trips encrypt → decrypt", () => {
    const original = "user@example.com|activation|12345";
    const encrypted = encryptTokenPayload(original);
    const decrypted = decryptTokenPayload(encrypted);
    expect(decrypted).toBe(original);
  });

  it("produces different ciphertext for the same plaintext (random IV)", () => {
    const payload = "same-payload";
    const a = encryptTokenPayload(payload);
    const b = encryptTokenPayload(payload);
    expect(a.equals(b)).toBe(false);
  });

  it("ciphertext structure: IV(12) + authTag(16) + ciphertext", () => {
    const encrypted = encryptTokenPayload("test");
    expect(encrypted.length).toBeGreaterThan(28);
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptTokenPayload("original-data");
    const tampered = Buffer.from(encrypted);
    tampered[tampered.length - 1] = tampered[tampered.length - 1]! ^ 0xff;
    expect(() => decryptTokenPayload(tampered)).toThrow();
  });

  it("rejects tampered auth tag", () => {
    const encrypted = encryptTokenPayload("original-data");
    const tampered = Buffer.from(encrypted);
    tampered[12] = tampered[12]! ^ 0xff;
    expect(() => decryptTokenPayload(tampered)).toThrow();
  });

  it("throws when EMAIL_TOKEN_KEY is not set", () => {
    const saved = process.env.EMAIL_TOKEN_KEY;
    delete process.env.EMAIL_TOKEN_KEY;
    try {
      expect(() => encryptTokenPayload("test")).toThrow(
        "EMAIL_TOKEN_KEY environment variable is not set"
      );
    } finally {
      process.env.EMAIL_TOKEN_KEY = saved;
    }
  });

  it("throws when EMAIL_TOKEN_KEY has wrong length", () => {
    const saved = process.env.EMAIL_TOKEN_KEY;
    process.env.EMAIL_TOKEN_KEY = "abcdef";
    try {
      expect(() => encryptTokenPayload("test")).toThrow(
        "EMAIL_TOKEN_KEY must be a 64-character hex string"
      );
    } finally {
      process.env.EMAIL_TOKEN_KEY = saved;
    }
  });
});
