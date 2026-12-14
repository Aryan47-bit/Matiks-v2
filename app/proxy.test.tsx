// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./api/lab/[...path]/route";
import { Failure, guest, request } from "./client";

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  process.env = { ...originalEnv };
  globalThis.fetch = originalFetch;
});

describe("Vercel lab proxy route", () => {
  it("proxies guest issuance on matiksv2.vercel.app using LAB_SERVICE_URL", async () => {
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_URL = "matiksv2-abc123.vercel.app";
    process.env.VERCEL_BRANCH_URL = "matiksv2-git-main-team.vercel.app";
    process.env.LAB_SERVICE_URL = "http://backend.internal:8000";
    process.env.LAB_PROXY_SECRET = "p".repeat(32);
    delete process.env.ALLOWED_ORIGINS;

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ token: "guest-token-1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    ) as typeof fetch;

    const req = new NextRequest("https://matiksv2.vercel.app/api/lab/guests", {
      method: "POST",
      headers: {
        origin: "https://matiksv2.vercel.app",
        "x-real-ip": "203.0.113.10",
      },
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.cookies.get("lab")?.value).toBe("guest-token-1");
    expect(res.cookies.get("lab")?.secure).toBe(true);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      new URL("http://backend.internal:8000/v1/guests"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-proxy": "p".repeat(32),
          "x-lab-ip": "203.0.113.10",
        }),
      }),
    );
  });

  it("allows Vercel preview branch URLs and rejects third-party origins", async () => {
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_URL = "matiksv2-preview-hash.vercel.app";
    process.env.VERCEL_BRANCH_URL = "matiksv2-git-fix-team.vercel.app";
    process.env.ALLOWED_ORIGINS = "https://matiksv2.vercel.app";
    process.env.LAB_SERVICE_URL = "http://backend.internal:8000";
    process.env.LAB_PROXY_SECRET = "p".repeat(32);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ token: "guest-token-2" }), {
        status: 200,
      }),
    ) as typeof fetch;

    const previewReq = new NextRequest(
      "https://matiksv2-git-fix-team.vercel.app/api/lab/guests",
      {
        method: "POST",
        headers: { origin: "https://matiksv2-git-fix-team.vercel.app" },
        body: "{}",
      },
    );
    expect((await POST(previewReq)).status).toBe(200);

    const evilReq = new NextRequest(
      "https://matiksv2-git-fix-team.vercel.app/api/lab/guests",
      {
        method: "POST",
        headers: { origin: "https://other.invalid" },
        body: "{}",
      },
    );
    expect((await POST(evilReq)).status).toBe(403);
  });

  it("handles non-JSON upstream errors cleanly with 502", async () => {
    process.env.VERCEL_ENV = "production";
    process.env.LAB_SERVICE_URL = "http://backend.internal:8000";
    process.env.LAB_PROXY_SECRET = "p".repeat(32);

    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response("<html>502 Bad Gateway</html>", { status: 502 })) as typeof fetch;

    const req = new NextRequest("https://matiksv2.vercel.app/api/lab/me");
    const res = await GET(req);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      message: "Lab is offline. Check your connection and retry.",
    });
  });
});

describe("client request and guest recovery", () => {
  it("converts non-JSON 503 responses into Failure", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response("<html>Service Unavailable</html>", { status: 503 })) as typeof fetch;

    await expect(request("me")).rejects.toMatchObject({
      code: 503,
      message: "Lab is temporarily unavailable. Retry shortly.",
    });
  });

  it("clears cached boot promise after failure so reconnect can succeed", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Lab is offline." }), {
          status: 503,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Guest expired" }), {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "p1", preferences: {} }), {
          status: 200,
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(guest()).rejects.toBeInstanceOf(Failure);
    await expect(guest()).resolves.toEqual({ id: "p1", preferences: {} });
  });
});
