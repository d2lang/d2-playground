import Alert from "./alert.js";
import QueryParams from "../lib/queryparams.js";

// Leave the engine unset so D2 can honor layout directives in the source.
let layout;

// Nightly and the bundled fallback can support different layouts.
async function retiredLayouts(d2) {
  const retired = new Map();
  if (!d2.validate) return retired;
  await Promise.all(
    ["Dagre", "ELK"].map(async (label) => {
      const name = label.toLowerCase();
      try {
        const report = await d2.validate("vars.d2-config.layout-engine: " + name);
        if (!report.valid) retired.set(name, label);
      } catch (err) {
        console.warn("Could not check for " + label + " support", err);
      }
    })
  );
  return retired;
}

async function init(compile, d2) {
  const retired = await retiredLayouts(d2);
  document.getElementById("layout-btn").addEventListener("click", toggleMenu);
  document.getElementById("layout-menu").addEventListener("mouseleave", hideMenu);

  let requested = QueryParams.get("layout")?.toLowerCase();
  if (retired.has(requested)) {
    const label = retired.get(requested);
    requested = "tala";
    QueryParams.set("layout", requested);
    Alert.show(
      `This link selected ${label}, which has been retired. Showing the diagram with TALA.`,
      8000,
      "success"
    );
  }

  for (const el of Array.from(document.getElementsByClassName("layout-menu-item"))) {
    const name = el.textContent.toLowerCase();
    if (retired.has(name)) {
      el.remove();
      continue;
    }
    if (name === requested) select(el);
    el.addEventListener("click", () => {
      select(el);
      if (layout) QueryParams.set("layout", layout);
      else QueryParams.del("layout");
      hideMenu();
      compile();
    });
  }
  if (requested && !layout) QueryParams.del("layout");
}

function select(el) {
  const name = el.textContent.toLowerCase();
  layout = name === "auto" ? undefined : name;
  document.getElementById("current-layout").textContent = el.textContent;
}

function toggleMenu() {
  const menu = document.getElementById("layout-menu");
  if (menu.style.display == "none") {
    menu.style.display = "block";
  } else {
    menu.style.display = "none";
  }
}

function hideMenu() {
  document.getElementById("layout-menu").style.display = "none";
}

function getLayout() {
  return layout;
}

export default {
  init,
  getLayout,
};
