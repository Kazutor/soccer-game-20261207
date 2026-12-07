// Ember Cup — physics: ball and player movement, collisions, goals, kickoff spots.
import { CONFIG } from './config.js';

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pitch-space helpers: convert a formation fraction into pitch coordinates.
export function spot(team, fx, fy) {
  const p = CONFIG.pitch;
  const x = team === 'home' ? p.x + fx * p.w : p.x + (1 - fx) * p.w;
  return { x, y: p.y + fy * p.h };
}

export function goalCenter(team) {
  const p = CONFIG.pitch;
  const cy = p.y + p.h / 2;
  return team === 'home' ? { x: p.x, y: cy } : { x: p.x + p.w, y: cy };
}

export function updateBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const f = Math.exp(-CONFIG.ballFriction * dt);
  ball.vx *= f;
  ball.vy *= f;
  if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = 0; ball.vy = 0; }
}

export function keepBallInPlay(ball) {
  // Returns 'home' | 'away' when a goal is scored, else null. Walls bounce the
  // ball everywhere except inside the goal mouth, where it crosses the line.
  const p = CONFIG.pitch;
  const r = CONFIG.ballRadius;
  const cy = p.y + p.h / 2;
  const mouth = CONFIG.goalMouth / 2;
  if (ball.x - r < p.x) {
    if (Math.abs(ball.y - cy) < mouth) return 'away'; // ball entered home goal
    ball.x = p.x + r; ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x + r > p.x + p.w) {
    if (Math.abs(ball.y - cy) < mouth) return 'home'; // ball entered away goal
    ball.x = p.x + p.w - r; ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y - r < p.y) { ball.y = p.y + r; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y + r > p.y + p.h) { ball.y = p.y + p.h - r; ball.vy = -Math.abs(ball.vy) * 0.55; }
  return null;
}

export function movePlayer(player, tx, ty, dt, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return;
  const staminaFactor = 0.72 + 0.28 * (player.stamina / CONFIG.staminaMax);
  const speed = (sprint ? CONFIG.sprintSpeed : CONFIG.walkSpeed) * staminaFactor;
  const step = Math.min(d, speed * dt);
  player.x += (dx / d) * step;
  player.y += (dy / d) * step;
  player.faceX = dx / d;
  player.faceY = dy / d;
  if (sprint && d > 4) {
    player.stamina = Math.max(0, player.stamina - CONFIG.staminaDrain * dt);
  } else {
    player.stamina = Math.min(CONFIG.staminaMax, player.stamina + CONFIG.staminaRegen * dt);
  }
}

export function separatePlayers(players) {
  // Cheap circle-vs-circle push-apart so players never stack on one spot.
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CONFIG.playerRadius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

export function kickBall(ball, fromX, fromY, toX, toY, speed) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.lastTouch = null;
}
