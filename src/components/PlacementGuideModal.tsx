"use client";

import React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  MapPin,
  ShieldAlert,
  Wand2,
  Wrench,
  X,
} from "lucide-react";
import {
  GENTLE_SPRING,
  ICON_TAP,
  MODAL_BACKDROP,
  MODAL_CARD,
  POPOVER_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
} from "@/lib/motion";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type { PlacementAutoFixUpdate, PlacementDiagramKind } from "@/types/quest";

function PlacementComparisonDiagram({ kind }: { kind: PlacementDiagramKind }) {
  if (kind === "ic-trench") {
    return (
      <svg
        viewBox="0 0 520 150"
        className="w-full rounded-xl border border-slate-200 bg-slate-900 p-2 dark:border-slate-700"
        role="img"
        aria-label="Perbandingan posisi IC salah dan benar"
      >
        {/* Left: Wrong */}
        <text x="125" y="20" textAnchor="middle" fill="#FCA5A5" fontSize="12" fontWeight="700">
          ✕ SALAH: Satu sisi celah (konslet)
        </text>
        <rect x="25" y="32" width="200" height="100" rx="8" fill="#1E293B" stroke="#475569" />
        <rect x="25" y="76" width="200" height="12" fill="#0F172A" />
        <rect x="65" y="42" width="120" height="28" rx="4" fill="#DC2626" opacity="0.85" />
        <text x="125" y="60" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
          IC 74LS
        </text>

        {/* Right: Correct */}
        <text x="395" y="20" textAnchor="middle" fill="#86EFAC" fontSize="12" fontWeight="700">
          ✓ BENAR: Melintasi celah tengah
        </text>
        <rect x="295" y="32" width="200" height="100" rx="8" fill="#1E293B" stroke="#475569" />
        <rect x="295" y="76" width="200" height="12" fill="#0F172A" />
        <rect x="335" y="54" width="120" height="56" rx="4" fill="#16A34A" opacity="0.9" />
        <text x="395" y="86" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
          IC 74LS (e &amp; f)
        </text>
      </svg>
    );
  }

  if (kind === "same-strip") {
    return (
      <svg
        viewBox="0 0 520 150"
        className="w-full rounded-xl border border-slate-200 bg-slate-900 p-2 dark:border-slate-700"
        role="img"
        aria-label="Perbandingan kaki komponen vertikal vs horizontal"
      >
        <text x="125" y="20" textAnchor="middle" fill="#FCA5A5" fontSize="12" fontWeight="700">
          ✕ SALAH: 2 kaki di 1 kolom sama
        </text>
        <rect x="25" y="32" width="200" height="100" rx="8" fill="#1E293B" stroke="#475569" />
        <rect x="115" y="44" width="20" height="76" rx="6" fill="#EF4444" opacity="0.28" stroke="#EF4444" />
        <circle cx="125" cy="58" r="5" fill="#F8FAFC" />
        <circle cx="125" cy="102" r="5" fill="#F8FAFC" />
        <line x1="125" y1="58" x2="125" y2="102" stroke="#FACC15" strokeWidth="5" />

        <text x="395" y="20" textAnchor="middle" fill="#86EFAC" fontSize="12" fontWeight="700">
          ✓ BENAR: 2 kolom berbeda (mendatar)
        </text>
        <rect x="295" y="32" width="200" height="100" rx="8" fill="#1E293B" stroke="#475569" />
        <rect x="345" y="44" width="20" height="76" rx="6" fill="#22C55E" opacity="0.25" stroke="#22C55E" />
        <rect x="425" y="44" width="20" height="76" rx="6" fill="#22C55E" opacity="0.25" stroke="#22C55E" />
        <circle cx="355" cy="80" r="5" fill="#F8FAFC" />
        <circle cx="435" cy="80" r="5" fill="#F8FAFC" />
        <line x1="355" y1="80" x2="435" y2="80" stroke="#FACC15" strokeWidth="6" />
      </svg>
    );
  }

  if (kind === "led-polarity") {
    return (
      <svg
        viewBox="0 0 520 140"
        className="w-full rounded-xl border border-slate-200 bg-slate-900 p-2 dark:border-slate-700"
        role="img"
        aria-label="Panduan polaritas LED Anoda dan Katoda"
      >
        <text x="125" y="20" textAnchor="middle" fill="#FCA5A5" fontSize="12" fontWeight="700">
          ✕ SALAH: Katoda (-) ke +5V
        </text>
        <rect x="30" y="36" width="190" height="84" rx="8" fill="#1E293B" stroke="#EF4444" />
        <text x="125" y="83" textAnchor="middle" fill="#FCA5A5" fontSize="13" fontWeight="700">
          +5V → K (-) | A (+) → GND
        </text>

        <text x="395" y="20" textAnchor="middle" fill="#86EFAC" fontSize="12" fontWeight="700">
          ✓ BENAR: Anoda (+) ke +5V/Resistor
        </text>
        <rect x="300" y="36" width="190" height="84" rx="8" fill="#1E293B" stroke="#22C55E" />
        <text x="395" y="83" textAnchor="middle" fill="#86EFAC" fontSize="13" fontWeight="700">
          +5V → R → A (+) | K (-) → GND
        </text>
      </svg>
    );
  }

  if (kind === "overcurrent") {
    return (
      <svg
        viewBox="0 0 520 140"
        className="w-full rounded-xl border border-slate-200 bg-slate-900 p-2 dark:border-slate-700"
        role="img"
        aria-label="Panduan resistor pembatas arus LED"
      >
        <text x="125" y="20" textAnchor="middle" fill="#FCA5A5" fontSize="12" fontWeight="700">
          ✕ SALAH: Tanpa R / R terlalu kecil
        </text>
        <rect x="30" y="36" width="190" height="84" rx="8" fill="#1E293B" stroke="#EF4444" />
        <text x="125" y="83" textAnchor="middle" fill="#FCA5A5" fontSize="13" fontWeight="700">
          Arus &gt; 25 mA → LED Gosong!
        </text>

        <text x="395" y="20" textAnchor="middle" fill="#86EFAC" fontSize="12" fontWeight="700">
          ✓ BENAR: Pakai Resistor 220–330 Ω
        </text>
        <rect x="300" y="36" width="190" height="84" rx="8" fill="#1E293B" stroke="#22C55E" />
        <text x="395" y="83" textAnchor="middle" fill="#86EFAC" fontSize="13" fontWeight="700">
          +5V → R 220Ω → LED (~13.6 mA)
        </text>
      </svg>
    );
  }

  // Default: floating or power-rail
  return (
    <svg
      viewBox="0 0 520 150"
      className="w-full rounded-xl border border-slate-200 bg-slate-900 p-2 dark:border-slate-700"
      role="img"
      aria-label="Panduan menancapkan komponen di area utama breadboard"
    >
      <text x="125" y="20" textAnchor="middle" fill="#FCA5A5" fontSize="12" fontWeight="700">
        ✕ SALAH: Mengambang / di Rel Daya
      </text>
      <rect x="25" y="32" width="200" height="100" rx="8" fill="#1E293B" stroke="#475569" />
      <rect x="35" y="40" width="180" height="16" rx="4" fill="#EF4444" opacity="0.3" />
      <text x="125" y="52" textAnchor="middle" fill="#FCA5A5" fontSize="10" fontWeight="700">
        Rel + / - (Bukan tempat komponen)
      </text>
      <circle cx="95" cy="48" r="5" fill="#FACC15" />
      <circle cx="155" cy="48" r="5" fill="#FACC15" />

      <text x="395" y="20" textAnchor="middle" fill="#86EFAC" fontSize="12" fontWeight="700">
        ✓ BENAR: Di Lubang Utama (a–e / f–j)
      </text>
      <rect x="295" y="32" width="200" height="100" rx="8" fill="#1E293B" stroke="#475569" />
      <rect x="305" y="64" width="180" height="58" rx="4" fill="#22C55E" opacity="0.18" stroke="#22C55E" />
      <circle cx="355" cy="92" r="5" fill="#F8FAFC" />
      <circle cx="435" cy="92" r="5" fill="#F8FAFC" />
      <line x1="355" y1="92" x2="435" y2="92" stroke="#FACC15" strokeWidth="5" />
      <text x="395" y="114" textAnchor="middle" fill="#86EFAC" fontSize="10" fontWeight="700">
        Kolom berbeda di baris a–j
      </text>
    </svg>
  );
}

