import { assertEquals } from "@std/assert";
import { createReplyFilter } from "./reply_filter.ts";

function run(chunks: string[]) {
  const out: string[] = [];
  const f = createReplyFilter((t) => out.push(t));
  for (const c of chunks) f.push(c);
  f.end();
  return { seen: out.join(""), text: f.text, dropped: f.dropped };
}

Deno.test("reply filter: strips a leaked reasoning line (the field-test case)", () => {
  const r = run([
    "Earlier reasoning: Skipping that line about hurting ",
    "themselves comment - not present here, fine.\n\nThat's really tough",
    " to hear, and not okay. Does this happen a lot?",
  ]);
  assertEquals(r.seen, "That's really tough to hear, and not okay. Does this happen a lot?");
  assertEquals(r.text, r.seen);
});

Deno.test("reply filter: strips Note:/Thinking: prefixes in one chunk", () => {
  assertEquals(
    run(["Note: patient is a teen.\nHow are things at school?"]).seen,
    "How are things at school?",
  );
  assertEquals(run(["Thinking (internal): keep it short\n\nHi!"]).seen, "Hi!");
});

Deno.test("reply filter: ordinary replies pass through unchanged, even with a colon later", () => {
  const msg =
    "Thanks for telling me that. Here is what I heard: the bump bothers you most in photos.";
  assertEquals(run([msg.slice(0, 10), msg.slice(10, 30), msg.slice(30)]).seen, msg);
  assertEquals(run(["Hi Sam!"]).seen, "Hi Sam!");
  assertEquals(
    run(["Notice how you feel when you smile — does it change?"]).seen,
    "Notice how you feel when you smile — does it change?",
  );
});
