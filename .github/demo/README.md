# The demo of the home page

What plays at the top of the home page is a recording of the real apps, with made-up data: not a
video, but the elements of their windows ([rrweb](https://github.com/rrweb-io/rrweb)). Record an
app again when its interface no longer looks like the one in the page.

You need Windows with SpelaionDB and SpelaionSSH installed (the releases you want to show), Node 22
or newer, Docker, Microsoft Edge and `ssh-keygen`. From this folder:

```sh
npm ci
node servers.mjs up       # a PostgreSQL with a shop's data and six SSH hosts, only for this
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

## What the page reads

`assets/home.js` plays the recordings and follows the marks the scripts leave in them:

- `chapter`: a chapter starts. There are four for each app, in the order of its captions in
  `index.html`, and an `end`. Change both together.
- `still`: the picture of the chapter for people who ask for less motion.
- `look`: the part of the window a phone shows from then on, as `[x, y, width]`.

`grid.js` copies SpelaionDB's results, which the app paints on a canvas, to elements that can be
recorded. `pack.mjs` puts the app's icons inside the recording, gives SpelaionSSH's terminal its
light colors, and stops if something of your computer is left: your user's name, its own or a
folder of yours.

The player, `demo/replay.js`, is `dist/replay.umd.min.cjs` of `@rrweb/replay` with its license on
top. Keep it at the version of `@rrweb/record` in `package.json`.
