/**
 * RastNegar Full-UI Web App Controller
 * Zero file history: localStorage stores ONLY visual preferences under `rastnegar_prefs_v1`.
 */

import {
  DEFAULT_WELCOME_DOC,
  applySnippet,
  findMatches,
  parseAndRenderMarkdown,
  replaceAllPersian,
  toPersianDigits,
  toggleTaskLine,
} from "./markdown.js";

const PREFS_KEY = "rastnegar_prefs_v1";
const THEME_COLORS = {
  warm: "#faf9f5",
  white: "#ffffff",
  dark: "#303033",
};
const VALID_THEMES = new Set(["warm", "white", "dark"]);
const VALID_PALETTES = new Set(["default", "forest", "sunset", "blue", "dunes", "sea", "city"]);
const VALID_FONTS = new Set(["Vazirmatn", "Shabnam", "Sahel", "Samim", "Parastoo"]);
const VALID_MODES = new Set(["read", "edit", "split"]);

function isTouchMobile() {
  return window.innerWidth < 768;
}

function isIOSSafariNotStandalone() {
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  return isIOS && isSafari && !standalone;
}

function loadPrefs() {
  const defaults = {
    theme: "warm",
    palette: "default",
    font: "Vazirmatn",
    fontSize: 17,
    defaultMode: isTouchMobile() ? "read" : "split",
    wideReading: false,
    syncScroll: true,
    rtlAlign: true,
    dockPinned: true,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      theme: VALID_THEMES.has(parsed.theme) ? parsed.theme : defaults.theme,
      palette: VALID_PALETTES.has(parsed.palette) ? parsed.palette : defaults.palette,
      font: VALID_FONTS.has(parsed.font) ? parsed.font : defaults.font,
      fontSize:
        typeof parsed.fontSize === "number"
          ? Math.max(13, Math.min(28, Math.round(parsed.fontSize)))
          : defaults.fontSize,
      defaultMode: VALID_MODES.has(parsed.defaultMode) ? parsed.defaultMode : defaults.defaultMode,
      wideReading: Boolean(parsed.wideReading),
      syncScroll: parsed.syncScroll !== false,
      rtlAlign: parsed.rtlAlign !== false,
      dockPinned: parsed.dockPinned !== false,
    };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        theme: prefs.theme,
        palette: prefs.palette,
        font: prefs.font,
        fontSize: prefs.fontSize,
        defaultMode: prefs.defaultMode,
        wideReading: prefs.wideReading,
        syncScroll: prefs.syncScroll,
        rtlAlign: prefs.rtlAlign,
        dockPinned: prefs.dockPinned,
      })
    );
  } catch {
    // Ignore quota/private mode errors
  }
}

// =========================================================
// State
// =========================================================
const prefs = loadPrefs();
const state = {
  fileName: "سند نمونه.md",
  isDirty: false,
  statusText: "سند نمونه",
  statusKind: "idle", // idle | dirty | saved | error
  viewMode: isTouchMobile() && prefs.defaultMode === "split" ? "read" : prefs.defaultMode,
  findOpen: false,
  settingsOpen: false,
  dockRevealed: false,
  pendingAction: null,
};

// =========================================================
// DOM References
// =========================================================
const root = document.documentElement;
const metaThemeColor = document.getElementById("meta-theme-color");
const appShell = document.getElementById("app-shell");
const fileNameEl = document.getElementById("file-name");
const dirtyDotEl = document.getElementById("dirty-dot");
const saveStatusEl = document.getElementById("save-status");
const saveStatusText = document.getElementById("save-status-text");
const saveStatusIcon = document.getElementById("save-status-icon");

const modeButtons = Array.from(document.querySelectorAll(".mode-tab[data-mode]"));
const editorInput = document.getElementById("editor-input");
const readerScroll = document.getElementById("reader-scroll");
const readerEmpty = document.getElementById("reader-empty");
const paperHeader = document.getElementById("paper-header");
const paperTitle = document.getElementById("paper-title");
const paperReadingTime = document.getElementById("paper-reading-time");
const readerBody = document.getElementById("reader-body");
const progressRail = document.getElementById("progress-rail");
const progressThumb = document.getElementById("progress-thumb");
const backToTopBtn = document.getElementById("back-to-top");

