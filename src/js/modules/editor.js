import lightTheme from "../d2-vscode/themes/light-color-theme.json";
import darkTheme from "../d2-vscode/themes/dark-color-theme.json";

import * as monaco from "monaco-editor";
import { getLanguageProvider } from "../monaco/index.ts";

import WebTheme from "./web_theme.js";
import Theme from "./theme.js";
import Layout from "./layout.js";
import Sketch from "./sketch.js";
import Export from "./export.js";
import Zoom from "./zoom.js";
import Alert from "./alert.js";

import QueryParams from "../lib/queryparams";
import Stubs from "../lib/stubs";

const MAX_DIAGNOSTICS = 5;

let monacoEditor;
let monacoLineDecorators = [];
let diagnosticsRevision = 0;

let diagramSVG;

async function init() {
  const toggleThemeBtn = document.getElementById("btn-toggle-theme");
  toggleThemeBtn.addEventListener("click", async (e) => {
    WebTheme.toggleTheme();
    await switchMonaco(getCurrentTheme());
  });

  if (useMonaco()) {
    await initMonaco(getCurrentTheme());

    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", async (e) => {
        // when "theme" is set, system color theme is overriden
        if (!localStorage.getItem("theme")) {
          const newTheme = e.matches ? darkTheme : lightTheme;
          await switchMonaco(newTheme);
        }
      });
  } else {
    initTextArea();
  }

  attachListeners();
  await compile();
}

async function initMonaco(theme) {
  const editorEl = document.getElementById("editor-main");
  const provider = await getLanguageProvider(theme);
  const monacoTheme = {
    base:
      theme.type === "light"
        ? "vs"
        : theme.type === "dark"
        ? "vs-dark"
        : (() => {
            throw new Error(`Invalid theme type: ${theme.type}`);
          })(),
    inherit: true,
    rules: [],
    colors: theme.colors,
  };

  monaco.editor.defineTheme(String(theme.name).replace(/ /g, "-"), monacoTheme);
  theme.settings = theme.tokenColors;

  self.MonacoEnvironment = {
    getWorker: () => new Worker("/build/editor.worker.js"),
  };

  monacoEditor = monaco.editor.create(editorEl, {
    language: "d2",
    automaticLayout: true,
    contextmenu: true,
    theme: theme,
    tabSize: 2,
    autoIndent: "full",
    minimap: {
      enabled: false,
    },
    scrollbar: {
      useShadows: false,
      verticalScrollbarSize: 4,
      alwaysConsumeMouseWheel: false,
    },
    // TODO add some warning if a 4 figure number of lines is input
    lineNumbersMinChars: 3,
    overviewRulerLanes: 0,
    hideCursorInOverviewRuler: true,
    renderLineHighlight: "none",
    overviewRulerBorder: false,
    wordWrap: "on",
    wrappingIndent: "same",
    padding: {
      // padding to offset the focus border
      top: 4,
      bottom: 4,
    },
  });
  // Let the browser focus its address bar with Cmd/Ctrl+L.
  monaco.editor.addKeybindingRule({
    keybinding: monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL,
    command: "-expandLineSelection",
  });
  monacoEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, compile);
  monacoEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, compile);
  provider.registry.setTheme(theme);
  monaco.editor.setTheme(String(theme.name).replace(/ /g, "-"));

  let initialScript = "x -> y";
  const paramScript = QueryParams.get("script");
  if (paramScript) {
    try {
      const decodedResult = await window.d2.decode(paramScript);
      if (decodedResult !== "") {
        initialScript = decodedResult;
      } else {
        QueryParams.del("script");
      }
    } catch (err) {
      console.error("D2: Failed to decode script from URL parameter:", err);
      QueryParams.del("script");
    }
  }
  monacoEditor.setValue(initialScript);
  monacoEditor.onDidChangeModelContent(clearCompileErrors);

  monacoEditor.focus();
  provider.injectCSS();
}

