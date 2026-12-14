// Drops leading meta-commentary ("Earlier reasoning: …", "Note: …") from a streamed reply before
// the patient sees it. A field test showed the model occasionally narrating its instructions at the
// start of a reply; anything it writes must be words meant for the patient.

const META =
  /^\s*\(?\s*(?:earlier |internal |private |my )?(?:reasoning|thinking|thoughts?|notes?|analysis|scratchpad|meta)\s*(?:\([^)\n]*\))?\s*:/i;
/** Hold back this much of a first line before deciding whether it is meta-commentary. */
const DECIDE_AFTER = 48;

export interface ReplyFilter {
  push(delta: string): void;
  end(): void;
  /** What was passed on to the patient. */
  readonly text: string;
  /** What was withheld. */
  readonly dropped: string;
}

export function createReplyFilter(emit: (text: string) => void): ReplyFilter {
  let state: "buffering" | "dropping" | "skipping_blank" | "passing" = "buffering";
  let buf = "";
  let kept = "";
  let dropped = "";
  const pass = (t: string) => {
    if (!t) return;
    kept += t;
    emit(t);
  };

  const push = (delta: string) => {
    let t = delta;
    while (t.length) {
      if (state === "passing") {
        pass(t);
        return;
      }
      if (state === "dropping") {
        const nl = t.indexOf("\n");
        if (nl === -1) {
          dropped += t;
          return;
        }
        dropped += t.slice(0, nl + 1);
        t = t.slice(nl + 1);
        state = "skipping_blank";
        continue;
      }
      if (state === "skipping_blank") {
        const ws = /^\s*/.exec(t)![0];
        dropped += ws;
        if (ws.length === t.length) return;
        t = t.slice(ws.length);
        state = "buffering";
        continue;
      }
      buf += t;
      t = "";
      // Meta-commentary announces itself with a colon early in the line; decide as soon as that
      // is possible so the first words reach the patient without a noticeable pause.
      const colon = buf.indexOf(":");
      if (
        buf.indexOf("\n") === -1 && buf.length < DECIDE_AFTER &&
        (colon === -1 || colon > DECIDE_AFTER)
      ) {
        return;
      }
      const held = buf;
      buf = "";
      if (META.test(held)) {
        state = "dropping";
        t = held;
        continue;
      }
      state = "passing";
      pass(held);
      return;
    }
  };

  const end = () => {
    if (state === "buffering" && buf) {
      if (META.test(buf)) dropped += buf;
      else pass(buf);
      buf = "";
    }
  };

  return {
    push,
    end,
    get text() {
      return kept;
    },
    get dropped() {
      return dropped;
    },
  };
}
