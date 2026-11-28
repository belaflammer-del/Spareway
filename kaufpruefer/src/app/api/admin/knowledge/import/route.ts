import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { errorJson, rateLimit } from "@/lib/http";
import { commitImport, parseImportFile, previewImport } from "@/lib/knowledge/import";

export const runtime = "nodejs";

const Body = z.object({
  kind: z.enum(["products", "entries"]),
  filename: z.string().max(200),
  text: z.string().max(5_000_000),
  commit: z.boolean().default(false),
  approveWithSource: z.boolean().default(false),
});

/** Admin: Wissensdaten-Import (Vorschau oder Ausführung). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return errorJson(403, "forbidden", "Nur für Administratoren");
  const rl = await rateLimit(`kn-import:${user.id}`, 3600, 60);
  if (!rl.allowed) return errorJson(429, "rate_limited", "Zu viele Importe");
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return errorJson(400, "invalid_request", "Ungültige Anfrage");
  const { items, error } = parseImportFile(p.data.kind, p.data.filename, p.data.text);
  if (error) return errorJson(400, "invalid_file", error);
  if (!p.data.commit) return Response.json({ preview: await previewImport(p.data.kind, items) });
  const res = await commitImport(p.data.kind, items, user.email, { approveWithSource: p.data.approveWithSource });
  console.info(`[knowledge] Import ${p.data.kind} durch Admin: ${res.created} neu, ${res.updated} ergänzt`);
  return Response.json(res);
}
