import { z } from "zod";
import { autoRunPossible, deleteSearch, listSearches, saveSearch, updateSearch } from "@/lib/finder/service";
import { PrioritySchema, SearchSpecSchema } from "@/lib/finder/schemas";
import { errorJson } from "@/lib/http";
import { finderRoute } from "../_util";

export const runtime = "nodejs";

export async function GET() {
  return finderRoute("finder-searches", 300, async (u) => {
    const items = await listSearches(u.id);
    return Response.json({ items: await Promise.all(items.map(async (s) => ({ ...s, autoRun: await autoRunPossible(s.spec) }))) });
  });
}

export async function POST(req: Request) {
  return finderRoute("finder-searches", 60, async (u) => {
    const p = z.object({ name: z.string().trim().min(1).max(80), queryText: z.string().max(400).optional(), spec: SearchSpecSchema, priorities: z.array(PrioritySchema).max(7).default([]), notify: z.boolean().default(false) }).safeParse(await req.json().catch(() => null));
    if (!p.success) return errorJson(400, "invalid_request", "Ungültiger Suchauftrag");
    const s = await saveSearch(u.id, p.data);
    return Response.json({ search: s, autoRun: await autoRunPossible(s.spec) });
  });
}

export async function PATCH(req: Request) {
  return finderRoute("finder-searches", 120, async (u) => {
    const p = z.object({ id: z.string().max(60), notify: z.boolean().optional(), active: z.boolean().optional(), name: z.string().trim().min(1).max(80).optional() }).safeParse(await req.json().catch(() => null));
    if (!p.success) return errorJson(400, "invalid_request", "Ungültige Anfrage");
    const { id, ...patch } = p.data;
    const s = await updateSearch(u.id, id, patch);
    return s ? Response.json({ search: s }) : errorJson(404, "not_found", "Suchauftrag nicht gefunden");
  });
}

export async function DELETE(req: Request) {
  return finderRoute("finder-searches", 120, async (u) => {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    return Response.json({ deleted: await deleteSearch(u.id, id) });
  });
}
