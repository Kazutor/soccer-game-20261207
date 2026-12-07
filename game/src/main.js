// Ember Cup — main: game loop, input, possession, shooting, goals and match flow.
import { CONFIG, FORMATIONS } from './config.js';
import { aiStep, aimShot, choosePassReceiver, nearestToBall, shouldShoot } from './ai.js';
import { playCrowdCheer, playKick, playPass, playWhistle, toggleMute } from './audio.js';
import { clamp, dist, goalCenter, keepBallInPlay, kickBall, mulberry32, separatePlayers, spot, updateBall } from './physics.js';
import { drawBall, drawBanner, drawCrowd, drawFullTime, drawGoals, drawPassLanes, drawPitch, drawPlayer, drawScoreboard, drawTitleScreen } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const rng = mulberry32(Number(params.get('seed') || 7));

function makePlayer(team, index) {
  const role = FORMATIONS[team][index].role;
  return {
    team, index, role,
    number: team === 'home' ? index + 1 : index + 1,
    x: 0, y: 0, faceX: team === 'home' ? 1 : -1, faceY: 0,
    stamina: CONFIG.staminaMax,
  };
}

function resetPositions(state, kickoffTeam) {
  for (const pl of state.players) {
    const f = FORMATIONS[pl.team][pl.index];
    const s = spot(pl.team, f.x, f.y);
    pl.x = s.x;
    pl.y = s.y;
    pl.stamina = CONFIG.staminaMax;
    pl.faceX = pl.team === 'home' ? 1 : -1;
    pl.faceY = 0;
  }
  const p = CONFIG.pitch;
  state.ball.x = p.x + p.w / 2;
  state.ball.y = p.y + p.h / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.owner = null;
  state.ball.spin = 0;
  state.trail = [];
  // The kickoff team's striker starts on the ball.
  const striker = state.players.find((pl) => pl.team === kickoffTeam && pl.role === 'FW');
  if (striker) {
    striker.x = p.x + p.w / 2 - (kickoffTeam === 'home' ? 26 : -26);
    striker.y = p.y + p.h / 2;
    state.ball.owner = striker;
  }
}

function newState() {
  const players = [];
  for (let i = 0; i < CONFIG.playersPerTeam; i++) players.push(makePlayer('home', i));
  for (let i = 0; i < CONFIG.playersPerTeam; i++) players.push(makePlayer('away', i));
  const state = {
    phase: 'title',           // title | countdown | play | goal | fulltime
    phaseLabel: 'KICK OFF',
    timeLeft: CONFIG.matchSeconds,
    score: { home: 0, away: 0 },
    players,
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, spin: 0 },
    trail: [],
    controlled: null,         // the home player the user drives
    shotCharge: 0,
    charging: false,
    cheer: 0,                 // crowd excitement 0..1, decays
    banner: null,             // { title, sub, color, until }
    countdown: 0,
    stats: { shots: 0, passes: 0, goals: 0, bestStreak: 0, streak: 0 },
    goalScorer: null,
    time: 0,
  };
  resetPositions(state, 'home');
  return state;
}

const state = newState();

// ---- input: keyboard + mouse ----
const keys = new Set();
let mouse = { x: 0, y: 0, down: false };

function keyCode(e) {
  if (e.code === 'Space') return 'Space';
  return e.code;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  const code = keyCode(e);
  if (e.repeat) return;
  keys.add(code);
  if (code === 'KeyM') toggleMute();
  if (code === 'KeyR') restartMatch();
  if (code === 'KeyP') togglePause();
  if (code === 'Space') {
    if (state.phase === 'title') startMatch();
    else if (state.phase === 'play') state.charging = true;
    else if (state.phase === 'fulltime') restartMatch();
  }
  if (code === 'KeyX' && state.phase === 'play') doPass();
});

window.addEventListener('keyup', (e) => {
  const code = keyCode(e);
  keys.delete(code);
  if (code === 'Space' && state.charging) {
    state.charging = false;
    doShoot();
  }
});

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * 1280;
  mouse.y = ((e.clientY - r.top) / r.height) * 720;
});
canvas.addEventListener('mousedown', (e) => {
  if (state.phase === 'title') { startMatch(); return; }
  if (state.phase === 'fulltime') { restartMatch(); return; }
  if (state.phase !== 'play') return;
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * 1280;
  mouse.y = ((e.clientY - r.top) / r.height) * 720;
  // Click near the opponent goal = shoot at it; anywhere else = pass that way.
  const goal = goalCenter('away');
  if (dist(mouse.x, mouse.y, goal.x, goal.y) < 120) doShootAt(mouse.x, mouse.y);
  else doPassAt(mouse.x, mouse.y);
});