const statWords = document.getElementById("stat-words");
const statLines = document.getElementById("stat-lines");
const statReading = document.getElementById("stat-reading");
const iosInstallTrigger = document.getElementById("ios-install-trigger");

const findBar = document.getElementById("find-bar");
const findInput = document.getElementById("find-input");
const replaceInput = document.getElementById("replace-input");
const findCount = document.getElementById("find-count");
const replaceAllBtn = document.getElementById("replace-all-btn");
const findCloseBtn = document.getElementById("find-close-btn");

const dockAnchor = document.getElementById("dock-anchor");
const floatingDock = document.getElementById("floating-dock");
const dockHandle = document.getElementById("dock-handle");
const dockDirtyBadge = document.getElementById("dock-dirty-badge");
const btnNew = document.getElementById("btn-new");
const btnOpen = document.getElementById("btn-open");
const btnSave = document.getElementById("btn-save");
const btnSaveAs = document.getElementById("btn-save-as");
const btnFind = document.getElementById("btn-find");
const btnWide = document.getElementById("btn-wide");
const btnSync = document.getElementById("btn-sync");
const btnDir = document.getElementById("btn-dir");
const btnSettings = document.getElementById("btn-settings");
const btnPin = document.getElementById("btn-pin");

const settingsModal = document.getElementById("settings-modal");
const settingsCloseBtn = document.getElementById("settings-close-btn");
const fontDecBtn = document.getElementById("font-dec-btn");
const fontIncBtn = document.getElementById("font-inc-btn");
const fontSizeLabel = document.getElementById("font-size-label");

const saveAsModal = document.getElementById("save-as-modal");
const saveAsCloseBtn = document.getElementById("save-as-close-btn");
const saveAsName = document.getElementById("save-as-name");
const saveAsDownloadBtn = document.getElementById("save-as-download-btn");
const saveAsShareBtn = document.getElementById("save-as-share-btn");
const saveAsCopyBtn = document.getElementById("save-as-copy-btn");
const saveAsCancelBtn = document.getElementById("save-as-cancel-btn");

const confirmModal = document.getElementById("confirm-modal");
const confirmSaveBtn = document.getElementById("confirm-save-btn");
const confirmDiscardBtn = document.getElementById("confirm-discard-btn");
const confirmCancelBtn = document.getElementById("confirm-cancel-btn");

const iosInstallModal = document.getElementById("ios-install-modal");
const iosInstallCloseBtn = document.getElementById("ios-install-close-btn");
const iosInstallOkBtn = document.getElementById("ios-install-ok-btn");

const dropOverlay = document.getElementById("drop-overlay");
const fileInput = document.getElementById("file-input");
const tooltipOverlay = document.getElementById("tooltip-overlay");

