// Ember Cup — ai: formations, pressing, keeper dives and the pass/shoot brain.
import { CONFIG, FORMATIONS } from './config.js';
import { clamp, dist, goalCenter, movePlayer, spot } from './physics.js';

// Home base spots for every player, mirrored for the away team.
export function formationSpot(player) {
  const f = FORMATIONS[player.team][player.index];
  return spot(player.team, f.x, f.y);
}

// Where a player should stand when their team does NOT have the ball: hold a
// shifted formation, with the nearest outfield player pressing the ball carrier.
export function defensiveTarget(player, ball, players) {
  const base = formationSpot(player);
  const p = CONFIG.pitch;
  const shift = (ball.x - (p.x + p.w / 2)) * 0.22;
  const shiftY = (ball.y - (p.y + p.h / 2)) * 0.14;
  return { x: clamp(base.x + shift, p.x + 20, p.x + p.w - 20), y: clamp(base.y + shiftY, p.y + 20, p.y + p.h - 20) };
}

// Where a player should stand when their team HAS the ball: spread out, make
// a run toward the opponent goal, keep a passing lane open.
export function attackingTarget(player, ball) {
  const base = formationSpot(player);
  const attack = player.team === 'home' ? 1 : -1;
  const p = CONFIG.pitch;
  const push = player.role === 'FW' ? 0.16 : player.role === 'MF' ? 0.08 : 0.02;
  return {
    x: clamp(base.x + attack * push * p.w, p.x + 20, p.x + p.w - 20),
    y: clamp(base.y + (ball.y - base.y) * 0.12, p.y + 20, p.y + p.h - 20),
  };
}

export function nearestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const pl of players) {
    const d = dist(pl.x, pl.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = pl; }
  }
  return { player: best, distance: bestD };
}

// The goalkeeper: hug the goal line, track the ball's y, and dive at fast shots.
export function keeperTarget(keeper, ball) {
  const p = CONFIG.pitch;
  const goalX = keeper.team === 'home' ? p.x + 16 : p.x + p.w - 16;
  const cy = p.y + p.h / 2;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const incoming = keeper.team === 'home' ? ball.vx < -260 : ball.vx > 260;
  if (incoming && ballSpeed > 300) {
    // Dive: intercept the ball's line, not its current spot.
    const t = Math.abs((goalX - ball.x) / (ball.vx || 1));
    const yAtGoal = ball.y + ball.vy * Math.min(t, 0.6);
    return { x: goalX, y: clamp(yAtGoal, cy - CONFIG.goalMouth / 2, cy + CONFIG.goalMouth / 2), sprint: true };
  }
  return { x: goalX, y: clamp(cy + (ball.y - cy) * 0.42, cy - 110, cy + 110), sprint: false };
}

// Pick the best pass receiver: the teammate furthest upfield who is open.
export function choosePassReceiver(passer, teammates, opponents) {
  const attack = passer.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === passer) continue;
    const forward = (mate.x - passer.x) * attack;
    let blocked = 0;
    for (const opp of opponents) {
      const d = dist(opp.x, opp.y, (passer.x + mate.x) / 2, (passer.y + mate.y) / 2);
      if (d < 70) blocked += 1;
    }
    const score = forward * 1.4 - blocked * 90 - dist(passer.x, passer.y, mate.x, mate.y) * 0.25;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// Should the AI shoot? Close enough, roughly in front of the goal, lane clear.
export function shouldShoot(shooter, opponents) {
  const goal = goalCenter(shooter.team === 'home' ? 'away' : 'home');
  const d = dist(shooter.x, shooter.y, goal.x, goal.y);
  if (d > 330) return false;
  const angle = Math.abs(Math.atan2(shooter.y - goal.y, shooter.x - goal.x));
  if (angle > 0.85) return false;
  let blocked = 0;
  for (const opp of opponents) {
    if (dist(opp.x, opp.y, shooter.x, shooter.y) < 46) blocked++;
  }
  return blocked === 0;
}

// Aim a shot: at the far post, away from the keeper, with a little error.
export function aimShot(shooter, keeper, rng) {
  const goal = goalCenter(shooter.team === 'home' ? 'away' : 'home');
  const cy = goal.y;
  const farPost = keeper.y > cy ? cy - CONFIG.goalMouth / 2 + 22 : cy + CONFIG.goalMouth / 2 - 22;
  const jitter = (rng() - 0.5) * 26;
  return { x: goal.x, y: clamp(farPost + jitter, cy - CONFIG.goalMouth / 2 + 12, cy + CONFIG.goalMouth / 2 - 12) };
}

// One AI tick for a single outfield player who is not user-controlled.
export function aiStep(player, ball, teammates, opponents, dt, rng) {
  const hasBall = ball.owner === player;
  const teamHasBall = ball.owner && ball.owner.team === player.team;
  if (player.role === 'GK') {
    const t = keeperTarget(player, ball);
    movePlayer(player, t.x, t.y, dt, t.sprint);
    return;
  }
  if (hasBall) {
    // Dribble upfield, veer away from the nearest presser.
    const attack = player.team === 'home' ? 1 : -1;
    const goal = goalCenter(player.team === 'home' ? 'away' : 'home');
    const presser = nearestToBall(opponents, ball).player;
    let tx = player.x + attack * 130;
    let ty = player.y + (goal.y - player.y) * 0.25;
    if (presser && dist(presser.x, presser.y, player.x, player.y) < 60) {
      ty += presser.y > player.y ? -90 : 90;
    }
    movePlayer(player, tx, ty, dt, false);
    return;
  }
  if (teamHasBall) {
    const t = attackingTarget(player, ball);
    movePlayer(player, t.x, t.y, dt, false);
    return;
  }
  // Defending: nearest outfield player presses the carrier, the rest hold shape.
  const carrier = ball.owner;
  const closest = nearestToBall(teammates, ball).player;
  if (closest === player && carrier) {
    movePlayer(player, carrier.x, carrier.y, dt, true);
  } else {
    const t = defensiveTarget(player, ball, teammates);
    movePlayer(player, t.x, t.y, dt, false);
  }
}
