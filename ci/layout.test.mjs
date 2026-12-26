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
    classList: { add() {}, remove() {} },
    remove() {
      this.removed = true;
    },
    addEventListener(name, handler) {
      events[name] = handler;
    },
    click() {
      events.click();
    },
  };
}

for (const [query, expected, hasDagre = true, hasElk = true] of [
  ["", undefined],
  ["?layout=unknown", undefined],
  ["?layout=auto", undefined],
  ["?layout=dagre", "dagre"],
  ["?layout=ELK", "elk"],
  ["?layout=tala", "tala"],
  ["", undefined, false],
  ["?layout=DaGrE&theme=3&script=abc", "tala", false],
  ["?layout=ELK", "elk", false],
  ["?layout=unknown", undefined, false],
  ["", undefined, false, false],
  ["?layout=DaGrE&theme=3&script=abc", "tala", false, false],
  ["?layout=ElK&theme=3&script=abc", "tala", false, false],
  ["?layout=ElK&theme=3&script=abc", "tala", true, false],
  ["?layout=dagre", "dagre", true, false],
  ["?layout=tala", "tala", false, false],
  ["?layout=unknown", undefined, false, false],
]) {
  test(`layout selection for ${
    query || "a new diagram"
  } with Dagre=${hasDagre} and ELK=${hasElk}`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const location = new URL(query, "https://play.d2lang.com/");
    globalThis.window = {
      location,
      history: { replaceState: (_, __, search) => (location.search = search) },
    };
    const items = Array.from(html.matchAll(/layout-menu-item">([^<]+)</g), ([, name]) =>
      element(name)
    );
    const current = element(html.match(/id="current-layout"[^>]*>([^<]+)/)[1]);
    const notice = element("");
    const elements = { "current-layout": current, "notification-message": notice };
    globalThis.document = {
      getElementById: (id) => elements[id] ?? element(),
      getElementsByClassName: () => items,
    };
    const { default: Layout } = await import(
      `../src/js/modules/layout.js?dagre=${hasDagre}&elk=${hasElk}&${query}`
    );
    const calls = [];
    const validate = t.mock.fn(async (source) => ({
      valid: source.endsWith(": dagre") ? hasDagre : hasElk,
    }));
    await Layout.init(() => calls.push(Layout.getLayout()), { validate });
    assert.deepEqual(validate.mock.calls.map((call) => call.arguments[0]).sort(), [
      "vars.d2-config.layout-engine: dagre",
      "vars.d2-config.layout-engine: elk",
    ]);
    for (const [label, supported] of [
      ["Dagre", hasDagre],
      ["ELK", hasElk],
    ]) {
      const item = items.find((item) => item.textContent === label);
      assert.equal(!item.removed, supported);
    }
    const requested = new URLSearchParams(query).get("layout")?.toLowerCase();
    if (expected === "tala" && requested !== "tala") {
      assert.match(notice.innerHTML, requested === "elk" ? /ELK.*TALA/ : /Dagre.*TALA/);
      assert.equal(location.searchParams.get("theme"), "3");
      assert.equal(location.searchParams.get("script"), "abc");
    } else {
      assert.equal(notice.innerHTML, undefined);
    }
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
