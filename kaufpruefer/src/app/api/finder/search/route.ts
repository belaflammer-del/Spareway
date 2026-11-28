import { z } from "zod";
import { runSearch } from "@/lib/finder/service";
import { PrioritySchema } from "@/lib/finder/schemas";
import { errorJson } from "@/lib/http";
import { finderRoute } from "../_util";

export const runtime = "nodejs";

const Body = z.object({
  spec: z.unknown(),
  priorities: z.array(PrioritySchema).max(7).default([]),
  page: z.number().int().min(0).max(20).default(0),
  sort: z.enum(["match", "price", "newest", "distance", "pre", "personal"]).optional(),
});

export async function POST(req: Request) {
  return finderRoute("finder-search", 120, async (u) => {
    const p = Body.safeParse(await req.json().catch(() => null));
    if (!p.success) return errorJson(400, "invalid_request", "Ungültige Anfrage");
    return Response.json(await runSearch(u.id, p.data.spec, p.data.priorities, { page: p.data.page, sort: p.data.sort }));
  });
}
