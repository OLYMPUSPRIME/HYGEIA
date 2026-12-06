/**
 * Site login: one username + password from environment variables, and a signed,
 * httpOnly session cookie. Pure Web Crypto, so it runs in the proxy, route handlers
 * and node:test alike. No external dependencies.
 *
 * The signing key mixes HYGEIA_AUTH_SECRET with the password, so changing the
 * password signs everyone out.
 */

export const SESSION_COOKIE = "hygeia_session";
export const SESSION_DAYS = 30;

export interface AuthConfig {
  user: string;
  password: string;
  secret: string;
}

/** Login is enabled only when a password is configured. */
export function authConfig(env: Record<string, string | undefined> = process.env): AuthConfig | null {
  const password = env.HYGEIA_LOGIN_PASSWORD ?? "";
  if (!password) return null;
  return {
    user: (env.HYGEIA_LOGIN_USER ?? "hygeia").trim(),
    password,
    // Falls back to the password alone; a separate secret is recommended (see README).
    secret: env.HYGEIA_AUTH_SECRET ?? "",
  };
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function hmacKey(cfg: AuthConfig) {
  return crypto.subtle.importKey("raw", enc.encode(`${cfg.secret}|${cfg.password}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** Constant-time comparison of two strings (hash both so lengths match). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function checkCredentials(cfg: AuthConfig, user: string, password: string): Promise<boolean> {
  // Evaluate both so timing doesn't reveal which one was wrong.
  const [u, p] = await Promise.all([safeEqual(user.trim().toLowerCase(), cfg.user.toLowerCase()), safeEqual(password, cfg.password)]);
  return u && p;
}

export async function createSession(cfg: AuthConfig, now = Date.now()): Promise<{ token: string; maxAge: number }> {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const payload = b64url(enc.encode(JSON.stringify({ u: cfg.user, exp: Math.floor(now / 1000) + maxAge })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(cfg), enc.encode(payload)));
  return { token: `${payload}.${b64url(sig)}`, maxAge };
}

export async function verifySession(cfg: AuthConfig, token: string | undefined, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const sigBytes = fromB64url(sig);
  if (!sigBytes) return false;
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(cfg), sigBytes, enc.encode(payload));
  if (!ok) return false;
  try {
    const raw = fromB64url(payload);
    if (!raw) return false;
    const data = JSON.parse(new TextDecoder().decode(raw)) as { u?: string; exp?: number };
    return data.u === cfg.user && typeof data.exp === "number" && data.exp > Math.floor(now / 1000);
  } catch {
    return false;
  }
}

/** Only same-site paths are allowed as post-login destinations. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.startsWith("/login") || next.startsWith("/api/")) return "/";
  return next;
}