// =========================================================
// UI Sync Helpers
// =========================================================
function applyPreferencesUI() {
  root.dataset.theme = prefs.theme;
  root.dataset.palette = prefs.palette;
  root.style.setProperty("--read-font", `"${prefs.font}"`);
  root.style.setProperty("--editor-font-size", `${prefs.fontSize}px`);
  appShell.dataset.dir = prefs.rtlAlign ? "rtl" : "ltr";
  appShell.dataset.wide = String(prefs.wideReading);

  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", THEME_COLORS[prefs.theme] || "#faf9f5");
  }

  fontSizeLabel.textContent = `${prefs.fontSize} px`;

  document.querySelectorAll("[data-pref-theme]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.prefTheme === prefs.theme);
  });
  document.querySelectorAll("[data-pref-palette]").forEach((btn) => {
    btn.classList.toggle("is-selected", btn.dataset.prefPalette === prefs.palette);
  });
  document.querySelectorAll("[data-pref-font]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.prefFont === prefs.font);
  });
  document.querySelectorAll("[data-pref-default-mode]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.prefDefaultMode === prefs.defaultMode);
  });

  btnWide.classList.toggle("is-active", prefs.wideReading);
  btnWide.setAttribute("aria-pressed", String(prefs.wideReading));

  const isSplit = state.viewMode === "split";
  btnWide.hidden = isSplit;
  btnSync.hidden = !isSplit;
  btnSync.classList.toggle("is-active", prefs.syncScroll);
  btnSync.setAttribute("aria-pressed", String(prefs.syncScroll));
  btnSync.dataset.tooltip = prefs.syncScroll
    ? "همگام‌سازی اسکرول (فعال)"
    : "همگام‌سازی اسکرول (خاموش)";

  btnDir.classList.toggle("is-active", !prefs.rtlAlign);
  btnDir.setAttribute("aria-pressed", String(!prefs.rtlAlign));
  btnDir.dataset.tooltip = prefs.rtlAlign
    ? "تغییر جهت متن (راست‌به‌چپ)"
    : "تغییر جهت متن (چپ‌به‌راست)";

  btnPin.classList.toggle("is-active", prefs.dockPinned);
  btnPin.setAttribute("aria-pressed", String(prefs.dockPinned));
  btnPin.dataset.tooltip = prefs.dockPinned
    ? "ثابت نگه‌داشتن داک (فعال)"
    : "ثابت نگه‌داشتن داک";

  updateDockVisibility();
  updateProgressRail();
}

function updateDockVisibility() {
  const autoHide = !prefs.dockPinned && state.viewMode === "read" && window.innerWidth >= 640;
  const showFull = !autoHide || state.dockRevealed;
  floatingDock.hidden = !showFull;
  dockHandle.hidden = showFull;
}

function setStatus(text, kind) {
  state.statusText = text;
  state.statusKind = kind;
  saveStatusText.textContent = text;
  saveStatusEl.dataset.kind = kind;
  saveStatusIcon.className = "rn-icon";
  if (kind === "error") {
    saveStatusIcon.classList.add("rn-icon--alert");
  } else if (kind === "saved") {
    saveStatusIcon.classList.add("rn-icon--check");
  } else {
    saveStatusIcon.classList.add("rn-icon--save");
  }
}

function setDirty(dirty, statusTextOverride) {
  state.isDirty = dirty;
  dirtyDotEl.hidden = !dirty;
  dockDirtyBadge.hidden = !dirty;
  btnSave.classList.toggle("is-dirty", dirty);
  if (statusTextOverride) {
    setStatus(statusTextOverride, dirty ? "dirty" : "idle");
  } else if (dirty) {
    setStatus("تغییریافته", "dirty");
  }
  updateWindowTitle();
}

function updateWindowTitle() {
  const mark = state.isDirty ? "• " : "";
  document.title = `${mark}${state.fileName} · راست‌نگار`;
  fileNameEl.textContent = state.fileName;
}

