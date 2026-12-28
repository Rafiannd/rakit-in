"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { AnimatePresence, motion } from "motion/react";
import { SmoothCollapse } from "@/components/SmoothCollapse";
import {
  ArrowLeft,
  Award,
  Bot,
  ChevronUp,
  Code2,
  Compass,
  Contrast,
  Cpu,
  Download,
  FolderOpen,
  HelpCircle,
  ImageDown,
  Keyboard,
  Lightbulb,
  Link2,
  Moon,
  MoreHorizontal,
  RotateCcw,
  Sun,
  Trash2,
  Unplug,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { IcPinoutModal } from "@/components/campaign/IcPinoutModal";
import { ProjectManagerModal } from "@/components/layout/ProjectManagerModal";
import { getQuestById } from "@/data/quests";
import {
  createTransistorSwitchProject,
  createVoltageDividerProject,
} from "@/data/starterCircuit";
import { exportSvgElementToPng } from "@/lib/exportCanvasPng";
import { buildShareableCircuitUrl } from "@/lib/shareCircuit";
import {
  FLOATING_TOAST_TOP,
  GENTLE_SPRING,
  ICON_TAP,
  MODAL_BACKDROP,
  MODAL_CARD,
  POPOVER_MENU,
  POPOVER_SPRING,
  SMOOTH_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
  TOAST_SPRING,
} from "@/lib/motion";
import {
  downloadProjectJson,
  parseImportedProjectJson,
} from "@/lib/storage";
import { useIsClient } from "@/lib/useIsClient";
import { useCircuitStore } from "@/store/useCircuitStore";
import { type ColorblindMode, useQuestStore } from "@/store/useQuestStore";

/**
 * Bottom-right floating vertical control rail:
 * - Campaign (Main Menu): bottom-right Light/Dark theme toggle
 * - Workbench: vertical bottom-up stack:
 *   Dark/Light Mode -> Titik 3 -> Bantuan Misi -> Tutor AI -> Petunjuk
 */
export function FloatingActionRail({ inCanvas = false }: { inCanvas?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useIsClient();

  const [railExpanded, setRailExpanded] = useState(true);
  const [helpMenuOpen, setHelpMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [confirmLabAction, setConfirmLabAction] = useState<
    "wires" | "board" | null
  >(null);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [projectManagerTab, setProjectManagerTab] = useState<
    "projects" | "progress" | null
  >(null);
  const [pinoutOpen, setPinoutOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const helpMenuRef = useRef<HTMLDivElement | null>(null);
  const helpPopoverRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const morePopoverRef = useRef<HTMLDivElement | null>(null);

  const project = useCircuitStore((s) => s.project);
  const rightDrawerOpen = useCircuitStore((s) => s.rightDrawerOpen);
  const toggleRightDrawer = useCircuitStore((s) => s.toggleRightDrawer);
  const codeDrawerOpen = useCircuitStore((s) => s.codeDrawerOpen);
  const codeRunning = useCircuitStore((s) => s.codeRunning);
  const toggleCodeDrawer = useCircuitStore((s) => s.toggleCodeDrawer);
  const loadProjectData = useCircuitStore((s) => s.loadProjectData);
  const resetToStarter = useCircuitStore((s) => s.resetToStarter);
  const loadLogicDemo = useCircuitStore((s) => s.loadLogicDemo);
  const clearAllWires = useCircuitStore((s) => s.clearAllWires);
  const clearWorkspace = useCircuitStore((s) => s.clearWorkspace);

  const appMode = useQuestStore((s) => s.appMode);
  const activeQuestId = useQuestStore((s) => s.activeQuestId);
  const soundEnabled = useQuestStore((s) => s.soundEnabled);
  const colorblindMode = useQuestStore((s) => s.colorblindMode);
  const placementGuideUnlocked = useQuestStore(
    (s) => s.placementGuideUnlocked
  );
  const placementMistakeCount = useQuestStore((s) => s.placementMistakeCount);
  const placementMistakeThreshold = useQuestStore(
    (s) => s.placementMistakeThreshold
  );
  const toggleSound = useQuestStore((s) => s.toggleSound);
  const setColorblindMode = useQuestStore((s) => s.setColorblindMode);
  const openPlacementGuide = useQuestStore((s) => s.openPlacementGuide);
  const requestCbmHint = useQuestStore((s) => s.requestCbmHint);
  const openCampaignHub = useQuestStore((s) => s.openCampaignHub);

  const activeQuest = getQuestById(activeQuestId);
  const isWorkbench = appMode === "quest" || appMode === "free-lab";
  const isDark = mounted && resolvedTheme === "dark";

  useEffect(() => {
    if (!helpMenuOpen && !moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      const inHelp =
        (helpMenuRef.current && target && helpMenuRef.current.contains(target)) ||
        (helpPopoverRef.current && target && helpPopoverRef.current.contains(target));
      if (helpMenuOpen && !inHelp) {
        setHelpMenuOpen(false);
      }
      const inMore =
        (moreMenuRef.current && target && moreMenuRef.current.contains(target)) ||
        (morePopoverRef.current && target && morePopoverRef.current.contains(target));
      if (moreMenuOpen && !inMore) {
        setMoreMenuOpen(false);
        setConfirmLabAction(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setHelpMenuOpen(false);
        setMoreMenuOpen(false);
        setConfirmLabAction(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [helpMenuOpen, moreMenuOpen]);

  const showNotice = (msg: string, durationMs = 3200) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), durationMs);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const { project: imported, skippedComponents, skippedWires } =
        parseImportedProjectJson(text);
      loadProjectData(imported);
      const skippedParts: string[] = [];
      if (skippedComponents > 0) skippedParts.push(`${skippedComponents} komponen`);
      if (skippedWires > 0) skippedParts.push(`${skippedWires} kabel`);
      if (skippedParts.length > 0) {
        showNotice(
          `Proyek "${imported.name}" dimuat (${skippedParts.join(" & ")} rusak dilewati).`,
          5200
        );
      } else {
        showNotice(`Proyek "${imported.name}" berhasil dimuat.`);
      }
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : "Gagal mengimpor file JSON.",
        4500
      );
    }
  };

  const showHelpSlot = appMode === "quest" && Boolean(activeQuest);
  const totalSlots = showHelpSlot ? 5 : 4;
  const getRailSlotStyle = (
    slotIndex: number,
    elevated = false
  ): React.CSSProperties => {
    const delayMs = railExpanded
      ? (totalSlots - 1 - slotIndex) * 50
      : slotIndex * 50;
    return {
      opacity: railExpanded ? 1 : 0,
      transform: railExpanded
        ? "translate3d(0, 0, 0) scale(1)"
        : "translate3d(0, 10px, 0) scale(0.76)",
      transition: `transform 240ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity 200ms ease-out ${delayMs}ms`,
      willChange: "transform, opacity",
      zIndex: elevated ? 45 : undefined,
    };
  };

  const themeToggleBtn = (
    <motion.button
      type="button"
      whileHover={TACTILE_HOVER}
      whileTap={ICON_TAP}
      transition={SNAPPY_SPRING}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="g-btn inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-[#FBBC04] bg-[#FEF7E0] text-[#B06000] shadow-[0_2.5px_0_#F9AB00] hover:bg-[#FDE293] dark:border-[#FBBC04]/70 dark:bg-[#3D2E05] dark:text-[#FDD663] dark:shadow-[0_2.5px_0_#B06000] dark:hover:bg-[#4F3C07]"
      title={isDark ? "Ganti ke Light Mode" : "Ganti ke Dark Mode"}
      aria-label="Toggle tema terang dan gelap"
    >
      <AnimatePresence mode="wait" initial={false}>
        {mounted ? (
          isDark ? (
            <motion.span
              key="sun"
              initial={{ opacity: 0, rotate: -35, scale: 0.7 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 35, scale: 0.7 }}
              transition={SNAPPY_SPRING}
            >
              <Sun className="h-4 w-4" />
            </motion.span>
          ) : (
            <motion.span
              key="moon"
              initial={{ opacity: 0, rotate: 35, scale: 0.7 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: -35, scale: 0.7 }}
              transition={SNAPPY_SPRING}
            >
              <Moon className="h-4 w-4" />
            </motion.span>
          )
        ) : (
          <Moon className="h-4 w-4 opacity-50" />
        )}
      </AnimatePresence>
    </motion.button>
  );

  return (
    <>
      {!isWorkbench ? (
        <div
          className="fixed right-4 bottom-4 z-40"
          aria-label="Kontrol Tema Menu Utama"
        >
          {themeToggleBtn}
        </div>
      ) : (
        <>
          <aside
            onPointerDown={(e) => e.stopPropagation()}
            className={`g-panel-shadow z-30 flex shrink-0 flex-col items-center justify-end rounded-2xl border border-[#DADCE0] bg-[#EEF2F6]/96 p-1.5 dark:border-[#3C4043] dark:bg-[#1E1F20]/96 ${
              inCanvas ? "absolute right-2 bottom-2 sm:right-2.5 sm:bottom-2.5" : "self-end"
            }`}
            aria-label="Aksi Cepat Pojok Kanan Bawah"
          >
          <SmoothCollapse
            open={railExpanded}
            durationMs={340}
            closeDelayMs={55}
            skipInnerFade
            allowOverflowWhenOpen
          >
            <div className="mb-1.5 flex flex-col items-center gap-1.5">
              {/* Slot 0 (Top): Icon-only Code Editor (.ino) */}
              <div
                data-rail-slot="0"
                style={getRailSlotStyle(0)}
              >
                <motion.button
                  type="button"
                  whileHover={TACTILE_HOVER}
                  whileTap={ICON_TAP}
                  transition={SNAPPY_SPRING}
                  onClick={toggleCodeDrawer}
                  className={`g-btn relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border ${
                    codeDrawerOpen
                      ? "border-[#1E8E3E] bg-[#34A853] text-white shadow-[0_2.5px_0_#137333] hover:bg-[#1E8E3E] dark:border-[#81C995] dark:bg-[#34A853] dark:text-[#131314]"
                      : "border-[#DADCE0] bg-white text-[#202124] shadow-[0_2.5px_0_#CBD5E1] hover:border-[#AECBFA] hover:bg-[#E8F0FE] hover:text-[#174EA6] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:shadow-[0_2.5px_0_#131314] dark:hover:border-[#8AB4F8]/60 dark:hover:bg-[#1F334D] dark:hover:text-[#D2E3FC]"
                  }`}
                  title="Buka/Tutup Code Editor Arduino & ESP32 (.ino)"
                  aria-label="Toggle Code Editor"
                >
                  <Code2 className="h-4 w-4" />
                  {codeRunning && (
                    <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 animate-pulse rounded-full border border-white bg-[#34A853] dark:border-[#1E1F20]" />
                  )}
                </motion.button>
              </div>

              {/* Slot 1: Icon-only Tutor AI */}
              <div
                data-rail-slot="1"
                style={getRailSlotStyle(1)}
              >
                <motion.button
                  type="button"
                  whileHover={TACTILE_HOVER}
                  whileTap={ICON_TAP}
                  transition={SNAPPY_SPRING}
                  onClick={toggleRightDrawer}
                  className={`g-btn inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border ${
                    rightDrawerOpen
                      ? "border-[#1A73E8] bg-[#4285F4] text-white shadow-[0_2.5px_0_#174EA6] hover:bg-[#1A73E8] dark:border-[#8AB4F8] dark:bg-[#4285F4] dark:text-white dark:shadow-[0_2.5px_0_#174EA6]"
                      : "border-[#8AB4F8] bg-[#E8F0FE] text-[#174EA6] shadow-[0_2.5px_0_#8AB4F8] hover:bg-[#D2E3FC] dark:border-[#8AB4F8]/60 dark:bg-[#1F334D] dark:text-[#D2E3FC] dark:shadow-[0_2.5px_0_#174EA6] dark:hover:bg-[#274060]"
                  }`}
                  title="Buka/Tutup Panel Tutor AI"
                  aria-label="Toggle Panel Tutor AI"
                >
                  <Bot className="h-4 w-4" />
                </motion.button>
              </div>

              {/* Slot 2: Bantuan Misi (Quest mode) */}
              {showHelpSlot && activeQuest && (
                <div
                  ref={helpMenuRef}
                  data-rail-slot="2"
                  style={getRailSlotStyle(2, helpMenuOpen)}
                  className="relative"
                >
                  <motion.button
                    type="button"
                    whileHover={TACTILE_HOVER}
                    whileTap={ICON_TAP}
                    transition={SNAPPY_SPRING}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setHelpMenuOpen((o) => !o);
                    }}
                    className={`g-btn relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border ${
                      helpMenuOpen
                        ? "border-[#1E8E3E] bg-[#34A853] text-white shadow-[0_2.5px_0_#137333] dark:border-[#81C995] dark:bg-[#34A853] dark:text-[#131314]"
                        : "border-[#81C995] bg-[#E6F4EA] text-[#137333] shadow-[0_2.5px_0_#34A853] hover:bg-[#CEEAD6] dark:border-[#34A853]/60 dark:bg-[#133622] dark:text-[#81C995] dark:shadow-[0_2.5px_0_#1E8E3E]"
                    }`}
                    aria-expanded={helpMenuOpen}
                    aria-haspopup="menu"
                    title="Bantuan Misi (Panduan, Pinout IC)"
                    aria-label="Bantuan Misi"
                  >
                    <HelpCircle className="h-4 w-4" />
                    {placementGuideUnlocked && (
                      <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[#34A853] dark:border-[#1E1F20]" />
                    )}
                  </motion.button>
                  </div>
                )}

                {/* Titik 3 Overflow Menu */}
                <div
                  ref={moreMenuRef}
                  data-rail-slot={String(showHelpSlot ? 3 : 2)}
                  style={getRailSlotStyle(showHelpSlot ? 3 : 2, moreMenuOpen)}
                  className="relative"
                >
                  <motion.button
                    type="button"
                    whileHover={TACTILE_HOVER}
                    whileTap={ICON_TAP}
                    transition={SNAPPY_SPRING}
                    onClick={() => {
                      setHelpMenuOpen(false);
                      setMoreMenuOpen((o) => !o);
                    }}
                    className={`g-btn inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border ${
                      moreMenuOpen
                        ? "border-[#D93025] bg-[#EA4335] text-white shadow-[0_2.5px_0_#A50E0E] dark:border-[#F28B82] dark:bg-[#EA4335] dark:text-white dark:shadow-[0_2.5px_0_#A50E0E]"
                        : "border-[#F28B82] bg-[#FCE8E6] text-[#C5221F] shadow-[0_2.5px_0_#EA4335] hover:bg-[#FAD2CF] dark:border-[#F28B82]/55 dark:bg-[#3B1E1D] dark:text-[#F28B82] dark:shadow-[0_2.5px_0_#A50E0E] dark:hover:bg-[#4B2524]"
                    }`}
                    title="Menu Lainnya (Navigasi, Proyek, Ekspor/Impor, Aksesibilitas)"
                    aria-label="Menu Lainnya"
                    aria-expanded={moreMenuOpen}
                    aria-haspopup="menu"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </motion.button>
                </div>

                {/* Bottom-most inside collapsible stack: Dark / Light Mode */}
                <div
                  data-rail-slot={String(totalSlots - 1)}
                  style={getRailSlotStyle(totalSlots - 1)}
                >
                  {themeToggleBtn}
                </div>
            </div>
          </SmoothCollapse>

          {/* Always-visible Collapse / Expand Rail Toggle */}
          <motion.button
            type="button"
            whileHover={TACTILE_HOVER}
            whileTap={ICON_TAP}
            transition={SNAPPY_SPRING}
            onClick={() => {
              setRailExpanded((prev) => {
                if (prev) {
                  setHelpMenuOpen(false);
                  setMoreMenuOpen(false);
                  setConfirmLabAction(null);
                }
                return !prev;
              });
            }}
            className="g-btn inline-flex h-6 w-8 sm:w-9 items-center justify-center rounded-xl border border-[#DADCE0] bg-white text-[#5F6368] hover:border-[#AECBFA] hover:bg-[#F8F9FA] hover:text-[#1A73E8] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:bg-[#35373B] dark:hover:text-[#8AB4F8]"
            title={railExpanded ? "Ciutkan Aksi Cepat" : "Perluas Aksi Cepat"}
            aria-label={railExpanded ? "Ciutkan Aksi Cepat" : "Perluas Aksi Cepat"}
            aria-expanded={railExpanded}
          >
            <motion.span
              animate={{ rotate: railExpanded ? 180 : 0 }}
              transition={SMOOTH_SPRING}
              className="inline-flex"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </motion.span>
          </motion.button>
          </aside>

          {/* Canvas-bounded Bantuan Misi Popover */}
          <AnimatePresence>
            {showHelpSlot && activeQuest && helpMenuOpen && (
              <motion.div
                ref={helpPopoverRef}
                role="menu"
                variants={POPOVER_MENU}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={POPOVER_SPRING}
                onPointerDown={(e) => e.stopPropagation()}
                className="rakit-scroll absolute right-[56px] sm:right-[62px] bottom-2 sm:bottom-2.5 z-40 max-h-[calc(100%-20px)] w-60 max-w-[calc(100%-68px)] origin-bottom-right overflow-y-auto rounded-3xl border border-[#DADCE0] bg-white p-1.5 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
              >
                <div className="mb-1 flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-2.5 py-1.5 dark:bg-[#1E1F20]">
                  <span className="font-mono text-[10px] font-bold text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                    MISI AKTIF
                  </span>
                  {placementGuideUnlocked ? (
                    <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 font-mono text-[10px] font-bold text-[#137333] dark:bg-[#133622] dark:text-[#81C995]">
                      Bayangan Siap
                    </span>
                  ) : placementMistakeCount > 0 ? (
                    <span className="rounded-full bg-[#FEF7E0] px-2 py-0.5 font-mono text-[10px] font-bold text-[#B06000] dark:bg-[#3D2E05] dark:text-[#FDD663]">
                      {placementMistakeCount}/{placementMistakeThreshold}
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] font-bold text-[#1A73E8] dark:text-[#8AB4F8]">
                      Siap
                    </span>
                  )}
                </div>

                <p className="px-3 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  PANDUAN
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHelpMenuOpen(false);
                    setGuideModalOpen(true);
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <HelpCircle className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
                  <span>Cara Pakai Kanvas</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHelpMenuOpen(false);
                    setPinoutOpen(true);
                  }}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2.5">
                    <Cpu className="h-4 w-4 text-[#1E8E3E] dark:text-[#81C995]" />
                    <span>Pinout IC 74LS</span>
                  </span>
                  {activeQuest.chapterId === "bab-2" && (
                    <span className="rounded-full bg-[#E8F0FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#174EA6] dark:bg-[#004A77] dark:text-[#D3E3FD]">
                      BAB 2
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHelpMenuOpen(false);
                    requestCbmHint();
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <Lightbulb className="h-4 w-4 text-[#F9AB00] dark:text-[#FDD663]" />
                  <span>Petunjuk Tutor AI</span>
                </button>
                {placementGuideUnlocked && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHelpMenuOpen(false);
                      openPlacementGuide();
                    }}
                    className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#B06000] hover:bg-[#FEF7E0] dark:text-[#FDD663] dark:hover:bg-[#3D2E05]"
                  >
                    <Compass className="h-4 w-4" />
                    <span>Panduan Penempatan</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHelpMenuOpen(false);
                    window.dispatchEvent(new CustomEvent("rakitin:open-shortcuts"));
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <Keyboard className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
                  <span>Pintasan Keyboard (?)</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Canvas-bounded Menu Lainnya (Titik 3) Popover */}
          <AnimatePresence>
            {moreMenuOpen && (
              <motion.div
                ref={morePopoverRef}
                role="menu"
                variants={POPOVER_MENU}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={POPOVER_SPRING}
                onPointerDown={(e) => e.stopPropagation()}
                className="rakit-scroll absolute right-[56px] sm:right-[62px] bottom-2 sm:bottom-2.5 z-40 max-h-[calc(100%-20px)] w-64 max-w-[calc(100%-68px)] origin-bottom-right overflow-y-auto rounded-3xl border border-[#DADCE0] bg-white p-1.5 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
              >
                <p className="px-3 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  NAVIGASI
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setConfirmLabAction(null);
                    openCampaignHub();
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1A73E8] hover:bg-[#E8F0FE] dark:text-[#8AB4F8] dark:hover:bg-[#004A77]/50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Kembali ke Daftar Misi</span>
                </button>
                <div className="my-1 border-t border-[#DADCE0] dark:border-[#3C4043]" />

                {appMode === "free-lab" && (
                  <>
                    <p className="px-3 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                      PROYEK &amp; CONTOH
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setProjectManagerTab("projects");
                      }}
                      className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1A73E8] hover:bg-[#E8F0FE] dark:text-[#8AB4F8] dark:hover:bg-[#004A77]/50"
                    >
                      <FolderOpen className="h-4 w-4" />
                      <span>Proyek Tersimpan...</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetToStarter();
                        setMoreMenuOpen(false);
                      }}
                      className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                    >
                      <RotateCcw className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
                      <span>Muat Starter LED</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        loadLogicDemo();
                        setMoreMenuOpen(false);
                      }}
                      className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                    >
                      <Cpu className="h-4 w-4 text-[#1E8E3E] dark:text-[#81C995]" />
                      <span>Muat Demo 74LS08</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        loadProjectData(createVoltageDividerProject());
                        setMoreMenuOpen(false);
                      }}
                      className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                    >
                      <Cpu className="h-4 w-4 text-[#F9AB00] dark:text-[#FDD663]" />
                      <span>Template Pembagi Tegangan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        loadProjectData(createTransistorSwitchProject());
                        setMoreMenuOpen(false);
                      }}
                      className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                    >
                      <Cpu className="h-4 w-4 text-[#D93025] dark:text-[#F28B82]" />
                      <span>Template Saklar 2N2222</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setPinoutOpen(true);
                      }}
                      className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                    >
                      <Cpu className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
                      <span>Pinout IC 74LS</span>
                    </button>
                    {placementGuideUnlocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          openPlacementGuide();
                        }}
                        className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#B06000] hover:bg-[#FEF7E0] dark:text-[#FDD663] dark:hover:bg-[#3D2E05]"
                      >
                        <Compass className="h-4 w-4" />
                        <span>Panduan Pasang</span>
                      </button>
                    )}
                    <div className="my-1 border-t border-[#DADCE0] dark:border-[#3C4043]" />
                    <p className="px-3 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                      BERSIHKAN PAPAN
                    </p>
                    {confirmLabAction === "wires" ? (
                      <div className="flex items-center gap-1.5 px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            clearAllWires();
                            setConfirmLabAction(null);
                            setMoreMenuOpen(false);
                            showNotice("Semua kabel berhasil dihapus.");
                          }}
                          className="g-btn flex-1 rounded-xl bg-[#D93025] px-2 py-1.5 font-mono text-[10px] font-bold text-white uppercase hover:bg-[#B31412]"
                        >
                          Ya, Hapus Kabel
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmLabAction(null)}
                          className="g-btn rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2 py-1.5 font-mono text-[10px] font-bold text-[#5F6368] uppercase dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#9AA0A6]"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmLabAction("wires")}
                        className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#B06000] hover:bg-[#FEF7E0] dark:text-[#FDD663] dark:hover:bg-[#3D2E05]"
                      >
                        <Unplug className="h-4 w-4" />
                        <span>Hapus Semua Kabel</span>
                      </button>
                    )}
                    {confirmLabAction === "board" ? (
                      <div className="flex items-center gap-1.5 px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            clearWorkspace();
                            setConfirmLabAction(null);
                            setMoreMenuOpen(false);
                            showNotice(
                              "Papan dikosongkan (breadboard disisakan)."
                            );
                          }}
                          className="g-btn flex-1 rounded-xl bg-[#D93025] px-2 py-1.5 font-mono text-[10px] font-bold text-white uppercase hover:bg-[#B31412]"
                        >
                          Ya, Kosongkan
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmLabAction(null)}
                          className="g-btn rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2 py-1.5 font-mono text-[10px] font-bold text-[#5F6368] uppercase dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#9AA0A6]"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmLabAction("board")}
                        className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#D93025] hover:bg-[#FCE8E6] dark:text-[#F28B82] dark:hover:bg-[#4D1A17]"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Kosongkan Papan</span>
                      </button>
                    )}
                    <div className="my-1 border-t border-[#DADCE0] dark:border-[#3C4043]" />
                  </>
                )}

                <p className="px-3 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  BERKAS
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    setMoreMenuOpen(false);
                    const shareUrl = buildShareableCircuitUrl(project);
                    try {
                      await navigator.clipboard.writeText(shareUrl);
                      showNotice("Link rangkaian disalin! Bagikan lewat URL.");
                    } catch {
                      window.location.hash = shareUrl.slice(shareUrl.indexOf("#"));
                      showNotice("Link rangkaian disematkan ke URL address bar.");
                    }
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1E8E3E] hover:bg-[#E6F4EA] dark:text-[#81C995] dark:hover:bg-[#133622]"
                >
                  <Link2 className="h-4 w-4 shrink-0" />
                  <span>Salin Link Rangkaian</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setMoreMenuOpen(false);
                    const svg = document.getElementById(
                      "rakit-circuit-svg"
                    ) as SVGSVGElement | null;
                    if (!svg) {
                      showNotice("Kanvas tidak ditemukan.");
                      return;
                    }
                    const safeName =
                      project.name
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, "") || "rakitin-rangkaian";
                    const ok = await exportSvgElementToPng(
                      svg,
                      `${safeName}.png`,
                      isDark
                    );
                    showNotice(
                      ok
                        ? "Gambar rangkaian (.png) berhasil diunduh."
                        : "Gagal mengekspor gambar PNG."
                    );
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <ImageDown className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
                  <span>Simpan Gambar (PNG)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadProjectJson(project);
                    setMoreMenuOpen(false);
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <Download className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
                  <span>Ekspor JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setProjectManagerTab("progress");
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1E8E3E] hover:bg-[#E6F4EA] dark:text-[#81C995] dark:hover:bg-[#133622]"
                >
                  <Award className="h-4 w-4 shrink-0" />
                  <span>Backup / Restore Progres...</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <Upload className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
                  <span>Impor JSON</span>
                </button>

                <div className="my-1 border-t border-[#DADCE0] dark:border-[#3C4043]" />
                <p className="px-3 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  PREFERENSI
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    window.dispatchEvent(new CustomEvent("rakitin:open-shortcuts"));
                  }}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2.5">
                    <Keyboard className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
                    <span>Pintasan Keyboard</span>
                  </span>
                  <kbd className="rounded border border-[#DADCE0] bg-[#F8F9FA] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#5F6368] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#9AA0A6]">
                    ?
                  </kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleSound();
                    setMoreMenuOpen(false);
                  }}
                  className="g-btn flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-4 w-4 text-[#1E8E3E] dark:text-[#81C995]" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
                  )}
                  <span>Suara Buzzer: {soundEnabled ? "ON" : "OFF"}</span>
                </button>
                <div className="mt-1 px-2 pb-1">
                  <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                    <Contrast className="h-3.5 w-3.5 text-[#1A73E8] dark:text-[#8AB4F8]" />
                    <span>AKSESIBILITAS BUTA WARNA</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: "off", label: "Normal" },
                        { id: "deuteranopia", label: "Merah-Hijau" },
                        { id: "tritanopia", label: "Biru-Kuning" },
                        { id: "high-contrast", label: "Kontras" },
                      ] as { id: ColorblindMode; label: string }[]
                    ).map((opt) => {
                      const active = colorblindMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setColorblindMode(opt.id);
                            showNotice(`Mode warna: ${opt.label}`);
                          }}
                          className={`g-btn rounded-xl border px-2 py-1.5 font-mono text-[10px] font-bold ${
                            active
                              ? "border-[#1A73E8] bg-[#1A73E8] text-white dark:border-[#8AB4F8] dark:bg-[#8AB4F8] dark:text-[#131314]"
                              : "border-[#DADCE0] bg-[#F8F9FA] text-[#202124] hover:border-[#AECBFA] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E8EAED]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportFile}
        className="hidden"
      />

      <AnimatePresence>
        {statusMessage && (
          <motion.div
            key="rail-status-toast"
            variants={FLOATING_TOAST_TOP}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={TOAST_SPRING}
            className="fixed right-4 bottom-16 z-50 rounded-full bg-[#202124] px-4 py-2 font-mono text-xs font-medium text-white shadow-lg dark:bg-[#E8EAED] dark:text-[#131314]"
          >
            {statusMessage}
          </motion.div>
        )}
      </AnimatePresence>

      <ProjectManagerModal
        open={projectManagerTab !== null}
        initialTab={projectManagerTab ?? "projects"}
        onClose={() => setProjectManagerTab(null)}
      />
      <IcPinoutModal
        open={pinoutOpen}
        initialIc={
          activeQuest?.validatorType === "q2-1-gerbang-not"
            ? "74LS04"
            : activeQuest?.validatorType === "q2-3-gerbang-xor"
              ? "74LS86"
              : activeQuest?.validatorType === "q2-4-gerbang-or"
                ? "74LS32"
                : "74LS08"
        }
        onClose={() => setPinoutOpen(false)}
      />

      {/* Quick Visual Canvas Guide Modal */}
      <AnimatePresence>
        {guideModalOpen && (
          <motion.div
            key="canvas-guide-backdrop"
            variants={MODAL_BACKDROP}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={POPOVER_SPRING}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/50 p-3 sm:p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Cara Pakai Kanvas Rakit.in"
          >
            <motion.div
              variants={MODAL_CARD}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={GENTLE_SPRING}
              className="rakit-scroll relative max-h-[calc(100dvh-24px)] w-full max-w-lg overflow-y-auto overflow-x-hidden rounded-3xl border border-[#DADCE0] bg-white p-5 sm:p-6 shadow-2xl dark:border-[#3C4043] dark:bg-[#242629]"
            >
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="g-btn absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
                aria-label="Tutup panduan"
              >
                <X className="h-4 w-4" />
              </button>

              <h3 className="font-display text-lg tracking-tight text-[#202124] uppercase dark:text-[#E8EAED]">
                CARA PAKAI KANVAS
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-3.5 dark:border-[#3C4043] dark:bg-[#2E3033]">
                  <p className="font-mono text-xs font-bold text-[#1A73E8] uppercase dark:text-[#8AB4F8]">
                    1. Tarik Kabel
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                    Klik pin/lubang asal lalu klik tujuan. Tekan{" "}
                    <strong className="text-[#202124] dark:text-[#E8EAED]">
                      Esc
                    </strong>{" "}
                    untuk batal.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-3.5 dark:border-[#3C4043] dark:bg-[#2E3033]">
                  <p className="font-mono text-xs font-bold text-[#D93025] uppercase dark:text-[#F28B82]">
                    2. Ubah Nilai &amp; Putar
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                    Klik komponen untuk atur nilai, atau tekan{" "}
                    <strong className="text-[#202124] dark:text-[#E8EAED]">
                      R
                    </strong>{" "}
                    untuk memutar.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-3.5 dark:border-[#3C4043] dark:bg-[#2E3033]">
                  <p className="font-mono text-xs font-bold text-[#B06000] uppercase dark:text-[#FDD663]">
                    3. X-Ray Jalur
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                    Buka menu ikon Pengaturan Tampilan di kanvas untuk melihat jalur tembaga.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-3.5 dark:border-[#3C4043] dark:bg-[#2E3033]">
                  <p className="font-mono text-xs font-bold text-[#1E8E3E] uppercase dark:text-[#81C995]">
                    4. Avometer
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                    Pilih mode{" "}
                    <strong className="text-[#202124] dark:text-[#E8EAED]">
                      V / mA / Ω
                    </strong>{" "}
                    lalu hubungkan probe.
                  </p>
                </div>
              </div>

              <div className="mt-3 rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-3 dark:border-[#3C4043] dark:bg-[#2E3033]">
                <p className="font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  PINTASAN KEYBOARD
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-[#202124] dark:text-[#E8EAED]">
                  {[
                    { k: "R", d: "Putar" },
                    { k: "/", d: "Cari" },
                    { k: "Ctrl+Z", d: "Undo" },
                    { k: "Ctrl+D", d: "Duplikat" },
                    { k: "Del", d: "Hapus" },
                    { k: "Esc", d: "Batal" },
                  ].map((sc) => (
                    <span
                      key={sc.k}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-0.5 dark:border-[#3C4043] dark:bg-[#1E1F20]"
                    >
                      <kbd className="font-mono text-[10px] font-bold text-[#1A73E8] dark:text-[#8AB4F8]">
                        {sc.k}
                      </kbd>
                      <span className="text-[#5F6368] dark:text-[#9AA0A6]">
                        {sc.d}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              <motion.button
                type="button"
                whileHover={TACTILE_HOVER}
                whileTap={TACTILE_TAP}
                transition={SNAPPY_SPRING}
                onClick={() => setGuideModalOpen(false)}
                className="g-btn mt-4 w-full rounded-full bg-[#1A73E8] py-2.5 font-mono text-xs font-bold tracking-wider text-white uppercase hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314]"
              >
                MENGERTI
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
