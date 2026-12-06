import { test } from "node:test";
import assert from "node:assert/strict";
import { authConfig, checkCredentials, createSession, safeNext, verifySession } from "../src/lib/auth/session.ts";

const env = { HYGEIA_LOGIN_USER: "hygeia", HYGEIA_LOGIN_PASSWORD: "correct horse", HYGEIA_AUTH_SECRET: "s3cret" };
const cfg = authConfig(env)!;

test("login is off unless a password is configured", () => {
  assert.equal(authConfig({}), null);
  assert.equal(authConfig({ HYGEIA_LOGIN_USER: "x" }), null);
  assert.equal(authConfig({ HYGEIA_LOGIN_PASSWORD: "p" })?.user, "hygeia");
});

test("credentials: exact password, case-insensitive username", async () => {
  assert.equal(await checkCredentials(cfg, "hygeia", "correct horse"), true);
  assert.equal(await checkCredentials(cfg, " HYGEIA ", "correct horse"), true);
  assert.equal(await checkCredentials(cfg, "hygeia", "Correct horse"), false);
  assert.equal(await checkCredentials(cfg, "someone", "correct horse"), false);
  assert.equal(await checkCredentials(cfg, "hygeia", ""), false);
});

test("session: valid token verifies; tampered, expired or re-keyed tokens don't", async () => {
  const now = Date.UTC(2026, 11, 6);
  const { token, maxAge } = await createSession(cfg, now);
  assert.equal(await verifySession(cfg, token, now + 1000), true);
  assert.equal(await verifySession(cfg, token, now + (maxAge + 1) * 1000), false, "expired");
  const [p, s] = token.split(".");
  assert.equal(await verifySession(cfg, `${p}.${s.slice(0, -2)}AA`, now), false, "bad signature");
  const forged = Buffer.from(JSON.stringify({ u: "hygeia", exp: 9e9 })).toString("base64url");
  assert.equal(await verifySession(cfg, `${forged}.${s}`, now), false, "payload swapped");
  assert.equal(await verifySession(authConfig({ ...env, HYGEIA_LOGIN_PASSWORD: "new" })!, token, now), false, "password change signs out");
  assert.equal(await verifySession(authConfig({ ...env, HYGEIA_AUTH_SECRET: "other" })!, token, now), false, "secret change signs out");
  assert.equal(await verifySession(cfg, undefined, now), false);
  assert.equal(await verifySession(cfg, "garbage", now), false);
});

test("post-login redirect stays on this site", () => {
  assert.equal(safeNext("/body"), "/body");
  assert.equal(safeNext("/diet/x?y=1"), "/diet/x?y=1");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/login", "/api/auth/logout", "", null, undefined]) {
    assert.equal(safeNext(bad), "/", String(bad));
  }
});
