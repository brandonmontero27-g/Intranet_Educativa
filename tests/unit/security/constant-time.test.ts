import { describe, it, expect } from "vitest";
import { constantTimeEqual } from "@/lib/security/constant-time";

describe("constantTimeEqual", () => {
  it("returns true for identical strings", () => {
    expect(constantTimeEqual("abc123", "abc123")).toBe(true);
  });

  it("returns false for different strings of same length", () => {
    expect(constantTimeEqual("abc123", "xyz789")).toBe(false);
  });

  it("returns false for different-length strings without throwing", () => {
    expect(constantTimeEqual("short", "much-longer-string")).toBe(false);
  });

  it("returns true for empty strings", () => {
    expect(constantTimeEqual("", "")).toBe(true);
  });

  it("returns false when only one character differs", () => {
    expect(constantTimeEqual("abcdef", "abcdeg")).toBe(false);
  });
});
