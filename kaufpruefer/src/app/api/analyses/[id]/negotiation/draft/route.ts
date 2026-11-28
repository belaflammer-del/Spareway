import { z } from "zod";
import { readJson } from "@/lib/api/akte-route";
import { errorJson } from "@/lib/http";
import { negotiationRoute } from "@/lib/negotiation/route";
import { StyleSchema } from "@/lib/negotiation/schemas";
import { createDraft, getNegotiation } from "@/lib/negotiation/service";

export const runtime = "nodejs";

/** Neuen Nachrichtenentwurf erzeugen (Vorlage oder – auf Wunsch – KI, geprüft). */
export async function POST(req: Request, ctx: RouteContext<"/api/analyses/[id]/negotiation/draft">) {
  return negotiationRoute("neg-draft", 60, async (u) => {
    const p = z.object({ style: StyleSchema.optional(), useAi: z.boolean().optional() }).safeParse((await readJson(req)) ?? {});
    if (!p.success) return errorJson(400, "invalid_request", "Ungültige Angaben");
    const { id } = await ctx.params;
    await createDraft(u.id, id, p.data);
    return Response.json(await getNegotiation(u.id, id));
  });
}