function setViewMode(mode) {
  const prevMode = state.viewMode;
  const resolved = isTouchMobile() && mode === "split" ? "read" : VALID_MODES.has(mode) ? mode : "split";
  state.viewMode = resolved;
  state.dockRevealed = false;
  appShell.dataset.mode = resolved;
  modeButtons.forEach((btn) => {
    const active = btn.dataset.mode === resolved;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  const isSplit = resolved === "split";
  btnWide.hidden = isSplit;
  btnSync.hidden = !isSplit;
  updateDockVisibility();
  updateProgressRail();
  if (isSplit && prefs.syncScroll && (prevMode === "read" || prevMode === "edit")) {
    requestAnimationFrame(() => {
      syncScrollFrom(prevMode === "read" ? "reader" : "editor");
    });
  }
}

function renderDocument() {
  const parsed = parseAndRenderMarkdown(editorInput.value);

  statWords.textContent = parsed.stats.wordsLabel;
  statLines.textContent = parsed.stats.linesLabel;
  statReading.textContent = parsed.stats.readingLabel;

  if (parsed.isEmpty) {
    readerEmpty.hidden = false;
    paperHeader.hidden = true;
    readerBody.innerHTML = "";
  } else {
    readerEmpty.hidden = true;
    if (parsed.title) {
      paperHeader.hidden = false;
      paperTitle.textContent = parsed.title;
      paperReadingTime.textContent = parsed.stats.readingLabel;
    } else {
      paperHeader.hidden = true;
    }
    readerBody.innerHTML = parsed.bodyHtml;
  }

  if (state.findOpen) {
    updateFindCount();
  }
  updateProgressRail();
}

function updateProgressRail() {
  const scrollH = readerScroll.scrollHeight;
  const viewH = readerScroll.clientHeight;
  const scrollable = scrollH - viewH;

  if (scrollable <= 8 || state.viewMode === "edit") {
    progressRail.hidden = true;
    backToTopBtn.hidden = true;
    return;
  }

  progressRail.hidden = false;
  const railH = progressRail.clientHeight || Math.max(1, viewH - 24);
  const thumbH = Math.max(28, railH * (viewH / scrollH));
  const ratio = Math.max(0, Math.min(1, readerScroll.scrollTop / scrollable));
  progressThumb.style.height = `${thumbH}px`;
  progressThumb.style.transform = `translateY(${(railH - thumbH) * ratio}px)`;
  backToTopBtn.hidden = readerScroll.scrollTop <= 120;
}

// =========================================================
// Find & Replace (Persian normalization)
// =========================================================
function toggleFind(force) {
  const next = typeof force === "boolean" ? force : !state.findOpen;
  state.findOpen = next;
  findBar.hidden = !next;
  btnFind.classList.toggle("is-active", next);
  if (next) {
    updateFindCount();
    requestAnimationFrame(() => findInput.focus());
  }
}

function updateFindCount() {
  const q = findInput.value;
  if (!q) {
    findCount.textContent = "";
    return;
  }
  const matches = findMatches(editorInput.value, q);
  findCount.textContent =
    matches.length === 0 ? "موردی یافت نشد" : `${toPersianDigits(matches.length)} مورد`;
}

function handleReplaceAll() {
  const q = findInput.value;
  if (!q) return;
  const { text, count } = replaceAllPersian(editorInput.value, q, replaceInput.value);
  if (count > 0) {
    editorInput.value = text;
    setDirty(true);
    renderDocument();
    findCount.textContent = `${toPersianDigits(count)} جایگزین شد`;
    setStatus(`${toPersianDigits(count)} مورد جایگزین شد`, "dirty");
  } else {
    findCount.textContent = "موردی یافت نشد";
  }
}

// =========================================================
// File Open / Download / Share Sheet
// =========================================================
function normalizeFileName(name) {
  let clean = String(name || "").trim() || "بدون نام.md";
  if (!/\.(md|markdown|mkd|mdown|txt)$/i.test(clean)) {
    clean += ".md";
  }
  return clean;
}

function downloadMarkdown(targetName) {
  const name = normalizeFileName(targetName || state.fileName);
  const blob = new Blob([editorInput.value], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  state.fileName = name;
  setDirty(false, "دانلود شد");
  setStatus("دانلود شد", "saved");
}

function canShareFiles(name) {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
    return false;
  }
  try {
    const file = new File(["test"], name, { type: "text/markdown;charset=utf-8" });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

async function shareMarkdown(targetName) {
  const name = normalizeFileName(targetName || state.fileName);
  const file = new File([editorInput.value], name, { type: "text/markdown;charset=utf-8" });
  try {
    await navigator.share({
      files: [file],
      title: name,
    });
    state.fileName = name;
    setDirty(false);
    setStatus("اشتراک‌گذاری شد", "saved");
    return true;
  } catch (err) {
    if (err && err.name === "AbortError") return false;
    return false;
  }
}

function openSaveAsModal() {
  saveAsName.value = state.fileName;
  saveAsShareBtn.hidden = !canShareFiles(state.fileName);
  saveAsModal.hidden = false;
  requestAnimationFrame(() => saveAsName.select());
}

function closeSaveAsModal() {
  saveAsModal.hidden = true;
}

function confirmIfDirty(action) {
  if (!state.isDirty) {
    action();
    return;
  }
  state.pendingAction = action;
  confirmModal.hidden = false;
}

// =========================================================
// Synchronized Scroll (Split Mode)
// =========================================================
let syncLeader = null;
let syncLeaderTimer = null;

function claimSyncLeader(source) {
  syncLeader = source;
  clearTimeout(syncLeaderTimer);
  syncLeaderTimer = setTimeout(() => {
    syncLeader = null;
  }, 140);
}

function syncScrollFrom(source) {
  if (!prefs.syncScroll || state.viewMode !== "split") return;
  const src = source === "reader" ? readerScroll : editorInput;
  const dst = source === "reader" ? editorInput : readerScroll;
  const maxSrc = src.scrollHeight - src.clientHeight;
  const maxDst = dst.scrollHeight - dst.clientHeight;
  if (maxSrc <= 1 || maxDst <= 0) return;
  const ratio = Math.max(0, Math.min(1, src.scrollTop / maxSrc));
  const target = ratio * maxDst;
  if (Math.abs(dst.scrollTop - target) >= 1) {
    dst.scrollTop = target;
  }
}

["wheel", "touchstart", "pointerdown"].forEach((evt) => {
  readerScroll.addEventListener(evt, () => claimSyncLeader("reader"), { passive: true });
  editorInput.addEventListener(evt, () => claimSyncLeader("editor"), { passive: true });
});

function doNewDoc() {
  editorInput.value = "";
  state.fileName = "بدون نام.md";
  setDirty(false, "سند جدید");
  renderDocument();
  readerScroll.scrollTop = 0;
  editorInput.scrollTop = 0;
  if (state.viewMode === "read") {
    setViewMode(isTouchMobile() ? "edit" : "split");
  }
  editorInput.focus();
}

function openFileObject(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    editorInput.value = String(reader.result || "");
    state.fileName = file.name || "سند.md";
    setDirty(false, "باز شد");
    setStatus("باز شد", "saved");
    renderDocument();
    readerScroll.scrollTop = 0;
    editorInput.scrollTop = 0;
  };
  reader.onerror = () => {
    setStatus("خطا در خواندن فایل", "error");
  };
  reader.readAsText(file, "utf-8");
}

// =========================================================
// Settings Modal
// =========================================================
function toggleSettings(force) {
  const next = typeof force === "boolean" ? force : !state.settingsOpen;
  state.settingsOpen = next;
  settingsModal.hidden = !next;
  btnSettings.classList.toggle("is-active", next);
  btnSettings.setAttribute("aria-pressed", String(next));
}

// =========================================================
// Window-Level Clamped Hover Tooltip System
// =========================================================
const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
let activeTooltipAnchor = null;

function showTooltip(el) {
  if (!canHover.matches) return;
  const text = el.dataset.tooltip;
  if (!text) return;
  activeTooltipAnchor = el;
  tooltipOverlay.textContent = text;
  tooltipOverlay.hidden = false;

  const rect = el.getBoundingClientRect();
  const tipRect = tooltipOverlay.getBoundingClientRect();
  const preferAbove = el.dataset.tooltipAbove !== "false";

  const rawX = rect.left + (rect.width - tipRect.width) / 2;
  const x = Math.max(10, Math.min(rawX, window.innerWidth - tipRect.width - 10));

  const aboveY = rect.top - tipRect.height - 8;
  const belowY = rect.bottom + 8;
  const fitsAbove = aboveY >= 8;
  const fitsBelow = belowY + tipRect.height <= window.innerHeight - 8;
  const chosenY = preferAbove
    ? fitsAbove ? aboveY : belowY
    : fitsBelow ? belowY : aboveY;
  const y = Math.max(8, Math.min(chosenY, window.innerHeight - tipRect.height - 8));

  tooltipOverlay.style.left = `${x}px`;
  tooltipOverlay.style.top = `${y}px`;
}

function hideTooltip(el) {
  if (!el || el === activeTooltipAnchor) {
    activeTooltipAnchor = null;
    tooltipOverlay.hidden = true;
  }
}

document.addEventListener(
  "pointerenter",
  (ev) => {
    const el = ev.target instanceof Element ? ev.target.closest("[data-tooltip]") : null;
    if (el) showTooltip(el);
  },
  true
);

document.addEventListener(
  "pointerleave",
  (ev) => {
    const el = ev.target instanceof Element ? ev.target.closest("[data-tooltip]") : null;
    if (el) hideTooltip(el);
  },
  true
);

document.addEventListener("pointerdown", () => hideTooltip(), true);

// =========================================================
// Event Wiring
// =========================================================
modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    hideTooltip();
    setViewMode(btn.dataset.mode);
  });
});

