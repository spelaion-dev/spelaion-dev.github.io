// The clips of the docs: short recordings of the real apps that show where an option is, played as
// elements by rrweb's player (demo/replay.js, the home page's). .github/demo/README.md says how
// they are made, and .github/docs-site/ where each one goes.
//
// - A clip loads when the reader gets near it, plays once when it is in sight, one at a time, and
//   stays on its last moment. What an app's clips share (clips/<app>/shared.json) loads once.
// - With reduced motion, without JavaScript or if something does not come, there is a still picture
//   of that last moment.
// - A recording carries its own marks: "mark", the option in sight (its elements, `ids`, and where
//   they were, `rect`) and, for the one the clip is about, the part of the window to come closer to
//   (`area`, and `phone` on one).
(() => {
  const WIDTH = 1240;
  const HEIGHT = 760;
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const phone = matchMedia("(max-width: 36rem)");

  /** What `make` gives, asked for once; if it fails, it can be asked for again. */
  const kept = new Map();
  const once = (key, make) => {
    if (!kept.has(key)) kept.set(key, make().catch((error) => { kept.delete(key); throw error; }));
    return kept.get(key);
  };
  const json = (path) => once(path, async () => {
    const answer = await fetch(path);
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return answer.json();
  });
  const engine = () => once("engine", () => new Promise((done, fail) => {
    document.head.append(Object.assign(document.createElement("script"), { src: "/demo/replay.js", onload: done, onerror: fail }));
  }));
  /** A clip's events, with the texts it shares with the app's others back in their place. */
  const recording = async (name) => {
    const [events, shared] = await Promise.all([json(`/clips/${name}.json`), json(`/clips/${name.split("/")[0]}/shared.json`), engine()]);
    const fill = (value) => {
      if (typeof value === "string") {
        // A folder called "shared" is a text of the app, not a code.
        if (!/^shared:[0-9a-f]{12}$/.test(value)) return value;
        if (!(value in shared)) throw new Error(`${name} needs ${value}`);
        return shared[value];
      }
      if (Array.isArray(value)) return value.map(fill);
      if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, fill(inner)]));
      return value;
    };
    return fill(events);
  };

  /** A dialog of the recording takes the keyboard's focus as it opens: it goes back to the page. */
  const keepFocus = (dialog) => {
    for (const name of ["show", "showModal", "close"]) {
      const own = dialog[name];
      dialog[name] = function (...values) {
        const reader = document.activeElement;
        own.apply(this, values);
        if (document.activeElement === reader) return;
        document.activeElement?.blur();
        reader?.focus({ preventScroll: true });
      };
    }
  };

  const between = (low, value, high) => Math.min(Math.max(value, low), high);
  /** The part of the window to show for a mark, as [x, y, width]: all of it, or `area` up close. */
  const frame = ({ rect, area, phone: small } = { rect: [WIDTH / 2, HEIGHT / 2, 0, 0] }) => {
    const [width, height] = phone.matches ? [360, 300] : [720, 441.3];
    const whole = Math.max(width / WIDTH, height / HEIGHT);
    const [left, top, wide, high] = (area && phone.matches && small) || area || rect;
    const scale = area ? between(phone.matches ? 0.95 : whole, Math.min(width / wide, height / high), 1.25) : whole;
    // Where the area fits, it goes in the middle; where it does not, the option does.
    const place = (view, start, size, option, long, end) => {
      const at = size <= view ? start + (size - view) / 2
        : long > view ? option - 24
          : between(start, option + (long - view) / 2, start + size - view);
      return between(0, at, end - view);
    };
    return [
      place(width / scale, left, wide, rect[0], rect[2], WIDTH),
      place(height / scale, top, high, rect[1], rect[3], HEIGHT),
      width / scale,
    ];
  };

  const clips = [...document.querySelectorAll(".clip")].map((figure) => {
    const view = figure.querySelector(".clip-view");
    const button = figure.querySelector(".clip-play");
    const alt = view.querySelector("img").alt;
    const clip = { figure, view, seen: false, over: false, held: false };
    let player;
    let stage;
    let marks = [];
    let ready;

    /** ready, playing, paused, over (on the last moment), still (its picture), failed or none yet. */
    const say = (state) => {
      clip.state = figure.dataset.state = state;
      if (!state) delete figure.dataset.state;
      button.textContent = { playing: "Pause", over: "Play again" }[state] ?? (clip.over ? "Play again" : "Play");
      button.setAttribute("aria-label", `${button.textContent}: ${alt}`);
    };
    const dress = () => {
      const recorded = player?.iframe.contentDocument?.documentElement;
      if (recorded) recorded.dataset.theme = root.dataset.theme === "light" ? "light" : "dark";
    };
    /** Where a mark is here: the reader's fonts may leave its elements somewhere else than when recorded. */
    const place = ({ ids, rect, tight }) => {
      const boxes = (ids ?? []).map((id) => player.getMirror().getNode(id)).map((node) => {
        if (!node?.isConnected || !tight) return node?.isConnected && node.getBoundingClientRect();
        const range = node.ownerDocument.createRange();
        if (node.matches("button, input, select, textarea")) range.selectNode(node);
        else range.selectNodeContents(node);
        return range.getBoundingClientRect();
      });
      if (!boxes.length || !boxes.every((box) => box && box.width)) return rect;
      const left = Math.min(...boxes.map((box) => box.left));
      const top = Math.min(...boxes.map((box) => box.top));
      return [left, top, Math.max(...boxes.map((box) => box.right)) - left, Math.max(...boxes.map((box) => box.bottom)) - top];
    };
    /** Shows a mark of the recording, or none; `cut` goes there without moving. */
    const point = (mark, cut) => {
      const ring = stage.querySelector(".clip-mark");
      stage.classList.toggle("cut", !!cut);
      ring.classList.toggle("on", !!mark && !(cut && !mark.area));
      if (!mark) return;
      const rect = place(mark);
      const part = frame({ ...mark, rect });
      ["--x", "--y", "--w"].forEach((name, i) => stage.style.setProperty(name, part[i]));
      // As thick on the page whatever the view's scale is, and whole at the window's edges.
      const thick = Math.max(1, part[2] / view.clientWidth);
      const edge = 7 * thick;
      const [left, top] = [Math.max(rect[0] - edge, 2), Math.max(rect[1] - edge, 2)];
      ring.style.setProperty("--thick", thick);
      Object.assign(ring.style, {
        left: `${left}px`, top: `${top}px`,
        width: `${Math.min(rect[0] + rect[2] + edge, WIDTH - 2) - left}px`,
        height: `${Math.min(rect[1] + rect[3] + edge, HEIGHT - 2) - top}px`,
      });
      stage.offsetWidth; // Takes the place before anything moves from it.
    };
    const start = () => {
      const first = marks.find(({ mark }) => mark);
      point(first && { rect: first.mark.rect }, true);
    };

    const load = () => ready ??= (async () => {
      const events = await recording(figure.dataset.clip);
      if (!ready) return; // It went far away meanwhile.
      marks = events.filter((e) => e.type === 5 && e.data.tag === "mark").map((e) => ({ mark: e.data.payload }));
      stage = Object.assign(document.createElement("div"), { className: "clip-stage", inert: true });
      const ring = Object.assign(document.createElement("div"), { className: "clip-mark" });
      view.append(stage);
      player = new window.rrwebReplay.Replayer(events, {
        root: stage, mouseTail: false, triggerFocus: false, showWarning: false,
        insertStyleRules: [
          "html[data-theme=light]{color-scheme:light}", "html[data-theme=dark]{color-scheme:dark}",
          "dialog{outline:none}", // The browser's, as the player opens it: in the app there is none.
        ],
      });
      // Firefox swaps the empty document of a new iframe for another a moment later, and the player
      // refuses that one. Opening it makes it the one that stays.
      player.iframe.contentDocument.open();
      player.iframe.contentDocument.close();
      keepFocus(player.iframe.contentWindow.HTMLDialogElement.prototype);
      stage.append(ring);
      player.on("fullsnapshot-rebuilded", dress);
      player.on("custom-event", (event) => { if (event.data.tag === "mark" && clip.state === "playing") point(event.data.payload); });
      player.on("finish", () => { if (clip.state === "playing") end(); });
      start();
      player.pause(1);
      dress();
      view.setAttribute("role", "img");
      view.setAttribute("aria-label", alt);
      say("ready");
    })().catch((error) => {
      console.warn(error);
      clip.unload();
      clip.over = true;
      say("failed");
      next();
    });

    const end = () => {
      clip.over = true;
      say("over");
      next();
    };
    clip.load = load;
    clip.play = async () => {
      await load();
      if (!player || current !== clip || clip.state === "playing") return;
      if (clip.state === "paused") {
        say("playing");
        return player.play(player.getCurrentTime());
      }
      start();
      say("playing");
      player.play(1);
    };
    clip.pause = () => {
      if (clip.state !== "playing") return;
      player.pause();
      say("paused");
    };
    /** Its last moment, at once. */
    clip.last = figure.last = async () => {
      await load();
      if (!player) return;
      player.pause(player.getMetaData().totalTime);
      point(marks.findLast(({ mark }) => mark)?.mark, true);
      end();
    };
    clip.unload = () => {
      player?.destroy();
      stage?.remove();
      player = stage = ready = undefined;
      view.removeAttribute("role");
      view.removeAttribute("aria-label");
      say(clip.over ? "still" : "");
    };
    clip.dress = dress;
    clip.aim = () => {
      if (clip.state === "over") point(marks.findLast(({ mark }) => mark)?.mark, true);
      else if (clip.state === "ready") start();
    };

    button.addEventListener("click", () => {
      if (clip.state === "playing") {
        clip.held = true;
        return clip.pause();
      }
      clip.held = false;
      if (current && current !== clip) current.pause();
      current = clip;
      clip.play();
    });
    new ResizeObserver(() => view.style.setProperty("--size", view.clientWidth)).observe(view);
    return clip;
  });

  /** One plays at a time: the first in sight that has not, once the one before is over or gone. */
  let current;
  const next = () => {
    if (calm.matches) return;
    if (document.hidden || (current && !current.seen)) current?.pause();
    if (document.hidden || (current?.state === "playing")) return;
    const waiting = clips.find((clip) => clip.seen && !clip.over && !clip.held);
    if (!waiting) return;
    current = waiting;
    waiting.play();
  };

  const near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const clip = clips.find(({ figure }) => figure === target);
      if (!isIntersecting) clip.unload();
      else if (!clip.over && !calm.matches) clip.load();
    }
  }, { rootMargin: "120% 0px" });
  const sight = new IntersectionObserver((entries) => {
    for (const { target, intersectionRatio, intersectionRect, rootBounds } of entries) {
      const clip = clips.find(({ view }) => view === target);
      clip.seen = intersectionRatio >= 0.6 || intersectionRect.height >= 0.6 * (rootBounds?.height ?? Infinity);
    }
    next();
  }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });

  const begin = () => {
    for (const { figure, view } of clips) {
      near.observe(figure);
      sight.observe(view);
    }
  };
  if (document.readyState === "complete") begin();
  else addEventListener("load", begin, { once: true });

  document.addEventListener("visibilitychange", next);
  calm.addEventListener("change", () => clips.forEach((clip) => clip.unload()));
  phone.addEventListener("change", () => clips.forEach((clip) => clip.aim()));
  new MutationObserver(() => clips.forEach((clip) => clip.dress())).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
})();