async function switchMonaco(newTheme) {
  if (!monacoEditor) return;

  const currentValue = monacoEditor.getValue();
  const currentPosition = monacoEditor.getPosition();

  // The outgoing model can still have a validation request in flight.
  clearCompileErrors();
  monacoEditor.dispose();
  await initMonaco(newTheme);

  // Restore content
  monacoEditor.setValue(currentValue);
  if (currentPosition) {
    monacoEditor.setPosition(currentPosition);
  }
}

function getCurrentTheme() {
  const webTheme = WebTheme.getCurrentTheme();
  const editorTheme =
    webTheme === "light"
      ? lightTheme
      : webTheme === "dark"
      ? darkTheme
      : (() => {
          throw new Error(`Invalid web theme: ${webTheme}`);
        })();
  return editorTheme;
}

function initTextArea() {
  const editorEl = document.getElementById("editor-main");
  editorEl.innerHTML = "<textarea id='mobile-editor'>x -> y</textarea>";
  editorEl.querySelector("textarea").addEventListener("input", clearCompileErrors);
}

async function attachListeners() {
  document.getElementById("compile-btn").addEventListener("click", compile);

  // Set up tooltip text based on OS
  const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
  const shortcutText = isMac ? "Cmd+S" : "Ctrl+S";
  document.querySelector(".compile-tooltip-text").textContent = shortcutText;
}

function displayCompileErrors(errs) {
  const diagnostics = errs.map((err) => {
    const { path, start, end } = parseRange(err.range);
    return {
      file: path,
      line: start.line,
      column: start.column,
      end_line: end.line,
      end_column: end.column,
      severity: "error",
      message: err.errmsg,
    };
  });
  displayDiagnostics(diagnostics);
  return diagnostics;
}

function displayDiagnostics(diagnostics) {
  if (monacoEditor) {
    const model = monacoEditor.getModel();
    const markers = diagnostics
      .filter((d) => (!d.file || d.file === "index") && d.line > 0 && d.column > 0)
      .map((d) => ({
        startLineNumber: d.line,
        startColumn: d.column,
        endLineNumber: d.end_line || d.line,
        endColumn: d.end_column || d.column,
        severity:
          d.severity === "warning"
            ? monaco.MarkerSeverity.Warning
            : monaco.MarkerSeverity.Error,
        message: d.message,
        code: d.code,
      }));
    monaco.editor.setModelMarkers(model, "parser", markers);
    monacoLineDecorators = monacoEditor.deltaDecorations(
      monacoLineDecorators,
      markers
        .filter((marker) => marker.severity === monaco.MarkerSeverity.Error)
        .map((range) => ({ range, options: { marginClassName: "ErrorLineGutter" } }))
    );
  }

  const panel = document.getElementById("editor-errors");
  panel.replaceChildren();
  panel.classList.toggle(
    "warnings-only",
    diagnostics.every((d) => d.severity === "warning")
  );
  function addLine(text, warning = false) {
    const line = document.createElement("div");
    line.className = "editor-errors-line" + (warning ? " warning" : "");
    line.textContent = text;
    panel.appendChild(line);
  }
  for (const d of diagnostics.slice(0, MAX_DIAGNOSTICS)) {
    if (d.severity === "warning") {
      const where = d.line ? ` at ${d.line}:${d.column}` : "";
      addLine(`Warning${where} [${d.code}] ${d.message}`, true);
    } else {
      addLine(d.message);
    }
  }
  if (diagnostics.length > MAX_DIAGNOSTICS) {
    addLine(`… and ${diagnostics.length - MAX_DIAGNOSTICS} more.`);
  }
  panel.style.display = "block";
}

function clearCompileErrors() {
  diagnosticsRevision++;
  const panel = document.getElementById("editor-errors");
  if (panel.style.display === "none") return;
  if (monacoEditor) {
    monacoLineDecorators = monacoEditor.deltaDecorations(monacoLineDecorators, []);
    monaco.editor.setModelMarkers(monacoEditor.getModel(), "parser", []);
  }
  panel.replaceChildren();
  panel.style.display = "none";
}

