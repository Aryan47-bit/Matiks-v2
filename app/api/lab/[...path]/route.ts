import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 30;

const routes: Record<string, RegExp> = {
  GET: /^(me(\/export)?|games|sessions(\/[\da-f-]+(\/(review|replay|puzzles\/[\da-f-]+))?)?|intelligence\/(profile|history)|practice\/plans\/[\da-f-]+|studio\/(templates|batches\/[\da-f-]+(\/export)?))$/,
  POST: /^(guests|sessions(\/[\da-f-]+\/(actions|abandon))?|practice\/plans(\/[\da-f-]+\/start)?|studio\/(preview|batches)|host\/fixture\/events)$/,
  DELETE: /^me$/,
  PATCH: /^me\/preferences$/,
};
async function proxy(r: NextRequest) {
  const path = r.nextUrl.pathname.slice(9),
    method = r.method,
    prod =
      process.env.APP_ENV === "production" ||
      ["production", "preview"].includes(process.env.VERCEL_ENV ?? "");
  const binding = process.env.LAB_SERVICE_URL;
  const upstream =
    binding || process.env.API_INTERNAL_URL || "http://127.0.0.1:8000";
  const configuredOrigins = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const vercelDeploymentOrigins = [
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : "",
    process.env.VERCEL_BRANCH_URL
      ? "https://" + process.env.VERCEL_BRANCH_URL
      : "",
    process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "",
  ].filter(Boolean);
  const allowedOrigins = prod
    ? configuredOrigins.length
      ? Array.from(
          new Set([
            ...configuredOrigins,
            ...(process.env.VERCEL === "1" ? vercelDeploymentOrigins : []),
          ]),
        )
      : Array.from(
          new Set(["https://matiksv2.vercel.app", ...vercelDeploymentOrigins]),
        )
    : configuredOrigins.length
      ? configuredOrigins
      : ["http://localhost:3000", "http://127.0.0.1:3000"];
  const fail = (status: number, message: string) =>
    NextResponse.json({ message }, { status });
  if (!routes[method]?.test(path)) return fail(404, "Unknown path");
  if (
    method !== "GET" &&
    !allowedOrigins.includes(r.headers.get("origin") || "-")
  )
    return fail(403, "Check allowed origin");
  const secret = process.env.LAB_PROXY_SECRET ?? (prod ? "" : "local");
  if (
    !secret ||
    (prod &&
      (secret.length < 32 || (!binding && !upstream.startsWith("https://"))))
  ) {
    console.error("lab-proxy: proxy configuration incomplete", {
      hasSecret: !!secret,
      secretLengthOk: secret.length >= 32,
      hasBinding: !!binding,
      hasHttpsUpstream: upstream.startsWith("https://"),
    });
    return fail(503, "Proxy unavailable");
  }
  const reader = r.body?.getReader();
  let body = "";
  if (reader) {
    const decoder = new TextDecoder();
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > 32768) return fail(413, "Too large");
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  }
  try {
    const target = new URL(
      "v1/" + path + r.nextUrl.search,
      upstream.endsWith("/") ? upstream : upstream + "/",
    );
    const response = await fetch(target, {
      method,
      body: body || undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(24000),
      headers: {
        "content-type": "application/json",
        "x-proxy": secret,
        "x-lab-ip":
          r.headers.get("x-real-ip") ||
          r.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          "local",
        "x-token": r.cookies.get("lab")?.value || "",
      },
    });
    const raw = await response.text();
    let data: Record<string, unknown> = {};
    if (raw) {
      try {
        data = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        console.error("lab-proxy: non-json upstream response", {
          path,
          status: response.status,
        });
        return fail(
          response.status >= 500 ? response.status : 502,
          "Lab is offline. Check your connection and retry.",
        );
      }
    }
    if (path === "guests" && response.ok && typeof data.token !== "string") {
      return fail(502, "Lab is offline. Check your connection and retry.");
    }
    const out = NextResponse.json(
      path === "guests" && response.ok ? { ok: true } : data,
      {
        status: response.status,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
    if (path === "guests" && response.ok)
      out.cookies.set("lab", String(data.token), {
        httpOnly: true,
        sameSite: "lax",
        secure: prod,
        path: "/",
        maxAge: 2592000,
      });
    if (method === "DELETE" && response.ok) out.cookies.delete("lab");
    return out;
  } catch (err) {
    console.error("lab-proxy: upstream fetch failed", {
      path,
      error: err instanceof Error ? err.name : "unknown",
    });
    return fail(503, "Lab is offline. Check your connection and retry.");
  }
}
export { proxy as GET, proxy as POST, proxy as DELETE, proxy as PATCH };
