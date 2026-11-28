"use server";
/** Admin: Wissensdatenbank, Feature-Flags und V5-Grenzen. Alle Aktionen nur für Admins. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "../auth/session";
import { FEATURE_DEFAULTS, type FeatureKey } from "../config/features";
import { CategorySchema } from "../domain/schemas";
import { normalizeText } from "../knowledge/identify";
import { EntryTypeSchema, SourceClassSchema, type KnProduct, type KnSource, type KnVariant } from "../knowledge/model";
import { productNormKey } from "../knowledge/resolve";
import { createEntry, ensureBrand, invalidateKnowledgeCache, reviewEntry, updateEntry } from "../knowledge/service";
import { getStore } from "../store";
import { newId, nowIso } from "../utils";
import type { FormState } from "../auth/actions";

const base = "/admin/wissen";
const opt = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s === "" ? undefined : s;
};
const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[;,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);
const num = (v: FormDataEntryValue | null) => (opt(v) == null ? undefined : Number(String(v).replace(",", ".")));

export async function toggleFeatureAction(fd: FormData) {
  await requireAdmin();
  const key = String(fd.get("key")) as FeatureKey;
  if (!(key in FEATURE_DEFAULTS)) return;
  const cfg = await getStore().getConfig();
  const cur = cfg.features?.[key] ?? FEATURE_DEFAULTS[key];
  await getStore().setConfig({ features: { ...(cfg.features ?? {}), [key]: !cur } });
  revalidatePath(base);
}

const V5Form = z.object({
  finderSearchesPerDay: z.coerce.number().int().min(0).max(1000),
  finderAiParsesPerDay: z.coerce.number().int().min(0).max(200),
  finderSavedSearchesPerUser: z.coerce.number().int().min(0).max(100),
  finderRunIntervalHours: z.coerce.number().int().min(1).max(168),
  negotiationDrafts: z.coerce.number().int().min(0).max(100),
  negotiationReplies: z.coerce.number().int().min(0).max(100),
  negotiationUploads: z.coerce.number().int().min(0).max(50),
  negotiationAiCalls: z.coerce.number().int().min(0).max(200),
  negotiationMaxUsd: z.coerce.number().min(0).max(20),
  communityMinReports: z.coerce.number().int().min(2).max(1000),
});
export async function saveV5LimitsAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const p = V5Form.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  await getStore().setConfig({ v5: p.data });
  revalidatePath(base);
  return { ok: true, message: "Gespeichert." };
}

export async function reviewEntryAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = String(fd.get("id"));
  const decision = z.enum(["approved", "rejected", "outdated"]).parse(fd.get("decision"));
  try {
    await reviewEntry(id, decision, admin.email);
  } catch (e) {
    redirect(`${base}/eintrag/${encodeURIComponent(id)}?fehler=${encodeURIComponent((e as Error).message)}`);
  }
  revalidatePath(base, "layout");
  const back = opt(fd.get("back"));
  if (back?.startsWith("/admin/wissen")) redirect(back);
}

async function sourceFromForm(fd: FormData): Promise<string | undefined> {
  const existing = opt(fd.get("sourceId"));
  if (existing) return existing;
  const url = opt(fd.get("sourceUrl"));
  const title = opt(fd.get("sourceTitle"));
  if (!url && !title) return undefined;
  if (url && !/^https:\/\//.test(url)) throw new Error("Quellen-URL muss mit https:// beginnen");
  const store = getStore();
  if (url) {
    const hit = await store.tList<KnSource>("kn_sources", { eq: { url }, limit: 1 });
    if (hit[0]) return hit[0].id;
  }
  const s = await store.tInsert<KnSource>("kn_sources", {
    id: newId("kns"),
    title: title ?? url!,
    url,
    publisher: opt(fd.get("sourcePublisher")),
    sourceClass: SourceClassSchema.parse(opt(fd.get("sourceClass")) ?? "expert"),
    publishedAt: opt(fd.get("publishedAt")),
    license: opt(fd.get("license")),
    createdAt: nowIso(),
  });
  return s.id;
}

export async function saveEntryAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    const fields = {
      entryType: EntryTypeSchema.parse(fd.get("entryType")),
      title: z.string().trim().min(3).max(200).parse(fd.get("title")),
      detail: z.string().trim().min(3).max(2000).parse(fd.get("detail")),
      severity: z.enum(["low", "medium", "high"]).parse(fd.get("severity")),
      checkAdvice: opt(fd.get("checkAdvice")),
      costMinEur: num(fd.get("costMinEur")),
      costMaxEur: num(fd.get("costMaxEur")),
      costNote: opt(fd.get("costNote")),
      yearFrom: num(fd.get("yearFrom")),
      yearTo: num(fd.get("yearTo")),
      variantIds: fd.getAll("variantIds").map(String).filter(Boolean),
      sourceClass: SourceClassSchema.parse(fd.get("entrySourceClass")),
      confidence: z.enum(["high", "medium", "low"]).parse(fd.get("confidence")),
      publishedAt: opt(fd.get("publishedAt")),
    };
    if (fields.costMinEur != null && fields.costMaxEur != null && fields.costMinEur > fields.costMaxEur) return { error: "Kosten: Minimum größer als Maximum" };
    if ((fields.costMinEur != null || fields.costMaxEur != null || fields.entryType === "recall") && !opt(fd.get("sourceId")) && !opt(fd.get("sourceUrl")) && !opt(fd.get("sourceTitle")))
      return { error: "Kosten- und Rückrufangaben nur mit Quelle." };
    const sourceId = await sourceFromForm(fd);
    const id = opt(fd.get("id"));
    if (id) {
      await updateEntry(id, { ...fields, ...(sourceId ? { sourceId } : {}) }, admin.email);
      revalidatePath(base, "layout");
      return { ok: true, message: "Gespeichert – inhaltliche Änderungen an freigegebenen Einträgen gehen erneut in die Prüfung." };
    }
    const productId = z.string().min(1).parse(fd.get("productId"));
    await createEntry({ ...fields, productId, sourceId, status: "pending_review" }, admin.email);
    revalidatePath(base, "layout");
    return { ok: true, message: "Eintrag angelegt (Prüfung ausstehend)." };
  } catch (e) {
    return { error: e instanceof z.ZodError ? e.issues[0].message : (e as Error).message };
  }
}

export async function saveProductAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    const store = getStore();
    const id = opt(fd.get("id"));
    const fields = {
      family: z.string().trim().min(1).max(120).parse(fd.get("family")),
      generation: opt(fd.get("generation")),
      bodyStyle: opt(fd.get("bodyStyle")),
      displayName: opt(fd.get("displayName")),
      aliases: list(fd.get("aliases")),
      modelNumbers: list(fd.get("modelNumbers")),
      productionFrom: num(fd.get("productionFrom")),
      productionTo: num(fd.get("productionTo")),
      region: opt(fd.get("region")),
    };
    if (id) {
      const cur = await store.tGet<KnProduct>("kn_products", id);
      if (!cur) return { error: "Produkt nicht gefunden" };
      await store.tUpdate<KnProduct>("kn_products", id, { ...fields, displayName: fields.displayName ?? cur.displayName, verified: fd.get("verified") === "on", updatedAt: nowIso() });
      invalidateKnowledgeCache();
      revalidatePath(base, "layout");
      return { ok: true, message: "Gespeichert." };
    }
    const category = CategorySchema.parse(fd.get("category"));
    const brand = await ensureBrand(z.string().trim().min(1).max(80).parse(fd.get("brand")), category, opt(fd.get("parentBrand")));
    const normKey = productNormKey(category, brand.name, fields.family, fields.generation, fields.bodyStyle);
    if ((await store.tList<KnProduct>("kn_products", { eq: { normKey }, limit: 1 })).length) return { error: "Dieses Produkt existiert bereits (Duplikat)." };
    const p = await store.tInsert<KnProduct>("kn_products", {
      id: newId("knp"),
      category,
      brandId: brand.id,
      ...fields,
      displayName: fields.displayName ?? [brand.name, fields.family, fields.generation && `(${fields.generation})`, fields.bodyStyle].filter(Boolean).join(" "),
      specs: {},
      normKey,
      origin: "admin",
      verified: true,
      createdAt: nowIso(),
    });
    invalidateKnowledgeCache();
    void admin;
    redirect(`${base}/produkt/${p.id}`);
  } catch (e) {
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    return { error: e instanceof z.ZodError ? e.issues[0].message : (e as Error).message };
  }
}

export async function addVariantAction(fd: FormData) {
  await requireAdmin();
  const productId = String(fd.get("productId"));
  const name = z.string().trim().min(1).max(80).parse(fd.get("name"));
  const code = opt(fd.get("code"));
  const normKey = normalizeText(`${name} ${code ?? ""}`);
  const store = getStore();
  if (!(await store.tList<KnVariant>("kn_variants", { eq: { productId, normKey }, limit: 1 })).length) {
    const storage = num(fd.get("storageGb"));
    await store.tInsert<KnVariant>("kn_variants", {
      id: newId("knv"),
      productId,
      name,
      code,
      aliases: list(fd.get("aliases")),
      productionFrom: num(fd.get("productionFrom")),
      productionTo: num(fd.get("productionTo")),
      specs: storage ? { storageGb: storage } : {},
      normKey,
      createdAt: nowIso(),
    });
    invalidateKnowledgeCache();
  }
  revalidatePath(`${base}/produkt/${productId}`);
}

export async function deleteVariantAction(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id"));
  const productId = String(fd.get("productId"));
  await getStore().tDelete("kn_variants", { id, productId });
  invalidateKnowledgeCache();
  revalidatePath(`${base}/produkt/${productId}`);
}

/** Duplikat zusammenführen: Einträge & Varianten wandern zum führenden Produkt. */
export async function mergeProductAction(fd: FormData) {
  await requireAdmin();
  const from = String(fd.get("from"));
  const into = String(fd.get("into"));
  if (from === into) return;
  const store = getStore();
  const target = await store.tGet<KnProduct>("kn_products", into);
  if (!target || target.mergedInto) return;
  for (const e of await store.tList<{ id: string }>("kn_entries", { eq: { productId: from }, limit: 2000 })) await store.tUpdate("kn_entries", e.id, { productId: into, updatedAt: nowIso() } as never);
  for (const v of await store.tList<{ id: string }>("kn_variants", { eq: { productId: from }, limit: 2000 }))
    await store.tUpdate("kn_variants", v.id, { productId: into } as never).catch(() => undefined); // gleichnamige Variante existiert bereits
  await store.tUpdate<KnProduct>("kn_products", from, { mergedInto: into, updatedAt: nowIso() });
  invalidateKnowledgeCache();
  revalidatePath(base, "layout");
}

export async function moderateCommunityAction(fd: FormData) {
  const admin = await requireAdmin();
  const { moderateReport } = await import("../community/service");
  const status = z.enum(["approved", "rejected", "spam"]).parse(fd.get("status"));
  const trust = z.enum(["low", "normal", "high"]).optional().parse(opt(fd.get("trust")));
  await moderateReport(String(fd.get("id")), status, admin.email, trust);
  revalidatePath(base);
}
