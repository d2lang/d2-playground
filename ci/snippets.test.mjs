// Run with node --test ci/*.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(
  new URL("../src/js/snippets/snippets.js", import.meta.url),
  "utf8"
);
// Read the same template literals as the browser without initializing the UI.
const snippets = runInNewContext(source.replace(/\binit\(\);\s*$/, "snippets;"));

// The card's pre-highlighted text is what Run and Copy actually use.
for (const { name, code, script } of snippets) {
  test(`${name} displays the source we ship`, () => {
    const displayed = code
      .replaceAll("<br>", "\n")
      .replace(/<\/?(?:pre|span)\b[^>]*>/g, "")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&")
      .trimEnd();
    assert.equal(displayed, script.trimEnd());
    assert.doesNotMatch(displayed, /\b(?:sql_table|primary_key|sequence_diagram|grid-(?:rows|columns|map|gap))\b/);
  });
}

test("Variables references the nested color", () => {
  const { script } = snippets.find(({ name }) => name === "Variables");
  assert.ok(script.includes("customer.style.fill: ${colors.primary}"));
});
