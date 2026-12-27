/**
 * RastNegar Landing Page Controller
 * OS detection, live hero mini-editor, theme & 7-palette switching, sticky nav border.
 */

import {
  HERO_SAMPLE_DOC,
  parseAndRenderMarkdown,
  toggleTaskLine,
} from "./app/markdown.js";

const THEME_COLORS = {
  warm: "#faf9f5",
  white: "#ffffff",
  dark: "#303033",
};

const OS_LABELS = {
  windows: "ویندوز",
  linux: "لینوکس",
  macos: "مک",
  android: "اندروید",
  ios: "آیفون",
};

const root = document.documentElement;
const metaThemeColor = document.getElementById("meta-theme-color");
const siteNav = document.getElementById("site-nav");
const navThemeToggle = document.getElementById("nav-theme-toggle");

const heroPrimaryCta = document.getElementById("hero-primary-cta");
const heroSecondaryLink = document.getElementById("hero-secondary-link");

const showcaseWindow = document.getElementById("showcase-window");
const heroEditor = document.getElementById("hero-editor");
const heroPreviewPaper = document.getElementById("hero-preview-paper");
const heroDirToggle = document.getElementById("hero-dir-toggle");
const heroResetDoc = document.getElementById("hero-reset-doc");

const modeButtons = Array.from(document.querySelectorAll(".showcase__modes [data-mode]"));
const themeButtons = Array.from(document.querySelectorAll("[data-set-theme]"));
const paletteButtons = Array.from(document.querySelectorAll("[data-set-palette]"));

function detectOS() {
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";

  if (/iPad|iPhone|iPod/i.test(ua) || (platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/Android/i.test(ua)) return "android";
  if (/Win/i.test(platform) || /Windows/i.test(ua)) return "windows";
  if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return "macos";
  if (/Linux|X11/i.test(platform) || /Linux/i.test(ua)) return "linux";
  return null;
}

function applyOSContext() {
  const os = detectOS();
  if (!os) return;

  if (os === "ios") {
    heroPrimaryCta.textContent = "باز کردن نسخهٔ وب (مناسب آیفون)";
    heroPrimaryCta.href = "./app/";
    heroSecondaryLink.textContent = "راهنمای افزودن به صفحهٔ اصلی ←";
    heroSecondaryLink.href = "#ios-guide";
  } else {
    heroPrimaryCta.textContent = `دریافت برای ${OS_LABELS[os]}`;
    heroPrimaryCta.href = "#download";
    heroSecondaryLink.textContent = "یا امتحان زنده در مرورگر ←";
    heroSecondaryLink.href = "./app/";
  }

  document.querySelectorAll(".dl-row[data-os]").forEach((row) => {
    row.classList.toggle("is-detected", row.dataset.os === os);
  });
}

function setTheme(theme) {
  const next = THEME_COLORS[theme] ? theme : "warm";
  root.dataset.theme = next;
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", THEME_COLORS[next]);
  }
  themeButtons.forEach((btn) => {
    const active = btn.dataset.setTheme === next;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function setPalette(palette) {
  const valid = new Set(["default", "forest", "sunset", "blue", "dunes", "sea", "city"]);
  const next = valid.has(palette) ? palette : "default";
  root.dataset.palette = next;
  paletteButtons.forEach((btn) => {
    const active = btn.dataset.setPalette === next;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function setShowcaseMode(mode) {
  const isMobile = window.innerWidth < 768;
  const resolved = isMobile && mode === "split" ? "read" : mode;
  showcaseWindow.dataset.mode = resolved;
  modeButtons.forEach((btn) => {
    const active = btn.dataset.mode === resolved;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
}

function renderHeroPreview() {
  const parsed = parseAndRenderMarkdown(heroEditor.value);
  const titleHtml = parsed.title
    ? `<h2 class="hp-title">${escapeTitle(parsed.title)}</h2>`
    : "";
  heroPreviewPaper.innerHTML = parsed.isEmpty
    ? '<p class="md-p">شروع به نوشتن کنید…</p>'
    : `${titleHtml}${parsed.bodyHtml}`;
}

function escapeTitle(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Event wiring
navThemeToggle.addEventListener("click", () => {
  const current = root.dataset.theme || "warm";
  setTheme(current === "dark" ? "warm" : "dark");
});

themeButtons.forEach((btn) => {
  btn.addEventListener("click", () => setTheme(btn.dataset.setTheme));
});

paletteButtons.forEach((btn) => {
  btn.addEventListener("click", () => setPalette(btn.dataset.setPalette));
});

modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => setShowcaseMode(btn.dataset.mode));
});

heroEditor.addEventListener("input", renderHeroPreview);

heroPreviewPaper.addEventListener("change", (ev) => {
  const target = ev.target;
  if (!(target instanceof HTMLInputElement) || !target.classList.contains("md-task-cb")) {
    return;
  }
  const lineIndex = Number(target.dataset.line);
  if (!Number.isNaN(lineIndex)) {
    heroEditor.value = toggleTaskLine(heroEditor.value, lineIndex);
    renderHeroPreview();
  }
});

heroDirToggle.addEventListener("click", () => {
  showcaseWindow.dataset.dir = showcaseWindow.dataset.dir === "rtl" ? "ltr" : "rtl";
});

heroResetDoc.addEventListener("click", () => {
  heroEditor.value = HERO_SAMPLE_DOC;
  renderHeroPreview();
});

const onScroll = () => {
  siteNav.classList.toggle("is-scrolled", window.scrollY > 8);
};
window.addEventListener("scroll", onScroll, { passive: true });

window.addEventListener("resize", () => {
  if (window.innerWidth < 768 && showcaseWindow.dataset.mode === "split") {
    setShowcaseMode("read");
  }
});

// Initialize
applyOSContext();
heroEditor.value = HERO_SAMPLE_DOC;
renderHeroPreview();
setShowcaseMode(window.innerWidth < 768 ? "read" : "split");
setTheme("warm");
setPalette("default");
onScroll();

// Register offline PWA service worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
  });
}
