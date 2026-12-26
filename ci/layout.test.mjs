import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { migrateLayoutLink } from "../src/js/modules/layout.js";

test("the editor has no layout selector", () => {
  const html = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /layout-btn|layout-menu|current-layout/);
});

for (const [layout, notice] of [
  [null],
  [""],
  ["unknown"],
  ["auto"],
  ["tala"],
  ["DaGrE", /Dagre.*TALA/],
  ["ElK", /ELK.*TALA/],
]) {
  test("shared link with layout " + JSON.stringify(layout), (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const location = new URL("https://play.d2lang.com/?script=a%2Bb%3D&theme=3&sketch=1");
    if (layout !== null) location.searchParams.set("layout", layout);
    const replaceState = t.mock.fn((_, __, search) => (location.search = search));
    globalThis.window = { location, history: { replaceState } };
    const message = {};
    const alert = { classList: { add() {}, remove() {} } };
    globalThis.document = {
      getElementById: (id) => (id === "notification-message" ? message : alert),
    };
    migrateLayoutLink();
    assert.equal(replaceState.mock.callCount(), layout === null ? 0 : 1);
    assert.deepEqual(Object.fromEntries(location.searchParams), {
      script: "a+b=",
      theme: "3",
      sketch: "1",
    });
    if (notice) assert.match(message.innerHTML, notice);
    else assert.equal(message.innerHTML, undefined);
  });
}
