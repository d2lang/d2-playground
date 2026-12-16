// Run with node --test ci/layout.test.mjs (Node.js 24).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");

function element(textContent) {
  const events = {};
  return {
    textContent,
    style: {},
    addEventListener(name, handler) {
      events[name] = handler;
    },
    click() {
      events.click();
    },
  };
}

for (const [query, expected] of [
  ["", undefined],
  ["?layout=unknown", undefined],
  ["?layout=auto", undefined],
  ["?layout=dagre", "dagre"],
  ["?layout=ELK", "elk"],
  ["?layout=tala", "tala"],
]) {
  test(`layout selection for ${query || "a new diagram"}`, async () => {
    const location = new URL(query, "https://play.d2lang.com/");
    globalThis.window = {
      location,
      history: { replaceState: (_, __, search) => (location.search = search) },
    };
    const items = Array.from(html.matchAll(/layout-menu-item">([^<]+)</g), ([, name]) =>
      element(name)
    );
    const current = element(html.match(/id="current-layout"[^>]*>([^<]+)/)[1]);
    globalThis.document = {
      getElementById: (id) => (id === "current-layout" ? current : element()),
      getElementsByClassName: () => items,
    };
    const { default: Layout } = await import(`../src/js/modules/layout.js${query}`);
    const calls = [];
    Layout.init(() => calls.push(Layout.getLayout()));
    assert.equal(Layout.getLayout(), expected);
    assert.equal(current.textContent.toLowerCase(), expected ?? "auto");
    assert.equal(location.searchParams.get("layout")?.toLowerCase(), expected);

    items.find((item) => item.textContent === "TALA").click();
    assert.equal(location.searchParams.get("layout"), "tala");
    items.find((item) => item.textContent === "Auto").click();
    assert.equal(location.searchParams.has("layout"), false);
    assert.equal(current.textContent, "Auto");
    assert.deepEqual(calls, ["tala", undefined]);
  });
}
