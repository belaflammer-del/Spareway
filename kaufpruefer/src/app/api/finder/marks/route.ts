import { z } from "zod";
import { listMarks, setMark } from "@/lib/finder/service";
import { errorJson } from "@/lib/http";
import { finderRoute } from "../_util";

export const runtime = "nodejs";

const OfferSchema = z.object({
  key: z.string().max(160),
  provider: z.string().max(40),
  platform: z.string().max(40),
  title: z.string().max(300),
  priceEur: z.number().optional(),
  url: z.string().url().refine((u) => u.startsWith("https://")),
  imageUrl: z.string().url().optional(),
  condition: z.string().max(80).optional(),
  location: z.string().max(120).optional(),
  listedAt: z.string().max(40).optional(),
  fetchedAt: z.string().max(40),
  attributes: z.record(z.string(), z.string()).default({}),
});

export async function GET(req: Request) {
  return finderRoute("finder-marks", 300, async (u) => {
    const mark = new URL(req.url).searchParams.get("mark") === "hidden" ? "hidden" : "saved";
    return Response.json({ items: await listMarks(u.id, mark) });
  });
}

export async function POST(req: Request) {
  return finderRoute("finder-marks", 300, async (u) => {
    const p = z.object({ offer: OfferSchema, mark: z.enum(["saved", "hidden"]), on: z.boolean() }).safeParse(await req.json().catch(() => null));
    if (!p.success) return errorJson(400, "invalid_request", "Ungültige Anfrage");
    await setMark(u.id, p.data.offer, p.data.mark, p.data.on);
    return Response.json({ ok: true });
  });
}
