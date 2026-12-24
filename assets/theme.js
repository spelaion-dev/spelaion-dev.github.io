// The site's theme: dark, or light when the visitor picks it with the header's button. The choice
// is kept in this browser and is one for every page: the docs read and write the same key
// (.github/docs-site/overlay/src/components/ThemeProvider.astro and ThemeSelect.astro). Loaded in
// <head>, before the page is drawn, so the other theme never flashes.
//
// The stylesheets' colors follow `color-scheme`, which data-theme on <html> sets. A <picture>'s
// <source media="(prefers-color-scheme: dark)"> and the theme-color <meta> tags follow only the
// system, so their media is rewritten: "all" for the theme in use, "not all" for the other.
(() => {
  const KEY = "spelaion-theme";
  const root = document.documentElement;

  const saved = () => {
    try {
      return localStorage.getItem(KEY) === "light" ? "light" : "dark";
    } catch (_) {
      return "dark";
    }
  };

  const followMedia = (theme) => {
    for (const el of document.querySelectorAll("source[media], meta[name='theme-color'][media], [data-media]")) {
      if (!el.dataset.media) el.dataset.media = el.getAttribute("media");
      const wants = /prefers-color-scheme:\s*(dark|light)/.exec(el.dataset.media)?.[1];
      if (wants) el.setAttribute("media", wants === theme ? "all" : "not all");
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
    root.dataset.theme = theme;
    followMedia(theme);
  };

  apply(saved());

  document.addEventListener("DOMContentLoaded", () => {
    followMedia(root.dataset.theme);
    for (const button of document.querySelectorAll(".look")) {
      button.hidden = false;
      button.addEventListener("click", () => {
        const theme = root.dataset.theme === "light" ? "dark" : "light";
        try {
          localStorage.setItem(KEY, theme);
        } catch (_) {
          // Private browsing: the choice lasts for this page only.
        }
        atOnce(() => apply(theme));
      });
    }
  });
})();
