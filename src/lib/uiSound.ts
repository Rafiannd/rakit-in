"use client";

export type UiClickKind = "snap" | "toggle" | "dial" | "delete";

let sharedAudioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

/**
 * Plays a gentle, short tactile click using Web Audio API.
 * Respects user soundEnabled preference and silently no-ops if audio is blocked.
 */
export function playUiClick(kind: UiClickKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  try {
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const spec: Record<UiClickKind, { freq: number; endFreq: number; dur: number; vol: number }> = {
      snap: { freq: 720, endFreq: 980, dur: 0.028, vol: 0.035 },
      toggle: { freq: 520, endFreq: 680, dur: 0.022, vol: 0.03 },
      dial: { freq: 880, endFreq: 640, dur: 0.018, vol: 0.028 },
      delete: { freq: 340, endFreq: 190, dur: 0.038, vol: 0.032 },
    };

    const s = spec[kind];
    osc.type = "triangle";
    osc.frequency.setValueAtTime(s.freq, now);
    osc.frequency.exponentialRampToValueAtTime(s.endFreq, now + s.dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(s.vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + s.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + s.dur + 0.005);
  } catch {
    // Ignore autoplay / WebAudio restrictions cleanly
  }
}
