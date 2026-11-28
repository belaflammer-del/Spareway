import { z } from "zod";
import { parseSearch } from "@/lib/finder/service";
import { errorJson } from "@/lib/http";
import { finderRoute } from "../_util";

export const runtime = "nodejs";

/** Natürliche Suchanfrage → strukturierte, bearbeitbare Suchparameter. */
export async function POST(req: Request) {
  return finderRoute("finder-parse", 120, async (u) => {
    const p = z.object({ text: z.string().trim().min(2).max(400), useAi: z.boolean().optional() }).safeParse(await req.json().catch(() => null));
    if (!p.success) return errorJson(400, "invalid_request", "Bitte beschreibe kurz, was du suchst.");
    return Response.json(await parseSearch(u.id, p.data.text, { useAi: p.data.useAi }));
  });
}
