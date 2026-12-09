import Alert from "./alert.js";
import Editor from "./editor.js";

import QueryParams from "../lib/queryparams";

// Undefined lets the loaded D2 runtime honor the source and its own default.
let layout;

function init() {
  document.getElementById("layout-btn").addEventListener("click", toggleMenu);
  document.getElementById("layout-menu").addEventListener("mouseleave", hideMenu);

  for (const el of document.getElementsByClassName("layout-menu-item")) {
    el.addEventListener("click", changeLayout);
  }

  readQueryParam();
}

function readQueryParam() {
  const paramLayout = QueryParams.get("layout");
  if (!paramLayout) {
    return;
  }

  let value = paramLayout.toLowerCase();
  if (value === "dagre") {
    value = "tala";
    QueryParams.set("layout", value);
    Alert.show(
      "This link selected Dagre, which has been retired. Showing the diagram with TALA. You can also choose ELK.",
      10000
    );
  }

  for (const el of document.getElementsByClassName("layout-menu-item")) {
    if (value === el.dataset.layout) {
      selectLayout(el);
      return;
    }
  }
  QueryParams.del("layout");
}

function selectLayout(el) {
  layout = el.dataset.layout || undefined;
  document.getElementById("current-layout").textContent = el.textContent;
}

function changeLayout(e) {
  selectLayout(e.currentTarget);
  if (layout) QueryParams.set("layout", layout);
  else QueryParams.del("layout");
  hideMenu();
  if (Editor.getDiagramSVG()) {
    Editor.compile();
  }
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
