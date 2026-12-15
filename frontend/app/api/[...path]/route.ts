import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:5000";
const COOKIE_NAME = "rd_token";
const MAX_AGE_SECONDS = 8 * 60 * 60; // same lifetime as the backend token
const isProduction = process.env.NODE_ENV === "production";

type Context = { params: Promise<{ path: string[] }> };

async function handler(req: NextRequest, { params }: Context) {
  const { path } = await params;

  // Refuse odd path segments so a request can only reach /api/... on the backend
  if (path.some((s) => s === "." || s === ".." || s.includes("/") || s.includes("\\"))) {
    return NextResponse.json({ error: "Route not found" }, { status: 404 });
  }
  const target = path.join("/");

  // Logging out only needs to clear the cookie
  if (req.method === "POST" && target === "auth/logout") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(COOKIE_NAME);
    return res;
  }

  // Protection against cross-site request forgery: changes must come from this site
  const isRead = req.method === "GET" || req.method === "HEAD";
  if (!isRead) {
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== req.headers.get("host")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const url = new URL(`/api/${target}`, BACKEND_URL);
  url.search = req.nextUrl.search;

  const headers: Record<string, string> = {};
  const contentType = req.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;

  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (token) headers["Authorization"] = `Bearer ${token}`;

  // Pass the visitor's address on, so the backend's rate limits apply per person
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) headers["X-Forwarded-For"] = forwardedFor;

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: req.method,
      headers,
      body: isRead ? undefined : await req.text(),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { error: "The server is unreachable. Please try again shortly." },
      { status: 502 }
    );
  }

  if (upstream.status === 204) return new NextResponse(null, { status: 204 });

  const text = await upstream.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON, handled below
  }
  if (json === null) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "text/plain" },
    });
  }

  // A login or password change returns a token: keep it in the cookie, never send it to the browser
  const body = json as Record<string, unknown>;
  const newToken = typeof body.token === "string" ? body.token : null;
  if (newToken) delete body.token;

  const res = NextResponse.json(body, { status: upstream.status });
  if (newToken) {
    res.cookies.set(COOKIE_NAME, newToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: "strict",
      path: "/",
      maxAge: MAX_AGE_SECONDS,
    });
  }
  return res;
}

export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE };