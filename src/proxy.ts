import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authConfig, verifySession } from "@/lib/auth/session";

/**
 * Site-wide login gate. Runs before every page, prerendered ones included, so
 * nothing from data/*.md is served to a visitor who hasn't signed in.
 * Disabled (pass-through) when HYGEIA_LOGIN_PASSWORD is not set.
 */
export async function proxy(request: NextRequest) {
  const cfg = authConfig();
  if (!cfg) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/api/auth/")) return NextResponse.next();

  if (await verifySession(cfg, request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except framework assets and public icons (they contain no personal data).
  matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico|robots.txt).*)"],
};
