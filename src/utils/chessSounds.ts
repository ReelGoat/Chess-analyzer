/**
 * Synthesizes classic wooden Staunton chess move sounds via Web Audio API.
 * Runs 100% client-side with zero external audio asset dependencies.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playWoodenTap(
  ctx: AudioContext,
  when: number,
  options: { pitchHz?: number; gain?: number; sharpnessHz?: number; duration?: number }
): void {
  const pitchHz = options.pitchHz ?? 165;
  const gainLevel = options.gain ?? 0.34;
  const sharpnessHz = options.sharpnessHz ?? 950;
  const duration = options.duration ?? 0.06;

  // Resonant wooden body thud
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(pitchHz * 1.45, when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(55, pitchHz * 0.55), when + duration);

  oscGain.gain.setValueAtTime(0.001, when);
  oscGain.gain.linearRampToValueAtTime(gainLevel, when + 0.004);
  oscGain.gain.exponentialRampToValueAtTime(0.001, when + duration);

  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(when);
  osc.stop(when + duration + 0.01);

  // Crisp wood-on-wood transient click
  const sampleCount = Math.floor(ctx.sampleRate * 0.025);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.25));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(sharpnessHz, when);
  filter.Q.setValueAtTime(1.8, when);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(gainLevel * 0.65, when);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, when + 0.024);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(when);
  noise.stop(when + 0.026);
}

function playToneChime(
  ctx: AudioContext,
  when: number,
  freqHz: number,
  duration: number,
  gainLevel: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freqHz, when);

  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(gainLevel, when + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(when);
  osc.stop(when + duration + 0.01);
}

export function playChessMoveSound(san: string): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const isMate = san.includes('#');
  const isCheck = !isMate && san.includes('+');
  const isCapture = san.includes('x');
  const isCastle = san.startsWith('O-O');
  const isPromotion = san.includes('=');

  if (isCastle) {
    playWoodenTap(ctx, now, { pitchHz: 155, gain: 0.3, sharpnessHz: 880 });
    playWoodenTap(ctx, now + 0.075, { pitchHz: 175, gain: 0.34, sharpnessHz: 980 });
  } else if (isCapture) {
    playWoodenTap(ctx, now, { pitchHz: 215, gain: 0.4, sharpnessHz: 1350, duration: 0.07 });
    playWoodenTap(ctx, now + 0.022, { pitchHz: 140, gain: 0.22, sharpnessHz: 750, duration: 0.045 });
  } else {
    playWoodenTap(ctx, now, { pitchHz: 165, gain: 0.32, sharpnessHz: 920 });
  }

  if (isPromotion) {
    playToneChime(ctx, now + 0.03, 587.33, 0.12, 0.1);
    playToneChime(ctx, now + 0.09, 880, 0.18, 0.11);
  }

  if (isCheck) {
    playToneChime(ctx, now + 0.015, 698.46, 0.16, 0.09);
  }

  if (isMate) {
    playToneChime(ctx, now + 0.02, 523.25, 0.25, 0.1);
    playToneChime(ctx, now + 0.09, 659.25, 0.28, 0.1);
    playToneChime(ctx, now + 0.16, 783.99, 0.35, 0.11);
  }
}
