"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Gauge,
  Info,
  ShieldAlert,
} from "lucide-react";
import { useIsClient } from "@/lib/useIsClient";
import { useCircuitStore } from "@/store/useCircuitStore";
import type { AvometerMode } from "@/types/circuit";

const MODES: { id: AvometerMode; label: string; title: string }[] = [
  { id: "VDC", label: "V DC", title: "Ukur Tegangan Searah (Volt DC)" },
  { id: "mADC", label: "mA DC", title: "Ukur Arus Seri (miliAmpere DC)" },
  { id: "OHM", label: "Ω", title: "Ukur Hambatan Ekuivalen (Ohm)" },
];

export function BottomDock() {
  const mounted = useIsClient();
  const bottomDockOpen = useCircuitStore((s) => s.bottomDockOpen);
  const toggleBottomDock = useCircuitStore((s) => s.toggleBottomDock);
  const avometerMode = useCircuitStore((s) => s.avometerMode);
  const setAvometerMode = useCircuitStore((s) => s.setAvometerMode);
  const simulation = useCircuitStore((s) => s.simulation);

  const { avometer, diagnostics } = simulation;
  const errorCount = diagnostics.filter((d) => d.severity === "error").length;
  const warningCount = diagnostics.filter((d) => d.severity === "warning").length;

  return (
    <section
      className="shrink-0 border-t border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#1E293B]"
      aria-label="Dock Avometer dan Safety Log"
    >
      {/* Dock Header Bar */}
      <div className="flex h-10 items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
            <Gauge className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>Avometer Digital &amp; Safety Log</span>
          </div>

          {/* Compact summary when collapsed */}
          {!bottomDockOpen && (
            <span className="truncate font-mono text-xs font-semibold text-blue-600 dark:text-blue-300">
              [{avometer.mode}: {avometer.displayValue} {avometer.unit}]
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {errorCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              {errorCount} Bahaya
            </span>
          ) : warningCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              {warningCount} Peringatan
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Rangkaian Aman
            </span>
          )}

          <button
            type="button"
            onClick={toggleBottomDock}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={bottomDockOpen ? "Perkecil Dock Bawah" : "Buka Dock Bawah"}
          >
            {bottomDockOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Dock Body */}
      {bottomDockOpen && (
        <div className="grid max-h-[220px] grid-cols-1 gap-3 border-t border-[#E2E8F0] p-2.5 sm:px-4 md:grid-cols-12 dark:border-[#334155]">
          {/* Left: Docked Realistic Digital Multimeter Panel */}
          <div className="rounded-xl border-2 border-amber-400 bg-amber-400/20 p-1.5 shadow-xs md:col-span-5 dark:border-amber-500/80 dark:bg-amber-500/10">
            <div className="flex flex-col justify-between gap-2 rounded-lg bg-[#27272A] p-2.5 text-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {/* Synchronized Mini Rotary Dial Selector */}
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode: AvometerMode =
                        avometerMode === "VDC"
                          ? "mADC"
                          : avometerMode === "mADC"
                            ? "OHM"
                            : "VDC";
                      setAvometerMode(nextMode);
                    }}
                    title="Putar selektor mode Multimeter (V DC → mA DC → Ω)"
                    aria-label="Putar selektor mode multimeter"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 shadow-inner transition hover:border-amber-400"
                  >
                    <svg viewBox="0 0 36 36" className="h-9 w-9">
                      <text
                        x="6"
                        y="10"
                        fontSize="6"
                        fontWeight="bold"
                        fill={avometerMode === "VDC" ? "#FACC15" : "#94A3B8"}
                      >
                        V
                      </text>
                      <text
                        x="18"
                        y="6.5"
                        textAnchor="middle"
                        fontSize="5.5"
                        fontWeight="bold"
                        fill={avometerMode === "mADC" ? "#FACC15" : "#94A3B8"}
                      >
                        mA
                      </text>
                      <text
                        x="30"
                        y="10"
                        textAnchor="end"
                        fontSize="6"
                        fontWeight="bold"
                        fill={avometerMode === "OHM" ? "#FACC15" : "#94A3B8"}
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
                      <g
                        transform={`translate(18, 21) rotate(${
                          avometerMode === "VDC"
                            ? -42
                            : avometerMode === "mADC"
                              ? 0
                              : 42
                        })`}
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
                      </g>
                    </svg>
                  </button>

                  <div className="flex items-center gap-1">
                    {MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setAvometerMode(m.id)}
                        title={m.title}
                        className={`min-h-[44px] min-w-[50px] rounded-lg px-2.5 text-xs font-bold transition ${
                          avometerMode === m.id
                            ? "bg-amber-400 text-zinc-950 shadow-xs ring-2 ring-amber-300/60"
                            : "border border-zinc-600 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col items-end text-[10px] leading-tight text-zinc-300">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600 ring-1 ring-red-300" />
                    +: {avometer.redTargetLabel}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-zinc-950 ring-1 ring-zinc-400" />
                    COM: {avometer.blackTargetLabel}
                  </span>
                </div>
              </div>

              {/* Recessed Monochrome Digital Multimeter LCD */}
              <div
                className={`flex items-center justify-between rounded-md border-2 px-3 py-1.5 font-mono shadow-inner ${
                  avometer.status === "overload" ||
                  avometer.status === "power-on-warning"
                    ? "border-rose-700 bg-rose-100 text-rose-900 dark:bg-rose-950/80 dark:text-rose-200"
                    : "border-zinc-900 bg-[#C3D3BC] text-[#0F172A] dark:border-zinc-800 dark:bg-[#132A22] dark:text-[#A7F3D0]"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-lg sm:text-xl font-extrabold tracking-tight">
                    {avometer.displayValue}{" "}
                    <span className="text-sm font-bold">{avometer.unit}</span>
                  </div>
                  <p className="truncate font-sans text-[11px] font-medium opacity-85">
                    {avometer.subLabel}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Safety Log & Diagnostics */}
          <div className="rakit-scroll flex max-h-[156px] flex-col gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 md:col-span-7 dark:border-slate-700 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>Pemeriksa Keamanan &amp; Diagnostik</span>
              <span className="font-mono">
                {mounted ? `MNA ${simulation.solvedInMs.toFixed(2)} ms` : "MNA — ms"}
              </span>
            </div>

            {diagnostics.length === 0 ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold">Tidak ada masalah terdeteksi</p>
                  <p className="text-[11px] opacity-85">
                    Arus LED, jalur daya, dan polaritas rangkaian dalam kondisi aman.
                    Coba geser Saklar atau atur nilai Resistor!
                  </p>
                </div>
              </div>
            ) : (
              diagnostics.map((diag) => {
                const isErr = diag.severity === "error";
                const isWarn = diag.severity === "warning";
                return (
                  <div
                    key={diag.id}
                    className={`flex items-start gap-2 rounded-lg border p-2 text-xs ${
                      isErr
                        ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
                        : isWarn
                          ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                          : "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200"
                    }`}
                  >
                    {isErr ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    ) : isWarn ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                    )}
                    <div className="min-w-0">
                      <p className="font-bold">{diag.title}</p>
                      <p className="text-[11px] leading-snug opacity-90">
                        {diag.message}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