editorInput.addEventListener("input", () => {
  setDirty(true);
  renderDocument();
});

// Interactive task checkbox toggle inside Reader
readerBody.addEventListener("change", (ev) => {
  const target = ev.target;
  if (!(target instanceof HTMLInputElement) || !target.classList.contains("md-task-cb")) {
    return;
  }
  const lineIndex = Number(target.dataset.line);
  if (!Number.isNaN(lineIndex)) {
    editorInput.value = toggleTaskLine(editorInput.value, lineIndex);
    setDirty(true);
    renderDocument();
  }
});

// Sticky formatting chips
document.querySelectorAll(".fmt-chip[data-snippet]").forEach((chip) => {
  chip.addEventListener("click", () => {
    const res = applySnippet(
      editorInput.value,
      editorInput.selectionStart,
      editorInput.selectionEnd,
      chip.dataset.snippet
    );
    editorInput.value = res.text;
    editorInput.focus();
    editorInput.setSelectionRange(res.selStart, res.selEnd);
    setDirty(true);
    renderDocument();
  });
});

// Reader & Editor scroll progress, sync, & back-to-top
readerScroll.addEventListener(
  "scroll",
  () => {
    updateProgressRail();
    if (syncLeader !== "editor") {
      claimSyncLeader("reader");
      syncScrollFrom("reader");
    }
  },
  { passive: true }
);
editorInput.addEventListener(
  "scroll",
  () => {
    if (syncLeader !== "reader") {
      claimSyncLeader("editor");
      syncScrollFrom("editor");
    }
  },
  { passive: true }
);
backToTopBtn.addEventListener("click", () => {
  claimSyncLeader("reader");
  readerScroll.scrollTo({ top: 0, behavior: "smooth" });
});

