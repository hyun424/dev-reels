import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { isAdminGuessBlocked, recordAdminGuessFailure } from "./rate-limit";

export const ADMIN_COOKIE_NAME = "dev_reels_admin";
export const AUTH_COOKIE_NAME = ADMIN_COOKIE_NAME;
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function getAdminSecret(): string {
  return (process.env.ADMIN_SECRET || process.env.APP_PIN || "").trim();
}

export function isAdminConfigured(): boolean {
  return getAdminSecret().length >= 4;
}

function getSigningSecret(): string {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit) return explicit;
  return crypto
    .createHash("sha256")
    .update(`dev-reels-admin-sign:${getAdminSecret() || "unconfigured"}`)
    .digest("hex");
}

export function createAdminToken(): string {
  const secret = getAdminSecret();
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`admin-session:${secret}`)
    .digest("hex");
}

function timingSafeCompare(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr);
  const b = Buffer.from(bStr);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Checks a typed or header-supplied secret. Every path that accepts the raw secret must go through here,
 * so repeated wrong guesses are blocked no matter which endpoint or header is used.
 */
export function verifyAdminSecret(
  req: NextRequest,
  input: string
): "ok" | "wrong" | "blocked" {
  const expected = getAdminSecret();
  if (!expected) return "wrong";
  if (isAdminGuessBlocked(req)) return "blocked";
  if (timingSafeCompare(input.trim(), expected)) return "ok";
  recordAdminGuessFailure(req);
  return "wrong";
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!isAdminConfigured() || !token) return false;
  return timingSafeCompare(token, createAdminToken());
}

export function isAdminRequest(req: NextRequest): boolean {
  if (!isAdminConfigured()) return false;

  // 1. Signed HttpOnly admin session cookie
  const cookieVal = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminToken(cookieVal)) return true;

  // 2. Programmatic Bearer token or x-admin-key header (for cron / CLI / ops scripts)
  const authHeader = req.headers.get("authorization") || "";
  const headerSecret = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : req.headers.get("x-admin-key") || "";
  return Boolean(headerSecret) && verifyAdminSecret(req, headerSecret) === "ok";
}

export async function isServerAdmin(): Promise<boolean> {
  if (!isAdminConfigured()) return false;
  const store = await cookies();
  return verifyAdminToken(store.get(ADMIN_COOKIE_NAME)?.value);
}

/**
 * Fail-closed guard for Admin-only operations (logs, sync, source mutations, topic creation, LLM enrich).
 */
export function requireAdminAuth(req: NextRequest): NextResponse | null {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: "관리자 기능은 현재 비활성화되어 있습니다." },
      { status: 403 }
    );
  }
  if (isAdminRequest(req)) return null;
  return NextResponse.json(
    { error: "관리자 인증이 필요합니다." },
    { status: 401 }
  );
}
