import type { ChimeStyle } from '../types';

export type ChimeEvent = 'step' | 'quest' | 'levelup' | 'nudge' | 'halfway' | 'timerDone';

let sharedAudioCtx: AudioContext | null = null;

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
    case 'quest': {
      playNote(ctx, 523.25, 0, baseDecay, wave, vol);
      playNote(ctx, 659.25, 0.09, baseDecay, wave, vol * 0.95);
      playNote(ctx, 783.99, 0.18, baseDecay * 1.25, wave, vol);
      break;
    }
    case 'levelup': {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        playNote(ctx, n, idx * 0.1, baseDecay * 1.4, wave, vol * 0.95);
      });
      break;
    }
    case 'nudge': {
      playNote(ctx, 392.0, 0, baseDecay * 1.1, 'sine', vol * 0.75);
      playNote(ctx, 523.25, 0.16, baseDecay * 1.2, 'sine', vol * 0.7);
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
  }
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
  try {
    new Notification(title, {
      body,
      silent: true,
    });
  } catch {
    // Gracefully ignore in sandboxed iframes
  }
}
