// The results grid is a canvas: each paint is copied to an <svg> beside it, with the theme's
// tokens for colors, so the recording is made of elements and follows the theme.
(() => {
  const TOKENS = ["--grid-text", "--muted", "--grid-line", "--grid-header", "--grid-bg", "--grid-stripe", "--accent-soft", "--accent", "--value-number", "--value-date", "--value-bool", "--value-text", "--value-null"];
  const probe = document.createElement("canvas").getContext("2d");
  const norm = (c) => { probe.fillStyle = "#000"; probe.fillStyle = c; return probe.fillStyle; };
  let map, theme;
  const names = () => { const t = document.documentElement.dataset.theme; if (theme === t) return map; theme = t; map = new Map(); const s = getComputedStyle(document.documentElement); for (const n of TOKENS) { const v = norm(s.getPropertyValue(n).trim()); if (!map.has(v)) map.set(v, n); } window.__tokens = Object.fromEntries(TOKENS.map((n) => [n, norm(s.getPropertyValue(n).trim())])); return map; };
  const paint = (c) => { const n = names().get(norm(c)); return n ? `var(${n})` : c; };
  const P = CanvasRenderingContext2D.prototype, esc = (t) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  const mine = (ctx) => ctx.canvas.classList?.contains("grid-canvas"), r = (n) => Math.round(n * 10) / 10;
  const wrap = (name, fn) => { const real = P[name]; P[name] = function (...a) { if (mine(this)) fn(this, a); return real.apply(this, a); }; };
  const flush = (ctx) => { const c = ctx.canvas; if (!c.isConnected) return; let svg = c.parentElement.querySelector("svg.grid-copy"); if (!svg) { svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("class", "grid-copy"); svg.setAttribute("aria-hidden", "true"); c.after(svg); } const w = c.clientWidth, h = c.clientHeight; const html = ctx.__ops.join(""); if (svg.__html === html) return; svg.__html = html; svg.setAttribute("style", `position:absolute;left:0;top:0;width:${w}px;height:${h}px;overflow:hidden;pointer-events:none`); svg.innerHTML = html; };
  wrap("setTransform", (ctx) => { ctx.__ops = []; if (!ctx.__due) { ctx.__due = true; queueMicrotask(() => { ctx.__due = false; flush(ctx); }); } });
  wrap("fillRect", (ctx, [x, y, w, h]) => ctx.__ops?.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" style="fill:${paint(ctx.fillStyle)}"/>`));
  wrap("strokeRect", (ctx, [x, y, w, h]) => ctx.__ops?.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" style="fill:none;stroke:${paint(ctx.strokeStyle)}"/>`));
  wrap("fillText", (ctx, [t, x, y]) => ctx.__ops?.push(`<text x="${r(x)}" y="${r(y)}" style="fill:${paint(ctx.fillStyle)};font:${ctx.font.replace(/"/g, "'")};text-anchor:${ctx.textAlign === "right" ? "end" : "start"};dominant-baseline:central">${esc(t)}</text>`));
})();
