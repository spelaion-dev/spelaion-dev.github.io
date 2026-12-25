# The recordings: the home page's demo and the docs' clips

What plays at the top of the home page is a recording of the real apps, with made-up data: not a
video, but the elements of their windows ([rrweb](https://github.com/rrweb-io/rrweb)). Record an
app again when its interface no longer looks like the one in the page.

The docs' clips, short recordings that show where an option is, are made with the same tools:
[they come below](#the-clips-of-the-docs).

You need Windows with SpelaionDB and SpelaionSSH installed (the releases you want to show), Node 22
or newer, Docker, Microsoft Edge and `ssh-keygen`. From this folder:

```sh
npm ci
node servers.mjs up       # a PostgreSQL with a shop's data and eight SSH hosts, only for this
node db.mjs               # SpelaionDB, about 45 seconds: takes/db.json
node ssh.mjs              # SpelaionSSH, the same: takes/ssh.json
node pack.mjs db          # demo/db.js, what the page loads
node pack.mjs ssh         # demo/ssh.js
node stills.mjs           # the four pictures shown until the player is there
node servers.mjs down
```

Then look at the home page on your computer (the README at the root says how): both apps, their
four chapters, light and dark, wide and at 360 px.

- You can go on using the computer meanwhile: the apps' windows stay off the screen and never take
  the focus. They start with a folder of settings of their own, deleted at the end, so your
  connections neither appear nor change.
- `SPELAIONDB_APP` and `SPELAIONSSH_APP` say where each program is, if it is not where its
  installer leaves it. A build of your own works too.
- To look at a recording before it replaces the one in the page, give a folder:
  `node pack.mjs db some-folder` and, with both apps there, `node stills.mjs some-folder`.

## When a step fails

The scripts find buttons by their name, so a renamed one stops them. `node db.mjs --dry` (or
`ssh.mjs`) goes through the steps without recording and leaves a picture of each in `takes/`, and
one of where it stopped.

## What the home page reads

`assets/home.js` plays the recordings and follows the marks the scripts leave in them:

- `chapter`: a chapter starts. There are four for each app, in the order of its captions in
  `index.html`, and an `end`. Change both together.
- `still`: the picture of the chapter for people who ask for less motion.
- `look`: the part of the window a phone shows from then on, as `[x, y, width]`.

`grid.js` copies SpelaionDB's results, which the app paints on a canvas, to elements that can be
recorded. `clean.mjs`, for the demo and the clips, puts the app's icons inside the recording, gives
SpelaionSSH's terminal its light colors, and stops if something of your computer is left: your
user's name, its own or a folder of yours. `open-db.mjs` and `open-ssh.mjs` open each app with the
made-up data. The SSH hosts have a `docker` and a `kubectl` that only answer with made-up containers
and pods (`hosts/`), and SpelaionSSH is told not to look for those of your computer.

The player, `demo/replay.js`, is `dist/replay.umd.min.cjs` of `@rrweb/replay` with its license on
top. Keep it at the version of `@rrweb/record` in `package.json`.

## The clips of the docs

A clip shows the way to one option in 3 to 8 seconds: the whole window, the pointer going to the
option, a mark around it, and the view coming closer until it can be read. It is there to be found,
not to be used: it ends with the option marked, or with what it did in the tree.

With the servers up (`node servers.mjs up`), from this folder:

```sh
node clips-db.mjs                    # all of SpelaionDB's, about 20 minutes
node clips-ssh.mjs                   # all of SpelaionSSH's, about 20 minutes
node clips-db.mjs explorer-plug      # only that one, or the ones you name
node clips-db.mjs explorer-plug --dry      # its steps without recording: pictures in takes/
node clips-db.mjs explorer-plug --stills   # only its still pictures, from the recording there is
```

Each command leaves in `clips/db/` or `clips/ssh/` the recording and its four still pictures (dark
and light, wide and for phones), which are its last moment, and `shared.json`: what all the clips of
an app have in common (its styles, fonts and icons), which a reader downloads once. Commit the
folder whole. A clip whose option is not found stops with its name and a picture of where, and keeps
the version it had; the others go on.

**When to record them again:** when a release changes how the parts of the window in the clips look
or where they are. Record the newest release of the app, the one the docs describe. The docs need no
new build for it: the pages load the clips by name.

### To add a clip

1. In `clips-db.mjs` or `clips-ssh.mjs`, add it to the list with the name of its page first, as in
   `explorer-plug`. `before` gets the window ready without recording, and `act` is the clip:
   - `step(option)`: the pointer goes to something on the way (a button, a category), marks it and
     presses it. `{ button: "right" }` for a menu, `{ twice: true }` for a double click.
   - `show(option, { area, phone, tight })`: the option the clip is about, once and last. `area` is
     the part of the window to come closer to, as `[x, y, width, height]` of the 1240 × 760 window,
     and `phone` that part on a phone, where only some 500 points of width can be read. With `tight`
     the mark goes around the text of a line and not to the end of its box. Several options in a
     list are marked together.
   - `press`, `type`, `sleep` and `over`, for what happens after it, such as typing in a filter.
   - For a setting of SpelaionSSH, `setting(category, option)` is all of it. SpelaionDB has also
     `typeOf` for a connection type, `form` and `profile` for the forms of a connection and of a
     network profile, and `menu` for the menu of a row of the explorer.
   - In SpelaionDB's, `files` are files the clip needs in the run's folder, by their path there: a
     connection of the person's own (`personal/`) or a change in the repository (`shop/`). `null`
     takes one away. Before the next clip, all is as it was.
   - What a clip leaves open or on in the app itself (a tab, a filter, a setting), `ready` puts back
     before the next one.
2. In [`../docs-site/clips-db.json` or `clips-ssh.json`](../docs-site/README.md#the-clips), say its
   page, its heading and the way to the option in words.
3. Rehearse it with `--dry`, record it by its name, and look at its page on your computer: light and
   dark, wide and at 360 px.

The names, connections and data in sight are those of `servers.mjs`, the two `open-*.mjs` and, for
the clips alone, `clips-ssh-data.mjs` (a key with a passphrase, a team's folder and what agents may
do) and `more-db.mjs` (another client's connections to import, a key with a passphrase, other
programs' sessions for the monitor, and an AI agent). SpelaionDB's agent is the `spelaiondb` command
that comes with the app; `SPELAIONDB_CLI` names another one.
Before you commit, look at each new still picture: `clean.mjs` finds your user and your folders, not
everything a page of the app may read from your computer. SpelaionSSH's page of keys lists those of
an SSH agent: its clip stops if there is one running.

`assets/clips.js` plays them and `assets/clips.css` is how they look. It loads the player and a clip
when the reader comes near it, plays it once when it is in view, and lets go of it when it is far
again. With reduced motion, without JavaScript or if something does not load, the still picture is
what there is. The marks it follows are `mark` (what `step` and `show` leave) and `end`.
