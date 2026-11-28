import { z } from "zod";
import { readJson } from "@/lib/api/akte-route";
import { errorJson } from "@/lib/http";
import { negotiationRoute } from "@/lib/negotiation/route";
import { getNegotiation, recordMyMessage } from "@/lib/negotiation/service";

export const runtime = "nodejs";

/** Eigene, selbst verschickte Nachricht im Verlauf festhalten (nichts wird automatisch versendet). */
export async function POST(req: Request, ctx: RouteContext<"/api/analyses/[id]/negotiation/message">) {
  return negotiationRoute("neg-msg", 120, async (u) => {
    const p = z.object({ text: z.string().trim().min(1).max(2000), draftId: z.string().max(40).optional() }).safeParse(await readJson(req));
    if (!p.success) return errorJson(400, "invalid_request", "Ungültige Nachricht");
    const { id } = await ctx.params;
    await recordMyMessage(u.id, id, p.data);
    return Response.json(await getNegotiation(u.id, id));
  });
}
