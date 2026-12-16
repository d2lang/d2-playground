import QueryParams from "../lib/queryparams.js";

// Leave the engine unset so D2 can honor layout directives in the source.
let layout;

function init(compile) {
  document.getElementById("layout-btn").addEventListener("click", toggleMenu);
  document.getElementById("layout-menu").addEventListener("mouseleave", hideMenu);

  const requested = QueryParams.get("layout")?.toLowerCase();
  for (const el of document.getElementsByClassName("layout-menu-item")) {
    const name = el.textContent.toLowerCase();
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
