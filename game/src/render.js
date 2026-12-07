// Ember Cup — render: the pitch, the crowd, the players, the ball, the HUD.
import { CONFIG } from './config.js';
import { dist } from './physics.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPassLanes(ctx, state) {
  // Tactical view: from the ball carrier, draw a lane to every open teammate.
  // Solid green = open lane, dashed red = a defender sits in the lane.
  const owner = state.ball.owner;
  if (!owner || state.phase !== 'play') return;
  const mates = state.players.filter((p) => p.team === owner.team && p !== owner);
  const opps = state.players.filter((p) => p.team !== owner.team);
  for (const mate of mates) {
    let blocked = false;
    for (const opp of opps) {
      const d = dist(opp.x, opp.y, (owner.x + mate.x) / 2, (owner.y + mate.y) / 2);
      if (d < 70) { blocked = true; break; }
    }
    ctx.strokeStyle = blocked ? 'rgba(255,93,93,0.55)' : 'rgba(124,252,0,0.75)';
    ctx.lineWidth = blocked ? 2 : 3;
    ctx.setLineDash(blocked ? [6, 6] : []);
    ctx.beginPath();
    ctx.moveTo(owner.x, owner.y);
    ctx.lineTo(mate.x, mate.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

export function drawCrowd(ctx, t, cheer) {
  // Four stands of dots around the pitch; on a goal they jump and wave.
  const p = CONFIG.pitch;
  const jump = cheer > 0 ? Math.sin(t * 14) * 4 * Math.min(1, cheer) : 0;
  const palette = ['#ffd166', '#ef476f', '#8ecae6', '#ffffff', '#ff9f1c', '#90be6d'];
  let i = 0;
  const dot = (x, y, s) => {
    ctx.fillStyle = palette[i++ % palette.length];
    ctx.beginPath();
    ctx.arc(x, y + (cheer > 0 ? jump * ((i % 3) - 1) : 0), s, 0, Math.PI * 2);
    ctx.fill();
  };
  for (let x = p.x + 14; x < p.x + p.w - 10; x += 17) { dot(x, 66, 3.4); dot(x, 706, 3.4); }
  for (let y = p.y + 14; y < p.y + p.h - 10; y += 17) { dot(30, y, 3.4); dot(1250, y, 3.4); }
}

export function drawPitch(ctx) {
  const p = CONFIG.pitch;
  // Mowing stripes.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f8a44' : '#1a7a3b';
    ctx.fillRect(p.x + (i * p.w) / 12, p.y, p.w / 12, p.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(p.x, p.y, p.w, p.h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(p.x + p.w / 2, p.y);
  ctx.lineTo(p.x + p.w / 2, p.y + p.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, penalty spots and arcs, both ends.
  for (const side of [0, 1]) {
    const left = side === 0;
    const bx = left ? p.x : p.x + p.w - 170;
    ctx.strokeRect(bx, p.y + p.h / 2 - 130, 170, 260);
    const sx = left ? p.x : p.x + p.w - 70;
    ctx.strokeRect(sx, p.y + p.h / 2 - 78, 70, 156);
    const px = left ? p.x + 118 : p.x + p.w - 118;
    ctx.beginPath();
    ctx.arc(px, p.y + p.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, p.y + p.h / 2, 62, left ? -0.9 : Math.PI - 0.9, left ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Corner arcs (quarter circles, tucked into each corner).
    const cx = left ? p.x : p.x + p.w;
    const topArc = left ? [0, Math.PI / 2] : [Math.PI / 2, Math.PI];
    const botArc = left ? [-Math.PI / 2, 0] : [Math.PI, Math.PI * 1.5];
    ctx.beginPath();
    ctx.arc(cx, p.y, 18, topArc[0], topArc[1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, p.y + p.h, 18, botArc[0], botArc[1]);
    ctx.stroke();
  }
}

export function drawGoals(ctx) {
  const p = CONFIG.pitch;
  const cy = p.y + p.h / 2;
  const mouth = CONFIG.goalMouth / 2;
  const d = CONFIG.goalDepth;
  for (const side of [0, 1]) {
    const left = side === 0;
    const gx = left ? p.x - d : p.x + p.w;
    // Net: white mesh on a dark frame.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(gx, cy - mouth, d, mouth * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, cy - mouth + (i * mouth * 2) / 5);
      ctx.lineTo(gx + d, cy - mouth + (i * mouth * 2) / 5);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (i * d) / 3, cy - mouth);
      ctx.lineTo(gx + (i * d) / 3, cy + mouth);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ff5d5d';
    ctx.fillRect(left ? p.x - 4 : p.x + p.w, cy - mouth - 4, 6, 8);
    ctx.fillRect(left ? p.x - 4 : p.x + p.w, cy + mouth - 4, 6, 8);
  }
}

export function drawPlayer(ctx, player, controlled, t) {
  const team = player.team === 'home' ? CONFIG.home : CONFIG.away;
  const r = CONFIG.playerRadius;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + r * 0.75, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring, pulsing.
  if (controlled) {
    ctx.strokeStyle = `rgba(255,255,255,${0.65 + 0.35 * Math.sin(t * 6)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Kit: circle with trim ring, number, and a facing tick.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(player.x, player.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(player.x, player.y, r - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);
  // Stamina bar under sprinting players.
  if (player.stamina < 99) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(player.x - 13, player.y + r + 4, 26, 4);
    ctx.fillStyle = player.stamina > 40 ? '#7CFC00' : '#ff5d5d';
    ctx.fillRect(player.x - 13, player.y + r + 4, 26 * (player.stamina / CONFIG.staminaMax), 4);
  }
}

export function drawBall(ctx, ball, trail) {
  // Motion trail so the ball reads at speed.
  for (let i = 0; i < trail.length; i++) {
    const pos = trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.10 + (i / trail.length) * 0.22})`;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, CONFIG.ballRadius * (0.5 + (i / trail.length) * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 5, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, CONFIG.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, CONFIG.ballRadius, 0, Math.PI * 2);
  ctx.stroke();
  // Classic pentagon patches.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 3, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + ball.spin;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 6, ball.y + Math.sin(a) * 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawScoreboard(ctx, state) {
  // Top HUD: team chips, score, clock, match phase, controls hint.
  ctx.fillStyle = '#0d2b18';
  ctx.fillRect(0, 0, 1280, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 62, 1280, 2);
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  ctx.textBaseline = 'middle';
  // Home chip.
  ctx.fillStyle = CONFIG.home.color;
  roundRect(ctx, 24, 12, 210, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(CONFIG.home.short, 40, 33);
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(String(state.score.home), 268, 33);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('—', 300, 33);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(String(state.score.away), 332, 33);
  ctx.fillStyle = CONFIG.away.color;
  roundRect(ctx, 366, 12, 210, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(CONFIG.away.short, 382, 33);
  // Clock, centre.
  ctx.fillStyle = state.timeLeft <= 10 ? '#ff5d5d' : '#ffffff';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(fmt(Math.max(0, state.timeLeft)), 640, 33);
  ctx.fillStyle = '#9fd8b0';
  ctx.font = '16px sans-serif';
  ctx.fillText(state.phaseLabel, 640, 55);
  // Right: shot charge + hint.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#cfe8d6';
  ctx.font = '15px sans-serif';
  ctx.fillText('WASD move · SHIFT sprint · SPACE shoot (hold) · X pass · P pause', 1256, 24);
  ctx.fillText(state.shotCharge > 0 ? `SHOT POWER ${Math.round(state.shotCharge * 100)}%` : 'M mute · R restart', 1256, 46);
  if (state.shotCharge > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(1050, 52, 200, 7);
    ctx.fillStyle = state.shotCharge > 0.66 ? '#ff5d5d' : '#ffd166';
    ctx.fillRect(1050, 52, 200 * state.shotCharge, 7);
  }
}

export function drawBanner(ctx, title, sub, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 250, 1280, 170);
  ctx.fillStyle = color || '#ffd166';
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 640, 310);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '28px sans-serif';
    ctx.fillText(sub, 640, 375);
  }
}

export function drawTitleScreen(ctx, state, t) {
  ctx.fillStyle = 'rgba(4,20,10,0.72)';
  ctx.fillRect(0, 64, 1280, 656);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 96px sans-serif';
  ctx.fillText(CONFIG.title, 640, 220);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(CONFIG.subtitle, 640, 285);
  ctx.fillStyle = '#9fd8b0';
  ctx.font = '22px sans-serif';
  ctx.fillText(`${CONFIG.home.name}  vs  ${CONFIG.away.name}  ·  5-a-side  ·  ${CONFIG.matchSeconds}s match`, 640, 340);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText('WASD / arrows — move    SHIFT — sprint (stamina)    SPACE — shoot (hold to charge)', 640, 420);
  ctx.fillText('X — pass to the open teammate    Click the pitch to pass, click the goal to shoot', 640, 452);
  const pulse = 0.6 + 0.4 * Math.sin(t * 4);
  ctx.fillStyle = `rgba(255,209,102,${pulse})`;
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText('Press SPACE or click to kick off', 640, 540);
  ctx.fillStyle = '#cfe8d6';
  ctx.font = '17px sans-serif';
  ctx.fillText('First to the final whistle wins. Goals, stamina and passing lanes decide it.', 640, 600);
}

export function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(4,20,10,0.78)';
  ctx.fillRect(0, 64, 1280, 656);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const home = state.score.home;
  const away = state.score.away;
  const result = home > away ? `${CONFIG.home.name} WIN THE EMBER CUP!` : away > home ? `${CONFIG.away.name} WIN THE EMBER CUP!` : 'A THRILLING DRAW!';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('FULL TIME', 640, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`${CONFIG.home.short}  ${home} — ${away}  ${CONFIG.away.short}`, 640, 300);
  ctx.fillStyle = home === away ? '#ffffff' : '#ffd166';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(result, 640, 375);
  ctx.fillStyle = '#9fd8b0';
  ctx.font = '22px sans-serif';
  ctx.fillText(`Shots ${state.stats.shots} · Passes ${state.stats.passes} · Goals ${home + away} · Best streak ${state.stats.bestStreak}`, 640, 440);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('Press R to play again', 640, 540);
}
