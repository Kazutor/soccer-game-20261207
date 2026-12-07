// Ember Cup — audio: every sound is synthesized with WebAudio, no audio files.
let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playKick(power) {
  tone(150 + power * 120, 0.12, 'triangle', 0.25, 60);
}

export function playPass() { tone(520, 0.08, 'sine', 0.18, 700); }

export function playWhistle(kind) {
  // kind: 'kickoff' (one blast) | 'goal' (two blasts) | 'fulltime' (three blasts)
  const blasts = kind === 'fulltime' ? 3 : kind === 'goal' ? 2 : 1;
  for (let i = 0; i < blasts; i++) {
    setTimeout(() => tone(2350, 0.28, 'square', 0.10), i * 380);
  }
}

// The crowd roars: filtered noise swell, louder the bigger the moment.
export function playCrowdCheer(big) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const dur = big ? 2.2 : 1.1;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const env = Math.sin((i / data.length) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env * (big ? 0.35 : 0.2);
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.9, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}