export function PlacementGuideModal() {
  const appMode = useQuestStore((s) => s.appMode);
  const placementGuideUnlocked = useQuestStore(
    (s) => s.placementGuideUnlocked
  );
  const placementGuideOpen = useQuestStore((s) => s.placementGuideOpen);
  const activeMistakes = useQuestStore((s) => s.activeMistakes);
  const closePlacementGuide = useQuestStore((s) => s.closePlacementGuide);
  const setGhostOverlayVisible = useQuestStore(
    (s) => s.setGhostOverlayVisible
  );
  const setRightDrawerOpen = useCircuitStore((s) => s.setRightDrawerOpen);
  const updateComponentProps = useCircuitStore((s) => s.updateComponentProps);
  const pushHistoryCheckpoint = useCircuitStore(
    (s) => s.pushHistoryCheckpoint
  );

  const primary = activeMistakes[0];
  const isOpen = placementGuideUnlocked && placementGuideOpen;
  const allAutoFixUpdates = activeMistakes.flatMap(
    (m) => m.autoFix?.updates ?? []
  );
  const hasOnlyValueFixes =
    activeMistakes.length > 0 &&
    activeMistakes.every((m) => Boolean(m.autoFix) && m.ghostTarget?.mode === "rotate");

  const applyAutoFixUpdates = (updates: PlacementAutoFixUpdate[]) => {
    if (updates.length === 0) return;
    pushHistoryCheckpoint();
    for (const u of updates) {
      updateComponentProps(u.componentId, u.propsPatch, true);
    }
    setGhostOverlayVisible(true);
    closePlacementGuide();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="placement-guide-backdrop"
          variants={MODAL_BACKDROP}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={POPOVER_SPRING}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/50 p-3 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Penempatan Komponen yang Benar"
        >
          <motion.div
            variants={MODAL_CARD}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={GENTLE_SPRING}
            className="relative flex max-h-[calc(100dvh-24px)] sm:max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#DADCE0] bg-white p-5 sm:p-6 shadow-2xl dark:border-[#3C4043] dark:bg-[#242629]"
          >
        <div className="-mx-5 sm:-mx-6 -mt-5 sm:-mt-6 mb-5 flex h-1 w-[calc(100%+2.5rem)] sm:w-[calc(100%+3rem)] shrink-0">
          <div className="flex-1 bg-[#4285F4]" />
          <div className="flex-1 bg-[#EA4335]" />
          <div className="flex-1 bg-[#FBBC04]" />
          <div className="flex-1 bg-[#34A853]" />
        </div>

        <motion.button
          type="button"
          whileTap={ICON_TAP}
          onClick={closePlacementGuide}
          className="g-btn absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
          aria-label="Tutup panduan penempatan"
        >
          <X className="h-5 w-5" />
        </motion.button>

        {/* Header */}
        <div className="flex items-start gap-3 pr-8">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FDE293] bg-[#FEF7E0] text-[#B06000] dark:border-[#F9AB00]/40 dark:bg-[#3D2E05] dark:text-[#FDD663]">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <span className="inline-flex items-center rounded-full border border-[#FDE293] bg-[#FEF7E0] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#B06000] uppercase dark:border-[#F9AB00]/40 dark:bg-[#3D2E05] dark:text-[#FDD663]">
              3× KESALAHAN TERDETEKSI
            </span>
            <h3 className="mt-1 font-display text-lg tracking-tight text-[#202124] uppercase dark:text-[#E8EAED]">
              PANDUAN PENEMPATAN
            </h3>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="rakit-scroll mt-4 flex-1 space-y-3.5 overflow-y-auto pr-1">
          {!primary ? (
            <div className="flex items-start gap-3 rounded-2xl border border-[#81C995] bg-[#E6F4EA] p-4 text-sm text-[#137333] dark:border-[#34A853]/40 dark:bg-[#133622] dark:text-[#C4EED0]">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1E8E3E] dark:text-[#81C995]" />
              <p className="font-medium">
                {appMode === "quest"
                  ? "Bayangan hijau sudah tampil di papan. Susun komponen & kabel sesuai bayangan."
                  : "Semua kesalahan posisi teratasi."}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#81C995] bg-[#E6F4EA] px-4 py-2.5 text-xs font-medium text-[#137333] dark:border-[#34A853]/40 dark:bg-[#133622] dark:text-[#C4EED0]">
                <MapPin className="h-4 w-4 shrink-0 text-[#1E8E3E] dark:text-[#81C995]" />
                <span>
                  {hasOnlyValueFixes
                    ? "Nilai komponen atau tegangan suplai perlu disesuaikan. Klik Sesuaikan Otomatis atau ubah nilainya di panel properti."
                    : "Seret komponen dan kabel tepat ke atas bayangan hijau di breadboard."}
                </span>
              </div>

              <PlacementComparisonDiagram kind={primary.diagramKind} />

              <div className="space-y-3">
                {activeMistakes.map((mistake, mIdx) => (
                  <motion.div
                    key={mistake.eventKey}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      ...GENTLE_SPRING,
                      delay: Math.min(mIdx * 0.05, 0.2),
                    }}
                    className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-4 dark:border-[#3C4043] dark:bg-[#2E3033]"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#D93025] dark:text-[#F28B82]">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>{mistake.title}</span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                      <strong className="text-[#202124] dark:text-[#E8EAED]">Penyebab:</strong> {mistake.reason}
                    </p>

                    <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#AECBFA] bg-[#E8F0FE] p-3 text-xs text-[#174EA6] dark:border-[#4285F4]/30 dark:bg-[#1F334D] dark:text-[#D3E3FD]">
                      <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
                      <div>
                        <strong className="block font-mono text-[10px] tracking-wider uppercase text-[#174EA6] dark:text-[#D3E3FD]">
                          PERBAIKAN:
                        </strong>
                        <span>{mistake.howToFix}</span>
                      </div>
                    </div>

                    {mistake.suggestedTarget && (
                      <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#81C995] bg-[#E6F4EA] p-3 text-xs text-[#137333] dark:border-[#34A853]/40 dark:bg-[#133622] dark:text-[#C4EED0]">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E8E3E] dark:text-[#81C995]" />
                        <div>
                          <strong className="block font-mono text-[10px] tracking-wider uppercase text-[#137333] dark:text-[#C4EED0]">
                            TARGET LUBANG:
                          </strong>
                          <span className="font-semibold">
                            {mistake.suggestedTarget}
                          </span>
                        </div>
                      </div>
                    )}

                    {mistake.autoFix && (
                      <div className="mt-2.5 flex justify-end">
                        <motion.button
                          type="button"
                          whileHover={TACTILE_HOVER}
                          whileTap={TACTILE_TAP}
                          transition={SNAPPY_SPRING}
                          onClick={() => applyAutoFixUpdates(mistake.autoFix!.updates)}
                          className="g-btn inline-flex items-center gap-1.5 rounded-full bg-[#1A73E8] px-3.5 py-1.5 font-mono text-[11px] font-bold text-white shadow-xs hover:bg-[#1557B0] dark:bg-[#8AB4F8] dark:text-[#131314] dark:hover:bg-[#AECBFA]"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>Sesuaikan Otomatis ({mistake.autoFix.label})</span>
                        </motion.button>
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 border-t border-[#DADCE0] pt-3 dark:border-[#3C4043]">
          <div className="flex flex-col gap-2 sm:flex-row">
            {allAutoFixUpdates.length > 0 && (
              <motion.button
                type="button"
                whileHover={TACTILE_HOVER}
                whileTap={TACTILE_TAP}
                transition={SNAPPY_SPRING}
                onClick={() => applyAutoFixUpdates(allAutoFixUpdates)}
                className="g-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-4 font-mono text-xs font-bold text-white uppercase hover:bg-[#1557B0] dark:bg-[#8AB4F8] dark:text-[#131314]"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>SESUAIKAN NILAI OTOMATIS</span>
              </motion.button>
            )}
            <motion.button
              type="button"
              whileHover={TACTILE_HOVER}
              whileTap={TACTILE_TAP}
              transition={SNAPPY_SPRING}
              onClick={() => {
                setGhostOverlayVisible(true);
                closePlacementGuide();
              }}
              className="g-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1E8E3E] px-4 font-mono text-xs font-bold text-white uppercase hover:bg-[#137333] dark:bg-[#34A853] dark:text-[#131314]"
            >
              <span>LIHAT BAYANGAN HIJAU</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
            <motion.button
              type="button"
              whileHover={TACTILE_HOVER}
              whileTap={TACTILE_TAP}
              transition={SNAPPY_SPRING}
              onClick={() => {
                closePlacementGuide();
                setRightDrawerOpen(true);
              }}
              className="g-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-4 font-mono text-xs font-bold text-[#202124] uppercase hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
            >
              <Bot className="h-4 w-4" />
              <span>TANYA TUTOR AI</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
