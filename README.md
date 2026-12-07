# Ember Cup — Tactical Soccer

**"Ember Cup — 120-second 5v5 tactical soccer: passing lanes, through-balls, stamina, diving keepers, cheering crowd"**

A complete, original 2D soccer game for the make.fun best-soccer-game bounty.
Ember Reds vs Azure Blues, 5-a-side, a 120-second match with a clock that ends
it, a scoreboard, kickoff, goals, and a full-time screen with match stats.

## How to play

Open `game/index.html` in a desktop browser (no network, no build step) or run
`node serve.ts` — the game is plain static files under `game/`.

- **WASD / arrows** — move the highlighted player (control auto-switches to the
  home player nearest the ball)
- **SHIFT** — sprint; stamina drains and regenerates, slow players are slower
- **SPACE (hold)** — charge a shot, release to shoot at the far post
- **X** — pass to the open teammate (a through-ball that leads the run)
- **Mouse** — click the pitch to pass there, click the goal to shoot at it
- **P** pause · **M** mute · **R** restart

## What makes it tactical

- **Passing lanes**: green lines show open lanes from the ball carrier, red
  dashed lines show a defender sitting in the lane — shaping a move beats
  chasing the ball.
- **Through-balls**: passes lead the receiver upfield into space.
- **Stamina**: sprinting drains a visible stamina bar; exhausted players move
  slower, so sprinting is a resource, not a default.
- **Pressing AI**: the nearest defender presses the carrier while teammates
  hold a shifted formation; attackers make runs when their team has the ball.
- **Diving keepers**: keepers track the ball and dive at the interception
  point of fast shots; shots aim at the far post away from the keeper.
- **Feel**: the ball has a motion trail and spin, shots rise with power, the
  crowd jumps and roars on a goal, and synthesized WebAudio gives kicks,
  whistles and crowd noise — no audio files, no network.

## Match flow

Title screen → 3-second kickoff countdown → 1st/2nd half with a live clock →
goal banners with crowd cheers and a kickoff reset → full time with the final
score and match stats (shots, passes, goals, best streak) → R to play again.

## Files

- `game/index.html` — the page (canvas + module script, nothing else)
- `game/src/config.js` — every tunable number: match length, formations, speeds
- `game/src/physics.js` — ball/player movement, collisions, goals, kickoffs
- `game/src/ai.js` — formations, pressing, keeper dives, pass/shoot decisions
- `game/src/render.js` — pitch, crowd, players, ball, scoreboard, screens
- `game/src/audio.js` — synthesized WebAudio: kicks, passes, whistles, crowd
- `game/src/main.js` — game loop, input, possession, match flow, shot staging
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders: cover (mid-attack with pass lanes),
  title screen, GOAL! moment, full time
- `shots.json` — how each screenshot was staged (`?shot=…&seed=7`)

## Verification (headless-Chrome playtest, 2026-12-08)

- 0 console errors, 0 exceptions, 0 failed requests, 0 external requests
- Title → SPACE → countdown → play; sprint moves the player and drains
  stamina; X passes (pass count rises); forcing the clock to 0 ends the match
  at FULL TIME; R restarts to countdown
- During the tactics candidate's blind playtest the AI scored a goal
  (1–0), proving the attack/keeper loop produces goals
- `main.ts` run twice produces byte-identical `dossier.json` (sha256 recorded
  in the build report)
