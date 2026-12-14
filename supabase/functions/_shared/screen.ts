// Numeric screen (v1.2): ~20 rated items answered before the conversation. Each score becomes an
// evidence row on its construct, and the lowest scores become the conversation's focus list.

import type {
  ActiveConstruct,
  ConstructEvidenceInsert,
  Language,
  ScreenItemRow,
  Severity,
} from "./types.ts";
import { MAX_FOCUS_CONSTRUCTS } from "./tracker.ts";

export const SCREEN_MIN = 0;
export const SCREEN_MAX = 10;
/** Scores at or below this are "a problem" and qualify for focus. */
export const SCREEN_FOCUS_THRESHOLD = 6;
/** Always talk about at least this many areas, even when every score is high. */
export const SCREEN_MIN_FOCUS = 3;

export function severityForScore(score: number): Severity {
  if (score <= 3) return "severe";
  if (score <= 5) return "moderate";
  if (score <= 7) return "mild";
  return "none";
}

export function validateScores(
  raw: Record<string, unknown> | undefined,
  items: ScreenItemRow[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const v = raw?.[item.id];
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
    if (!Number.isInteger(n) || n < SCREEN_MIN || n > SCREEN_MAX) {
      throw new Error(
        `Missing or invalid score for ${item.id} (integer ${SCREEN_MIN}–${SCREEN_MAX})`,
      );
    }
    out[item.id] = n;
  }
  return out;
}

export function itemText(item: ScreenItemRow, language: Language): string {
  return language === "es" ? item.text_es : item.text_en;
}

/** One evidence row per item. The "quote" is the rating itself, which is the patient's own input. */
export function evidenceForScreen(
  sessionId: string,
  items: ScreenItemRow[],
  scores: Record<string, number>,
  language: Language,
): ConstructEvidenceInsert[] {
  return items.map((item) => {
    const score = scores[item.id];
    return {
      session_id: sessionId,
      message_id: null,
      construct_id: item.construct_id,
      patient_quote: `${score}/10 — ${itemText(item, language)}`,
      quote_gloss_en: `${score}/10 — ${item.text_en}`,
      severity: severityForScore(score),
      confidence: 0.9,
      interference: [],
      note: "numeric screen",
      superseded_by: null,
      facets: [],
      triage_item: `screen:${item.id}`,
    };
  });
}

/** v1.5: areas rated this low or lower must each be asked about before the conversation ends. */
export const SCREEN_REQUIRED_MAX = 3;
/** Kept for callers that still refer to the v1.3 name; same threshold. */
export const SCREEN_OUTSIDE_DOMAIN_THRESHOLD = SCREEN_REQUIRED_MAX;

export interface ScreenPlan {
  /** What the conversation goes into, in order. */
  focus: string[];
  /** The subset rated ≤ SCREEN_REQUIRED_MAX: never capped, and the session cannot end without them. */
  required: string[];
}

/**
 * v1.5 focus from the numeric screen.
 * 1. Clinician focus constructs first.
 * 2. Every area rated 3 or lower ("required"), domains of interest first, then lowest score. Never
 *    capped: the conversation must reach all of them.
 * 3. Top-ups rated 4–6 (not required): with domains of interest, every such area inside them up to
 *    MAX focus and none outside; without, only until there are three areas to talk about. If that is
 *    still short of three, the lowest-rated remaining (inside the domains, when chosen).
 */
export function planFromScreen(
  items: ScreenItemRow[],
  scores: Record<string, number>,
  active: ActiveConstruct[],
  max = MAX_FOCUS_CONSTRUCTS,
  /** Every construct id in the map; screened constructs outside the diagnosis set still count. */
  mapIds: ReadonlySet<string> | null = null,
  domains: { of: ReadonlyMap<string, string>; preferred: readonly string[] } | null = null,
): ScreenPlan {
  const allowed = mapIds ?? new Set(active.map((c) => c.id));
  const clinician = active.filter((c) => c.focus).map((c) => c.id);
  const byConstruct = new Map<string, number>();
  for (const item of items) {
    if (!allowed.has(item.construct_id)) continue;
    const s = scores[item.id];
    if (typeof s !== "number") continue;
    const prev = byConstruct.get(item.construct_id);
    if (prev === undefined || s < prev) byConstruct.set(item.construct_id, s);
  }
  const preferred = new Set(domains?.preferred ?? []);
  const inDomain = (id: string) => preferred.has(domains?.of.get(id) ?? "");
  const ranked = [...byConstruct.entries()]
    .map(([id, score]) => ({ id, score, dom: inDomain(id) }))
    .sort((a, b) => Number(b.dom) - Number(a.dom) || a.score - b.score);

  const required = ranked.filter((r) => r.score <= SCREEN_REQUIRED_MAX).map((r) => r.id);
  const focus = [...new Set([...clinician, ...required])];
  const add = (id: string) => {
    if (!focus.includes(id)) focus.push(id);
  };
  // With domains of interest, top-ups come only from inside them; outside, only required areas.
  const pool = preferred.size > 0 ? ranked.filter((r) => r.dom) : ranked;
  const topUps = pool.filter((r) =>
    r.score > SCREEN_REQUIRED_MAX && r.score <= SCREEN_FOCUS_THRESHOLD
  );
  if (preferred.size > 0) {
    for (const r of topUps) if (focus.length < max) add(r.id);
  }
  for (const r of topUps) if (focus.length < SCREEN_MIN_FOCUS) add(r.id);
  const lowestFirst = [...pool].sort((a, b) => a.score - b.score);
  for (const r of lowestFirst) if (focus.length < SCREEN_MIN_FOCUS) add(r.id);
  return { focus, required };
}

/** The focus list alone (see planFromScreen). */
export function focusFromScreen(
  items: ScreenItemRow[],
  scores: Record<string, number>,
  active: ActiveConstruct[],
  max = MAX_FOCUS_CONSTRUCTS,
  mapIds: ReadonlySet<string> | null = null,
  domains: { of: ReadonlyMap<string, string>; preferred: readonly string[] } | null = null,
): string[] {
  return planFromScreen(items, scores, active, max, mapIds, domains).focus;
}

/** Lines for the system prompt: what was rated, lowest first, with the score. */
export function renderScreenForPrompt(
  items: ScreenItemRow[],
  scores: Record<string, number>,
  language: Language,
): string {
  const rows = items
    .map((i) => ({ i, s: scores[i.id] }))
    .filter((r) => Number.isFinite(r.s))
    .sort((a, b) => a.s - b.s)
    .map((r) => `- ${r.i.construct_id}: ${r.s}/10 — ${itemText(r.i, language)}`);
  return [
    "## Numeric screen (0 = worst, 10 = best), lowest first",
    ...rows,
    "Use these to know where to start and how serious each area is. Start with the lowest. " +
    "Do not read numbers back to the patient; talk about what they rated low in plain words.",
  ].join("\n");
}
