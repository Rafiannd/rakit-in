"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SmoothCollapse } from "@/components/SmoothCollapse";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronUp,
  X,
} from "lucide-react";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { getNextQuest, getQuestById } from "@/data/quests";
import { evaluateLiveQuestSteps } from "@/engine/questStepTracker";
import { isBreadboardType } from "@/lib/breadboardMath";
import {
  GENTLE_SPRING,
  ICON_TAP,
  MODAL_BACKDROP,
  MODAL_CARD,
  POPOVER_SPRING,
  SMOOTH_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
} from "@/lib/motion";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type { PlacedComponent } from "@/types/circuit";
import type { QuestDefinition } from "@/types/quest";

const GOOGLE_CONFETTI_COLORS = [
  "#4285F4",
  "#EA4335",
  "#FBBC04",
  "#34A853",
] as const;

const CONFETTI_PIECES = Array.from({ length: 28 }, (_, i) => {
  const spread = ((i % 2 === 0 ? 1 : -1) * (18 + ((i * 37) % 156)));
  const peakY = -12 - ((i * 23) % 44);
  const endY = 120 + ((i * 29) % 120);
  const rot = (i % 2 === 0 ? 1 : -1) * (140 + ((i * 53) % 240));
  const w = i % 3 === 0 ? 8 : 6;
  const h = i % 4 === 0 ? 8 : 5;
  const delay = (i % 7) * 0.035;
  const dur = 1.05 + (i % 5) * 0.14;
  return {
    id: i,
    color: GOOGLE_CONFETTI_COLORS[i % GOOGLE_CONFETTI_COLORS.length],
    dx: spread,
    peakY,
    endY,
    rot,
    w,
    h,
    round: i % 5 === 0,
    delay,
    dur,
  };
});

function findTargetComponentForStep(
  stepId: string,
  quest: QuestDefinition,
  components: PlacedComponent[]
): PlacedComponent | undefined {
  if (stepId === "measure-vdc") {
    return components.find((c) => c.type === "avo-probe");
  }
  if (stepId === "inspect-error" || stepId === "fix-resistance") {
    return components.find((c) => c.type === "resistor");
  }
  if (stepId === "ic-power" || stepId === "ic-input" || stepId === "ic-inputs") {
    return components.find((c) => c.type.startsWith("ic-74ls"));
  }
  if (stepId === "wire-switch") {
    return components.find(
      (c) => c.type === "slide-switch" || c.type === "push-button"
    );
  }
  if (stepId === "wire-diode") {
    return components.find((c) => c.type === "diode-1n4007");
  }
  if (stepId === "wire-npn") {
    return components.find((c) => c.type === "transistor-2n2222");
  }
  if (stepId === "wire-divider") {
    return components.find((c) => c.type === "potentiometer");
  }
  const preferred = components.find(
    (c) =>
      quest.recommendedComponents.includes(c.type) &&
      !isBreadboardType(c.type) &&
      c.type !== "dc-supply"
  );
  return (
    preferred ??
    components.find((c) => quest.recommendedComponents.includes(c.type))
  );
}