let paused = false;
function togglePause() {
  if (state.phase !== 'play') return;
  paused = !paused;
  state.phaseLabel = paused ? 'PAUSED' : '2ND HALF';
}

function startMatch() {
  state.phase = 'countdown';
  state.countdown = CONFIG.kickoffCountdown;
  state.phaseLabel = 'KICK OFF';
  playWhistle('kickoff');
}

function restartMatch() {
  const fresh = newState();
  Object.assign(state, fresh);
  state.phase = 'countdown';
  state.countdown = CONFIG.kickoffCountdown;
  state.phaseLabel = 'KICK OFF';
  paused = false;
  playWhistle('kickoff');
}

function endMatch() {
  state.phase = 'fulltime';
  state.phaseLabel = 'FULL TIME';
  playWhistle('fulltime');
  playCrowdCheer(true);
  state.cheer = 1;
}

// ---- actions: pass, shoot, goal ----
function controlledPlayer() {
  return state.controlled;
}

function doPass() {
  const passer = controlledPlayer();
  if (!passer || state.ball.owner !== passer) return;
  const mates = state.players.filter((p) => p.team === passer.team);
  const opps = state.players.filter((p) => p.team !== passer.team);
  const receiver = choosePassReceiver(passer, mates, opps);
  if (!receiver) return;
  // Through-ball: lead the receiver upfield so the pass meets the run.
  const attack = passer.team === 'home' ? 1 : -1;
  kickBall(state.ball, passer.x, passer.y, receiver.x + attack * 70, receiver.y, CONFIG.passSpeed);
  state.ball.owner = null;
  state.ball.spin = 1.2;
  state.stats.passes++;
  playPass();
}

function doPassAt(x, y) {
  const passer = controlledPlayer();
  if (!passer || state.ball.owner !== passer) return;
  kickBall(state.ball, passer.x, passer.y, x, y, CONFIG.passSpeed);
  state.ball.owner = null;
  state.ball.spin = 1.2;
  state.stats.passes++;
  playPass();
}

function doShoot() {
  const shooter = controlledPlayer();
  if (!shooter || state.ball.owner !== shooter) { state.shotCharge = 0; return; }
  const power = 0.45 + state.shotCharge * 0.55;
  const keeper = state.players.find((p) => p.team !== shooter.team && p.role === 'GK');
  const aim = aimShot(shooter, keeper, rng);
  kickBall(state.ball, shooter.x, shooter.y, aim.x, aim.y, CONFIG.shotSpeed * power);
  state.ball.owner = null;
  state.ball.spin = 2.4;
  state.stats.shots++;
  state.shotCharge = 0;
  playKick(power);
}

function doShootAt(x, y) {
  const shooter = controlledPlayer();
  if (!shooter || state.ball.owner !== shooter) return;
  kickBall(state.ball, shooter.x, shooter.y, x, y, CONFIG.shotSpeed);
  state.ball.owner = null;
  state.ball.spin = 2.4;
  state.stats.shots++;
  playKick(1);
}

function onGoal(scoringTeam) {
  state.score[scoringTeam]++;
  state.stats.goals++;
  state.stats.streak++;
  state.stats.bestStreak = Math.max(state.stats.bestStreak, state.stats.streak);
  state.goalScorer = scoringTeam;
  state.phase = 'goal';
  state.banner = {
    title: 'GOAL!',
    sub: `${scoringTeam === 'home' ? CONFIG.home.name : CONFIG.away.name} score — ${state.score.home} : ${state.score.away}`,
    color: scoringTeam === 'home' ? '#ffd166' : '#8ecae6',
    until: state.time + 2.4,
  };
  state.cheer = 1;
  playWhistle('goal');
  playCrowdCheer(true);
  state.phaseLabel = scoringTeam === 'home' ? 'EMBER LEAD!' : 'AZURE STRIKE!';
}