// Empty state actions
document.getElementById("empty-open-btn").addEventListener("click", () => fileInput.click());
document.getElementById("empty-write-btn").addEventListener("click", () => {
  setViewMode(isTouchMobile() ? "edit" : "split");
  editorInput.focus();
});

// Find & Replace
findInput.addEventListener("input", updateFindCount);
replaceAllBtn.addEventListener("click", handleReplaceAll);
findCloseBtn.addEventListener("click", () => toggleFind(false));

// Dock buttons
btnNew.addEventListener("click", () => confirmIfDirty(doNewDoc));
btnOpen.addEventListener("click", () => confirmIfDirty(() => fileInput.click()));
fileInput.addEventListener("change", () => {
  if (fileInput.files && fileInput.files[0]) {
    openFileObject(fileInput.files[0]);
  }
  fileInput.value = "";
});

btnSave.addEventListener("click", () => downloadMarkdown(state.fileName));
btnSaveAs.addEventListener("click", () => {
  if (isTouchMobile() && canShareFiles(state.fileName)) {
    shareMarkdown(state.fileName).then((shared) => {
      if (!shared) openSaveAsModal();
    });
  } else {
    openSaveAsModal();
  }
});

btnFind.addEventListener("click", () => toggleFind());
btnWide.addEventListener("click", () => {
  prefs.wideReading = !prefs.wideReading;
  savePrefs(prefs);
  applyPreferencesUI();
});
btnSync.addEventListener("click", () => {
  prefs.syncScroll = !prefs.syncScroll;
  savePrefs(prefs);
  applyPreferencesUI();
  if (prefs.syncScroll && state.viewMode === "split") {
    const source = readerScroll.scrollTop > 0 || editorInput.scrollTop === 0 ? "reader" : "editor";
    claimSyncLeader(source);
    syncScrollFrom(source);
  }
});
btnDir.addEventListener("click", () => {
  prefs.rtlAlign = !prefs.rtlAlign;
  savePrefs(prefs);
  applyPreferencesUI();
});
btnSettings.addEventListener("click", () => toggleSettings());
btnPin.addEventListener("click", () => {
  prefs.dockPinned = !prefs.dockPinned;
  state.dockRevealed = false;
  savePrefs(prefs);
  applyPreferencesUI();
});