export function QuestBanner({ embedded = false }: { embedded?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [selectedStepIdx, setSelectedStepIdx] = useState<number | null>(null);
  const [focusedLabel, setFocusedLabel] = useState<string | null>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const project = useCircuitStore((s) => s.project);
  const simulation = useCircuitStore((s) => s.simulation);
  const avometerMode = useCircuitStore((s) => s.avometerMode);
  const selectedComponentId = useCircuitStore((s) => s.selectedComponentId);
  const selectComponent = useCircuitStore((s) => s.selectComponent);

  const activeQuestId = useQuestStore((s) => s.activeQuestId);
  const validationResult = useQuestStore((s) => s.validationResult);
  const showCompletionModal = useQuestStore((s) => s.showCompletionModal);
  const openCampaignHub = useQuestStore((s) => s.openCampaignHub);
  const startQuest = useQuestStore((s) => s.startQuest);
  const dismissCompletionModal = useQuestStore((s) => s.dismissCompletionModal);

  const quest = getQuestById(activeQuestId);

  const liveSteps = useMemo(() => {
    if (!quest) return [];
    return evaluateLiveQuestSteps(
      quest,
      project,
      simulation,
      avometerMode,
      validationResult,
      selectedComponentId
    );
  }, [
    quest,
    project,
    simulation,
    avometerMode,
    validationResult,
    selectedComponentId,
  ]);

  if (!quest) return null;

  const nextQuest = getNextQuest(quest.id);
  const firstPendingIdx = liveSteps.findIndex((s) => !s.done);
  const autoIdx =
    firstPendingIdx === -1 ? Math.max(0, liveSteps.length - 1) : firstPendingIdx;
  const activeIdx =
    selectedStepIdx !== null && selectedStepIdx < liveSteps.length
      ? selectedStepIdx
      : autoIdx;
  const currentStepItem = liveSteps[activeIdx];

  return (
    <>
      <section
        className={
          embedded
            ? "shrink-0 bg-[#F8FAFD] px-2.5 sm:px-3.5 py-1.5 sm:py-2 dark:bg-[#181A1D]"
            : "g-panel-shadow shrink-0 rounded-2xl border border-[#DADCE0] border-b-2 border-b-[#CBD5E1] bg-[#F8FAFD] px-3 sm:px-3.5 py-1.5 dark:border-[#2E3033] dark:border-b-[#111316] dark:bg-[#181A1D]"
        }
        aria-label="Panel Misi Quest Aktif"
      >
        {/* Ultra-compact Single-Line Mission Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate font-display text-xs tracking-tight text-[#202124] sm:text-sm dark:text-[#E8EAED]">
              {quest.title}
            </h2>

            {/* Compact Step Pills (1, 2, 3) + Mobile Step Counter Pill */}
            {liveSteps.length > 0 && (
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#E8F0FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#1A73E8] md:hidden dark:bg-[#1F334D] dark:text-[#8AB4F8]">
                {activeIdx + 1}/{liveSteps.length}
              </span>
            )}
            <div className="hidden items-center gap-1 md:flex" role="tablist">
              {liveSteps.map((item, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <motion.button
                    key={item.step.id}
                    type="button"
                    whileTap={ICON_TAP}
                    transition={SNAPPY_SPRING}
                    onClick={() => {
                      setSelectedStepIdx(idx);
                      setExpanded(true);
                      const target = findTargetComponentForStep(
                        item.step.id,
                        quest,
                        project.components
                      );
                      if (target) {
                        selectComponent(target.id);
                        const label =
                          COMPONENT_CATALOG[target.type]?.name ?? target.type;
                        setFocusedLabel(label);
                        if (focusTimerRef.current) {
                          clearTimeout(focusTimerRef.current);
                        }
                        focusTimerRef.current = setTimeout(() => {
                          setFocusedLabel(null);
                        }, 2400);
                      } else {
                        setFocusedLabel(null);
                      }
                    }}
                    title={`Langkah ${idx + 1}: ${item.step.title} (Klik untuk sorot komponen)`}
                    className={`g-btn inline-flex h-6 w-6 items-center justify-center rounded-lg border-b-2 font-mono text-[11px] font-bold ${
                      item.done
                        ? "border-b-[#81C995] bg-[#E6F4EA] text-[#137333] dark:border-b-[#0D2618] dark:bg-[#133622] dark:text-[#81C995]"
                        : isActive
                          ? "border-b-[#174EA6] bg-[#1A73E8] text-white dark:border-b-[#1A73E8] dark:bg-[#8AB4F8] dark:text-[#131314]"
                          : "border-b-[#CBD5E1] bg-white text-[#5F6368] ring-1 ring-[#DADCE0] hover:bg-[#F1F3F4] dark:border-b-[#131314] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:ring-[#3C4043]"
                    }`}
                  >
                    {item.done ? <CheckCircle2 className="h-3 w-3" /> : idx + 1}
                  </motion.button>
                );
              })}
            </div>

            {currentStepItem && (
              <span className="hidden truncate text-xs text-[#5F6368] lg:inline dark:text-[#9AA0A6]">
                · {currentStepItem.step.title}
              </span>
            )}

            <AnimatePresence>
              {focusedLabel && (
                <motion.span
                  key={focusedLabel}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={SNAPPY_SPRING}
                  className="hidden sm:inline-flex items-center rounded-full border border-[#AECBFA] bg-[#E8F0FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#174EA6] dark:border-[#8AB4F8]/40 dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                >
                  Fokus: {focusedLabel}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="g-btn inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-white dark:text-[#9AA0A6] dark:hover:bg-[#282A2C]"
            title={expanded ? "Perkecil panduan" : "Lihat detail langkah"}
            aria-label={expanded ? "Perkecil panduan" : "Tampilkan panduan"}
            aria-expanded={expanded}
          >
            <motion.span
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={SMOOTH_SPRING}
              className="inline-flex"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </motion.span>
          </button>
        </div>

        {/* Focused 1-Step-at-a-Time Guide + Mini Visual Flow */}
        <SmoothCollapse open={Boolean(expanded && currentStepItem)}>
          {currentStepItem && (
            <div className="rakit-scroll mt-2 max-h-[34dvh] overflow-y-auto border-t border-[#DADCE0]/80 pt-2 md:max-h-none md:overflow-visible dark:border-[#3C4043]">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                      currentStepItem.done
                        ? "bg-[#1E8E3E] text-white"
                        : "bg-[#1A73E8] text-white"
                    }`}
                  >
                    {currentStepItem.done ? "✓" : activeIdx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#202124] sm:text-sm dark:text-[#E8EAED]">
                        {currentStepItem.step.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                      {currentStepItem.step.actionHint}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#DADCE0] bg-white px-3 py-1 sm:rounded-full dark:border-[#3C4043] dark:bg-[#282A2C]">
                    {quest.flowDiagram.map((node, idx) => (
                      <React.Fragment key={node}>
                        <span className="font-mono text-[11px] font-bold text-[#202124] dark:text-[#E8EAED]">
                          {node}
                        </span>
                        {idx < quest.flowDiagram.length - 1 && (
                          <ArrowRight className="h-3 w-3 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </SmoothCollapse>
      </section>

      {/* Quest Completion Celebration Modal (Google 4-Color Accent Card) */}
      <AnimatePresence>
        {showCompletionModal && validationResult?.passed && (
          <motion.div
            key="quest-completion-backdrop"
            variants={MODAL_BACKDROP}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={POPOVER_SPRING}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/50 p-3 sm:p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Misi Selesai"
          >
            <motion.div
              variants={MODAL_CARD}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={GENTLE_SPRING}
              className="rakit-scroll relative max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-3xl border border-[#DADCE0] bg-white p-5 sm:p-7 shadow-2xl dark:border-[#3C4043] dark:bg-[#242629]"
            >
            <div className="-mx-5 sm:-mx-7 -mt-5 sm:-mt-7 mb-5 flex h-1.5 w-[calc(100%+2.5rem)] sm:w-[calc(100%+3.5rem)]">
              <div className="flex-1 bg-[#4285F4]" />
              <div className="flex-1 bg-[#EA4335]" />
              <div className="flex-1 bg-[#FBBC04]" />
              <div className="flex-1 bg-[#34A853]" />
            </div>

            {/* Lightweight Google-Palette Confetti Celebration Burst */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-60 overflow-hidden"
            >
              {CONFETTI_PIECES.map((p) => (
                <motion.span
                  key={p.id}
                  style={{
                    backgroundColor: p.color,
                    width: p.w,
                    height: p.h,
                    left: "50%",
                    borderRadius: p.round ? "9999px" : "2px",
                  }}
                  className="absolute top-6 block"
                  initial={{ x: 0, y: 18, opacity: 1, scale: 0.4, rotate: 0 }}
                  animate={{
                    x: p.dx,
                    y: [18, p.peakY, p.endY],
                    opacity: [1, 1, 0],
                    scale: [0.4, 1.05, 0.85],
                    rotate: p.rot,
                  }}
                  transition={{
                    duration: p.dur,
                    delay: p.delay,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              ))}
            </div>

            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={dismissCompletionModal}
              className="g-btn absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
              aria-label="Tutup dialog"
            >
              <X className="h-4 w-4" />
            </motion.button>

            <div className="flex flex-col items-center text-center">
              <motion.div
                initial={{ scale: 0.5, rotate: -14 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 18 }}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[#81C995] bg-[#E6F4EA] text-[#1E8E3E] dark:border-[#34A853]/50 dark:bg-[#133622] dark:text-[#81C995]"
              >
                <Award className="h-6 w-6" />
              </motion.div>
              <span className="mt-3 font-mono text-[11px] font-bold tracking-widest text-[#1E8E3E] uppercase dark:text-[#81C995]">
                TUNTAS · SKOR {validationResult.scorePercent}%
              </span>
              <h3 className="mt-1.5 font-display text-xl tracking-tight text-[#202124] dark:text-[#E8EAED]">
                {quest.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                {validationResult.measuredSummary}
              </p>

              <div className="mt-5 flex w-full flex-col gap-2.5">
                {nextQuest && (
                  <motion.button
                    type="button"
                    whileHover={TACTILE_HOVER}
                    whileTap={TACTILE_TAP}
                    transition={SNAPPY_SPRING}
                    onClick={() => {
                      setSelectedStepIdx(null);
                      void startQuest(nextQuest.id);
                    }}
                    className="g-btn inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 font-mono text-xs font-bold tracking-wider text-white uppercase hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314] dark:hover:bg-[#AECBFA]"
                  >
                    <span>MISI BERIKUTNYA</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  whileHover={TACTILE_HOVER}
                  whileTap={TACTILE_TAP}
                  transition={SNAPPY_SPRING}
                  onClick={openCampaignHub}
                  className="g-btn inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-5 font-mono text-xs font-bold tracking-wider text-[#202124] uppercase hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span>KEMBALI KE MENU</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </motion.button>
              </div>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
