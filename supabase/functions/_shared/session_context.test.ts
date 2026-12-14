import { assertEquals } from "@std/assert";
import { isObserverFacet } from "./session_context.ts";

Deno.test("observer facets: parent/guardian observations are recognised, the child's own are not", () => {
  const yes = [
    { id: "guardian_view", label: "Whether the guardian's view matches what the child says" },
    { id: "trend", label: "Whether the guardian has noticed a change over recent months" },
    { id: "signs", label: "What the guardian sees: tears, withdrawal, anger, clinginess" },
  ];
  const no = [
    { id: "telling_adults", label: "Whether they tell a guardian or teacher" },
    { id: "reassurance", label: "Asking the guardian whether they look okay" },
    { id: "shape", label: "Shape of the eyes" },
  ];
  assertEquals(yes.map(isObserverFacet), [true, true, true]);
  assertEquals(no.map(isObserverFacet), [false, false, false]);
});
