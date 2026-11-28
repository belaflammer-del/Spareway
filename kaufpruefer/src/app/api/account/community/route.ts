import { getCurrentUser } from "@/lib/auth/session";
import { deleteMyCommunityData } from "@/lib/community/service";
import { errorJson } from "@/lib/http";

export const runtime = "nodejs";

/** Widerruf der Community-Zustimmung: alle eigenen Kaufberichte und Feedbacks löschen. */
export async function DELETE() {
  const u = await getCurrentUser();
  if (!u) return errorJson(401, "unauthorized", "Bitte melde dich an.");
  return Response.json({ deleted: await deleteMyCommunityData(u.id) });
}
