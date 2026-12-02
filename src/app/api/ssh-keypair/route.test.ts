import { beforeEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({
  user: null as { userId: string } | null,
}));

vi.mock("@/lib/auth", () => ({
  requireAuthUser: vi.fn(async () => authState.user),
}));

describe("/api/ssh-keypair", () => {
  beforeEach(() => {
    authState.user = null;
    vi.clearAllMocks();
  });

  it("rejects unauthenticated requests", async () => {
    const { POST } = await import("@/app/api/ssh-keypair/route");

    const response = await POST();
    const json = await response.json();

    expect(response.status).toBe(401);
    expect(json).toEqual({ success: false, message: "未登录" });
  });

  it("generates an ed25519 keypair for authenticated users", async () => {
    authState.user = { userId: "user-1" };
    const { POST } = await import("@/app/api/ssh-keypair/route");

    const response = await POST();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.publicKey).toMatch(/^ssh-ed25519 [A-Za-z0-9+/=]+$/);
    expect(json.data.privateKey).toContain("BEGIN PRIVATE KEY");
  });
});
