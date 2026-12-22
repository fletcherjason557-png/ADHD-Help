import type { AmbientSound, ChimeStyle } from '../types';

export type ChimeEvent = 'step' | 'task' | 'nudge' | 'ping' | 'halfway' | 'timerDone' | 'breakDone';

let sharedAudioCtx: AudioContext | null = null;
let iosAudioUnlocked = false;

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  released?: boolean;
}

let activeWakeLock: WakeLockSentinelLike | null = null;

export function installIosAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};
  const unlock = () => {
    if (iosAudioUnlocked) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      iosAudioUnlocked = true;
    } catch {
      // retry on next gesture
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchstart', unlock);
    window.removeEventListener('keydown', unlock);
  };
}

export async function acquireWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as unknown as {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
  };
  if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') return;
  if (activeWakeLock && !activeWakeLock.released) return;
  try {
    activeWakeLock = await nav.wakeLock.request('screen');
  } catch {
    // Gracefully ignore when unsupported or denied in background
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (!activeWakeLock) return;
  const lock = activeWakeLock;
  activeWakeLock = null;
  try {
    await lock.release();
  } catch {
    // ignore
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Ignore autoplay resume blocks until user gesture
    });
  }
  return sharedAudioCtx;
}

function playNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.04);
}

export function playSoftChime(style: ChimeStyle, event: ChimeEvent): void {
  if (style === 'mute') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const wave: OscillatorType = style === 'bowl' ? 'sine' : style === 'harp' ? 'triangle' : 'sine';
  const baseDecay = style === 'bowl' ? 1.15 : style === 'harp' ? 0.65 : 0.42;
  const vol = style === 'bowl' ? 0.11 : 0.13;

  switch (event) {
    case 'step': {
      playNote(ctx, 523.25, 0, baseDecay, wave, vol);
      if (style === 'marimba') {
        playNote(ctx, 783.99, 0.07, baseDecay * 0.9, 'triangle', vol * 0.55);
      }
      break;
    }
    case 'task': {
      playNote(ctx, 523.25, 0, baseDecay, wave, vol);
      playNote(ctx, 659.25, 0.09, baseDecay, wave, vol * 0.95);
      playNote(ctx, 783.99, 0.18, baseDecay * 1.25, wave, vol);
      break;
    }
    case 'nudge': {
      playNote(ctx, 392.0, 0, baseDecay * 1.1, 'sine', vol * 0.75);
      playNote(ctx, 523.25, 0.16, baseDecay * 1.2, 'sine', vol * 0.7);
      break;
    }
    case 'ping': {
      playNote(ctx, 659.25, 0, 0.18, 'triangle', vol * 0.8);
      playNote(ctx, 880.0, 0.11, 0.24, 'sine', vol * 0.75);
      break;
    }
    case 'halfway': {
      playNote(ctx, 440.0, 0, baseDecay * 1.2, 'sine', vol * 0.65);
      break;
    }
    case 'timerDone': {
      playNote(ctx, 392.0, 0, baseDecay * 1.3, wave, vol * 0.9);
      playNote(ctx, 493.88, 0.14, baseDecay * 1.3, wave, vol * 0.9);
      playNote(ctx, 587.33, 0.28, baseDecay * 1.6, wave, vol);
      break;
    }
    case 'breakDone': {
      playNote(ctx, 440.0, 0, baseDecay * 1.1, wave, vol * 0.8);
      playNote(ctx, 587.33, 0.16, baseDecay * 1.3, wave, vol * 0.85);
      break;
    }
  }
}

// ============================================================================
// Web Audio Ambient Soundscapes (zero external files, smooth fade in/out)
// ============================================================================

interface AmbientController {
  kind: AmbientSound;
  masterGain: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  crackleTimer?: number;
}

let ambientController: AmbientController | null = null;

function createNoiseBuffer(ctx: AudioContext, type: 'brown' | 'pink' | 'white', seconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
      }
    } else if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09));
        b6 = white * 0.115926;
      }
    } else {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
  }
  return buffer;
}