async function showSourceWarnings(script, layout, revision, errors = []) {
  if (revision !== diagnosticsRevision || typeof window.d2.validate !== "function")
    return;
  try {
    const report = await window.d2.validate({
      fs: { index: script },
      options: layout ? { layout } : {},
    });
    if (revision !== diagnosticsRevision || layout !== Layout.getLayout()) return;
    // Compilation already supplies the error messages, including layout errors.
    const warnings = report.diagnostics.filter((d) => d.severity === "warning");
    if (warnings.length) displayDiagnostics([...errors, ...warnings]);
  } catch (err) {
    console.warn("D2 source warnings unavailable:", err);
  }
}

async function compile() {
  if (document.getElementById("compile-btn").classList.contains("btn-disabled")) {
    return;
  }

  lockCompileBtn();
  clearCompileErrors();
  let revision = diagnosticsRevision;
  let script = getScript();

  if (!script.endsWith("\n")) {
    script += "\n";
  }

  let encoded;
  try {
    encoded = await window.d2.encode(script);
    if (!encoded) {
      const urlEncoded = encodeURIComponent(window.location.href);
      Alert.show(
        `D2 encountered an encoding error. Please help improve D2 by opening an issue on&nbsp;<a href="https://github.com/d2lang/d2/issues/new?body=${urlEncoded}">Github</a>.`,
        6000
      );
      unlockCompileBtn();
      return;
    }
  } catch (err) {
    console.error("D2 Compile: Encode failed", err);
    const urlEncoded = encodeURIComponent(window.location.href);
    Alert.show(
      `D2 encountered an encoding error. Please help improve D2 by opening an issue on&nbsp;<a href="https://github.com/d2lang/d2/issues/new?body=${urlEncoded}">Github</a>.`,
      6000
    );
    unlockCompileBtn();
    return;
  }

  // set even if compilation or layout later fails. User may want to share debug session
  QueryParams.set("script", encoded);

  const sketch = Sketch.getValue() === "1" ? true : false;
  const ascii = Sketch.getASCII();
  const layout = Layout.getLayout();
  let svg;

  showLoader();

  const compileRequest = {
    fs: { index: script },
    options: {
      ...(layout ? { layout } : {}),
      sketch: ascii ? false : sketch,
      ascii,
      forceAppendix: false,
      target: "",
      animateInterval: 0,
      salt: "",
      noXMLTag: false,
    },
  };

  let compiled;
  try {
    compiled = await window.d2.compile(compileRequest);
    if (revision === diagnosticsRevision && compiled.fs && compiled.fs.index) {
      script = compiled.fs.index;
      if (script !== getScript()) setScript(script);
      revision = diagnosticsRevision;
    }
  } catch (err) {
    // Check if this is a parse error (JSON array of error objects)
    if (err.message && err.message.startsWith("[")) {
      try {
        const errorData = JSON.parse(err.message);
        if (Array.isArray(errorData) && errorData.length > 0 && errorData[0].errmsg) {
          hideLoader();
          unlockCompileBtn();
          if (revision === diagnosticsRevision) {
            const errors = displayCompileErrors(errorData);
            await showSourceWarnings(script, layout, revision, errors);
          }
          return;
        }
      } catch (parseErr) {
        // fallthrough to generic error handling
      }
    }
    const urlEncoded = encodeURIComponent(window.location.href);
    hideLoader();
    unlockCompileBtn();
    Alert.show(
      `D2 encountered a compile error: "${err.message}". Please help improve D2 by opening an issue on&nbsp;<a href="https://github.com/d2lang/d2/issues/new?body=${urlEncoded}">Github</a>.`,
      6000
    );
    return;
  }
  const renderOptions = {
    ...compiled.renderOptions,
    ...(layout ? { layout } : {}),
    sketch: ascii ? false : sketch,
    ascii,
    themeID: Theme.getThemeID(),
    center: true,
  };
  try {
    svg = await window.d2.render(compiled.diagram, renderOptions);
  } catch (renderErr) {
    console.error("failed to render", renderErr);
    const urlEncoded = encodeURIComponent(window.location.href);
    Alert.show(
      `D2 encountered an unexpected error. Please help improve D2 by opening an issue on&nbsp;<a href="https://github.com/d2lang/d2/issues/new?body=${urlEncoded}">Github</a>.`,
      6000
    );
  }
  hideLoader();
  unlockCompileBtn();

  const renderEl = document.getElementById("render-svg");

  diagramSVG = svg;

  if (ascii) {
    Zoom.detach();
    renderEl.style.userSelect = "text";
    renderEl.style.webkitUserSelect = "text";
    renderEl.style.mozUserSelect = "text";
    renderEl.style.msUserSelect = "text";
    renderEl.style.pointerEvents = "auto";
    renderEl.innerHTML = `<pre id="ascii-output" style="font-family: monospace; white-space: pre; overflow: auto; width: 100%; height: 100%; user-select: text !important; cursor: text; -webkit-user-select: text !important; -moz-user-select: text !important; -ms-user-select: text !important; pointer-events: auto !important; position: relative; z-index: 1; padding: 16px; box-sizing: border-box; margin: 0; color: var(--steel-900);">${svg}</pre>`;
  } else {
    renderEl.style.userSelect = "";
    renderEl.style.webkitUserSelect = "";
    renderEl.style.mozUserSelect = "";
    renderEl.style.msUserSelect = "";
    renderEl.style.pointerEvents = "";
    renderEl.innerHTML = svg;

    // skip over the xml version tag
    const svgEl = renderEl.lastChild;

    svgEl.id = "diagram";
    Zoom.attach();
  }
  unlockCompileBtn();
  Export.updateExportButton();
  // compile() can format the editor. Validate its displayed text so the ranges match.
  await showSourceWarnings(script, layout, revision);
}

