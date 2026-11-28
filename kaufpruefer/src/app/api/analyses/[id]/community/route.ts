import { z } from "zod";
import { akteRoute, readJson } from "@/lib/api/akte-route";
import { CommunityError, deleteMyCommunityData, getMyReport, submitReport } from "@/lib/community/service";
import { CommunityReportInputSchema, FeedbackInputSchema } from "@/lib/community/schemas";
import { errorJson } from "@/lib/http";

export const runtime = "nodejs";

const wrap = async (fn: () => Promise<Response>) => {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof CommunityError) return errorJson(e.code === "not_found" ? 404 : e.code === "disabled" ? 503 : 429, e.code, e.message);
    throw e;
  }
};

export async function GET(_req: Request, ctx: RouteContext<"/api/analyses/[id]/community">) {
  return akteRoute("community-get", 300, async (u) => Response.json(await getMyReport(u.id, (await ctx.params).id)));
}

/** Freiwilliger Kaufbericht (+ optional KI-Feedback). Nur mit ausdrücklicher Zustimmung. */
export async function POST(req: Request, ctx: RouteContext<"/api/analyses/[id]/community">) {
  return akteRoute("community-post", 30, async (u) =>
    wrap(async () => {
      const p = z.object({ report: CommunityReportInputSchema, feedback: FeedbackInputSchema.optional() }).safeParse(await readJson(req));
      if (!p.success) return errorJson(400, "invalid_request", p.error.issues.some((i) => i.path.includes("consent")) ? "Bitte stimme der Speicherung zu." : "Ungültige Angaben");
      const { id } = await ctx.params;
      await submitReport(u.id, id, p.data.report, p.data.feedback);
      return Response.json(await getMyReport(u.id, id));
    }),
  );
}

/** Widerruf für diesen Kaufbericht: Bericht und Feedback löschen. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/analyses/[id]/community">) {
  return akteRoute("community-del", 60, async (u) => Response.json({ deleted: await deleteMyCommunityData(u.id, (await ctx.params).id) }));
}
