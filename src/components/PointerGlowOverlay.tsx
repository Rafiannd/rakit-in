"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useTheme } from "next-themes";
import { useIsClient } from "@/lib/useIsClient";

const GOOGLE_GLOW_PALETTE = [
  { hex: "#4285F4", rgb: "66, 133, 244" },
  { hex: "#EA4335", rgb: "234, 67, 53" },
  { hex: "#FBBC04", rgb: "251, 188, 4" },
  { hex: "#34A853", rgb: "52, 168, 83" },
] as const;

const SPARK_VECTORS = [
  { dx: 18, dy: -18 },
  { dx: -18, dy: -16 },
  { dx: 16, dy: 18 },
  { dx: -16, dy: 16 },
] as const;

interface LightBurst {
  id: number;
  x: number;
  y: number;
  hex: string;
  rgb: string;
  isTouch: boolean;
}

const SPOTLIGHT_HALF = 42;
const BURST_LIFETIME_MS = 520;
const MAX_BURSTS = 6;

/**
 * Global pointer-events-none spotlight updated on VSync (`requestAnimationFrame`) via direct
 * GPU `translate3d(...)` transforms (smooth & lightweight), paired with Google-palette light bursts.
 */
export function PointerGlowOverlay() {
  const mounted = useIsClient();
  const prefersReducedMotion = useReducedMotion();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const [bursts, setBursts] = useState<LightBurst[]>([]);

  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const spotlightVisibleRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const pendingPosRef = useRef<{ x: number; y: number } | null>(null);
  const burstIdRef = useRef(0);
  const colorIdxRef = useRef(0);
  const cleanupTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const touchFadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!mounted || prefersReducedMotion) return;

    const flushSpotlight = () => {
      rafIdRef.current = null;
      const pos = pendingPosRef.current;
      const el = spotlightRef.current;
      if (!pos || !el) return;
      el.style.transform = `translate3d(${pos.x - SPOTLIGHT_HALF}px, ${pos.y - SPOTLIGHT_HALF}px, 0)`;
      if (!spotlightVisibleRef.current) {
        spotlightVisibleRef.current = true;
        el.style.opacity = "1";
      }
    };

    const moveSpotlight = (clientX: number, clientY: number) => {
      pendingPosRef.current = { x: clientX, y: clientY };
      if (rafIdRef.current === null) {
        rafIdRef.current = window.requestAnimationFrame(flushSpotlight);
      }
    };

    const hideSpotlight = () => {
      spotlightVisibleRef.current = false;
      if (spotlightRef.current) {
        spotlightRef.current.style.opacity = "0";
      }
    };

    const spawnBurst = (clientX: number, clientY: number, isTouch: boolean) => {
      const palette =
        GOOGLE_GLOW_PALETTE[colorIdxRef.current % GOOGLE_GLOW_PALETTE.length];
      colorIdxRef.current += 1;

      const id = (burstIdRef.current += 1);
      setBursts((prev) => [
        ...prev.slice(-(MAX_BURSTS - 1)),
        { id, x: clientX, y: clientY, hex: palette.hex, rgb: palette.rgb, isTouch },
      ]);

      const timer = setTimeout(() => {
        cleanupTimersRef.current.delete(timer);
        setBursts((prev) => prev.filter((item) => item.id !== id));
      }, BURST_LIFETIME_MS);
      cleanupTimersRef.current.add(timer);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (touchFadeTimerRef.current) {
        clearTimeout(touchFadeTimerRef.current);
        touchFadeTimerRef.current = null;
      }
      moveSpotlight(e.clientX, e.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (touchFadeTimerRef.current) {
        clearTimeout(touchFadeTimerRef.current);
        touchFadeTimerRef.current = null;
      }
      const isTouch = e.pointerType === "touch";
      moveSpotlight(e.clientX, e.clientY);
      spawnBurst(e.clientX, e.clientY, isTouch);
    };

    const handlePointerUpOrCancel = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if (touchFadeTimerRef.current) {
        clearTimeout(touchFadeTimerRef.current);
      }
      touchFadeTimerRef.current = setTimeout(() => {
        hideSpotlight();
        touchFadeTimerRef.current = null;
      }, 240);
    };

    const handlePointerLeave = () => {
      hideSpotlight();
    };

    const timers = cleanupTimersRef.current;

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUpOrCancel, {
      passive: true,
    });
    window.addEventListener("pointercancel", handlePointerUpOrCancel, {
      passive: true,
    });
    document.documentElement.addEventListener(
      "mouseleave",
      handlePointerLeave,
      { passive: true }
    );

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUpOrCancel);
      window.removeEventListener("pointercancel", handlePointerUpOrCancel);
      document.documentElement.removeEventListener(
        "mouseleave",
        handlePointerLeave
      );
      if (touchFadeTimerRef.current) {
        clearTimeout(touchFadeTimerRef.current);
      }
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, [mounted, prefersReducedMotion]);

  if (!mounted || prefersReducedMotion) {
    return null;
  }

  const spotlightGradient = isDark
    ? "radial-gradient(circle, rgba(138,180,248,0.20) 0%, rgba(52,168,83,0.09) 45%, rgba(0,0,0,0) 72%)"
    : "radial-gradient(circle, rgba(66,133,244,0.12) 0%, rgba(52,168,83,0.05) 45%, rgba(0,0,0,0) 72%)";

  return (
    <div
      aria-hidden="true"
      data-pointer-glow="active"
      style={{ contain: "layout style paint" }}
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* True Zero-Delay Hardware-Composited Spotlight (no React state or CSS transition on transform) */}
      <div
        ref={spotlightRef}
        data-pointer-spotlight=""
        style={{
          width: SPOTLIGHT_HALF * 2,
          height: SPOTLIGHT_HALF * 2,
          background: spotlightGradient,
          transform: "translate3d(-9999px, -9999px, 0)",
          opacity: 0,
          transition: "opacity 90ms ease-out",
          willChange: "transform",
          contain: "layout style paint",
        }}
        className="pointer-events-none absolute top-0 left-0 rounded-full"
      />

      {/* Click & Touchscreen Ripple + Sparkle Light Bursts */}
      {bursts.map((burst) => {
        const ringSize = burst.isTouch ? 54 : 42;
        const flashSize = burst.isTouch ? 40 : 32;

        return (
          <div
            key={burst.id}
            data-pointer-burst={burst.isTouch ? "touch" : "mouse"}
            style={{ left: burst.x, top: burst.y }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          >
            {/* Soft radial light flash */}
            <motion.span
              initial={{ scale: 0.35, opacity: isDark ? 0.5 : 0.4 }}
              animate={{ scale: 1.35, opacity: 0 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              style={{
                width: flashSize,
                height: flashSize,
                background: `radial-gradient(circle, rgba(${burst.rgb}, 0.6) 0%, rgba(${burst.rgb}, 0) 72%)`,
              }}
              className="block rounded-full"
            />

            {/* Expanding glowing halo ring */}
            <motion.span
              initial={{ scale: 0.25, opacity: 0.85 }}
              animate={{ scale: 1.8, opacity: 0 }}
              transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
              style={{
                width: ringSize,
                height: ringSize,
                borderColor: burst.hex,
                boxShadow: `0 0 12px rgba(${burst.rgb}, 0.45)`,
              }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
            />

            {/* 4 Sparkle dots radiating diagonally */}
            {SPARK_VECTORS.map((vec, idx) => (
              <motion.span
                key={idx}
                initial={{ x: 0, y: 0, scale: 1, opacity: 0.9 }}
                animate={{
                  x: vec.dx * (burst.isTouch ? 1.15 : 1),
                  y: vec.dy * (burst.isTouch ? 1.15 : 1),
                  scale: 0,
                  opacity: 0,
                }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                style={{
                  backgroundColor: burst.hex,
                  boxShadow: `0 0 6px ${burst.hex}`,
                }}
                className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