function parseRange(rs) {
  const i = rs.lastIndexOf("-");
  if (i === -1) {
    throw new Error(`missing end field in range ${rs}`);
  }
  const end = rs.substring(i + 1);

  const j = rs.lastIndexOf(",", i);
  if (j === -1) {
    throw new Error(`missing start field in range ${rs}`);
  }
  const start = rs.substring(j + 1, i);
  const path = rs.substring(0, j);

  return {
    path: path,
    start: parsePosition(start),
    end: parsePosition(end),
  };
}

function parsePosition(ps) {
  const fields = ps.split(":");
  if (fields.length !== 3) {
    throw new Error(`expected three fields in position ${ps}`);
  }
  return {
    line: Number(fields[0]) + 1,
    column: Number(fields[1]) + 1,
    byte: Number(fields[2]),
  };
}

function showLoader() {
  document.getElementById("loading-shroud").style.display = "flex";
}
function hideLoader() {
  document.getElementById("loading-shroud").style.display = "none";
}

function lockCompileBtn() {
  document.getElementById("compile-btn").classList.add("btn-disabled");
}

function unlockCompileBtn() {
  document.getElementById("compile-btn").classList.remove("btn-disabled");
}

function getScript() {
  if (monacoEditor) {
    return getEditor().getValue();
  }
  return document.getElementById("mobile-editor").value;
}

function setScript(script) {
  if (monacoEditor) {
    getEditor().setValue(script);
  } else {
    document.getElementById("mobile-editor").value = script;
  }
}

function getEditor() {
  return monacoEditor;
}

function getDiagramSVG() {
  return diagramSVG;
}

// NOTE monaco editor is purported to not work on mobile
// https://github.com/microsoft/monaco-editor/issues/246
// But I've tested it on all my devices and it works.
// The code is set up to replace monaco with textarea already, so if users report monaco giving them problems,
// only enable when not mobile
function useMonaco() {
  return true;
}

export default {
  init,
  displayCompileErrors,
  clearCompileErrors,
  getDiagramSVG,
  getScript,
  getEditor,
  compile,
};
