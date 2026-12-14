import { NextRequest, NextResponse } from "next/server";
const routes: Record<string, RegExp> = {
  GET: /^(me(\/export)?|games|sessions(\/[\da-f-]+(\/(review|replay|puzzles\/[\da-f-]+))?)?|intelligence\/(profile|history)|practice\/plans\/[\da-f-]+|studio\/(templates|batches\/[\da-f-]+(\/export)?))$/,
  POST: /^(guests|sessions(\/[\da-f-]+\/(actions|abandon))?|practice\/plans(\/[\da-f-]+\/start)?|studio\/(preview|batches)|host\/fixture\/events)$/,
  DELETE: /^me$/,
  PATCH: /^me\/preferences$/,
};
async function proxy(r: NextRequest) {
  const path = r.nextUrl.pathname.slice(9),
    method = r.method,
    prod = process.env.APP_ENV === "production";
  const fail = (status: number, message: string) =>
    NextResponse.json({ message }, { status });
  if (!routes[method]?.test(path)) return fail(404, "Unknown path");
  if (
    method !== "GET" &&
    !(
      process.env.ALLOWED_ORIGINS ??
      (prod ? "" : "http://localhost:3000,http://127.0.0.1:3000")
    )
      .split(",")
      .includes(r.headers.get("origin") || "-")
  )
    return fail(403, "Check allowed origin");
  const secret = process.env.LAB_PROXY_SECRET ?? (prod ? "" : "local");
  if (
    !secret ||
    (prod &&
      (secret.length < 32 ||
        !process.env.API_INTERNAL_URL?.startsWith("https://")))
  )
    return fail(503, "Proxy unavailable");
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
    const response = await fetch(
      (process.env.API_INTERNAL_URL || "http://127.0.0.1:8000") +
        "/v1/" +
        path +
        r.nextUrl.search,
      {
        method,
        body: body || undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(24000),
        headers: {
          "content-type": "application/json",
          "x-proxy": secret,
          "x-lab-ip": r.headers.get("x-real-ip") || "local",
          "x-token": r.cookies.get("lab")?.value || "",
        },
      },
    );
    const data = await response.json();
    const out = NextResponse.json(
      path === "guests" && response.ok ? { ok: true } : data,
      {
        status: response.status,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
    if (path === "guests" && response.ok)
      out.cookies.set("lab", data.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: prod,
        path: "/",
        maxAge: 2592000,
      });
    if (method === "DELETE" && response.ok) out.cookies.delete("lab");
    return out;
  } catch {
    return fail(503, "Lab is offline. Check your connection and retry.");
  }
}
export { proxy as GET, proxy as POST, proxy as DELETE, proxy as PATCH };
