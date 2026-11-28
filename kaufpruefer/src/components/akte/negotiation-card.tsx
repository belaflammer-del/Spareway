"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, HandCoins, ImagePlus, MessageSquareReply, ShieldAlert, Sparkles, Wand2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Spinner } from "@/components/ui/misc";
import { haptic } from "@/lib/client/haptics";
import { uploadFiles } from "@/lib/client/jobs";
import { formatEur } from "@/lib/domain/labels";
import { STYLES, STYLE_LABELS, type NegotiationData, type ReplyAnalysis, type Strategy, type Style } from "@/lib/negotiation/schemas";
import { cn } from "@/lib/utils";

interface State {
  data: NegotiationData | null;
  strategy: Strategy;
  scenarios: { key: string; label: string; text: string; note?: string }[];
  limits: { drafts: number; replies: number; uploads: number };
  aiAvailable: boolean;
}

const ADVICE: Record<ReplyAnalysis["advice"], { label: string; tone: "good" | "info" | "warn" | "bad" | "neutral" }> = {
  continue: { label: "Weiter verhandeln", tone: "info" },
  accept: { label: "Annehmen sinnvoll", tone: "good" },
  pause: { label: "Abwarten / einmal nachfassen", tone: "neutral" },
  walk_away: { label: "Lieber nicht weiter", tone: "bad" },
  clarify: { label: "Erst klären", tone: "warn" },
};
const POSITION: Record<ReplyAnalysis["position"], string> = {
  rejects: "lehnt ab",
  counter: "Gegenangebot",
  accepts: "stimmt zu",
  other_buyers: "verweist auf andere Interessenten",
  quick_deal: "bietet schnellen Deal",
  new_defects: "nennt Mängel",
  deposit: "verlangt Anzahlung",
  question: "stellt eine Frage",
  unclear: "unklar",
};

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          haptic("tap");
          setTimeout(() => setOk(false), 1500);
        } catch {
          toast.error("Kopieren nicht möglich – bitte markieren und kopieren.");
        }
      }}
    >
      {ok ? <Check /> : <Copy />} {ok ? "Kopiert" : "Kopieren"}
    </Button>
  );
}

