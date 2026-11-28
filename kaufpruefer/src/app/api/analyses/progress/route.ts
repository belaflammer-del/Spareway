import { getCurrentUser } from "@/lib/auth/session";
import { errorJson } from "@/lib/http";
import { progressGet } from "@/lib/pipeline/progress";
import { analysisIdFor } from "@/lib/pipeline/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fortschritt einer laufenden eigenen Analyse (über die requestId des Clients). */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return errorJson(401, "unauthorized", "Bitte melde dich an.");
  const rid = new URL(req.url).searchParams.get("requestId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(rid)) return errorJson(400, "invalid_request", "Ungültige Anfrage");
  return Response.json(progressGet(analysisIdFor(user.id, rid)), { headers: { "Cache-Control": "no-store" } });
}