// Unpinned dock handle reveal / auto-collapse
dockHandle.addEventListener("pointerenter", () => {
  if (!prefs.dockPinned && state.viewMode === "read") {
    state.dockRevealed = true;
    updateDockVisibility();
  }
});
dockHandle.addEventListener("click", () => {
  state.dockRevealed = true;
  updateDockVisibility();
});
dockAnchor.addEventListener("pointerleave", () => {
  if (!prefs.dockPinned && state.viewMode === "read" && state.dockRevealed) {
    state.dockRevealed = false;
    updateDockVisibility();
  }
});

// Settings modal controls
settingsCloseBtn.addEventListener("click", () => toggleSettings(false));
settingsModal.addEventListener("click", (ev) => {
  if (ev.target === settingsModal) toggleSettings(false);
});

document.querySelectorAll("[data-pref-theme]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prefs.theme = btn.dataset.prefTheme;
    savePrefs(prefs);
    applyPreferencesUI();
  });
});
document.querySelectorAll("[data-pref-palette]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prefs.palette = btn.dataset.prefPalette;
    savePrefs(prefs);
    applyPreferencesUI();
  });
});
document.querySelectorAll("[data-pref-font]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prefs.font = btn.dataset.prefFont;
    savePrefs(prefs);
    applyPreferencesUI();
  });
});
document.querySelectorAll("[data-pref-default-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prefs.defaultMode = btn.dataset.prefDefaultMode;
    savePrefs(prefs);
    applyPreferencesUI();
  });
});

fontDecBtn.addEventListener("click", () => {
  prefs.fontSize = Math.max(13, prefs.fontSize - 1);
  savePrefs(prefs);
  applyPreferencesUI();
});
fontIncBtn.addEventListener("click", () => {
  prefs.fontSize = Math.min(28, prefs.fontSize + 1);
  savePrefs(prefs);
  applyPreferencesUI();
});

// Save-As modal
saveAsCloseBtn.addEventListener("click", closeSaveAsModal);
saveAsCancelBtn.addEventListener("click", closeSaveAsModal);
saveAsModal.addEventListener("click", (ev) => {
  if (ev.target === saveAsModal) closeSaveAsModal();
});
saveAsDownloadBtn.addEventListener("click", () => {
  downloadMarkdown(saveAsName.value);
  closeSaveAsModal();
});
saveAsShareBtn.addEventListener("click", async () => {
  await shareMarkdown(saveAsName.value);
  closeSaveAsModal();
});
saveAsCopyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(editorInput.value);
    setStatus("کپی شد", "saved");
  } catch {
    setStatus("کپی انجام نشد", "error");
  }
  closeSaveAsModal();
});

// Unsaved changes confirmation modal
confirmSaveBtn.addEventListener("click", () => {
  downloadMarkdown(state.fileName);
  const act = state.pendingAction;
  state.pendingAction = null;
  confirmModal.hidden = true;
  if (act) act();
});
confirmDiscardBtn.addEventListener("click", () => {
  const act = state.pendingAction;
  state.pendingAction = null;
  confirmModal.hidden = true;
  if (act) act();
});
confirmCancelBtn.addEventListener("click", () => {
  state.pendingAction = null;
  confirmModal.hidden = true;
});