export function NegotiationCard({ analysisId }: { analysisId: string }) {
  const [st, setSt] = useState<State | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [ceiling, setCeiling] = useState("");
  const base = `/api/analyses/${analysisId}/negotiation`;

  async function call(key: string, url: string, body?: unknown) {
    setBusy(key);
    try {
      const res = await fetch(url, { method: body === undefined ? "GET" : "POST", headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error?.message ?? "Fehler");
      setSt(j);
      if (j.strategy?.ceilingEur != null) setCeiling(String(Math.round(j.strategy.ceilingEur)));
      return j as State;
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!st)
    return (
      <section id="s-negotiation" className="scroll-mt-20 rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2"><HandCoins className="size-4" /></span>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">Preis verhandeln</h3>
            <p className="text-sm text-muted">Zielpreis, Erstangebot und fertige Nachrichten – auf Basis deines Berichts.</p>
          </div>
          <Button size="sm" onClick={async () => { const j = await call("open", base); if (j && !j.data) await call("start", base, {}); }} disabled={busy != null}>
            {busy ? <Spinner /> : "Starten"}
          </Button>
        </div>
      </section>
    );

  const s = st.strategy;
  const d = st.data;
  const draft = d?.drafts.at(-1);
  const style: Style = d?.style ?? "friendly";
  const lastSeller = d ? [...d.messages].reverse().find((m) => m.role === "seller") : undefined;
  return (
    <section id="s-negotiation" className="scroll-mt-20 space-y-4 rounded-2xl border border-accent/40 bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent/20 text-accent"><HandCoins className="size-4" /></span>
        <h3 className="flex-1 font-semibold">Preis verhandeln</h3>
        <Badge tone={s.basis === "data" ? "good" : s.basis === "assumption" ? "warn" : "neutral"}>{s.basis === "data" ? "datenbasiert" : s.basis === "assumption" ? "Annahme" : "keine Zahlen"}</Badge>
      </div>

      {s.safety.length > 0 && (
        <div className="space-y-1 rounded-xl border border-bad/40 bg-bad-soft/40 p-3 text-sm">
          {s.safety.map((x) => <p key={x} className="flex gap-2"><ShieldAlert className="mt-0.5 size-4 shrink-0 text-bad" /> {x}</p>)}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Angebotspreis", s.askingEur != null ? formatEur(s.askingEur) : "–"],
          ["Möglicher Zielpreis", s.target ? (s.target.low === s.target.high ? formatEur(s.target.low) : `${formatEur(s.target.low)}–${formatEur(s.target.high)}`) : "–"],
          ["Erstangebot", s.openingEur != null ? formatEur(s.openingEur) : "–"],
          ["Deine Obergrenze", s.ceilingEur != null ? formatEur(s.ceilingEur) : "–"],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-surface-2 p-2.5">
            <p className="text-[11px] text-muted">{l}</p>
            <p className="tabular font-bold">{v}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">{s.explanation} Keine garantierte Ersparnis – eine Orientierung.</p>
      {s.assumptions.length > 0 && <ul className="space-y-0.5 text-xs text-warn">{s.assumptions.map((a) => <li key={a}>· {a}</li>)}</ul>}

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = Number(ceiling.replace(/\./g, "").replace(",", "."));
          call("ceiling", base, { ceilingEur: Number.isFinite(v) && v > 0 ? v : null });
        }}
      >
        <div className="grid flex-1 gap-1">
          <Label htmlFor="ceil" className="text-xs">Persönliche Obergrenze (nur für dich, wird nie genannt)</Label>
          <Input id="ceil" inputMode="numeric" value={ceiling} onChange={(e) => setCeiling(e.target.value)} />
        </div>
        <Button size="sm" variant="outline" disabled={busy != null}>Übernehmen</Button>
      </form>

      {s.args.length > 0 && (
        <details className="rounded-xl bg-surface-2/60 p-3 text-sm" open>
          <summary className="cursor-pointer font-medium">Argumente ({s.args.length}) – alle belegt</summary>
          <ul className="mt-2 space-y-1.5">
            {s.args.map((a) => (
              <li key={a.id}>
                {a.text} <span className="text-xs text-muted">· {a.source}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {s.questions.length > 0 && (
        <details className="rounded-xl bg-surface-2/60 p-3 text-sm">
          <summary className="cursor-pointer font-medium">Sinnvolle Rückfragen</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{s.questions.map((q) => <li key={q}>{q}</li>)}</ul>
        </details>
      )}

      {/* Stil & Entwurf */}
      <div>
        <p className="mb-2 text-sm font-semibold">Nachricht an den Verkäufer</p>
        <div className="flex flex-wrap gap-1.5">
          {STYLES.map((k) => (
            <button key={k} type="button" aria-pressed={style === k} onClick={() => call("style", `${base}/draft`, { style: k })} disabled={busy != null} className={cn("rounded-full px-3 py-1 text-xs ring-1", style === k ? "bg-accent font-semibold text-accent-fg ring-accent" : "bg-surface text-muted ring-border")}>
              {STYLE_LABELS[k]}
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait">
          {draft && (
            <motion.div key={draft.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl border border-border-strong bg-surface p-4">
              <p className="t-label mb-2">Entwurf · nicht gesendet</p>
              <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed">{draft.text}</p>
              <p className="mt-2 text-[11px] text-subtle">{draft.basis === "ai" ? "KI-formuliert, geprüft auf belegte Inhalte" : "Vorlage"} · {STYLE_LABELS[draft.style]}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {([["short", "Kürzer"], ["friendly", "Freundlicher"], ["direct", "Direkter"]] as const).filter(([k]) => k !== draft.style).map(([k, l]) => (
                  <button key={k} type="button" disabled={busy != null} onClick={() => call("style", `${base}/draft`, { style: k })} className="rounded-full border border-border px-2.5 py-1 text-[12px] text-muted transition hover:border-border-strong hover:text-foreground disabled:opacity-50">
                    {l} formulieren
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <CopyBtn text={draft.text} />
                <Button size="sm" variant="ghost" onClick={() => call("sent", `${base}/message`, { text: draft.text, draftId: draft.id })} disabled={busy != null}><Check /> Habe ich gesendet</Button>
                <Button size="sm" variant="ghost" onClick={() => call("draft", `${base}/draft`, { style })} disabled={busy != null}><Wand2 /> Neue Variante</Button>
                {st.aiAvailable && <Button size="sm" variant="ghost" onClick={() => call("ai", `${base}/draft`, { style, useAi: true })} disabled={busy != null}>{busy === "ai" ? <Spinner /> : <Sparkles />} Natürlicher formulieren</Button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <p className="mt-2 text-[11px] text-muted">DEAL-NIVO verschickt nichts. Du kopierst die Nachricht und sendest sie selbst.</p>
      </div>

      {/* Verlauf */}
      {d && d.messages.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Verlauf</p>
          <ul className="space-y-2">
            {d.messages.map((m) => (
              <li key={m.id} className={cn("rounded-2xl p-3 text-sm", m.role === "me" ? "ml-8 rounded-br-md border border-accent/25 bg-accent-soft/50" : "mr-8 rounded-bl-md border border-border bg-surface-2")}>
                <p className="text-[11px] text-muted">{m.role === "me" ? "Du" : "Verkäufer"} · {new Date(m.at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}{m.source === "screenshot" ? " · aus Screenshot" : ""}</p>
                <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>
                {m.analysis && (
                  <div className="mt-2.5 space-y-1 rounded-xl border-l-2 border-accent bg-surface px-3 py-2 text-xs">
                    <p className="t-label !text-[10px]">DEAL-NIVO Einschätzung · keine Nachricht</p>
                    <p className="flex flex-wrap items-center gap-1.5">
                      <Badge>{POSITION[m.analysis.position]}{m.analysis.counterOfferEur != null ? `: ${formatEur(m.analysis.counterOfferEur)}` : ""}</Badge>
                      <Badge tone={ADVICE[m.analysis.advice].tone}>{ADVICE[m.analysis.advice].label}</Badge>
                    </p>
                    <p className="text-muted">{m.analysis.reasoning}</p>
                    {m.analysis.safetyFlags.map((f) => <p key={f} className="flex gap-1 text-bad"><ShieldAlert className="size-3.5 shrink-0" /> {f}</p>)}
                    {m.analysis.newInfo.map((f) => <p key={f}>· {f}</p>)}
                    {m.analysis.contradictions.map((f) => <p key={f} className="text-warn">· Widerspruch: {f}</p>)}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Antwort des Verkäufers */}
      <div className="rounded-xl border border-dashed border-border p-3">
        <Label htmlFor="reply" className="flex items-center gap-1.5 text-sm"><MessageSquareReply className="size-4" /> Antwort des Verkäufers hinzufügen</Label>
        <Textarea id="reply" rows={3} className="mt-2" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="z. B. „Unter 18.000 € gehe ich nicht.“" />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" disabled={busy != null || reply.trim().length < 2} onClick={() => call("reply", `${base}/reply`, { text: reply, useAi: st.aiAvailable }).then((j) => j && setReply(""))}>
            {busy === "reply" ? <Spinner /> : "Auswerten"}
          </Button>
          {st.aiAvailable && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm text-muted ring-1 ring-border hover:text-foreground">
              <ImagePlus className="size-4" /> Screenshot
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={async (e) => {
                  const files = Array.from(e.target.files ?? []).slice(0, 3);
                  if (!files.length) return;
                  setBusy("reply");
                  try {
                    const ids = await uploadFiles(files);
                    await call("reply", `${base}/reply`, { imageIds: ids, text: reply || undefined, useAi: true });
                    setReply("");
                  } catch (err) {
                    toast.error((err as Error).message);
                    setBusy(null);
                  }
                }}
              />
            </label>
          )}
        </div>
        {lastSeller?.analysis && <p className="mt-2 text-xs text-muted">Ein passender Antwortvorschlag steht oben bei „Nachricht an den Verkäufer“.</p>}
      </div>

      {/* Szenarien */}
      <details className="rounded-xl bg-surface-2/60 p-3 text-sm">
        <summary className="cursor-pointer font-medium">Vorbereitet sein: typische Reaktionen</summary>
        <ul className="mt-2 space-y-3">
          {st.scenarios.map((x) => (
            <li key={x.key}>
              <p className="font-medium">{x.label}</p>
              {x.note && <p className={cn("text-xs", x.key === "deposit" ? "text-bad" : "text-muted")}>{x.note}</p>}
              <p className="mt-1 whitespace-pre-wrap rounded-lg bg-surface p-2 text-xs">{x.text}</p>
              <div className="mt-1"><CopyBtn text={x.text} /></div>
            </li>
          ))}
        </ul>
      </details>
      {d && <p className="text-[11px] text-muted">Genutzt: {d.usage.drafts}/{st.limits.drafts} Entwürfe · {d.usage.replies}/{st.limits.replies} Antworten · {d.usage.uploads}/{st.limits.uploads} Screenshots</p>}
    </section>
  );
}
