// The home page's demo: recordings of the real apps (demo/db.js and demo/ssh.js), played as
// elements by rrweb's player (demo/replay.js). .github/demo/README.md says how they are made.
//
// - Nothing of it loads before the page has: the still picture is there meanwhile. SpelaionSSH's
//   recording loads only when that app is chosen.
// - It pauses out of sight, and with reduced motion each chapter is a still picture.
// - A recording carries its own marks: "chapter" (where each one starts), "still" (its picture)
//   and "look" (the part of the window a phone shows).
(() => {
  const $ = (selector) => document.querySelector(selector);
  const root = document.documentElement;
  const win = $(".win");
  const play = $("#play");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const APPS = ["db", "ssh"];

  let app = "db";
  let scene = 0;
  let bars = [];
  let playing = !calm.matches;
  let inView = true;
  let seen = true;

  const script = (src) => new Promise((ok, fail) => {
    document.head.append(Object.assign(document.createElement("script"), { src, onload: ok, onerror: fail }));
  });

  let engine;
  const loading = {};
  const takes = {}; // The recordings that are ready.
  /** The recording of an app once it can play, or nothing if it did not come: the still picture stays. */
  const load = (name) => loading[name] ??= (async () => {
    // The player leaves its document open, which would keep the page from ever finishing to load.
    if (document.readyState !== "complete") {
      await new Promise((done) => addEventListener("load", done, { once: true }));
    }
    await Promise.all([engine ??= script("/demo/replay.js"), script(`/demo/${name}.js`)]);
    const events = window.demos[name];
    const marks = (tag) => events
      .filter((e) => e.type === 5 && e.data.tag === tag)
      .map((e) => ({ at: e.timestamp - events[0].timestamp, value: e.data.payload }));
    const stage = $(`#stage-${name}`);
    const player = new window.rrwebReplay.Replayer(events, {
      root: stage, mouseTail: false, triggerFocus: false, showWarning: false,
      insertStyleRules: ["html[data-theme=light]{color-scheme:light}", "html[data-theme=dark]{color-scheme:dark}"],
    });
    const take = {
      player, stage, looks: marks("look"),
      starts: marks("chapter").map((m) => m.at),
      stills: marks("still").map((m) => m.at),
    };
    player.on("fullsnapshot-rebuilded", () => dress(take));
    player.on("finish", () => { if (name === app) go(0); });
    return takes[name] = take;
  })().catch(() => { engine = loading[name] = undefined; }); // Asked for again, it tries again.

  /** The recorded app follows the page's theme. */
  const dress = (take) => {
    const recorded = take.player.iframe.contentDocument?.documentElement;
    if (recorded) recorded.dataset.theme = root.dataset.theme === "light" ? "light" : "dark";
  };

  /** Points the phone's view at the part of the window where the action is. */
  const aim = (take, now, cut) => {
    const look = take.looks.findLast((l) => l.at <= now + 1)?.value;
    if (!look || look === take.look) return;
    take.look = look;
    take.stage.classList.toggle("cut", !!cut);
    ["--cx", "--cy", "--cw"].forEach((name, i) => take.stage.style.setProperty(name, look[i]));
  };

  const progress = (p) => bars.forEach((bar, i) => bar.style.setProperty("--p", i < scene ? 1 : i > scene ? 0 : p));
  const mark = (i) => {
    scene = i;
    bars.forEach((bar, k) => bar.parentElement.setAttribute("aria-current", k === i));
  };

  /** Plays chapter i (or from `from`), or shows its still picture while the demo is paused. */
  let turn = 0;
  const go = async (i, from) => {
    const mine = ++turn;
    mark(i);
    const take = await load(app);
    if (!take || mine !== turn) return; // Something else was asked for meanwhile.
    for (const name of APPS) $(`#stage-${name}`).hidden = name !== app;
    const at = from ?? (playing ? take.starts[i] : take.stills[i]);
    take.look = null;
    aim(take, at, true);
    if (playing && seen) take.player.play(at);
    else take.player.pause(at);
    progress(playing ? 0 : 1);
    dress(take);
  };

  requestAnimationFrame(function tick() {
    const take = takes[app];
    const now = take && playing && seen ? take.player.getCurrentTime() : 0;
    if (now > 0) {
      const i = Math.min(Math.max(take.starts.findLastIndex((at) => at <= now + 1), 0), bars.length - 1);
      if (i !== scene) mark(i);
      progress(Math.min((now - take.starts[i]) / (take.starts[i + 1] - take.starts[i]), 1));
      aim(take, now);
    }
    requestAnimationFrame(tick);
  });

  const label = () => {
    play.classList.toggle("paused", !playing);
    play.lastElementChild.textContent = playing ? "Pause" : "Play";
    play.setAttribute("aria-label", playing ? "Pause the demo" : "Play the demo");
  };

  const show = (name) => {
    const old = app;
    app = name;
    for (const a of APPS) {
      const tab = $(`#tab-${a}`);
      tab.setAttribute("aria-selected", a === app);
      tab.tabIndex = a === app ? 0 : -1;
      $(`#chaps-${a}`).hidden = a !== app;
    }
    $("#demo").setAttribute("aria-labelledby", `tab-${app}`);
    win.dataset.app = app;
    bars = [...document.querySelectorAll(`#chaps-${app} i`)];
    if (old !== app && takes[old]) {
      $(`#stage-${old}`).hidden = true;
      takes[old].player.pause();
    }
    go(0);
  };

  for (const name of APPS) {
    $(`#tab-${name}`).addEventListener("click", () => show(name));
    [...$(`#chaps-${name}`).children].forEach((button, i) => button.addEventListener("click", () => go(i)));
  }
  $(".apps").addEventListener("keydown", (event) => {
    if (!/^Arrow(Left|Right)$/.test(event.key)) return;
    const other = app === "db" ? "ssh" : "db";
    show(other);
    $(`#tab-${other}`).focus();
  });
  play.addEventListener("click", async () => {
    playing = !playing;
    label();
    const take = await load(app);
    if (!take) return;
    if (playing) go(scene, take.player.getCurrentTime() || undefined);
    else take.player.pause();
  });
  calm.addEventListener("change", () => {
    playing = !calm.matches;
    label();
    go(scene);
  });

  // Out of sight, on this page or in another tab, it waits where it was.
  const look = async () => {
    const now = inView && !document.hidden;
    if (now === seen) return;
    seen = now;
    const take = await load(app);
    if (!take || !playing) return;
    if (seen) take.player.play(take.player.getCurrentTime());
    else take.player.pause();
  };
  new IntersectionObserver((entries) => { inView = entries.at(-1).isIntersecting; look(); }, { threshold: .15 }).observe(win);
  document.addEventListener("visibilitychange", look);

  new ResizeObserver(() => win.style.setProperty("--ww", win.clientWidth)).observe(win);
  new MutationObserver(() => Object.values(takes).forEach(dress)).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  label();
  show("db");
})();