// iOS install guide sheet
if (isIOSSafariNotStandalone()) {
  iosInstallTrigger.hidden = false;
}
iosInstallTrigger.addEventListener("click", () => {
  iosInstallModal.hidden = false;
});
iosInstallCloseBtn.addEventListener("click", () => {
  iosInstallModal.hidden = true;
});
iosInstallOkBtn.addEventListener("click", () => {
  iosInstallModal.hidden = true;
});
iosInstallModal.addEventListener("click", (ev) => {
  if (ev.target === iosInstallModal) iosInstallModal.hidden = true;
});

// Drag & Drop file open
let dragDepth = 0;
window.addEventListener("dragenter", (ev) => {
  if (ev.dataTransfer && Array.from(ev.dataTransfer.types).includes("Files")) {
    ev.preventDefault();
    dragDepth += 1;
    dropOverlay.hidden = false;
  }
});
window.addEventListener("dragover", (ev) => {
  if (ev.dataTransfer && Array.from(ev.dataTransfer.types).includes("Files")) {
    ev.preventDefault();
  }
});
window.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    dropOverlay.hidden = true;
  }
});
window.addEventListener("drop", (ev) => {
  if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length > 0) {
    ev.preventDefault();
    dragDepth = 0;
    dropOverlay.hidden = true;
    const file = ev.dataTransfer.files[0];
    confirmIfDirty(() => openFileObject(file));
  }
});

// Keyboard Shortcuts
document.addEventListener("keydown", (ev) => {
  const mod = ev.ctrlKey || ev.metaKey;
  if (mod) {
    const key = ev.key.toLowerCase();
    if (key === "n") {
      ev.preventDefault();
      hideTooltip();
      confirmIfDirty(doNewDoc);
      return;
    }
    if (key === "o") {
      ev.preventDefault();
      hideTooltip();
      confirmIfDirty(() => fileInput.click());
      return;
    }
    if (key === "s") {
      ev.preventDefault();
      hideTooltip();
      if (ev.shiftKey) {
        openSaveAsModal();
      } else {
        downloadMarkdown(state.fileName);
      }
      return;
    }
    if (key === "f") {
      ev.preventDefault();
      hideTooltip();
      toggleFind();
      return;
    }
    if (key === "1") {
      ev.preventDefault();
      hideTooltip();
      setViewMode("read");
      return;
    }
    if (key === "2") {
      ev.preventDefault();
      hideTooltip();
      setViewMode("edit");
      return;
    }
    if (key === "3") {
      ev.preventDefault();
      hideTooltip();
      setViewMode("split");
      return;
    }
    if (key === ",") {
      ev.preventDefault();
      hideTooltip();
      toggleSettings();
      return;
    }
  }

  if (ev.key === "Escape") {
    hideTooltip();
    if (!confirmModal.hidden) {
      state.pendingAction = null;
      confirmModal.hidden = true;
    } else if (!saveAsModal.hidden) {
      closeSaveAsModal();
    } else if (!iosInstallModal.hidden) {
      iosInstallModal.hidden = true;
    } else if (state.settingsOpen) {
      toggleSettings(false);
    } else if (state.findOpen) {
      toggleFind(false);
    }
  }
});

// Unsaved changes browser warning
window.addEventListener("beforeunload", (ev) => {
  if (state.isDirty) {
    ev.preventDefault();
    ev.returnValue = "";
  }
});

window.addEventListener("resize", () => {
  if (isTouchMobile() && state.viewMode === "split") {
    setViewMode("read");
  }
  updateDockVisibility();
  updateProgressRail();
});

// =========================================================
// Initialize
// =========================================================
editorInput.value = DEFAULT_WELCOME_DOC;
applyPreferencesUI();
setViewMode(state.viewMode);
setDirty(false, "سند نمونه");
renderDocument();

// Register offline PWA service worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("../sw.js", { scope: "../" }).catch(() => {});
  });
}
