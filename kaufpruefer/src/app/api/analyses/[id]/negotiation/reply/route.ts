import { z } from "zod";
import { readJson } from "@/lib/api/akte-route";
import { errorJson } from "@/lib/http";
import { negotiationRoute } from "@/lib/negotiation/route";
import { addSellerReply, getNegotiation } from "@/lib/negotiation/service";

export const runtime = "nodejs";

/** Verkäuferantwort (Text oder Screenshots) im Kontext auswerten und Antwort vorschlagen. */
export async function POST(req: Request, ctx: RouteContext<"/api/analyses/[id]/negotiation/reply">) {
  return negotiationRoute("neg-reply", 40, async (u) => {
    const p = z.object({ text: z.string().max(3000).optional(), imageIds: z.array(z.string().max(40)).max(3).optional(), useAi: z.boolean().optional() }).refine((x) => (x.text?.trim().length ?? 0) > 0 || (x.imageIds?.length ?? 0) > 0, "Text oder Screenshot nötig").safeParse(await readJson(req));
    if (!p.success) return errorJson(400, "invalid_request", "Bitte füge die Antwort als Text oder Screenshot hinzu.");
    const { id } = await ctx.params;
    await addSellerReply(u.id, id, p.data);
    return Response.json(await getNegotiation(u.id, id));
  });
}
