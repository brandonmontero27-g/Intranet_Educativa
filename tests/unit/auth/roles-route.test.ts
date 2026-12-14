import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetSession, mockCanPerform, mockFindMany } = vi.hoisted(() => {
  const fn = vi.fn;
  return {
    mockGetSession: fn(),
    mockCanPerform: fn(),
    mockFindMany: fn(),
  };
});

vi.mock("@/lib/actions/session", () => ({
  getSession: (...args: unknown[]) => mockGetSession(...args),
}));

vi.mock("@/modules/authorization/services/can-perform", () => ({
  canPerform: (...args: unknown[]) => mockCanPerform(...args),
}));

vi.mock("@/lib/db/client", () => ({
  prisma: {
    role: { findMany: (...args: unknown[]) => mockFindMany(...args) },
  },
}));

import { GET } from "@/app/api/roles/route";

describe("/api/roles — O04 authorization verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects request without session — returns 401", async () => {
    mockGetSession.mockResolvedValue(null);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual([]);
    expect(mockCanPerform).not.toHaveBeenCalled();
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("rejects session without accounts:create permission — returns 403", async () => {
    mockGetSession.mockResolvedValue({ userId: "user-1" });
    mockCanPerform.mockResolvedValue({
      allowed: false,
      reason: "No matching permission",
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual([]);
    expect(mockCanPerform).toHaveBeenCalledWith("user-1", "accounts:create");
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("returns roles excluding superadmin when authorized", async () => {
    mockGetSession.mockResolvedValue({ userId: "user-1" });
    mockCanPerform.mockResolvedValue({
      allowed: true,
      grantingRole: "superadmin",
    });
    mockFindMany.mockResolvedValue([
      { id: "r1", displayName: "Administrador", name: "admin" },
      { id: "r2", displayName: "Docente", name: "docente" },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toHaveLength(2);
    expect(body.every((r: { name: string }) => r.name !== "superadmin")).toBe(
      true
    );

    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { name: { not: "superadmin" } },
      })
    );
  });

  it("filters superadmin from query server-side, not just client-side", async () => {
    mockGetSession.mockResolvedValue({ userId: "user-1" });
    mockCanPerform.mockResolvedValue({ allowed: true });
    mockFindMany.mockResolvedValue([]);

    await GET();

    const findManyCall = mockFindMany.mock.calls[0]![0] as { where: unknown };
    expect(findManyCall.where).toEqual({ name: { not: "superadmin" } });
  });
});
