import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  AUTH_COOKIE_MAX_AGE,
  createAdminToken,
  isAdminConfigured,
  isAdminRequest,
  verifyAdminSecretInput,
} from "@/lib/auth";
import { getClientIp, logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    adminConfigured: isAdminConfigured(),
    isAdmin: isAdminRequest(req),
  });
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "admin_auth", 10, 5 * 60_000);
  if (limited) return limited;

  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: "서버에 ADMIN_SECRET이 설정되지 않았습니다." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as { secret?: string; pin?: string };
    const candidate = String(body.secret ?? body.pin ?? "");
    if (!verifyAdminSecretInput(candidate)) {
      logger.warn("auth.admin_failed", "관리자 로그인 실패", { ip: getClientIp(req) });
      return NextResponse.json(
        { error: "관리자 암호가 일치하지 않습니다." },
        { status: 401 }
      );
    }

    logger.info("auth.admin_success", "관리자 로그인 성공", { ip: getClientIp(req) });
    const res = NextResponse.json({ ok: true, isAdmin: true });
    res.cookies.set(ADMIN_COOKIE_NAME, createAdminToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure:
        req.nextUrl.protocol === "https:" ||
        req.headers.get("x-forwarded-proto") === "https",
      maxAge: AUTH_COOKIE_MAX_AGE,
      path: "/",
    });
    return res;
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, isAdmin: false });
  res.cookies.set(ADMIN_COOKIE_NAME, "", { maxAge: 0, path: "/" });
  return res;
}
