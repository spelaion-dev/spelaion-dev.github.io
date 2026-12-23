// The page's theme: the system's (the default), light or dark, as the visitor picks it in the
// header's switch and kept in this browser. Loaded in <head>, before the page is drawn, so a
// chosen theme never flashes the other one.
//
// The stylesheet's colors follow `color-scheme`, which data-theme on <html> sets. A <picture>'s
// <source media="(prefers-color-scheme: dark)"> and the theme-color <meta> tags follow only the
// system, so a chosen theme rewrites their media: "all" for the one it wants, "not all" for the
// other, and back to the original for the system's.
(() => {
  const KEY = "spelaion-theme";
  const root = document.documentElement;

  const saved = () => {
    try {
      const value = localStorage.getItem(KEY);
      return value === "light" || value === "dark" ? value : "system";
    } catch (_) {
      return "system";
    }
  };

  const followMedia = (theme) => {
    for (const el of document.querySelectorAll("source[media], meta[name='theme-color'][media], [data-media]")) {
      if (!el.dataset.media) el.dataset.media = el.getAttribute("media");
      const original = el.dataset.media;
      if (theme === "system") {
        el.setAttribute("media", original);
      } else {
        const wantsDark = /prefers-color-scheme:\s*dark/.test(original);
        const wantsLight = /prefers-color-scheme:\s*light/.test(original);
        if (!wantsDark && !wantsLight) continue;
        el.setAttribute("media", (theme === "dark") === wantsDark ? "all" : "not all");
      }
    }
  };

  // Colors with a transition would each fade at their own pace: the theme changes at once.
  const atOnce = (change) => {
    const still = document.createElement("style");
    still.textContent = "*, *::before, *::after { transition: none !important; }";
    document.head.append(still);
    change();
    void root.offsetHeight; // The new colors are settled while nothing can fade.
    requestAnimationFrame(() => requestAnimationFrame(() => still.remove()));
  };

  const apply = (theme) => {
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
    followMedia(theme);
    for (const button of document.querySelectorAll("[data-theme-choice]")) {
      button.setAttribute("aria-pressed", String(button.dataset.themeChoice === theme));
    }
  };

  apply(saved());

  document.addEventListener("DOMContentLoaded", () => {
    apply(saved());
    for (const group of document.querySelectorAll(".theme-switch")) group.hidden = false;
    document.addEventListener("click", (event) => {
      const button = event.target.closest("[data-theme-choice]");
      if (!button) return;
      const theme = button.dataset.themeChoice;
      try {
        if (theme === "system") localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, theme);
      } catch (_) {
        // Private browsing: the choice lasts for this page only.
      }
      atOnce(() => apply(theme));
    });
  });
})();