export function stopAmbientSound(): void {
  if (!ambientController) return;
  const ctrl = ambientController;
  ambientController = null;

  if (ctrl.crackleTimer !== undefined) {
    window.clearInterval(ctrl.crackleTimer);
  }

  const ctx = sharedAudioCtx;
  if (ctx) {
    try {
      ctrl.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    } catch {
      // ignore
    }
  }

  window.setTimeout(() => {
    ctrl.sources.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore
      }
    });
    ctrl.nodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    });
  }, 280);
}

export function setAmbientVolume(volume: number): void {
  if (!ambientController || !sharedAudioCtx) return;
  const safe = Math.max(0.0001, Math.min(1, volume)) * 0.45;
  ambientController.masterGain.gain.setTargetAtTime(safe, sharedAudioCtx.currentTime, 0.06);
}

export function startAmbientSound(kind: AmbientSound, volume: number): void {
  if (kind === 'off') {
    stopAmbientSound();
    return;
  }

  if (ambientController && ambientController.kind === kind) {
    setAmbientVolume(volume);
    return;
  }

  stopAmbientSound();
  const ctx = getAudioContext();
  if (!ctx) return;

  const masterGain = ctx.createGain();
  const targetGain = Math.max(0.0001, Math.min(1, volume)) * 0.45;
  masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  masterGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.15);
  masterGain.connect(ctx.destination);

  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [masterGain];
  let crackleTimer: number | undefined;

  if (kind === 'brown' || kind === 'pink') {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, kind, 5);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'brown' ? 520 : 1800;

    src.connect(filter);
    filter.connect(masterGain);
    src.start();
    sources.push(src);
    nodes.push(src, filter);
  } else if (kind === 'rain') {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 'pink', 5);
    src.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1250;
    bandpass.Q.value = 0.65;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(bandpass.frequency);

    src.connect(bandpass);
    bandpass.connect(masterGain);
    src.start();
    lfo.start();
    sources.push(src, lfo);
    nodes.push(src, bandpass, lfo, lfoGain);
  } else if (kind === 'campfire') {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 'brown', 5);
    src.loop = true;

    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 340;

    src.connect(low);
    low.connect(masterGain);
    src.start();
    sources.push(src);
    nodes.push(src, low);

    // Subtle soft crackle embers
    crackleTimer = window.setInterval(() => {
      if (!sharedAudioCtx || !ambientController || ambientController.kind !== 'campfire') return;
      if (Math.random() > 0.45) return;
      const now = sharedAudioCtx.currentTime;
      const crackleBuf = sharedAudioCtx.createBuffer(1, Math.floor(sharedAudioCtx.sampleRate * 0.025), sharedAudioCtx.sampleRate);
      const data = crackleBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.25));
      }
      const burst = sharedAudioCtx.createBufferSource();
      burst.buffer = crackleBuf;
      const hp = sharedAudioCtx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1800 + Math.random() * 2200;
      const g = sharedAudioCtx.createGain();
      g.gain.value = 0.14 + Math.random() * 0.18;

      burst.connect(hp);
      hp.connect(g);
      g.connect(masterGain);
      burst.start(now);
    }, 260);
  }

  ambientController = { kind, masterGain, sources, nodes, crackleTimer };
}

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (!isBrowserNotificationSupported()) return;
  if (Notification.permission !== 'granted') return;

  const fallbackShow = () => {
    try {
      new Notification(title, {
        body,
        silent: true,
      });
    } catch {
      // Gracefully ignore in sandboxed iframes
    }
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg && typeof reg.showNotification === 'function') {
        reg
          .showNotification(title, {
            body,
            icon: '/icon.svg',
            badge: '/icon.svg',
            tag: 'hearth-reminder',
          })
          .catch(fallbackShow);
      } else {
        fallbackShow();
      }
    }).catch(fallbackShow);
  } else {
    fallbackShow();
  }
}
