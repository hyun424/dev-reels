import dns from "node:dns/promises";
import net from "node:net";

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / Tailscale
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) {
    return true;
  }
  if (lower.startsWith("::ffff:")) {
    return isPrivateIpv4(lower.slice(7));
  }
  return false;
}

function isPrivateIp(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isPrivateIpv4(ip);
  if (kind === 6) return isPrivateIpv6(ip);
  return true;
}

/**
 * Prevents SSRF by rejecting non-HTTP(S) schemes, localhost/internal hostnames,
 * and hostnames that resolve to private/loopback/Tailscale IP ranges.
 */
export async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("유효한 URL 형식이 아닙니다.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("http 또는 https URL만 허용됩니다.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".ts.net")
  ) {
    throw new Error("내부 네트워크 주소는 등록할 수 없습니다.");
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error("사설 또는 로컬 IP 주소는 등록할 수 없습니다.");
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0) {
      throw new Error("도메인 주소를 확인할 수 없습니다.");
    }
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        throw new Error("내부 네트워크로 연결되는 주소는 등록할 수 없습니다.");
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("등록할 수 없습니다")) {
      throw err;
    }
    throw new Error("도메인 DNS 조회에 실패했습니다.");
  }

  return parsed;
}
