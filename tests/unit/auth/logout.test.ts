import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockCookieStore, mockTx, mockTransaction, mockFindUnique } = vi.hoisted(
  () => {
    const fn = vi.fn;
    const mockCookieStore = { set: fn(), get: fn(), delete: fn() };
    const mockTx = {
      session: { delete: fn() },
      auditLog: { create: fn() },
    };
    return {
      mockCookieStore,
      mockTx,
      mockTransaction: fn(),
      mockFindUnique: fn(),
    };
  }
);

vi.mock("@/lib/db/client", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    session: { findUnique: (...args: unknown[]) => mockFindUnique(...args) },
  },
}));

vi.mock("@/lib/security/token", () => ({
  hashToken: vi.fn().mockReturnValue("hashed-token"),
}));

vi.mock("@/modules/audit/services/audit-log", () => ({
  logAudit: vi.fn().mockResolvedValue({ auditId: "audit-1" }),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(mockCookieStore),
}));

import { logout } from "@/modules/auth/services/logout";
import { logAudit } from "@/modules/audit/services/audit-log";

describe("logout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)
    );
    mockTx.session.delete.mockResolvedValue({});
  });

  it("deletes session from DB and clears cookie on valid session", async () => {
    mockCookieStore.get.mockReturnValue({ value: "session-token" });
    mockFindUnique.mockResolvedValue({
      id: "session-1",
      userId: "user-1",
    });

    const result = await logout();

    expect(result).toEqual({ success: true, data: undefined });
    expect(mockTx.session.delete).toHaveBeenCalledWith({
      where: { id: "session-1" },
    });
    expect(mockCookieStore.delete).toHaveBeenCalledWith("session_token");
  });

  it("logs audit on successful session deletion", async () => {
    mockCookieStore.get.mockReturnValue({ value: "session-token" });
    mockFindUnique.mockResolvedValue({
      id: "session-1",
      userId: "user-1",
    });

    await logout();

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        operation: "account.logout",
        entityType: "Session",
        entityId: "session-1",
        tx: mockTx,
      })
    );
  });

  it("still clears cookie when no session token exists", async () => {
    mockCookieStore.get.mockReturnValue(undefined);

    const result = await logout();

    expect(result).toEqual({ success: true, data: undefined });
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockCookieStore.delete).toHaveBeenCalledWith("session_token");
  });

  it("still clears cookie when session not found in DB (already expired)", async () => {
    mockCookieStore.get.mockReturnValue({ value: "expired-token" });
    mockFindUnique.mockResolvedValue(null);

    const result = await logout();

    expect(result).toEqual({ success: true, data: undefined });
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockCookieStore.delete).toHaveBeenCalledWith("session_token");
  });
});
