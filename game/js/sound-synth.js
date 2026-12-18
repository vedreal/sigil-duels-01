// sound-synth.js — every sound in Sigil Duels, synthesised live.
//
// No audio files: a handful of WebAudio oscillators and one noise
// buffer make the deal swish, the play thump, clash hits, mend
// chimes and the win/lose jingles. The context is created on the
// first user gesture, as browsers require, and a mute toggle on the
// table silences the master gain.

let audioContext = null;
let masterGain = null;
let muted = false;

function ensureContext() {
  if (audioContext) {
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  }
  const Factory = window.AudioContext || window.webkitAudioContext;
  if (!Factory) return null;
  audioContext = new Factory();
  masterGain = audioContext.createGain();
  masterGain.gain.value = muted ? 0 : 0.5;
  masterGain.connect(audioContext.destination);
  return audioContext;
}

export function setMuted(value) {
  muted = value;
  if (masterGain) masterGain.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

// One enveloped tone; `slideTo` bends the pitch for whooshes.
function tone({ freq, slideTo = null, type = 'sine', start = 0, length = 0.18, volume = 0.3 }) {
  const ctx = ensureContext();
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + length);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  osc.connect(gain).connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + length + 0.05);
}

// Filtered noise burst for card swishes and impacts.
function noiseBurst({ start = 0, length = 0.12, volume = 0.2, cutoff = 1800 }) {
  const ctx = ensureContext();
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const frames = Math.floor(ctx.sampleRate * length);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(masterGain);
  source.start(t0);
}

export const sounds = {
  deal() { noiseBurst({ length: 0.09, volume: 0.12, cutoff: 2600 }); },
  select() { tone({ freq: 660, type: 'triangle', length: 0.07, volume: 0.12 }); },
  playCard() {
    noiseBurst({ length: 0.1, volume: 0.16, cutoff: 1400 });
    tone({ freq: 180, slideTo: 90, type: 'sine', length: 0.16, volume: 0.32 });
    tone({ freq: 523, type: 'triangle', start: 0.03, length: 0.14, volume: 0.12 });
  },
  attack() { tone({ freq: 900, slideTo: 240, type: 'sawtooth', length: 0.14, volume: 0.1 }); },
  clash() {
    noiseBurst({ length: 0.16, volume: 0.3, cutoff: 900 });
    tone({ freq: 140, slideTo: 60, type: 'square', length: 0.18, volume: 0.16 });
  },
  lifeHit() {
    tone({ freq: 220, slideTo: 70, type: 'sawtooth', length: 0.3, volume: 0.22 });
    noiseBurst({ length: 0.2, volume: 0.22, cutoff: 700 });
  },
  mend() {
    [523, 659, 784].forEach((freq, i) => tone({ freq, type: 'sine', start: i * 0.09, length: 0.3, volume: 0.16 }));
  },
  draw() { tone({ freq: 440, slideTo: 880, type: 'triangle', length: 0.12, volume: 0.1 }); },
  turnStart() { tone({ freq: 392, type: 'triangle', length: 0.16, volume: 0.14 }); },
  denied() { tone({ freq: 160, type: 'square', length: 0.12, volume: 0.1 }); },
  win() {
    [523, 659, 784, 1047, 1319].forEach((freq, i) =>
      tone({ freq, type: 'triangle', start: i * 0.13, length: 0.45, volume: 0.2 }));
    noiseBurst({ start: 0.5, length: 0.5, volume: 0.06, cutoff: 5000 });
  },
  lose() {
    [392, 330, 262, 196].forEach((freq, i) =>
      tone({ freq, type: 'sine', start: i * 0.2, length: 0.5, volume: 0.2 }));
  },
};
