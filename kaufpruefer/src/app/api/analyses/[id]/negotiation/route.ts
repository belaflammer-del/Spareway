import { readJson } from "@/lib/api/akte-route";
import { errorJson } from "@/lib/http";
import { negotiationRoute } from "@/lib/negotiation/route";
import { getNegotiation, StartInput, startOrUpdate } from "@/lib/negotiation/service";

export const runtime = "nodejs";

/** Verhandlungsstand inkl. aktueller Strategie und Szenarien (keine KI). */
export async function GET(_req: Request, ctx: RouteContext<"/api/analyses/[id]/negotiation">) {
  return negotiationRoute("neg-get", 600, async (u) => Response.json(await getNegotiation(u.id, (await ctx.params).id)));
}

/** Verhandlung starten bzw. Stil/Obergrenze ändern (keine KI). */
export async function POST(req: Request, ctx: RouteContext<"/api/analyses/[id]/negotiation">) {
  return negotiationRoute("neg-start", 120, async (u) => {
    const p = StartInput.safeParse((await readJson(req)) ?? {});
    if (!p.success) return errorJson(400, "invalid_request", "Ungültige Angaben");
    const { id } = await ctx.params;
    await startOrUpdate(u.id, id, p.data);
    return Response.json(await getNegotiation(u.id, id));
  });
}