// ---- update ----
function update(dt) {
  state.time += dt;
  state.cheer = Math.max(0, state.cheer - dt * 0.35);
  state.shotCharge = state.charging ? Math.min(1, state.shotCharge + dt / CONFIG.shotChargeMax) : state.shotCharge;

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) { state.phase = 'play'; state.phaseLabel = state.timeLeft > CONFIG.matchSeconds / 2 ? '1ST HALF' : '2ND HALF'; }
    return;
  }
  if (state.phase === 'goal') {
    updateBall(state.ball, dt);
    if (state.time >= state.banner.until) {
      resetPositions(state, state.goalScorer === 'home' ? 'away' : 'home');
      state.phase = 'countdown';
      state.countdown = 1.2;
      state.phaseLabel = 'KICK OFF';
    }
    return;
  }
  if (state.phase !== 'play' || paused) return;

  state.timeLeft -= dt;
  if (state.timeLeft <= 0) { state.timeLeft = 0; endMatch(); return; }
  state.phaseLabel = state.timeLeft > CONFIG.matchSeconds / 2 ? '1ST HALF' : '2ND HALF';

  // Ball: free ball rolls; owned ball rides with its carrier.
  if (state.ball.owner) {
    const o = state.ball.owner;
    state.ball.x = o.x + o.faceX * 20;
    state.ball.y = o.y + o.faceY * 20;
    state.ball.vx = 0;
    state.ball.vy = 0;
  } else {
    updateBall(state.ball, dt);
    state.ball.spin += Math.hypot(state.ball.vx, state.ball.vy) * dt * 0.02;
    const goal = keepBallInPlay(state.ball);
    if (goal) { onGoal(goal); return; }
  }

  // Possession: a nearby player traps a loose ball.
  if (!state.ball.owner) {
    const { player, distance } = nearestToBall(state.players, state.ball);
    if (player && distance < CONFIG.playerRadius + CONFIG.ballRadius + 4 && Math.hypot(state.ball.vx, state.ball.vy) < 420) {
      state.ball.owner = player;
    }
  }

  // Control switches to the home player nearest the ball (or the carrier).
  const home = state.players.filter((p) => p.team === 'home');
  state.controlled = state.ball.owner && state.ball.owner.team === 'home'
    ? state.ball.owner
    : nearestToBall(home, state.ball).player;

  // User movement.
  const ctrl = state.controlled;
  if (ctrl) {
    let dx = 0;
    let dy = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const speed = (sprint && ctrl.stamina > 1 ? CONFIG.sprintSpeed : CONFIG.walkSpeed) * (0.72 + 0.28 * (ctrl.stamina / CONFIG.staminaMax));
      ctrl.x = clamp(ctrl.x + (dx / len) * speed * dt, CONFIG.pitch.x + 12, CONFIG.pitch.x + CONFIG.pitch.w - 12);
      ctrl.y = clamp(ctrl.y + (dy / len) * speed * dt, CONFIG.pitch.y + 12, CONFIG.pitch.y + CONFIG.pitch.h - 12);
      ctrl.faceX = dx / len;
      ctrl.faceY = dy / len;
      if (sprint && ctrl.stamina > 0) ctrl.stamina = Math.max(0, ctrl.stamina - CONFIG.staminaDrain * dt);
      else ctrl.stamina = Math.min(CONFIG.staminaMax, ctrl.stamina + CONFIG.staminaRegen * dt);
    } else {
      ctrl.stamina = Math.min(CONFIG.staminaMax, ctrl.stamina + CONFIG.staminaRegen * dt);
    }
  }

  // AI: everyone except the controlled home player.
  const away = state.players.filter((p) => p.team === 'away');
  for (const pl of state.players) {
    if (pl === ctrl) continue;
    const mates = state.players.filter((p) => p.team === pl.team);
    const opps = state.players.filter((p) => p.team !== pl.team);
    aiStep(pl, state.ball, mates, opps, dt, rng);
    // AI ball carrier decisions: shoot when the lane is open, else pass under pressure.
    if (state.ball.owner === pl && pl.role !== 'GK') {
      const keeper = opps.find((o) => o.role === 'GK');
      if (shouldShoot(pl, opps)) {
        const aim = aimShot(pl, keeper, rng);
        kickBall(state.ball, pl.x, pl.y, aim.x, aim.y, CONFIG.shotSpeed * (0.8 + rng() * 0.2));
        state.ball.owner = null;
        state.ball.spin = 2.2;
        state.stats.shots++;
        playKick(0.85);
      } else {
        const presser = nearestToBall(opps, state.ball).player;
        if (presser && dist(presser.x, presser.y, pl.x, pl.y) < 52) {
          const receiver = choosePassReceiver(pl, mates, opps);
          if (receiver) {
            kickBall(state.ball, pl.x, pl.y, receiver.x, receiver.y, CONFIG.passSpeed);
            state.ball.owner = null;
            state.ball.spin = 1.2;
            state.stats.passes++;
            playPass();
          }
        }
      }
    }
    // Keepers stay in their box; outfielders stay on the pitch.
    pl.x = clamp(pl.x, CONFIG.pitch.x + 10, CONFIG.pitch.x + CONFIG.pitch.w - 10);
    pl.y = clamp(pl.y, CONFIG.pitch.y + 10, CONFIG.pitch.y + CONFIG.pitch.h - 10);
  }
  separatePlayers(state.players);

  // Trail for the ball.
  state.trail.push({ x: state.ball.x, y: state.ball.y });
  if (state.trail.length > 7) state.trail.shift();
}

