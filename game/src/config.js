// Ember Cup — tactical config: one clear job, every tunable number for the match.
export const CONFIG = {
  title: 'EMBER CUP',
  subtitle: 'Tactical Soccer — 120-second full match',
  matchSeconds: 120,
  playersPerTeam: 5,
  pitch: { x: 48, y: 84, w: 1184, h: 576 },
  goalMouth: 150,          // height of the goal opening, px
  goalDepth: 26,
  ballRadius: 8,
  playerRadius: 13,
  walkSpeed: 250,
  sprintSpeed: 340,
  staminaMax: 100,
  staminaDrain: 26,        // per second while sprinting
  staminaRegen: 12,        // per second while not sprinting — stamina is a real resource here
  passSpeed: 560,
  shotSpeed: 720,
  shotChargeMax: 1.1,      // seconds to full power — a charged shot takes patience
  ballFriction: 0.55,      // velocity kept per second (exponential)
  kickoffCountdown: 3,
  home: { name: 'EMBER REDS', short: 'EMB', color: '#e63946', trim: '#ffffff', attack: 1 },
  away: { name: 'AZURE BLUES', short: 'AZU', color: '#2a6fdb', trim: '#ffd166', attack: -1 },
};

// 5-a-side formations, in pitch fractions (x along the attack direction, y across).
export const FORMATIONS = {
  home: [
    { x: 0.06, y: 0.50, role: 'GK' },
    { x: 0.28, y: 0.22, role: 'DF' },
    { x: 0.28, y: 0.78, role: 'DF' },
    { x: 0.52, y: 0.50, role: 'MF' },
    { x: 0.68, y: 0.50, role: 'FW' },
  ],
  away: [
    { x: 0.94, y: 0.50, role: 'GK' },
    { x: 0.72, y: 0.22, role: 'DF' },
    { x: 0.72, y: 0.78, role: 'DF' },
    { x: 0.48, y: 0.50, role: 'MF' },
    { x: 0.32, y: 0.50, role: 'FW' },
  ],
};
