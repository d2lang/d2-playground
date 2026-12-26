import Editor from "./modules/editor.js";

import WebTheme from "./modules/web_theme.js";
import Export from "./modules/export.js";
import Fullscreen from "./modules/fullscreen.js";
import Theme from "./modules/theme.js";
import Zoom from "./modules/zoom.js";
import Layout from "./modules/layout.js";
import Modal from "./modules/modal.js";
import Sketch from "./modules/sketch.js";
import Splitter from "./modules/splitter.js";

(async () => {
  await init();
})();

async function init() {
  WebTheme.init();
  Splitter.init();

  await initD2();

  // These init before editor, they read query params and set toggles, which editor reads for first compile
  Sketch.init();
  await Layout.init(Editor.compile, window.d2);
  Theme.init();

  await Editor.init();

  Export.init();
  Fullscreen.init();
  Zoom.init();
  Modal.init();

  const versionDOM = document.getElementById("hero-text-version");
  try {
    const [version, jsVersion] = await Promise.all([
      window.d2.version(),
      window.d2.jsVersion(),
    ]);
    versionDOM.textContent = `d2 version: ${version} | d2.js version: ${jsVersion}`;
  } catch (err) {
    console.warn("Could not get D2 version:", err);
  }

  // TODO defer load hero images all the way here

  // Make Editor available globally for snippets
  window.D2Editor = Editor;
}

async function initD2() {
  try {
    window.d2 = await loadD2();
    unlockCompileBtn();
  } catch (err) {
    console.error("D2: Failed to initialize D2 instance", err);
    throw err;
  }
}

async function loadD2() {
  if (ENV === "PRODUCTION") {
    try {
      return await startD2(
        await import("https://unpkg.com/@d2lang/d2@nightly/dist/browser/index.js")
      );
    } catch (err) {
      console.warn("D2: Nightly failed to load. Using the local fallback.", err);
      return startD2(await import("/build/d2-fallback.js"));
    }
  } else {
    return startD2(await import("@d2lang/d2"));
  }
}

async function startD2({ D2 }) {
  const d2 = new D2();
  try {
    await d2.ready;
    return d2;
  } catch (err) {
    await d2.dispose();
    throw err;
  }
}

function unlockCompileBtn() {
  document.getElementById("compile-btn").classList.remove("btn-disabled");
}
