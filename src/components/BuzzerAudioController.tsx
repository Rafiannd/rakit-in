"use client";

import { useEffect, useRef } from "react";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";

/**
 * Plays a gentle 2.2 kHz Web Audio tone whenever any active buzzer on the
 * workbench receives >= 2.5V and sound is enabled.
 */
export function BuzzerAudioController() {
  const simulation = useCircuitStore((s) => s.simulation);
  const appMode = useQuestStore((s) => s.appMode);
  const soundEnabled = useQuestStore((s) => s.soundEnabled);

  const ctxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  const anyBuzzerActive =
    appMode !== "campaign" &&
    soundEnabled &&
    Object.values(simulation.buzzerStates).some((b) => b.active);

  useEffect(() => {
    const stopTone = () => {
      if (gainRef.current && ctxRef.current) {
        try {
          gainRef.current.gain.setTargetAtTime(0, ctxRef.current.currentTime, 0.015);
        } catch {
          // Ignore teardown errors
        }
      }
      gainRef.current = null;
      if (oscRef.current) {
        try {
          oscRef.current.stop();
          oscRef.current.disconnect();
        } catch {
          // Already stopped
        }
        oscRef.current = null;
      }
    };

    if (!anyBuzzerActive) {
      stopTone();
      return;
    }

    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!ctxRef.current) {
        ctxRef.current = new AudioCtx();
      }
      const ctx = ctxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }

      if (!oscRef.current) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(2200, ctx.currentTime);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.03);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        oscRef.current = osc;
        gainRef.current = gain;
      }
    } catch {
      // Autoplay policy blocked before user gesture
    }

    return () => {
      stopTone();
    };
  }, [anyBuzzerActive]);

  useEffect(() => {
    return () => {
      if (ctxRef.current) {
        void ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, []);

  return null;
}
