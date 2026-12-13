import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";
import { ErrorCodes } from "@/lib/errors";

const mockGetSession = vi.fn();
vi.mock("@/lib/actions/session", () => ({
  getSession: () => mockGetSession(),
}));

const mockCanPerform = vi.fn();
vi.mock("@/modules/authorization/services/can-perform", () => ({
  canPerform: (...args: unknown[]) => mockCanPerform(...args),
}));

import { protectedAction } from "@/lib/actions/protected";

const testSchema = z.object({
  name: z.string().min(1),
  age: z.number().int().positive(),
});

const mockHandler = vi.fn();

describe("protectedAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns UNAUTHORIZED when getSession returns null", async () => {
    mockGetSession.mockResolvedValue(null);

    const action = protectedAction(testSchema, "test:perm", mockHandler);
    const result = await action({ name: "Test", age: 25 });

    expect(result).toEqual({ success: false, error: ErrorCodes.UNAUTHORIZED });
    expect(mockHandler).not.toHaveBeenCalled();
    expect(mockCanPerform).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_ERROR when input fails Zod parse", async () => {
    mockGetSession.mockResolvedValue({
      userId: "u1",
      sessionId: "s1",
    });

    const action = protectedAction(testSchema, "test:perm", mockHandler);
    const result = await action({ name: "", age: -5 });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe(ErrorCodes.VALIDATION_ERROR);
      expect(result.details).toBeDefined();
      expect(result.details!["name"]).toBeDefined();
      expect(result.details!["age"]).toBeDefined();
    }
    expect(mockHandler).not.toHaveBeenCalled();
    expect(mockCanPerform).not.toHaveBeenCalled();
  });

  it("returns FORBIDDEN when canPerform denies permission", async () => {
    mockGetSession.mockResolvedValue({
      userId: "u1",
      sessionId: "s1",
    });
    mockCanPerform.mockResolvedValue({
      allowed: false,
      reason: "No matching permission",
    });

    const action = protectedAction(testSchema, "test:perm", mockHandler);
    const result = await action({ name: "Test", age: 25 });

    expect(result).toEqual({ success: false, error: ErrorCodes.FORBIDDEN });
    expect(mockCanPerform).toHaveBeenCalledWith("u1", "test:perm");
    expect(mockHandler).not.toHaveBeenCalled();
  });

  it("calls handler and returns its result when all gates pass", async () => {
    mockGetSession.mockResolvedValue({
      userId: "u1",
      sessionId: "s1",
    });
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "admin",
    });
    mockHandler.mockResolvedValue({
      success: true,
      data: { id: "created-1" },
    });

    const action = protectedAction(testSchema, "test:perm", mockHandler);
    const result = await action({ name: "Test", age: 25 });

    expect(result).toEqual({
      success: true,
      data: { id: "created-1" },
    });
    expect(mockHandler).toHaveBeenCalledWith(
      { name: "Test", age: 25 },
      { userId: "u1", sessionId: "s1" }
    );
  });

  it("does not call handler when session is invalid", async () => {
    mockGetSession.mockResolvedValue(null);

    const action = protectedAction(testSchema, "test:perm", mockHandler);
    await action({ name: "Test", age: 25 });

    expect(mockHandler).not.toHaveBeenCalled();
  });

  it("does not call handler when validation fails", async () => {
    mockGetSession.mockResolvedValue({
      userId: "u1",
      sessionId: "s1",
    });

    const action = protectedAction(testSchema, "test:perm", mockHandler);
    await action({ invalid: true });

    expect(mockHandler).not.toHaveBeenCalled();
  });

  it("does not call handler when permission is denied", async () => {
    mockGetSession.mockResolvedValue({
      userId: "u1",
      sessionId: "s1",
    });
    mockCanPerform.mockResolvedValue({
      allowed: false,
      reason: "No active roles",
    });

    const action = protectedAction(testSchema, "test:perm", mockHandler);
    await action({ name: "Test", age: 25 });

    expect(mockHandler).not.toHaveBeenCalled();
  });
});
