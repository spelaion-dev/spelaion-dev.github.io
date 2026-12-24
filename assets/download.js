// The download links of every page. Each app's latest release is asked of GitHub's API once:
// - a button `a[data-download="<app>"]` gets the installer for this visitor's system, and its
//   `[data-label]` says which;
// - a link `a[data-app="<app>"][data-asset="<pattern>"]` gets the file its pattern names;
// - a line `[data-release="<app>"]` gets the version, the release notes and, when it has
//   `data-all`, a link to every download;
// - a `[data-version="<app>"]` in a sentence gets the version's first two numbers;
// - the page's data for search engines, `script[data-structured="<app>"]`, gets the version.
// Without JavaScript, or if GitHub cannot be reached, they all keep the latest release's page.
(() => {
  const APPS = {
    db: {
      repo: "spelaion-dev/spelaiondb",
      windows: [/_x64-setup\.exe$/, "Download for Windows"],
      macArm: [/_aarch64\.dmg$/, "Download for Apple Silicon Macs"],
      macIntel: [/_x64\.dmg$/, "Download for Intel Macs"],
      linux: [/\.AppImage$/, "Download for Linux (AppImage)"],
    },
    ssh: {
      repo: "spelaion-dev/spelaionssh",
      windows: [/_x64-setup\.exe$/, "Download for Windows"],
      macArm: [/_apple-silicon\.dmg$/, "Download for Apple Silicon Macs"],
      macIntel: [/_intel\.dmg$/, "Download for Intel Macs"],
      // A release from before ADR-033 had one dmg for every Mac.
      macAny: [/_universal\.dmg$/, "Download for macOS"],
      linux: [/\.AppImage$/, "Download for Linux (AppImage)"],
    },
  };

  const ua = navigator.userAgent;
  let os = "other";
  if (/Windows/i.test(ua)) os = "windows";
  else if (/Mac OS X|Macintosh/i.test(ua) && !/iPhone|iPad/i.test(ua)) os = "mac";
  else if (/Linux/i.test(ua) && !/Android/i.test(ua)) os = "linux";

  // Every Mac browser says "Intel"; only Chromium's client hints tell the truth. Without them,
  // Apple Silicon, which every Mac sold since 2021 has.
  const intelMac = (async () => {
    try {
      const hints = navigator.userAgentData && await navigator.userAgentData.getHighEntropyValues(["architecture"]);
      return !!hints && hints.architecture === "x86";
    } catch (_) {
      return false;
    }
  })();

  const used = new Set(
    [...document.querySelectorAll("[data-download], [data-app], [data-release]")]
      .map((el) => el.dataset.download || el.dataset.app || el.dataset.release),
  );

  for (const key of used) {
    const app = APPS[key];
    if (!app) continue;
    (async () => {
      let release;
      try {
        const response = await fetch(`https://api.github.com/repos/${app.repo}/releases/latest`, {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (!response.ok) return;
        release = await response.json();
      } catch (_) {
        return;
      }
      const assets = release.assets || [];
      const find = (pattern) => assets.find((a) => pattern.test(a.name));

      for (const a of document.querySelectorAll(`a[data-app="${key}"][data-asset]`)) {
        const asset = find(new RegExp(a.dataset.asset));
        if (asset) a.href = asset.browser_download_url;
      }

      let pick = app[os];
      if (os === "mac") {
        pick = (await intelMac) ? app.macIntel : app.macArm;
        if (!find(pick[0]) && app.macAny) pick = app.macAny;
      }
      const asset = pick && find(pick[0]);
      for (const button of document.querySelectorAll(`a[data-download="${key}"]`)) {
        if (!asset) continue;
        button.href = asset.browser_download_url;
        const label = button.querySelector("[data-label]");
        if (label) label.textContent = pick[1];
      }

      const version = (release.tag_name || "").replace(/^v/, "");
      if (!version || !release.html_url) return;
      for (const el of document.querySelectorAll(`[data-version="${key}"]`)) {
        el.textContent = version.split(".").slice(0, 2).join(".");
      }
      for (const line of document.querySelectorAll(`[data-release="${key}"]`)) {
        const parts = [document.createElement("span")];
        parts[0].textContent = `Version ${version}`;
        parts.push(Object.assign(document.createElement("a"), { href: release.html_url, textContent: "Release notes" }));
        if (line.dataset.all) {
          parts.push(Object.assign(document.createElement("a"), { href: line.dataset.all, textContent: "Other systems" }));
        }
        line.replaceChildren(...parts);
      }
      for (const data of document.querySelectorAll(`script[data-structured="${key}"]`)) {
        data.textContent = JSON.stringify({ ...JSON.parse(data.textContent), softwareVersion: version });
      }
    })();
  }
})();
