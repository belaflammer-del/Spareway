import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { savedFor } from "@/lib/akte/savings";
import type { OutcomeData } from "@/lib/akte/schemas";
import { getCurrentUser } from "@/lib/auth/session";
import { getDemoReport } from "@/lib/demo";
import { formatEur, PRICE_RATING_LABELS, RECOMMENDATION_LABELS } from "@/lib/domain/labels";
import type { AnalysisReport } from "@/lib/domain/schemas";
import { errorJson, rateLimit } from "@/lib/http";
import { showcaseFor } from "@/lib/showcase/assets";
import { getStore } from "@/lib/store";
import type { ModuleRecord } from "@/lib/store/akte-types";
import { toDataUrl } from "@/lib/uploads/service";

export const runtime = "nodejs";

const FORMATS = { story: [1080, 1920], post: [1080, 1350], square: [1080, 1080] } as const;
const font = (w: string) => readFile(path.join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans", `Geist-${w}.ttf`));
/** Bilder für die Grafik einheitlich als PNG einbetten (WebP wird vom Renderer nicht unterstützt). */
async function png(buf: Buffer, max = 900): Promise<string> {
  const sharp = (await import("sharp")).default;
  const out = await sharp(buf).resize({ width: max, height: max, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return `data:image/png;base64,${out.toString("base64")}`;
}
const asset = async (p: string) => png(await readFile(path.join(process.cwd(), "public", p)));
const TONE = (s: number | null) => (s == null ? "#71717a" : s >= 70 ? "#4ade80" : s >= 50 ? "#fbbf24" : s >= 35 ? "#fb923c" : "#f87171");

/**
 * Teilbare Ergebnisgrafik – ausschließlich Berichtsdaten, keine Verkäufer-
 * oder Chatdaten. Eigenes Produktfoto nur auf ausdrücklichen Wunsch (photo=1).
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const fmt = (u.searchParams.get("format") ?? "story") as keyof typeof FORMATS;
  if (!(fmt in FORMATS)) return errorJson(400, "invalid_request", "Ungültiges Format");
  const [W, H] = FORMATS[fmt];
  let report: AnalysisReport | null = null;
  let saved = 0;
  let photo: string | undefined;
  const analysisId = u.searchParams.get("analysis");
  const demo = u.searchParams.get("demo");
  if (analysisId) {
    const user = await getCurrentUser();
    if (!user) return errorJson(401, "unauthorized", "Bitte melde dich an.");
    const rl = await rateLimit(`share-img:${user.id}`, 3600, 60);
    if (!rl.allowed) return errorJson(429, "rate_limited", "Zu viele Anfragen");
    const a = await getStore().getAnalysis(analysisId, user.id);
    if (!a?.report) return errorJson(404, "not_found", "Bericht nicht gefunden");
    report = a.report;
    const o = ((await getStore().listModules(analysisId, user.id, "outcome")) as ModuleRecord<OutcomeData>[]).at(-1);
    if (o) saved = savedFor(o.data);
    const ref = report.listing.images.find((i) => i.kind === "product_photo")?.ref;
    if (u.searchParams.get("photo") === "1" && ref) {
      const dataUrl = await toDataUrl(ref, [user.id]).catch(() => undefined);
      if (dataUrl) photo = await png(Buffer.from(dataUrl.split(",")[1], "base64"), 1080);
    }
  } else if (demo) {
    report = getDemoReport(demo);
  }
  if (!report) return errorJson(404, "not_found", "Bericht nicht gefunden");

  const l = report.listing;
  const title = (l.title ?? [l.brand, l.model].filter(Boolean).join(" ") ?? "Angebot").replace(/\s*\(Demo\)$/, "").slice(0, 70);
  const s = report.score.overall;
  const ten = s == null ? "–" : (Math.round(s) / 10).toLocaleString("de-DE", { minimumFractionDigits: 1 });
  const img = photo ?? (await asset(`${showcaseFor(l.category).src}-720.webp`));
  const tall = fmt === "story";
  const imgH = fmt === "story" ? 900 : fmt === "post" ? 520 : 400;
  const [regular, semibold] = await Promise.all([font("Regular"), font("SemiBold")]);
  const c = 2 * Math.PI * 92;

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#08090b", color: "#f5f5f7", fontFamily: "Geist", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="52" height="52" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="9" fill="#ffe33d" />
            <circle cx="14" cy="14" r="7.6" fill="none" stroke="#121211" strokeWidth="3" />
            <path d="M19.6 19.6 25 25" stroke="#121211" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M10.6 14.2l2.5 2.5 4.6-5" fill="none" stroke="#121211" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 600, letterSpacing: -1 }}>
            <span>DEAL</span>
            <span style={{ color: "#ffe33d" }}>-NIVO</span>
          </div>
          {report.isDemo && <div style={{ marginLeft: "auto", fontSize: 24, color: "#a78bfa", border: "1px solid #3b2f5c", borderRadius: 999, padding: "6px 16px" }}>Demo · fiktive Daten</div>}
        </div>
        <div style={{ display: "flex", height: imgH, marginTop: 40, alignItems: "center", justifyContent: "center", position: "relative", borderRadius: 32, overflow: "hidden", background: photo ? "#14161a" : "radial-gradient(60% 60% at 50% 50%, #1b1d22, #08090b)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img} alt="" style={{ width: photo ? "100%" : imgH * 0.95, height: photo ? "100%" : imgH * 0.95, objectFit: photo ? "cover" : "contain" }} />
          {!photo && <div style={{ position: "absolute", bottom: 18, right: 24, fontSize: 20, color: "#71717a" }}>Symbolbild</div>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 44 }}>
          <div style={{ fontSize: 24, color: "#71717a", letterSpacing: 3, textTransform: "uppercase" }}>Kaufcheck</div>
          <div style={{ fontSize: tall ? 56 : 48, fontWeight: 600, letterSpacing: -1.5, lineHeight: 1.1, marginTop: 10 }}>{title}</div>
          <div style={{ fontSize: 40, color: "#a1a1aa", marginTop: 10 }}>{formatEur(l.priceEur)}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 44, marginTop: tall ? 56 : 36 }}>
          <div style={{ width: 200, height: 200, position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="200" height="200" viewBox="0 0 200 200" style={{ position: "absolute", transform: "rotate(-90deg)" }}>
              <circle cx="100" cy="100" r="92" fill="none" stroke="#1b1d22" strokeWidth="6" />
              {s != null && <circle cx="100" cy="100" r="92" fill="none" stroke={TONE(s)} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c}`} strokeDashoffset={`${c * (1 - s / 100)}`} />}
            </svg>
            <div style={{ display: "flex", alignItems: "baseline" }}>
              <span style={{ fontSize: 66, fontWeight: 600, letterSpacing: -2 }}>{ten}</span>
              <span style={{ fontSize: 26, color: "#71717a", marginLeft: 8 }}>/10</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
            <div style={{ fontSize: 40, fontWeight: 600, color: TONE(s) }}>{RECOMMENDATION_LABELS[report.score.recommendation]}</div>
            <div style={{ fontSize: 30, color: "#a1a1aa" }}>{`Preis: ${PRICE_RATING_LABELS[report.market.rating]}`}</div>
            {saved > 0 && <div style={{ fontSize: 30, color: "#4ade80" }}>{`Gespart ggü. Angebot: ${formatEur(saved)}`}</div>}
          </div>
        </div>
        <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", fontSize: 24, color: "#71717a", borderTop: "1px solid #22252a", paddingTop: 28 }}>
          <span>Prüfe deinen Deal, bevor du kaufst.</span>
          <span style={{ color: "#ffe33d" }}>dealnivo.onrender.com</span>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: semibold, weight: 600, style: "normal" },
      ],
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
