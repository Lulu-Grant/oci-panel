import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/accounts-store", () => ({
  getAccountById: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireAuthUser: vi.fn(),
}));

vi.mock("@/lib/logs-store", () => ({
  appendLog: vi.fn(),
}));

vi.mock("@/lib/oci", () => ({
  createComputeClient: vi.fn(),
  createIdentityClient: vi.fn(),
}));

// Only used as a type cast in the route; keep the module import cheap.
vi.mock("oci-sdk", () => ({ default: {} }));

function decodeUserData(base64: string) {
  return Buffer.from(base64, "base64").toString("utf8");
}

describe("buildCloudInit", () => {
  it("writes the plaintext password to plain_text_passwd, not passwd", async () => {
    const { buildCloudInit } = await import("@/app/api/instances/create/route");
    const yaml = decodeUserData(
      buildCloudInit({ username: "opc", password: "s3cret-p@ss" })
    );

    expect(yaml).toContain('plain_text_passwd: "s3cret-p@ss"');
    // `passwd:` (the hash field) must not appear as its own key.
    expect(yaml).not.toMatch(/^\s*passwd:/m);
    expect(yaml).toContain("lock_passwd: false");
    expect(yaml).toContain("ssh_pwauth: true");
  });

  it("keeps passwords with quotes, backslashes, colons, hashes and newlines on one YAML scalar", async () => {
    const { buildCloudInit } = await import("@/app/api/instances/create/route");
    const password = 'pa"ss\\wo:rd #x\nline2';
    const yaml = decodeUserData(
      buildCloudInit({ username: "opc", password })
    );

    const matches = [...yaml.matchAll(/^(\s*)plain_text_passwd: (.*)$/gm)];
    expect(matches).toHaveLength(1);
    // JSON strings are valid YAML double-quoted scalars, so the value must
    // round-trip exactly and stay on a single line.
    expect(JSON.parse(matches[0][2])).toBe(password);
    expect(yaml).not.toContain("line2\n");
  });

  it("sets the same password for root only when root login is allowed", async () => {
    const { buildCloudInit } = await import("@/app/api/instances/create/route");

    const withRoot = decodeUserData(
      buildCloudInit({ username: "opc", password: "s3cret-p@ss", allowRootLogin: true })
    );
    expect(withRoot).toContain("disable_root: false");
    expect(withRoot).toMatch(/- name: root\n\s+lock_passwd: false\n\s+plain_text_passwd: "s3cret-p@ss"/);
    expect([...withRoot.matchAll(/plain_text_passwd:/g)]).toHaveLength(2);

    const withoutRoot = decodeUserData(
      buildCloudInit({ username: "opc", password: "s3cret-p@ss" })
    );
    expect(withoutRoot).toContain("disable_root: true");
    expect(withoutRoot).not.toContain("name: root");
    expect([...withoutRoot.matchAll(/plain_text_passwd:/g)]).toHaveLength(1);
  });
});
