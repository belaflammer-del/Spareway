import "server-only";
import { akteRoute } from "../api/akte-route";
import type { SessionUser } from "../auth/session";
import { errorJson } from "../http";
import { NegotiationError } from "./service";

/** Rahmen für Verhandlungs-Routen: Anmeldung, Rate-Limit, verständliche Fehler. */
export function negotiationRoute(key: string, perHour: number, fn: (u: SessionUser) => Promise<Response>) {
  return akteRoute(key, perHour, async (u) => {
    try {
      return await fn(u);
    } catch (e) {
      if (e instanceof NegotiationError) return errorJson(e.code === "not_found" ? 404 : e.code === "disabled" ? 503 : e.code === "limit" ? 429 : 422, e.code, e.message);
      throw e;
    }
  });
}
