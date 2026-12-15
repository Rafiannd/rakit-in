"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SmoothCollapse } from "@/components/SmoothCollapse";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronUp,
  ClipboardCopy,
  Compass,
  Eye,
  EyeOff,
  Gauge,
  Info,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Trash2,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { buildCircuitSummaryText } from "@/lib/circuitSummary";
import {
  GENTLE_SPRING,
  ICON_TAP,
  SMOOTH_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
} from "@/lib/motion";
import { playUiClick } from "@/lib/uiSound";
import { useIsClient } from "@/lib/useIsClient";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type { AvometerMode } from "@/types/circuit";

const MODES: { id: AvometerMode; label: string; title: string }[] = [
  { id: "VDC", label: "V DC", title: "Ukur Tegangan Searah (Volt DC)" },
  { id: "mADC", label: "mA DC", title: "Ukur Arus Seri (miliAmpere DC)" },
  { id: "OHM", label: "Ω", title: "Ukur Hambatan Ekuivalen (Ohm)" },
];

const NUMERIC_LCD_RE = /^[+-]?\d+(?:\.\d+)?$/;

/**
 * Interpolates LCD numeric readings cleanly via requestAnimationFrame directly on DOM textContent
 * so React Compiler renders stay minimal and numbers roll smoothly.
 */
function RollingLcdNumber({
  displayValue,
  className = "",
}: {
  displayValue: string;
  className?: string;
}) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const prevNumRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const trimmed = displayValue.trim();
    if (!NUMERIC_LCD_RE.test(trimmed)) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      prevNumRef.current = null;
      el.textContent = displayValue;
      return;
    }

    const target = Number(trimmed);
    const decimals = trimmed.includes(".") ? trimmed.split(".")[1].length : 0;
    const hasPlus = trimmed.startsWith("+");
    const from = prevNumRef.current;
    prevNumRef.current = target;

    if (from === null || Math.abs(target - from) < 1e-6) {
      el.textContent = displayValue;
      return;
    }

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const start = performance.now();
    const duration = 220;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (target - from) * eased;
      const formatted = current.toFixed(decimals);
      el.textContent = hasPlus && current > 0 ? `+${formatted}` : formatted;
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        el.textContent = displayValue;
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [displayValue]);

  return (
    <span ref={spanRef} className={className}>
      {displayValue}
    </span>
  );
}

/**
 * Embedded Avometer docked at the bottom of the Left Component column.
 * Shares left/right edges and horizontal width with KOMPONEN,
 * while its vertical height and collapse state remain independently adjustable.
 */