// ---- render ----
function render() {
  ctx.clearRect(0, 0, 1280, 720);
  drawCrowd(ctx, state.time, state.cheer);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPassLanes(ctx, state);
  for (const pl of state.players) drawPlayer(ctx, pl, pl === state.controlled && state.phase === 'play', state.time);
  drawBall(ctx, state.ball, state.ball.owner ? [] : state.trail);
  drawScoreboard(ctx, state);
  if (state.phase === 'title') drawTitleScreen(ctx, state, state.time);
  if (state.phase === 'countdown') {
    drawBanner(ctx, String(Math.max(1, Math.ceil(state.countdown))), 'Get ready…', '#ffffff');
  }
  if (state.phase === 'goal' && state.banner) drawBanner(ctx, state.banner.title, state.banner.sub, state.banner.color);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (paused && state.phase === 'play') drawBanner(ctx, 'PAUSED', 'Press P to resume', '#ffffff');
}

// ---- screenshot staging: ?shot=start|play|action|end stages a fixed scene ----
function stageShot(mode) {
  if (mode === 'start') {
    state.phase = 'title';
    state.time = 0.5;
  } else if (mode === 'play') {
    state.phase = 'play';
    state.timeLeft = 107;
    state.score = { home: 1, away: 0 };
    state.phaseLabel = '1ST HALF';
    // Mid-attack: home winger dribbling toward the away box, defenders closing.
    const p = CONFIG.pitch;
    const set = (team, i, x, y) => { const pl = state.players.find((q) => q.team === team && q.index === i); pl.x = x; pl.y = y; };
    set('home', 0, p.x + 30, p.y + p.h / 2);
    set('home', 1, 480, 260); set('home', 2, 480, 560);
    set('home', 3, 720, 380); set('home', 4, 880, 330);
    set('away', 0, p.x + p.w - 30, p.y + p.h / 2);
    set('away', 1, 1000, 250); set('away', 2, 1000, 540);
    set('away', 3, 830, 430); set('away', 4, 760, 300);
    const fw = state.players.find((q) => q.team === 'home' && q.index === 4);
    state.ball.owner = fw;
    state.ball.x = fw.x + 20; state.ball.y = fw.y;
    state.controlled = fw;
    state.time = 3;
  } else if (mode === 'action') {
    state.phase = 'goal';
    state.timeLeft = 23;
    state.score = { home: 2, away: 1 };
    state.phaseLabel = '2ND HALF';
    state.cheer = 1;
    state.banner = { title: 'GOAL!', sub: 'EMBER REDS score — 2 : 1', color: '#ffd166', until: state.time + 60 };
    const p = CONFIG.pitch;
    const set = (team, i, x, y) => { const pl = state.players.find((q) => q.team === team && q.index === i); pl.x = x; pl.y = y; };
    set('home', 0, p.x + 30, p.y + p.h / 2);
    set('home', 4, 1060, 330); set('home', 3, 900, 300); set('home', 2, 700, 500); set('home', 1, 700, 220);
    set('away', 0, p.x + p.w - 40, p.y + p.h / 2 - 60);
    set('away', 1, 1020, 240); set('away', 2, 1020, 520); set('away', 3, 850, 420); set('away', 4, 780, 300);
    state.ball.x = p.x + p.w - 8; state.ball.y = p.y + p.h / 2 - 10;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.owner = null;
    state.time = 5;
  } else if (mode === 'end') {
    state.phase = 'fulltime';
    state.timeLeft = 0;
    state.score = { home: 3, away: 2 };
    state.phaseLabel = 'FULL TIME';
    state.stats = { shots: 14, passes: 31, goals: 5, bestStreak: 2, streak: 1 };
    state.time = 8;
  }
  render();
  window.__shotReady = true;
}

// ---- loop ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

const shotMode = params.get('shot');
if (shotMode) {
  stageShot(shotMode);
} else {
  window.__shotReady = true;
  requestAnimationFrame(frame);
}

// Playtest hook: the CDP driver reads and drives the game through this.
window.__soccer = {
  state,
  startMatch,
  restartMatch,
  doPass,
  doShoot,
  keys,
  CONFIG,
};
