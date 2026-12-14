import { assertEquals, assertThrows } from "@std/assert";
import {
  evidenceForScreen,
  focusFromScreen,
  planFromScreen,
  renderScreenForPrompt,
  severityForScore,
  validateScores,
} from "./screen.ts";
import type { ActiveConstruct, ScreenItemRow } from "./types.ts";

const item = (id: string, construct_id: string, sort_order: number): ScreenItemRow => ({
  id,
  population: "adult",
  construct_id,
  domain: "facial",
  text_en: `How is ${id}?`,
  text_es: `¿Cómo está ${id}?`,
  low_en: "Bad",
  high_en: "Good",
  low_es: "Mal",
  high_es: "Bien",
  sort_order,
  active: true,
});
const items = [
  item("a", "appearance.overall", 1),
  item("b", "appearance.nose", 2),
  item("c", "appearance.eyes", 3),
  item("d", "psych.mood", 4),
  item("e", "function.breathing", 5),
];
const active = items.map((i, n) => ({ id: i.construct_id, focus: n === 3 } as ActiveConstruct));

Deno.test("severityForScore bands", () => {
  assertEquals([0, 3, 4, 5, 6, 7, 8, 10].map(severityForScore), [
    "severe",
    "severe",
    "moderate",
    "moderate",
    "mild",
    "mild",
    "none",
    "none",
  ]);
});

Deno.test("validateScores requires every item as an integer 0–10", () => {
  assertEquals(validateScores({ a: 3, b: "7", c: 10, d: 0, e: 5 }, items), {
    a: 3,
    b: 7,
    c: 10,
    d: 0,
    e: 5,
  });
  assertThrows(() => validateScores({ a: 3, b: 7, c: 10, d: 0 }, items));
  assertThrows(() => validateScores({ a: 11, b: 7, c: 10, d: 0, e: 5 }, items));
  assertThrows(() => validateScores({ a: 2.5, b: 7, c: 10, d: 0, e: 5 }, items));
});

Deno.test("focusFromScreen: clinician focus first, then everything rated ≤3, topped up to three", () => {
  // d is clinician focus (9). Only the nose is ≤3 (required); breathing (4) tops up to three areas.
  assertEquals(
    focusFromScreen(items, { a: 8, b: 2, c: 6, d: 9, e: 4 }, active),
    ["psych.mood", "appearance.nose", "function.breathing"],
  );
  // Nothing rated low: the clinician's area plus the lowest-rated until there are three.
  assertEquals(
    focusFromScreen(items, { a: 9, b: 8, c: 10, d: 9, e: 7 }, active),
    ["psych.mood", "function.breathing", "appearance.nose"],
  );
});

Deno.test("planFromScreen: every area rated ≤3 is required and never capped", () => {
  const many = Array.from({ length: 10 }, (_, n) => item(`i${n}`, `appearance.c${n}`, n + 1));
  const ids = new Set(many.map((i) => i.construct_id));
  const scores = Object.fromEntries(many.map((i, n) => [i.id, n % 4])); // 0,1,2,3,0,1,2,3,0,1
  const plan = planFromScreen(many, scores, [], 8, ids);
  assertEquals(plan.required.length, 10);
  assertEquals(plan.focus.length, 10); // the cap of 8 applies to top-ups, not required areas
  assertEquals(plan.required.slice(0, 3), ["appearance.c0", "appearance.c4", "appearance.c8"]);
  // A 4 is not required.
  const one = planFromScreen(
    items,
    { a: 4, b: 3, c: 9, d: 9, e: 9 },
    [],
    8,
    new Set(items.map((i) => i.construct_id)),
  );
  assertEquals(one.required, ["appearance.nose"]);
  assertEquals(one.focus[0], "appearance.nose");
});

Deno.test("evidenceForScreen tags rows so triage counts as answered", () => {
  const rows = evidenceForScreen("s1", items, { a: 3, b: 7, c: 10, d: 0, e: 5 }, "es");
  assertEquals(rows.length, 5);
  assertEquals(rows[0].triage_item, "screen:a");
  assertEquals(rows[0].severity, "severe");
  assertEquals(rows[0].patient_quote, "3/10 — ¿Cómo está a?");
  assertEquals(rows[0].quote_gloss_en, "3/10 — How is a?");
});

Deno.test("renderScreenForPrompt lists lowest first", () => {
  const text = renderScreenForPrompt(items, { a: 8, b: 2, c: 6, d: 9, e: 4 }, "en");
  const order = text.split("\n").filter((l) => l.startsWith("- ")).map((l) =>
    l.split(":")[0].slice(2)
  );
  assertEquals(order, [
    "appearance.nose",
    "function.breathing",
    "appearance.eyes",
    "appearance.overall",
    "psych.mood",
  ]);
});

Deno.test("focusFromScreen with domains of interest: inside first, outside only when very low", () => {
  const of = new Map([
    ["appearance.overall", "appearance"],
    ["appearance.nose", "appearance"],
    ["appearance.eyes", "appearance"],
    ["psych.mood", "psychological"],
    ["function.breathing", "function"],
  ]);
  const plain = active.map((c) => ({ ...c, focus: false }));
  // Function is the domain of interest. Mood (2) is outside it but rated ≤3, so it is required and
  // comes first; breathing (5) is inside the domain; the nose (4) is outside and not ≤3, so it is left out.
  assertEquals(
    focusFromScreen(items, { a: 9, b: 4, c: 9, d: 2, e: 5 }, plain, undefined, null, {
      of,
      preferred: ["function"],
    }),
    ["psych.mood", "function.breathing"],
  );
  // Appearance of interest with nothing low inside it: still the lowest three within the domain.
  assertEquals(
    focusFromScreen(items, { a: 9, b: 8, c: 10, d: 9, e: 9 }, plain, undefined, null, {
      of,
      preferred: ["appearance"],
    }),
    ["appearance.nose", "appearance.overall", "appearance.eyes"],
  );
  // No domains chosen → unchanged behaviour.
  assertEquals(
    focusFromScreen(items, { a: 9, b: 4, c: 9, d: 2, e: 5 }, plain, undefined, null, {
      of,
      preferred: [],
    }),
    ["psych.mood", "appearance.nose", "function.breathing"],
  );
});
