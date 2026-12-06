import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authConfig, checkCredentials, createSession, safeNext } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const cfg = authConfig();
  const form = await request.formData();
  const next = safeNext(String(form.get("next") ?? ""));
  if (!cfg) return NextResponse.redirect(new URL(next, request.url), 303);

  const ok = await checkCredentials(cfg, String(form.get("username") ?? ""), String(form.get("password") ?? ""));
  if (!ok) {
    // Slow down guessing (serverless instances don't share memory, so no counter).
    await new Promise((r) => setTimeout(r, 900));
    const back = new URL("/login", request.url);
    back.searchParams.set("error", "1");
    if (next !== "/") back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const { token, maxAge } = await createSession(cfg);
  const res = NextResponse.redirect(new URL(next, request.url), 303);
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge,
  });
  return res;
}