export function AvometerPanel() {
  const [pickedAvoId, setPickedAvoId] = useState<string | null>(null);
  const [savedReadings, setSavedReadings] = useState<
    { id: string; text: string }[]
  >([]);
  const [isResizingHeight, setIsResizingHeight] = useState(false);

  const avometerOpen = useCircuitStore((s) => s.avometerOpen);
  const toggleAvometerOpen = useCircuitStore((s) => s.toggleAvometerOpen);
  const avometerHeight = useCircuitStore((s) => s.avometerHeight);
  const setAvometerHeight = useCircuitStore((s) => s.setAvometerHeight);

  const avometerMode = useCircuitStore((s) => s.avometerMode);
  const setAvometerMode = useCircuitStore((s) => s.setAvometerMode);
  const project = useCircuitStore((s) => s.project);
  const selectedComponentId = useCircuitStore((s) => s.selectedComponentId);
  const selectComponent = useCircuitStore((s) => s.selectComponent);
  const pendingWireStart = useCircuitStore((s) => s.pendingWireStart);
  const startOrFinishTapWire = useCircuitStore((s) => s.startOrFinishTapWire);
  const parkAllAvoProbes = useCircuitStore((s) => s.parkAllAvoProbes);
  const swapAvoProbes = useCircuitStore((s) => s.swapAvoProbes);
  const addComponent = useCircuitStore((s) => s.addComponent);
  const simulation = useCircuitStore((s) => s.simulation);
  const soundEnabled = useQuestStore((s) => s.soundEnabled);

  const avoComps = project.components.filter((c) => c.type === "avo-probe");
  const activeAvo =
    (selectedComponentId
      ? avoComps.find((c) => c.id === selectedComponentId)
      : undefined) ??
    (pickedAvoId ? avoComps.find((c) => c.id === pickedAvoId) : undefined) ??
    avoComps[0];
  const avometer =
    (activeAvo ? simulation.avometerStates?.[activeAvo.id] : undefined) ??
    simulation.avometer;
  const activeMode =
    activeAvo?.props.avometerMode ?? avometer.mode ?? avometerMode;

  const dialAngle =
    activeMode === "VDC" ? -42 : activeMode === "mADC" ? 0 : 42;
  const isWaitingProbe = (pinId: "red" | "black") =>
    Boolean(
      activeAvo &&
        pendingWireStart?.kind === "pin" &&
        pendingWireStart.componentId === activeAvo.id &&
        pendingWireStart.pinId === pinId
    );

  const handleProbeQuickConnect = (pinId: "red" | "black") => {
    let comp = activeAvo as (typeof project.components)[number] | undefined;
    if (!comp) {
      addComponent("avo-probe");
      comp = useCircuitStore
        .getState()
        .project.components.find((c) => c.type === "avo-probe");
    }
    if (!comp) return;
    setPickedAvoId(comp.id);
    startOrFinishTapWire({ kind: "pin", componentId: comp.id, pinId });
  };

  const handleStartHeightResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startH = avometerHeight;
    setIsResizingHeight(true);

    const onMove = (moveEvt: PointerEvent) => {
      setAvometerHeight(startH + (startY - moveEvt.clientY));
    };
    const onUp = () => {
      setIsResizingHeight(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  if (avoComps.length === 0) {
    return null;
  }

  return (
    <section
      className="shrink-0 border-t border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
      aria-label="Panel Avometer"
    >
      {/* Top Vertical Resize Grip inside Left Column */}
      {avometerOpen && (
        <div
          onPointerDown={handleStartHeightResize}
          onDoubleClick={() => setAvometerHeight(216)}
          title="Seret atas/bawah untuk mengatur tinggi Avometer (klik 2× reset)"
          className="group flex h-2 w-full cursor-row-resize items-center justify-center border-b border-[#DADCE0]/60 dark:border-[#3C4043]/60"
        >
          <span className="h-0.5 w-10 rounded-full bg-[#CBD5E1] transition-colors group-hover:bg-[#1A73E8] dark:bg-[#3C4043] dark:group-hover:bg-[#8AB4F8]" />
        </div>
      )}

      {/* Header */}
      <div className="flex min-h-9 items-center justify-between gap-1.5 px-3 py-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 font-mono text-xs font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
            <Gauge className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
            <span>AVOMETER</span>
          </div>

          {avoComps.length > 1 && (
            <div
              className="flex flex-wrap items-center gap-1"
              role="tablist"
              aria-label="Pilih Avometer Aktif"
            >
              {avoComps.map((comp, idx) => {
                const isActiveAvo = activeAvo?.id === comp.id;
                const compReading =
                  simulation.avometerStates?.[comp.id] ?? simulation.avometer;
                const compMode = comp.props.avometerMode ?? compReading.mode;
                return (
                  <button
                    key={comp.id}
                    type="button"
                    role="tab"
                    aria-selected={isActiveAvo}
                    onClick={() => {
                      setPickedAvoId(comp.id);
                      selectComponent(comp.id);
                    }}
                    className={`g-btn inline-flex items-center gap-1 rounded-lg border border-b-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                      isActiveAvo
                        ? "border-[#1A73E8] border-b-[#174EA6] bg-[#1A73E8] text-white shadow-xs dark:border-[#8AB4F8] dark:border-b-[#1A73E8] dark:bg-[#8AB4F8] dark:text-[#131314]"
                        : "border-[#DADCE0] border-b-[#CBD5E1] bg-white text-[#5F6368] hover:border-[#AECBFA] hover:text-[#202124] dark:border-[#3C4043] dark:border-b-[#131314] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED]"
                    }`}
                  >
                    <span>A{idx + 1}</span>
                    <span className="opacity-75">·{compMode}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!avometerOpen && (
            <span className="truncate font-mono text-[11px] font-semibold text-[#1A73E8] dark:text-[#8AB4F8]">
              [{avometer.mode}: {avometer.displayValue} {avometer.unit}]
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={toggleAvometerOpen}
          className="g-btn inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-white dark:text-[#9AA0A6] dark:hover:bg-[#282A2C]"
          aria-label={avometerOpen ? "Perkecil Avometer" : "Buka Avometer"}
          aria-expanded={avometerOpen}
        >
          <motion.span
            animate={{ rotate: avometerOpen ? 180 : 0 }}
            transition={SMOOTH_SPRING}
            className="inline-flex"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </motion.span>
        </button>
      </div>

      {/* Expandable & Independently Height-Resizable Avometer Body */}
      <SmoothCollapse open={avometerOpen} instant={isResizingHeight}>
        <div
          style={{ height: avometerHeight }}
          className="rakit-scroll overflow-y-auto border-t border-[#DADCE0] p-2 dark:border-[#3C4043]"
        >
              <div className="rounded-2xl border border-[#DADCE0] bg-white p-1.5 shadow-xs dark:border-[#3C4043] dark:bg-[#282A2C]">
                <div className="flex flex-col gap-1.5 rounded-xl bg-[#27272A] p-2 text-slate-100">
                  {/* Row 1: Dial + Mode Buttons */}
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextMode: AvometerMode =
                          activeMode === "VDC"
                            ? "mADC"
                            : activeMode === "mADC"
                              ? "OHM"
                              : "VDC";
                        playUiClick("dial", soundEnabled);
                        setAvometerMode(nextMode, activeAvo?.id);
                      }}
                      title="Putar selektor mode Multimeter (V DC → mA DC → Ω)"
                      aria-label="Putar selektor mode multimeter"
                      className="g-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 shadow-inner hover:border-amber-400"
                    >
                      <svg viewBox="0 0 36 36" className="h-7 w-7">
                        <text
                          x="6"
                          y="10"
                          fontSize="6"
                          fontWeight="bold"
                          fill={activeMode === "VDC" ? "#FACC15" : "#94A3B8"}
                        >
                          V
                        </text>
                        <text
                          x="18"
                          y="6.5"
                          textAnchor="middle"
                          fontSize="5.5"
                          fontWeight="bold"
                          fill={activeMode === "mADC" ? "#FACC15" : "#94A3B8"}
                        >
                          mA
                        </text>
                        <text
                          x="30"
                          y="10"
                          textAnchor="end"
                          fontSize="6"
                          fontWeight="bold"
                          fill={activeMode === "OHM" ? "#FACC15" : "#94A3B8"}
                        >
                          Ω
                        </text>
                        <circle
                          cx="18"
                          cy="21"
                          r="10.5"
                          fill="#18181B"
                          stroke="#52525B"
                          strokeWidth="1"
                        />
                        <g transform="translate(18, 21)">
                          <motion.g
                            initial={false}
                            animate={{ rotate: dialAngle }}
                            transition={SNAPPY_SPRING}
                            style={{ transformOrigin: "0px 0px" }}
                          >
                            <rect
                              x="-1.8"
                              y="-8"
                              width="3.6"
                              height="16"
                              rx="1.2"
                              fill="#3F3F46"
                            />
                            <rect
                              x="-1.2"
                              y="-7.5"
                              width="2.4"
                              height="4"
                              rx="0.8"
                              fill="#FACC15"
                            />
                          </motion.g>
                        </g>
                      </svg>
                    </button>

                    <div className="flex flex-1 items-center gap-1">
                      {MODES.map((m) => {
                        const active = activeMode === m.id;
                        return (
                          <motion.button
                            key={m.id}
                            type="button"
                            whileTap={TACTILE_TAP}
                            transition={SNAPPY_SPRING}
                            onClick={() => {
                              playUiClick("dial", soundEnabled);
                              setAvometerMode(m.id, activeAvo?.id);
                            }}
                            title={m.title}
                            className={`g-btn inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[10px] font-bold ${
                              active
                                ? "bg-amber-400 text-zinc-950 shadow-xs ring-1 ring-amber-300/70"
                                : "border border-zinc-600 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                active
                                  ? "bg-[#137333] shadow-[0_0_6px_#34A853]"
                                  : "bg-zinc-600"
                              }`}
                            />
                            <span className="truncate">{m.label}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Row 2: Probe Quick-Connect Chips */}
                  <div className="flex flex-wrap items-center gap-1 text-[10px] leading-tight text-zinc-200">
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      animate={
                        isWaitingProbe("red")
                          ? { opacity: [1, 0.55, 1] }
                          : { opacity: 1 }
                      }
                      transition={
                        isWaitingProbe("red")
                          ? { duration: 1.2, repeat: Infinity, ease: "easeInOut" }
                          : SNAPPY_SPRING
                      }
                      onClick={() => handleProbeQuickConnect("red")}
                      title="Klik untuk langsung sambung Probe Merah (+) ke kanvas"
                      className={`g-btn inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 ${
                        isWaitingProbe("red")
                          ? "border-red-400 bg-red-950/70 text-red-200"
                          : "border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:border-red-400/70 hover:bg-zinc-800"
                      }`}
                    >
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-red-500 ring-1 ring-red-300" />
                      <span className="truncate">
                        +:{" "}
                        {isWaitingProbe("red")
                          ? "Pilih pin..."
                          : avometer.redTargetLabel}
                      </span>
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      animate={
                        isWaitingProbe("black")
                          ? { opacity: [1, 0.55, 1] }
                          : { opacity: 1 }
                      }
                      transition={
                        isWaitingProbe("black")
                          ? { duration: 1.2, repeat: Infinity, ease: "easeInOut" }
                          : SNAPPY_SPRING
                      }
                      onClick={() => handleProbeQuickConnect("black")}
                      title="Klik untuk langsung sambung Probe Hitam (COM) ke kanvas"
                      className={`g-btn inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 ${
                        isWaitingProbe("black")
                          ? "border-blue-400 bg-blue-950/70 text-blue-200"
                          : "border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:border-zinc-400 hover:bg-zinc-800"
                      }`}
                    >
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-zinc-950 ring-1 ring-zinc-400" />
                      <span className="truncate">
                        COM:{" "}
                        {isWaitingProbe("black")
                          ? "Pilih pin..."
                          : avometer.blackTargetLabel}
                      </span>
                    </motion.button>

                    {(avometer.redTargetLabel !== "Belum terhubung" ||
                      avometer.blackTargetLabel !== "Belum terhubung") &&
                      activeAvo && (
                        <>
                          <motion.button
                            type="button"
                            whileHover={TACTILE_HOVER}
                            whileTap={TACTILE_TAP}
                            onClick={() => {
                              playUiClick("toggle", soundEnabled);
                              swapAvoProbes(activeAvo.id);
                            }}
                            title="Tukar posisi Probe Merah (+) dan Hitam (COM)"
                            className="g-btn inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/90 px-2 py-0.5 text-[10px] font-semibold text-zinc-300 hover:border-blue-400 hover:text-blue-300"
                          >
                            <ArrowLeftRight className="h-2.5 w-2.5" />
                            <span>+/-</span>
                          </motion.button>
                          <motion.button
                            type="button"
                            whileHover={TACTILE_HOVER}
                            whileTap={TACTILE_TAP}
                            onClick={() => {
                              playUiClick("delete", soundEnabled);
                              parkAllAvoProbes(activeAvo.id);
                            }}
                            title="Parkir kedua probe Avometer sekaligus"
                            className="g-btn inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/90 px-2 py-0.5 text-[10px] font-semibold text-zinc-300 hover:border-amber-400 hover:text-amber-300"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            <span>Parkir</span>
                          </motion.button>
                        </>
                      )}
                  </div>

                  {/* Row 3: Recessed LCD Readout + Catat */}
                  <div
                    className={`flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1 font-mono shadow-inner ${
                      avometer.status === "overload" ||
                      avometer.status === "power-on-warning"
                        ? "border-rose-700 bg-rose-100 text-rose-900 dark:bg-rose-950/80 dark:text-rose-200"
                        : "border-zinc-900 bg-[#C3D3BC] text-[#0F172A] dark:border-zinc-800 dark:bg-[#132A22] dark:text-[#A7F3D0]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-base font-extrabold tracking-tight tabular-nums">
                        <RollingLcdNumber displayValue={avometer.displayValue} />{" "}
                        <span className="text-xs font-bold">{avometer.unit}</span>
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      onClick={() => {
                        const text = `${avometer.displayValue}${avometer.unit ? ` ${avometer.unit}` : ""}`;
                        setSavedReadings((prev) =>
                          [
                            { id: `${Date.now()}`, text },
                            ...prev.filter((r) => r.text !== text),
                          ].slice(0, 3)
                        );
                      }}
                      title="Catat bacaan saat ini untuk dibandingkan"
                      className="g-btn inline-flex shrink-0 items-center gap-1 rounded-full bg-black/10 px-2 py-0.5 text-[10px] font-bold uppercase hover:bg-black/20 dark:bg-white/10 dark:hover:bg-white/20"
                    >
                      <Bookmark className="h-2.5 w-2.5" />
                      <span>Catat</span>
                    </motion.button>
                  </div>

                  <AnimatePresence>
                    {savedReadings.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {savedReadings.map((r) => (
                          <motion.span
                            key={r.id}
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.85 }}
                            transition={SNAPPY_SPRING}
                            className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-200"
                          >
                            <span>{r.text}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setSavedReadings((prev) =>
                                  prev.filter((item) => item.id !== r.id)
                                )
                              }
                              aria-label="Hapus catatan bacaan"
                              className="text-zinc-400 hover:text-white"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </motion.span>
                        ))}
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
      </SmoothCollapse>
    </section>
  );
}

interface ScopeSample {
  ch1: number | null;
  ch2: number | null;
}

function getLogicBadge(voltage: number | null): {
  label: string;
  cls: string;
} {
  if (voltage === null) {
    return {
      label: "NC",
      cls: "bg-zinc-800 text-zinc-400 border-zinc-700",
    };
  }
  if (voltage >= 2.0) {
    return {
      label: "HIGH",
      cls: "bg-[#133622] text-[#81C995] border-[#34A853]/50",
    };
  }
  if (voltage <= 0.8) {
    return {
      label: "LOW",
      cls: "bg-slate-800 text-slate-300 border-slate-600",
    };
  }
  return {
    label: "MID",
    cls: "bg-amber-950/80 text-amber-300 border-amber-600/50",
  };
}

function buildScopePath(
  samples: ScopeSample[],
  channel: "ch1" | "ch2",
  width: number,
  height: number,
  vMax: number
): string {
  if (samples.length === 0) return "";
  const padY = 8;
  const usableH = height - padY * 2;
  const maxIdx = Math.max(1, samples.length - 1);
  let d = "";
  let penDown = false;

  for (let i = 0; i < samples.length; i++) {
    const val = samples[i][channel];
    if (val === null || !Number.isFinite(val)) {
      penDown = false;
      continue;
    }
    const x =
      samples.length === 1
        ? width
        : (i / maxIdx) * width;
    const clamped = Math.max(0, Math.min(vMax, val));
    const y = padY + (1 - clamped / vMax) * usableH;
    d += `${penDown ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)} `;
    penDown = true;
  }

  return d.trim();
}

/**
 * Embedded 2-Channel Mini Oscilloscope & Logic Monitor docked inside LeftSidebar.
 * Automatically hides when no "oscilloscope" component is placed on the workspace,
 * and appears automatically as soon as one is added.
 */
export function OscilloscopePanel() {
  const [pickedScopeId, setPickedScopeId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [sampleIntervalMs, setSampleIntervalMs] = useState<120 | 260>(120);
  const [samples, setSamples] = useState<ScopeSample[]>([]);
  const [isResizingHeight, setIsResizingHeight] = useState(false);

  const oscilloscopeOpen = useCircuitStore((s) => s.oscilloscopeOpen);
  const toggleOscilloscopeOpen = useCircuitStore((s) => s.toggleOscilloscopeOpen);
  const oscilloscopeHeight = useCircuitStore((s) => s.oscilloscopeHeight);
  const setOscilloscopeHeight = useCircuitStore((s) => s.setOscilloscopeHeight);
  const project = useCircuitStore((s) => s.project);
  const selectedComponentId = useCircuitStore((s) => s.selectedComponentId);
  const selectComponent = useCircuitStore((s) => s.selectComponent);
  const pendingWireStart = useCircuitStore((s) => s.pendingWireStart);
  const startOrFinishTapWire = useCircuitStore((s) => s.startOrFinishTapWire);
  const simulation = useCircuitStore((s) => s.simulation);

  const scopeComps = project.components.filter(
    (c) => c.type === "oscilloscope"
  );
  const activeScope =
    (selectedComponentId
      ? scopeComps.find((c) => c.id === selectedComponentId)
      : undefined) ??
    (pickedScopeId ? scopeComps.find((c) => c.id === pickedScopeId) : undefined) ??
    scopeComps[0];
  const activeScopeId = activeScope?.id;

  useEffect(() => {
    if (!activeScopeId || paused) return;
    const timer = window.setInterval(() => {
      const state = useCircuitStore.getState();
      const reading = state.simulation.oscilloscopeStates?.[activeScopeId];
      setSamples((prev) => [
        ...prev.slice(-59),
        {
          ch1: reading?.ch1Voltage ?? null,
          ch2: reading?.ch2Voltage ?? null,
        },
      ]);
    }, sampleIntervalMs);

    return () => window.clearInterval(timer);
  }, [activeScopeId, paused, sampleIntervalMs]);

  const handleStartHeightResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startH = oscilloscopeHeight;
    setIsResizingHeight(true);

    const onMove = (moveEvt: PointerEvent) => {
      setOscilloscopeHeight(startH + (startY - moveEvt.clientY));
    };
    const onUp = () => {
      setIsResizingHeight(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  if (scopeComps.length === 0 || !activeScope) {
    return null;
  }

  const liveReading = simulation.oscilloscopeStates?.[activeScope.id] ?? {
    ch1Voltage: null,
    ch2Voltage: null,
    ch1Label: "Belum terhubung",
    ch2Label: "Belum terhubung",
  };

  let maxObservedV = 5.2;
  for (const s of samples) {
    if (typeof s.ch1 === "number") maxObservedV = Math.max(maxObservedV, s.ch1);
    if (typeof s.ch2 === "number") maxObservedV = Math.max(maxObservedV, s.ch2);
  }
  if (typeof liveReading.ch1Voltage === "number") {
    maxObservedV = Math.max(maxObservedV, liveReading.ch1Voltage);
  }
  if (typeof liveReading.ch2Voltage === "number") {
    maxObservedV = Math.max(maxObservedV, liveReading.ch2Voltage);
  }
  const vMax = maxObservedV > 5.6 ? Math.ceil(maxObservedV + 0.5) : 5.5;

  const ch1Path = buildScopePath(samples, "ch1", 232, 76, vMax);
  const ch2Path = buildScopePath(samples, "ch2", 232, 76, vMax);
  const badge1 = getLogicBadge(liveReading.ch1Voltage);
  const badge2 = getLogicBadge(liveReading.ch2Voltage);

  const isWaitingProbe = (pinId: "ch1" | "ch2") =>
    Boolean(
      pendingWireStart?.kind === "pin" &&
        pendingWireStart.componentId === activeScope.id &&
        pendingWireStart.pinId === pinId
    );

  return (
    <section
      className="shrink-0 border-t border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
      aria-label="Panel Osiloskop Mini"
    >
      {oscilloscopeOpen && (
        <div
          onPointerDown={handleStartHeightResize}
          onDoubleClick={() => setOscilloscopeHeight(204)}
          title="Seret atas/bawah untuk mengatur tinggi Osiloskop (klik 2× reset)"
          className="group flex h-2 w-full cursor-row-resize items-center justify-center border-b border-[#DADCE0]/60 dark:border-[#3C4043]/60"
        >
          <span className="h-0.5 w-10 rounded-full bg-[#CBD5E1] transition-colors group-hover:bg-[#1A73E8] dark:bg-[#3C4043] dark:group-hover:bg-[#8AB4F8]" />
        </div>
      )}

      {/* Header */}
      <div className="flex min-h-9 items-center justify-between gap-1.5 px-3 py-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 font-mono text-xs font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
            <Activity className="h-4 w-4 text-[#10B981]" />
            <span>OSILOSKOP</span>
          </div>

          {scopeComps.length > 1 && (
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Pilih Osiloskop Aktif">
              {scopeComps.map((comp, idx) => {
                const isCurrent = activeScope.id === comp.id;
                return (
                  <button
                    key={comp.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    onClick={() => {
                      setPickedScopeId(comp.id);
                      selectComponent(comp.id);
                    }}
                    className={`g-btn inline-flex items-center rounded-lg border border-b-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                      isCurrent
                        ? "border-[#10B981] border-b-[#059669] bg-[#10B981] text-white"
                        : "border-[#DADCE0] border-b-[#CBD5E1] bg-white text-[#5F6368] dark:border-[#3C4043] dark:border-b-[#131314] dark:bg-[#282A2C] dark:text-[#9AA0A6]"
                    }`}
                  >
                    S{idx + 1}
                  </button>
                );
              })}
            </div>
          )}

          {!oscilloscopeOpen && (
            <span className="truncate font-mono text-[10px] font-semibold text-[#10B981]">
              [1:{liveReading.ch1Voltage !== null ? `${liveReading.ch1Voltage.toFixed(1)}V` : "--"} · 2:{liveReading.ch2Voltage !== null ? `${liveReading.ch2Voltage.toFixed(1)}V` : "--"}]
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={toggleOscilloscopeOpen}
          className="g-btn inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-white dark:text-[#9AA0A6] dark:hover:bg-[#282A2C]"
          aria-label={oscilloscopeOpen ? "Perkecil Osiloskop" : "Buka Osiloskop"}
          aria-expanded={oscilloscopeOpen}
        >
          <motion.span
            animate={{ rotate: oscilloscopeOpen ? 180 : 0 }}
            transition={SMOOTH_SPRING}
            className="inline-flex"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </motion.span>
        </button>
      </div>

      {/* Collapsible & Height-Resizable Waveform Screen */}
      <SmoothCollapse open={oscilloscopeOpen} instant={isResizingHeight}>
        <div
          style={{ height: oscilloscopeHeight }}
          className="rakit-scroll overflow-y-auto border-t border-[#DADCE0] p-2 dark:border-[#3C4043]"
        >
          <div className="space-y-1.5 rounded-2xl border border-[#28323B] bg-[#0B1318] p-2 text-slate-100 shadow-inner">
            {/* Probe quick-connect + Logic Readout */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <button
                type="button"
                onClick={() =>
                  startOrFinishTapWire({
                    kind: "pin",
                    componentId: activeScope.id,
                    pinId: "ch1",
                  })
                }
                title={`CH1 (${liveReading.ch1Label}) — Klik lalu klik pin/lubang target`}
                className={`g-btn flex items-center justify-between gap-1 rounded-xl border px-2 py-1 font-mono transition-colors ${
                  isWaitingProbe("ch1")
                    ? "border-amber-300 bg-amber-500/20 text-amber-200"
                    : "border-[#28323B] bg-[#121D24] text-amber-300 hover:border-amber-400/70"
                }`}
              >
                <span className="font-bold">CH1</span>
                <span className="tabular-nums text-[10px] font-bold">
                  {liveReading.ch1Voltage !== null
                    ? `${liveReading.ch1Voltage.toFixed(1)}V`
                    : "--"}
                </span>
                <span className={`rounded px-1 py-0.5 text-[8px] font-bold border ${badge1.cls}`}>
                  {badge1.label}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  startOrFinishTapWire({
                    kind: "pin",
                    componentId: activeScope.id,
                    pinId: "ch2",
                  })
                }
                title={`CH2 (${liveReading.ch2Label}) — Klik lalu klik pin/lubang target`}
                className={`g-btn flex items-center justify-between gap-1 rounded-xl border px-2 py-1 font-mono transition-colors ${
                  isWaitingProbe("ch2")
                    ? "border-emerald-300 bg-emerald-500/20 text-emerald-200"
                    : "border-[#28323B] bg-[#121D24] text-emerald-300 hover:border-emerald-400/70"
                }`}
              >
                <span className="font-bold">CH2</span>
                <span className="tabular-nums text-[10px] font-bold">
                  {liveReading.ch2Voltage !== null
                    ? `${liveReading.ch2Voltage.toFixed(1)}V`
                    : "--"}
                </span>
                <span className={`rounded px-1 py-0.5 text-[8px] font-bold border ${badge2.cls}`}>
                  {badge2.label}
                </span>
              </button>
            </div>

            {/* Real-time SVG Scrolling Waveform */}
            <div className="relative overflow-hidden rounded-xl border border-[#1E2B34] bg-[#070D11]">
              <svg
                viewBox="0 0 232 76"
                className="block h-[76px] w-full"
                aria-label="Grafik Gelombang Osiloskop"
              >
                {/* Reference grid */}
                <line x1="0" y1="16" x2="232" y2="16" stroke="#18252F" strokeWidth="0.8" strokeDasharray="3 3" />
                <line x1="0" y1="38" x2="232" y2="38" stroke="#18252F" strokeWidth="0.8" strokeDasharray="3 3" />
                <line x1="0" y1="68" x2="232" y2="68" stroke="#1F303D" strokeWidth="1" />
                <line x1="58" y1="0" x2="58" y2="76" stroke="#15212A" strokeWidth="0.7" />
                <line x1="116" y1="0" x2="116" y2="76" stroke="#15212A" strokeWidth="0.7" />
                <line x1="174" y1="0" x2="174" y2="76" stroke="#15212A" strokeWidth="0.7" />

                <text x="4" y="13" fontSize="7" fontFamily="monospace" fill="#64748B">
                  {vMax.toFixed(1)}V
                </text>
                <text x="4" y="65" fontSize="7" fontFamily="monospace" fill="#64748B">
                  0V
                </text>

                {ch1Path && (
                  <path
                    d={ch1Path}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {ch2Path && (
                  <path
                    d={ch2Path}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            </div>

            {/* Scope Controls */}
            <div className="flex items-center justify-between gap-1.5 text-[10px]">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="g-btn inline-flex items-center gap-1 rounded-lg border border-[#28323B] bg-[#121D24] px-2 py-1 font-mono text-[10px] font-bold text-slate-200 hover:border-[#8AB4F8]"
                >
                  {paused ? <Play className="h-3 w-3 text-[#34A853]" /> : <Pause className="h-3 w-3 text-[#FBBC04]" />}
                  <span>{paused ? "Jalan" : "Jeda"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSamples([])}
                  title="Bersihkan jejak grafik"
                  className="g-btn inline-flex items-center gap-1 rounded-lg border border-[#28323B] bg-[#121D24] px-2 py-1 font-mono text-[10px] font-bold text-slate-300 hover:border-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  setSampleIntervalMs((ms) => (ms === 120 ? 260 : 120))
                }
                title="Ubah kecepatan cuplik osiloskop"
                className="g-btn inline-flex items-center gap-1 rounded-lg border border-[#28323B] bg-[#121D24] px-2 py-1 font-mono text-[10px] font-bold text-slate-300 hover:border-[#10B981]"
              >
                <span>{sampleIntervalMs === 120 ? "Cepat" : "Lambat"}</span>
              </button>
            </div>
          </div>
        </div>
      </SmoothCollapse>
    </section>
  );
}

/**
 * Compact Mistakes & Quest Check Progress card docked beneath Avometer
 * inside the unified LeftSidebar column (KOMPONEN -> AVOMETER -> KESALAHAN).
 */
export function MistakeTrackerPanel() {
  const [open, setOpen] = useState(true);

  const appMode = useQuestStore((s) => s.appMode);
  const placementMistakeCount = useQuestStore((s) => s.placementMistakeCount);
  const placementMistakeThreshold = useQuestStore(
    (s) => s.placementMistakeThreshold
  );
  const activeMistakes = useQuestStore((s) => s.activeMistakes);
  const placementGuideUnlocked = useQuestStore(
    (s) => s.placementGuideUnlocked
  );
  const ghostOverlayVisible = useQuestStore((s) => s.ghostOverlayVisible);
  const validationResult = useQuestStore((s) => s.validationResult);
  const clearValidation = useQuestStore((s) => s.clearValidation);
  const openPlacementGuide = useQuestStore((s) => s.openPlacementGuide);
  const toggleGhostOverlay = useQuestStore((s) => s.toggleGhostOverlay);

  const hasResult = appMode === "quest" && Boolean(validationResult);
  const hasMistakes = placementMistakeCount > 0 || activeMistakes.length > 0;

  return (
    <section
      className="flex shrink-0 flex-col border-t border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
      aria-label="Panel Kesalahan dan Progres Uji"
    >
      {/* Unified KESALAHAN Header */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-9 w-full items-center justify-between gap-2 px-3 py-1.5 text-left"
        aria-expanded={open}
        aria-label={open ? "Perkecil Kesalahan" : "Buka Kesalahan"}
      >
        <div className="flex min-w-0 items-center gap-1.5 font-mono text-xs font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
          <AlertCircle
            className={`h-3.5 w-3.5 shrink-0 ${
              placementGuideUnlocked
                ? "text-[#1E8E3E] dark:text-[#81C995]"
                : placementMistakeCount > 0
                  ? "text-[#B06000] dark:text-[#FDD663]"
                  : "text-[#5F6368] dark:text-[#9AA0A6]"
            }`}
          />
          <span className="truncate">KESALAHAN</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
              placementGuideUnlocked
                ? "bg-[#E6F4EA] text-[#137333] dark:bg-[#133622] dark:text-[#81C995]"
                : placementMistakeCount > 0
                  ? "bg-[#FEF7E0] text-[#B06000] dark:bg-[#3D2E05] dark:text-[#FDD663]"
                  : "bg-white text-[#5F6368] dark:bg-[#282A2C] dark:text-[#9AA0A6]"
            }`}
          >
            {placementGuideUnlocked
              ? `Panduan ${placementMistakeCount}/${placementMistakeThreshold}`
              : `${placementMistakeCount}/${placementMistakeThreshold}`}
          </span>
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#5F6368] dark:text-[#9AA0A6]">
            <motion.span
              animate={{ rotate: open ? 180 : 0 }}
              transition={SMOOTH_SPRING}
              className="inline-flex"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </motion.span>
          </span>
        </div>
      </button>

      {/* Expandable KESALAHAN & Progress Uji Body */}
      <SmoothCollapse open={open}>
        <div className="rakit-scroll max-h-52 space-y-2 overflow-y-auto border-t border-[#DADCE0] p-2 dark:border-[#3C4043]">
              {/* Limit Progress Card */}
              <div className="rounded-xl border border-[#DADCE0] bg-white px-2.5 py-2 shadow-2xs dark:border-[#3C4043] dark:bg-[#282A2C]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                    Batas Kesalahan
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {Array.from({ length: placementMistakeThreshold }).map(
                        (_, idx) => {
                          const filled = idx < placementMistakeCount;
                          return (
                            <span
                              key={idx}
                              className={`h-2 w-4 rounded-full transition-colors ${
                                filled
                                  ? placementGuideUnlocked
                                    ? "bg-[#34A853]"
                                    : "bg-[#F9AB00]"
                                  : "bg-[#E8EAED] dark:bg-[#3C4043]"
                              }`}
                            />
                          );
                        }
                      )}
                    </div>
                    <span className="font-mono text-[10px] font-bold text-[#202124] dark:text-[#E8EAED]">
                      {placementMistakeCount}/{placementMistakeThreshold}
                    </span>
                  </div>
                </div>

                <p className="mt-1 text-[11px] leading-snug text-[#5F6368] dark:text-[#9AA0A6]">
                  {placementGuideUnlocked
                    ? "Bayangan hijau & panduan penempatan sudah aktif."
                    : hasMistakes
                      ? `Tersisa ${Math.max(0, placementMistakeThreshold - placementMistakeCount)}× sebelum bayangan hijau terbuka.`
                      : "Bayangan hijau terbuka otomatis di 3× kesalahan."}
                </p>

                {placementGuideUnlocked && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      onClick={toggleGhostOverlay}
                      className={`g-btn inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] font-bold uppercase ${
                        ghostOverlayVisible
                          ? "border-[#1A73E8] bg-[#4285F4] text-white"
                          : "border-[#DADCE0] bg-[#F8F9FA] text-[#202124] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E8EAED]"
                      }`}
                    >
                      {ghostOverlayVisible ? (
                        <Eye className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3" />
                      )}
                      <span>Bayangan</span>
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      onClick={openPlacementGuide}
                      className="g-btn inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#FDE293] bg-[#FEF7E0] px-2 py-1 font-mono text-[10px] font-bold text-[#B06000] uppercase hover:bg-[#FEEFC3] dark:border-[#F9AB00]/50 dark:bg-[#3D2E05] dark:text-[#FDD663]"
                    >
                      <Compass className="h-3 w-3" />
                      <span>Panduan</span>
                    </motion.button>
                  </div>
                )}
              </div>

              {/* Active Placement Mistakes (if any on breadboard) */}
              {activeMistakes.length > 0 && (
                <div className="space-y-1">
                  {activeMistakes.slice(0, 3).map((m) => (
                    <div
                      key={m.eventKey}
                      className="flex flex-col gap-1.5 rounded-xl border border-[#FDE293] bg-[#FEF7E0] px-2.5 py-1.5 text-[11px] text-[#B06000] dark:border-[#F9AB00]/45 dark:bg-[#3D2E05] dark:text-[#FDD663]"
                    >
                      <div className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="min-w-0 font-semibold leading-snug">
                          {m.title}
                        </span>
                      </div>
                      {placementGuideUnlocked && m.autoFix && (
                        <button
                          type="button"
                          onClick={() => {
                            const store = useCircuitStore.getState();
                            store.pushHistoryCheckpoint();
                            for (const u of m.autoFix!.updates) {
                              store.updateComponentProps(u.componentId, u.propsPatch, true);
                            }
                          }}
                          className="g-btn inline-flex w-fit items-center gap-1 rounded-lg bg-[#1A73E8] px-2 py-0.5 font-mono text-[10px] font-bold text-white hover:bg-[#1557B0] dark:bg-[#8AB4F8] dark:text-[#131314]"
                        >
                          <Wand2 className="h-2.5 w-2.5" />
                          <span>Sesuaikan ({m.autoFix.label})</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Quest Testbench Check Progress (moved from QuestBanner) */}
              {hasResult && validationResult && (
                <motion.div
                  key="sidebar-validation-card"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={GENTLE_SPRING}
                  className="rounded-xl border border-[#DADCE0] bg-white p-2 shadow-2xs dark:border-[#3C4043] dark:bg-[#282A2C]"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider uppercase ${
                        validationResult.passed
                          ? "text-[#137333] dark:text-[#81C995]"
                          : "text-[#D93025] dark:text-[#F28B82]"
                      }`}
                    >
                      {validationResult.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {validationResult.passed
                          ? `LOLOS · ${validationResult.scorePercent}%`
                          : `BELUM LOLOS · ${validationResult.scorePercent}%`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={clearValidation}
                      className="g-btn inline-flex h-5 w-5 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
                      aria-label="Tutup hasil uji"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {validationResult.checks.map((chk, idx) => (
                      <motion.div
                        key={`${chk.id}-${chk.passed ? "ok" : "fail"}`}
                        initial={{ opacity: 0, x: -8, scale: 0.97 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        transition={{
                          ...SMOOTH_SPRING,
                          delay: Math.min(idx * 0.065, 0.3),
                        }}
                        title={chk.detail}
                        className="flex items-start gap-1.5 rounded-lg border border-[#DADCE0] bg-[#F8F9FA] px-2 py-1 text-[11px] dark:border-[#3C4043] dark:bg-[#1E1F20]"
                      >
                        {chk.passed ? (
                          <motion.span
                            initial={{ scale: 0.45, rotate: -20 }}
                            animate={{ scale: 1, rotate: 0 }}
                            transition={{
                              type: "spring",
                              stiffness: 460,
                              damping: 18,
                              delay: Math.min(idx * 0.065 + 0.05, 0.35),
                            }}
                            className="mt-0.5 inline-flex shrink-0"
                          >
                            <CheckCircle2 className="h-3 w-3 text-[#1E8E3E] dark:text-[#81C995]" />
                          </motion.span>
                        ) : (
                          <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#D93025] dark:text-[#F28B82]" />
                        )}
                        <span className="min-w-0 leading-snug font-medium text-[#202124] dark:text-[#E8EAED]">
                          {chk.label}
                        </span>
                      </motion.div>
                    ))}
                  </div>

                  {validationResult.truthTableRows &&
                    validationResult.truthTableRows.length > 0 && (
                      <div className="mt-1.5 overflow-x-auto rounded-lg border border-[#DADCE0] bg-[#F8F9FA] p-1 dark:border-[#3C4043] dark:bg-[#1E1F20]">
                        <table className="w-full border-collapse text-center font-mono text-[10px]">
                          <thead>
                            <tr className="border-b border-[#DADCE0] text-[#5F6368] dark:border-[#3C4043] dark:text-[#9AA0A6]">
                              {validationResult.truthTableRows[0].inputs.map(
                                (_, idx) => (
                                  <th key={idx} className="px-1 py-0.5">
                                    {String.fromCharCode(65 + idx)}
                                  </th>
                                )
                              )}
                              <th className="px-1 py-0.5">TGT</th>
                              <th className="px-1 py-0.5">HSL</th>
                              <th className="px-1 py-0.5">ST</th>
                            </tr>
                          </thead>
                          <tbody>
                            {validationResult.truthTableRows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className="border-b border-[#DADCE0]/60 last:border-0 dark:border-[#3C4043]/60"
                              >
                                {row.inputs.map((val, iIdx) => (
                                  <td key={iIdx} className="px-1 py-0.5">
                                    {val}
                                  </td>
                                ))}
                                <td className="px-1 py-0.5 font-bold">
                                  {row.expectedOutput}
                                </td>
                                <td className="px-1 py-0.5">
                                  {row.actualOutput === null
                                    ? "?"
                                    : row.actualOutput}
                                </td>
                                <td className="px-1 py-0.5">
                                  <span
                                    className={
                                      row.passed
                                        ? "font-bold text-[#1E8E3E] dark:text-[#81C995]"
                                        : "font-bold text-[#D93025] dark:text-[#F28B82]"
                                    }
                                  >
                                    {row.passed ? "OK" : "×"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                </motion.div>
              )}
            </div>
      </SmoothCollapse>
    </section>
  );
}

/**
 * Compact LOG card positioned beneath the mission/lab bar below the workspace.
 * Supports embedded mode inside the unified bottom card as well as standalone use.
 */
export function SafetyLogPanel({ embedded = false }: { embedded?: boolean }) {
  const mounted = useIsClient();
  const [copiedLog, setCopiedLog] = useState(false);
  const [isResizingHeight, setIsResizingHeight] = useState(false);

  const safetyLogOpen = useCircuitStore((s) => s.safetyLogOpen);
  const toggleSafetyLogOpen = useCircuitStore((s) => s.toggleSafetyLogOpen);
  const bottomDockHeight = useCircuitStore((s) => s.bottomDockHeight);
  const setBottomDockHeight = useCircuitStore((s) => s.setBottomDockHeight);
  const project = useCircuitStore((s) => s.project);
  const selectComponent = useCircuitStore((s) => s.selectComponent);
  const flipComponent180 = useCircuitStore((s) => s.flipComponent180);
  const simulation = useCircuitStore((s) => s.simulation);
  const soundEnabled = useQuestStore((s) => s.soundEnabled);

  const { diagnostics } = simulation;
  const errorCount = diagnostics.filter((d) => d.severity === "error").length;
  const warningCount = diagnostics.filter((d) => d.severity === "warning").length;

  const handleStartHeightResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startH = bottomDockHeight;
    setIsResizingHeight(true);

    const onMove = (moveEvt: PointerEvent) => {
      setBottomDockHeight(startH + (startY - moveEvt.clientY));
    };
    const onUp = () => {
      setIsResizingHeight(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <section
      className={
        embedded
          ? "flex min-w-0 flex-col overflow-hidden border-t border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
          : "g-panel-shadow flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
      }
      aria-label="Panel Log Kelistrikan"
    >
      {/* Top Vertical Resize Grip */}
      {safetyLogOpen && (
        <div
          onPointerDown={handleStartHeightResize}
          onDoubleClick={() => setBottomDockHeight(104)}
          title="Seret atas/bawah untuk mengatur tinggi Log (klik 2× reset)"
          className="group hidden md:flex h-2 w-full cursor-row-resize items-center justify-center"
        >
          <span className="h-0.5 w-12 rounded-full bg-[#CBD5E1] transition-colors group-hover:bg-[#1A73E8] dark:bg-[#3C4043] dark:group-hover:bg-[#8AB4F8]" />
        </div>
      )}

      {/* Compact LOG Header */}
      <div className="flex min-h-8 items-center justify-between gap-2 px-2.5 sm:px-3 py-1">
        <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
          {errorCount > 0 ? (
            <span
              title={`${errorCount} Bahaya terdeteksi`}
              aria-label={`${errorCount} Bahaya terdeteksi`}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FCE8E6] text-[#A50E0E] dark:bg-[#4D1A17] dark:text-[#FAD2CF]"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
            </span>
          ) : warningCount > 0 ? (
            <span
              title={`${warningCount} Peringatan terdeteksi`}
              aria-label={`${warningCount} Peringatan terdeteksi`}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FEF7E0] text-[#B06000] dark:bg-[#3D2E05] dark:text-[#FEF7E0]"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
            </span>
          ) : (
            <span
              title="Rangkaian aman"
              aria-label="Rangkaian aman"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#E6F4EA] text-[#137333] dark:bg-[#133622] dark:text-[#C4EED0]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
            </span>
          )}
          <span>LOG</span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-[#5F6368] dark:text-[#9AA0A6]">
          <div className="group relative inline-flex items-center">
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              onClick={async () => {
                const text = buildCircuitSummaryText(project, simulation);
                try {
                  await navigator.clipboard.writeText(text);
                } catch {
                  // ignore clipboard restriction
                }
                setCopiedLog(true);
                setTimeout(() => setCopiedLog(false), 1600);
              }}
              aria-label="Salin ringkasan rangkaian & Log"
              title={copiedLog ? "Disalin!" : "Salin Log"}
              className="g-btn inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#DADCE0] bg-white text-[#5F6368] hover:border-[#AECBFA] hover:text-[#174EA6] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:text-[#8AB4F8]"
            >
              {copiedLog ? (
                <Check className="h-3 w-3 text-[#1E8E3E]" />
              ) : (
                <ClipboardCopy className="h-3 w-3" />
              )}
            </motion.button>
            <span
              role="tooltip"
              className="pointer-events-none absolute top-1/2 right-7 z-30 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#202124] px-2 py-0.5 font-mono text-[10px] font-bold text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 dark:bg-[#E8EAED] dark:text-[#131314]"
            >
              {copiedLog ? "Disalin!" : "Salin Log"}
            </span>
          </div>
          <span>
            {mounted ? `${simulation.solvedInMs.toFixed(1)} ms` : "— ms"}
          </span>
          <button
            type="button"
            onClick={toggleSafetyLogOpen}
            className="g-btn inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-white dark:text-[#9AA0A6] dark:hover:bg-[#282A2C]"
            aria-label={safetyLogOpen ? "Perkecil Log" : "Buka Log"}
            aria-expanded={safetyLogOpen}
          >
            <motion.span
              animate={{ rotate: safetyLogOpen ? 180 : 0 }}
              transition={SMOOTH_SPRING}
              className="inline-flex"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </motion.span>
          </button>
        </div>
      </div>

      {/* Expandable Compact LOG Body */}
      <SmoothCollapse open={safetyLogOpen} instant={isResizingHeight}>
        <div className="border-t border-[#DADCE0] p-1.5 dark:border-[#3C4043]">
              <div
                style={{ maxHeight: Math.max(52, bottomDockHeight - 44) }}
                className="rakit-scroll flex max-h-[24dvh] sm:max-h-none flex-col gap-1 overflow-y-auto rounded-xl border border-[#DADCE0] bg-white p-1.5 shadow-xs dark:border-[#3C4043] dark:bg-[#282A2C]"
              >
                {diagnostics.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-[#81C995] bg-[#E6F4EA]/80 px-2.5 py-1.5 text-xs text-[#137333] dark:border-[#1E8E3E]/60 dark:bg-[#133622]/60 dark:text-[#C4EED0]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#1E8E3E] dark:text-[#81C995]" />
                    <p className="font-semibold">Rangkaian aman.</p>
                  </div>
                ) : (
                  diagnostics.map((diag) => {
                    const isErr = diag.severity === "error";
                    const isWarn = diag.severity === "warning";
                    const canJump = Boolean(diag.componentId);
                    return (
                      <motion.div
                        key={diag.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={GENTLE_SPRING}
                        onClick={() => {
                          if (!diag.componentId) return;
                          selectComponent(diag.componentId);
                          window.dispatchEvent(
                            new CustomEvent("rakitin:focus-component", {
                              detail: { componentId: diag.componentId },
                            })
                          );
                        }}
                        role={canJump ? "button" : undefined}
                        tabIndex={canJump ? 0 : undefined}
                        title={
                          canJump
                            ? "Klik untuk menyorot komponen bermasalah di kanvas"
                            : undefined
                        }
                        className={`flex items-start justify-between gap-2 rounded-lg border p-2 text-xs ${
                          canJump ? "cursor-pointer transition hover:brightness-95" : ""
                        } ${
                          isErr
                            ? "border-[#F6AEA9] bg-[#FCE8E6] text-[#A50E0E] dark:border-[#D93025]/50 dark:bg-[#4D1A17] dark:text-[#FAD2CF]"
                            : isWarn
                              ? "border-[#FDE293] bg-[#FEF7E0] text-[#B06000] dark:border-[#F9AB00]/50 dark:bg-[#3D2E05] dark:text-[#FEF7E0]"
                              : "border-[#AECBFA] bg-[#E8F0FE] text-[#174EA6] dark:border-[#004A77] dark:bg-[#004A77]/50 dark:text-[#D3E3FD]"
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          {isErr ? (
                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D93025] dark:text-[#F28B82]" />
                          ) : isWarn ? (
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F9AB00] dark:text-[#FDD663]" />
                          ) : (
                            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold">{diag.title}</p>
                            <p className="text-[11px] leading-snug opacity-95">
                              {diag.message}
                            </p>
                          </div>
                        </div>

                        {diag.code === "LED_REVERSE_POLARITY" &&
                          diag.componentId && (
                            <motion.button
                              type="button"
                              whileTap={ICON_TAP}
                              onClick={(e) => {
                                e.stopPropagation();
                                playUiClick("toggle", soundEnabled);
                                flipComponent180(diag.componentId!);
                              }}
                              className="g-btn inline-flex shrink-0 items-center gap-1 rounded-full bg-[#202124] px-2 py-0.5 font-mono text-[10px] font-bold text-white uppercase hover:bg-[#3C4043] dark:bg-[#E8EAED] dark:text-[#131314]"
                            >
                              <RotateCw className="h-3 w-3" />
                              <span>Balik 180°</span>
                            </motion.button>
                          )}
                      </motion.div>
                    );
                  })
                )}
              </div>
            </div>
      </SmoothCollapse>
    </section>
  );
}

export { SafetyLogPanel as BottomDock };
