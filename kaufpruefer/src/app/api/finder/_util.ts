import "server-only";
import { safeErr } from "@/lib/ai/errors";
import { getCurrentUser, type SessionUser } from "@/lib/auth/session";
import { FinderError } from "@/lib/finder/service";
import { errorJson, rateLimit } from "@/lib/http";

export async function finderRoute(key: string, perHour: number, fn: (u: SessionUser) => Promise<Response>) {
  const user = await getCurrentUser();
  if (!user) return errorJson(401, "unauthorized", "Bitte melde dich an.");
  const rl = await rateLimit(`${key}:${user.id}`, 3600, perHour);
  if (!rl.allowed) return errorJson(429, "rate_limited", "Zu viele Anfragen. Bitte warte etwas.");
  try {
    return await fn(user);
  } catch (e) {
    if (e instanceof FinderError) return errorJson(e.code === "rate_limited" ? 429 : e.code === "disabled" ? 503 : 422, e.code, e.message);
    if ((e as { name?: string }).name === "ZodError") return errorJson(400, "invalid_request", "Ungültige Suchparameter");
    console.error(`[${key}]`, safeErr(e));
    return errorJson(500, "failed", "Die Suche ist fehlgeschlagen. Bitte versuche es erneut.");
  }
}
