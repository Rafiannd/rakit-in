"use client";

import React from "react";
import { BookOpen, Bot, Cpu, Lock, Sparkles, X } from "lucide-react";
import { useCircuitStore } from "@/store/useCircuitStore";

export function AiTutorDrawer() {
  const rightDrawerOpen = useCircuitStore((s) => s.rightDrawerOpen);
  const setRightDrawerOpen = useCircuitStore((s) => s.setRightDrawerOpen);
  const project = useCircuitStore((s) => s.project);
  const simulation = useCircuitStore((s) => s.simulation);

  if (!rightDrawerOpen) return null;

  return (
    <aside
      className="fixed md:relative top-14 md:top-0 right-0 bottom-0 z-30 md:z-auto shadow-2xl md:shadow-none shrink-0 flex w-72 sm:w-80 flex-col border-l border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#1E293B]"
      aria-label="Panel Tutor AI Rakit.in"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-3.5 py-2.5 dark:border-[#334155]">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Tutor AI Rakit.in
            </h2>
            <p className="text-[10px] font-medium text-blue-600 dark:text-blue-400">
              Kerangka Fase 1 • Siap Fase 2
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRightDrawerOpen(false)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Tutup panel Tutor AI"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="rakit-scroll flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* Phase 2 Notice Card */}
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-800 dark:text-blue-200">
            <Sparkles className="h-4 w-4" />
            <span>Pendamping Belajar Interaktif</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-blue-900/80 dark:text-blue-200/80">
            Pada <strong>Fase 2</strong>, panel ini akan terhubung ke Route
            Handler <code className="rounded bg-white/70 px-1 dark:bg-slate-900">/api/ai-guide</code>{" "}
            untuk membimbingmu menganalisis rangkaian secara langsung. Untuk
            sementara, seluruh simulasi berjalan 100% offline di perangkatmu.
          </p>
        </div>

        {/* Live Local Context Snapshot */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0F172A]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <Cpu className="h-3.5 w-3.5" />
            <span>Ringkasan Rangkaian Lokal</span>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white p-2 dark:bg-slate-800">
              <dt className="text-[10px] text-slate-500 dark:text-slate-400">
                Komponen
              </dt>
              <dd className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {project.components.length}
              </dd>
            </div>
            <div className="rounded-lg bg-white p-2 dark:bg-slate-800">
              <dt className="text-[10px] text-slate-500 dark:text-slate-400">
                Kabel Jumper
              </dt>
              <dd className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {project.wires.length}
              </dd>
            </div>
            <div className="col-span-2 rounded-lg bg-white p-2 dark:bg-slate-800">
              <dt className="text-[10px] text-slate-500 dark:text-slate-400">
                Status Keamanan
              </dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-100">
                {simulation.diagnostics.length === 0
                  ? "Aman — siap dieksplorasi"
                  : `${simulation.diagnostics.length} catatan di Safety Log`}
              </dd>
            </div>
          </dl>
        </div>

        {/* Offline Quick Reference Tips */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0F172A]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Panduan Cepat Offline</span>
          </div>
          <ul className="mt-2 space-y-2 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
            <li>
              <strong>Hukum Ohm:</strong>{" "}
              <code className="font-mono">I = (V_sumber - V_LED) / R</code>.
              Untuk 5V dan LED merah (2V) dengan resistor 220 Ω, arusnya ~13.6 mA.
            </li>
            <li>
              <strong>Batas LED:</strong> Arus di atas <strong>25 mA</strong>{" "}
              membuat LED gosong. Gunakan resistor minimal 220 Ω pada 5V.
            </li>
            <li>
              <strong>IC TTL 74LS:</strong> Selalu sambungkan{" "}
              <strong>Pin 14 (+5V)</strong> dan <strong>Pin 7 (GND)</strong>.
              Untuk pull-down input, gunakan resistor{" "}
              <strong>≤ 1 kΩ</strong> (10 kΩ terlalu besar untuk TTL!).
            </li>
          </ul>
        </div>
      </div>

      {/* Disabled Scaffold Chat Footer */}
      <div className="border-t border-[#E2E8F0] p-3 dark:border-[#334155]">
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>Tanya Tutor AI (/api/ai-guide) aktif di Fase 2</span>
        </div>
      </div>
    </aside>
  );
}
