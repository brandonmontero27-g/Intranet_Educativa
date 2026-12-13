import { describe, it, expect, vi, beforeEach } from "vitest";
import { hashToken } from "@/lib/security/token";

const mockCookieGet = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({
    get: (...args: unknown[]) => mockCookieGet(...args),
  }),
}));

const mockFindUnique = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    session: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
  },
}));

import { getSession } from "@/lib/actions/session";

function makeSessionRow(overrides: Record<string, unknown> = {}) {
  const now = new Date();
  return {
    id: "sess-1",
    userId: "user-1",
    expiresAt: new Date(now.getTime() + 3_600_000),
    lastActiveAt: new Date(now.getTime() - 60_000),
    user: { status: "active" },
    ...overrides,
  };
}

describe("getSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdate.mockResolvedValue({});
  });

  it("returns null when no cookie is present", async () => {
    mockCookieGet.mockReturnValue(undefined);
    expect(await getSession()).toBeNull();
    expect(mockFindUnique).not.toHaveBeenCalled();
  });

  it("returns null when session does not exist in DB", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockFindUnique.mockResolvedValue(null);
    expect(await getSession()).toBeNull();
  });

  it("returns null when session is expired", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockFindUnique.mockResolvedValue(
      makeSessionRow({ expiresAt: new Date(Date.now() - 1000) })
    );
    expect(await getSession()).toBeNull();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns null when account status is not active (deactivated)", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockFindUnique.mockResolvedValue(
      makeSessionRow({ user: { status: "deactivated" } })
    );
    expect(await getSession()).toBeNull();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns null when account status is pending_activation", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockFindUnique.mockResolvedValue(
      makeSessionRow({ user: { status: "pending_activation" } })
    );
    expect(await getSession()).toBeNull();
  });

  it("returns null when inactivity exceeds 30 minutes", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    const thirtyOneMinutesAgo = new Date(Date.now() - 31 * 60 * 1000);
    mockFindUnique.mockResolvedValue(
      makeSessionRow({ lastActiveAt: thirtyOneMinutesAgo })
    );
    expect(await getSession()).toBeNull();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns session data and updates lastActiveAt for valid session", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockFindUnique.mockResolvedValue(makeSessionRow());

    const result = await getSession();

    expect(result).toEqual({ userId: "user-1", sessionId: "sess-1" });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sess-1" },
        data: { lastActiveAt: expect.any(Date) },
      })
    );
  });

  it("hashes token with SHA-256 before DB lookup", async () => {
    const rawToken = "my-raw-session-token";
    const expectedHash = hashToken(rawToken);

    mockCookieGet.mockReturnValue({ value: rawToken });
    mockFindUnique.mockResolvedValue(null);

    await getSession();

    expect(mockFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenHash: expectedHash },
      })
    );
  });
});
