import type { SoundEffect } from '@shutter-studio/shared';

const SOUNDS: Record<SoundEffect, { freq: number; duration: number; type: OscillatorType }> = {
  correct: { freq: 880, duration: 0.12, type: 'sine' },
  wrong: { freq: 220, duration: 0.25, type: 'sawtooth' },
  heart: { freq: 660, duration: 0.2, type: 'sine' },
  level_up: { freq: 1200, duration: 0.4, type: 'square' },
  game_over: { freq: 150, duration: 0.6, type: 'sawtooth' },
  countdown: { freq: 440, duration: 0.08, type: 'sine' },
  transition: { freq: 550, duration: 0.15, type: 'triangle' },
};

let audioCtx: AudioContext | null = null;
let enabled = true;

function getCtx(): AudioContext {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

export function playSound(effect: SoundEffect): void {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    const cfg = SOUNDS[effect];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = cfg.type;
    osc.frequency.value = cfg.freq;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + cfg.duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + cfg.duration);
  } catch {
    /* Audio not available */
  }
}
