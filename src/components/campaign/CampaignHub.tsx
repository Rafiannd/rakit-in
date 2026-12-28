"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Power,
  RotateCcw,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  PosterArtwork,
  QuestPosterCard,
  TopLegoStuds,
  getQuestPosterTheme,
} from "@/components/campaign/QuestPosterCard";
import { ProjectManagerModal } from "@/components/layout/ProjectManagerModal";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { CHAPTERS, QUESTS, getQuestsByChapter } from "@/data/quests";
import {
  FAST_FADE,
  GENTLE_SPRING,
  MODAL_BACKDROP,
  PLAYFUL_SPRING,
  POPOVER_SPRING,
  SMOOTH_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
  WIRE_FLOW_TRANSITION,
} from "@/lib/motion";
import { resetCampaignProgress } from "@/lib/storage";
import { useIsClient } from "@/lib/useIsClient";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type { QuestDefinition } from "@/types/quest";

type ChapterTab = "bab-1" | "bab-2" | "bab-3" | "bab-4";
type StatusFilter = "all" | "todo" | "done";

const CHAPTER_TAB_META: { id: ChapterTab; label: string }[] = [
  { id: "bab-1", label: "BAB 1" },
  { id: "bab-2", label: "BAB 2" },
  { id: "bab-3", label: "BAB 3" },
  { id: "bab-4", label: "BAB 4" },
];

const HERO_LED_COLORS = [
  { name: "Merah", hex: "#EA4335", glow: "rgba(234,67,53,0.45)" },
  { name: "Kuning", hex: "#FBBC04", glow: "rgba(251,188,4,0.45)" },
  { name: "Hijau", hex: "#34A853", glow: "rgba(52,168,83,0.45)" },
  { name: "Biru", hex: "#4285F4", glow: "rgba(66,133,244,0.45)" },
] as const;

const GOOGLE_MAIN_BG_THEMES = [
  {
    id: "blue-green",
    washLight:
      "linear-gradient(125deg, rgba(66,133,244,0.16) 0%, rgba(52,168,83,0.14) 38%, rgba(251,188,4,0.12) 72%, rgba(66,133,244,0.16) 100%)",
    washDark:
      "linear-gradient(125deg, rgba(66,133,244,0.14) 0%, rgba(52,168,83,0.12) 40%, rgba(251,188,4,0.08) 74%, rgba(66,133,244,0.14) 100%)",
    orb1: "rgba(66, 133, 244, 0.34)",
    orb2: "rgba(52, 168, 83, 0.30)",
    orb3: "rgba(251, 188, 4, 0.24)",
    orb4: "rgba(234, 67, 53, 0.18)",
  },
  {
    id: "red-amber",
    washLight:
      "linear-gradient(125deg, rgba(234,67,53,0.16) 0%, rgba(251,188,4,0.15) 38%, rgba(66,133,244,0.12) 72%, rgba(234,67,53,0.16) 100%)",
    washDark:
      "linear-gradient(125deg, rgba(234,67,53,0.14) 0%, rgba(251,188,4,0.10) 40%, rgba(66,133,244,0.10) 74%, rgba(234,67,53,0.14) 100%)",
    orb1: "rgba(234, 67, 53, 0.32)",
    orb2: "rgba(251, 188, 4, 0.30)",
    orb3: "rgba(66, 133, 244, 0.24)",
    orb4: "rgba(52, 168, 83, 0.18)",
  },
  {
    id: "green-sky",
    washLight:
      "linear-gradient(125deg, rgba(52,168,83,0.16) 0%, rgba(66,133,244,0.15) 38%, rgba(234,67,53,0.11) 72%, rgba(52,168,83,0.16) 100%)",
    washDark:
      "linear-gradient(125deg, rgba(52,168,83,0.14) 0%, rgba(66,133,244,0.12) 40%, rgba(234,67,53,0.09) 74%, rgba(52,168,83,0.14) 100%)",
    orb1: "rgba(52, 168, 83, 0.34)",
    orb2: "rgba(66, 133, 244, 0.30)",
    orb3: "rgba(234, 67, 53, 0.22)",
    orb4: "rgba(251, 188, 4, 0.20)",
  },
  {
    id: "amber-blue",
    washLight:
      "linear-gradient(125deg, rgba(251,188,4,0.16) 0%, rgba(66,133,244,0.15) 38%, rgba(52,168,83,0.13) 72%, rgba(251,188,4,0.16) 100%)",
    washDark:
      "linear-gradient(125deg, rgba(251,188,4,0.11) 0%, rgba(66,133,244,0.13) 40%, rgba(52,168,83,0.11) 74%, rgba(251,188,4,0.11) 100%)",
    orb1: "rgba(251, 188, 4, 0.30)",
    orb2: "rgba(66, 133, 244, 0.32)",
    orb3: "rgba(52, 168, 83, 0.26)",
    orb4: "rgba(234, 67, 53, 0.18)",
  },
  {
    id: "quad-soft",
    washLight:
      "linear-gradient(125deg, rgba(66,133,244,0.15) 0%, rgba(234,67,53,0.13) 34%, rgba(251,188,4,0.12) 66%, rgba(52,168,83,0.15) 100%)",
    washDark:
      "linear-gradient(125deg, rgba(66,133,244,0.13) 0%, rgba(234,67,53,0.11) 34%, rgba(251,188,4,0.08) 66%, rgba(52,168,83,0.13) 100%)",
    orb1: "rgba(66, 133, 244, 0.28)",
    orb2: "rgba(234, 67, 53, 0.26)",
    orb3: "rgba(52, 168, 83, 0.28)",
    orb4: "rgba(251, 188, 4, 0.24)",
  },
] as const;

const SESSION_BG_INDEX = Math.floor(
  Math.random() * GOOGLE_MAIN_BG_THEMES.length
);

export function CampaignHub() {
  const mounted = useIsClient();
  const [confirmReset, setConfirmReset] = useState(false);
  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState<ChapterTab | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [isNarrowViewport, setIsNarrowViewport] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsNarrowViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [previewQuest, setPreviewQuest] = useState<QuestDefinition | null>(
    null
  );
  const [previewPowerOn, setPreviewPowerOn] = useState(true);
  const [previewLedIdx, setPreviewLedIdx] = useState(0);
  const [heroHover, setHeroHover] = useState(false);
  const progress = useCircuitStore((s) => s.progress);
  const startQuest = useQuestStore((s) => s.startQuest);
  const enterFreeLab = useQuestStore((s) => s.enterFreeLab);
  const isOnline = useQuestStore((s) => s.isOnline);
  const effectiveOnline = mounted ? isOnline : true;
  const activePreviewLed = HERO_LED_COLORS[previewLedIdx] ?? HERO_LED_COLORS[0];

  const handleResetProgress = async () => {
    const cleared = await resetCampaignProgress();
    useCircuitStore.setState({ progress: cleared });
    setConfirmReset(false);
  };

  const completedSet = new Set(progress.completedExperiments);
  const completedCount = QUESTS.filter((q) => completedSet.has(q.id)).length;
  const totalQuests = QUESTS.length;
  const progressPct = Math.round((completedCount / totalQuests) * 100);

  const recommendedQuest =
    QUESTS.find((q) => !completedSet.has(q.id)) ?? QUESTS[0];
  const activeTab: ChapterTab = selectedTab ?? recommendedQuest.chapterId;

  const visibleChapters = CHAPTERS.filter((c) => c.id === activeTab);
  const bgTheme =
    GOOGLE_MAIN_BG_THEMES[mounted ? SESSION_BG_INDEX : 0] ??
    GOOGLE_MAIN_BG_THEMES[0];

  return (
    <LayoutGroup id="quest-cards-hub">
      <div
        data-dynamic-bg={bgTheme.id}
        className="rakit-scroll relative flex-1 overflow-y-auto bg-[#F1F3F4] px-3 py-4 pb-20 sm:px-6 sm:py-7 lg:px-10 dark:bg-[#131314]"
      >
      {/* Fluid Dynamic Animated Google Mesh Wash & Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          style={{ backgroundImage: bgTheme.washLight }}
          className="rakit-fluid-bg absolute inset-0 opacity-90 dark:hidden"
        />
        <div
          style={{ backgroundImage: bgTheme.washDark }}
          className="rakit-fluid-bg hidden absolute inset-0 opacity-95 dark:block"
        />
        <motion.div
          animate={{
            x: [0, 95, -45, 0],
            y: [0, 65, -35, 0],
            scale: [1, 1.18, 0.92, 1],
            rotate: [0, 12, -8, 0],
          }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
          style={{
            background: `radial-gradient(circle, ${bgTheme.orb1} 0%, transparent 68%)`,
          }}
          className="absolute -top-32 -left-24 h-[480px] w-[480px] rounded-full blur-3xl"
        />
        <motion.div
          animate={{
            x: [0, -85, 50, 0],
            y: [0, -50, 65, 0],
            scale: [1, 0.9, 1.16, 1],
            rotate: [0, -14, 10, 0],
          }}
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
          style={{
            background: `radial-gradient(circle, ${bgTheme.orb2} 0%, transparent 68%)`,
          }}
          className="absolute top-1/5 -right-28 h-[500px] w-[500px] rounded-full blur-3xl"
        />
        <motion.div
          animate={{
            x: [0, 65, -70, 0],
            y: [0, -60, 35, 0],
            scale: [1, 1.14, 0.9, 1],
          }}
          transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
          style={{
            background: `radial-gradient(circle, ${bgTheme.orb3} 0%, transparent 68%)`,
          }}
          className="absolute -bottom-32 left-1/4 h-[460px] w-[460px] rounded-full blur-3xl"
        />
        <motion.div
          animate={{
            x: [0, -60, 75, 0],
            y: [0, 45, -55, 0],
            scale: [0.95, 1.15, 0.98, 0.95],
          }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut", delay: 1 }}
          style={{
            background: `radial-gradient(circle, ${bgTheme.orb4} 0%, transparent 70%)`,
          }}
          className="absolute bottom-10 right-1/4 h-[380px] w-[380px] rounded-full blur-3xl"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl space-y-6 sm:space-y-8">
        {/* Google Labs Elevated Hero Card */}
        <motion.section
          initial={{ opacity: 0, y: 22, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={SMOOTH_SPRING}
          className="g-hero-card g-panel-shadow relative overflow-hidden rounded-3xl border p-4 sm:p-10"
        >

          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1.18fr_0.82fr]">
            <div className="max-w-2xl space-y-4">
              <p className="font-mono text-[11px] font-bold tracking-widest text-[#1A73E8] uppercase dark:text-[#8AB4F8]">
                SIMULATOR ELEKTRONIKA{effectiveOnline ? "" : " / OFFLINE"}
              </p>

              <h1 className="font-display text-3xl leading-[0.98] tracking-tight text-[#202124] uppercase sm:text-5xl dark:text-[#E8EAED]">
                RAKIT. UJI. PAHAMI.
              </h1>

              <p className="max-w-lg text-sm leading-relaxed text-[#5F6368] sm:text-base dark:text-[#9AA0A6]">
                Simulator breadboard interaktif untuk latihan rangkaian DC dan
                logika digital.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                <motion.button
                  type="button"
                  whileHover={TACTILE_HOVER}
                  whileTap={TACTILE_TAP}
                  transition={SNAPPY_SPRING}
                  onMouseEnter={() => setHeroHover(true)}
                  onMouseLeave={() => setHeroHover(false)}
                  onClick={() => void startQuest(recommendedQuest.id)}
                  className="g-btn inline-flex min-h-[42px] sm:min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-4 sm:px-6 py-2.5 font-mono text-xs font-bold tracking-wider text-white uppercase shadow-xs hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314] dark:hover:bg-[#AECBFA]"
                >
                  <span>
                    {completedCount === 0
                      ? "MULAI MISI"
                      : completedCount < totalQuests
                        ? "LANJUTKAN MISI"
                        : "ULANGI MISI"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={TACTILE_HOVER}
                  whileTap={TACTILE_TAP}
                  transition={SNAPPY_SPRING}
                  onClick={() => void enterFreeLab()}
                  className="g-btn inline-flex min-h-[42px] sm:min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-full border border-[#DADCE0] bg-white px-4 sm:px-5 py-2.5 font-mono text-xs font-bold tracking-wider text-[#202124] uppercase shadow-2xs hover:bg-[#F8F9FA] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span>LAB BEBAS</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </motion.button>
              </div>
            </div>

            {/* Interactive Mini Breadboard Preview */}
            <div
              data-hero-preview=""
              className="rounded-2xl border border-[#DADCE0] bg-white/95 p-4 shadow-sm dark:border-[#3C4043] dark:bg-[#282A2C]/95"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  SIMULASI MINI
                </span>
                <span
                  className={`inline-flex min-h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    previewPowerOn
                      ? "bg-[#E6F4EA] text-[#137333] dark:bg-[#133622] dark:text-[#81C995]"
                      : "bg-[#F1F3F4] text-[#5F6368] dark:bg-[#1E1F20] dark:text-[#9AA0A6]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      previewPowerOn ? "bg-[#34A853]" : "bg-[#9AA0A6]"
                    }`}
                  />
                  {previewPowerOn ? "5.0V · 13.6 mA" : "0.0V · 0.0 mA"}
                </span>
              </div>

              <svg
                viewBox="0 0 280 116"
                className="mt-2.5 h-28 w-full select-none"
                role="img"
                aria-label="Pratinjau rangkaian LED interaktif"
              >
                <defs>
                  <radialGradient id="hero-led-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={activePreviewLed.hex} stopOpacity="0.65" />
                    <stop offset="100%" stopColor={activePreviewLed.hex} stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Mini Breadboard Strip */}
                <rect
                  x="10"
                  y="14"
                  width="260"
                  height="88"
                  rx="14"
                  className="fill-[#F8F9FA] stroke-[#DADCE0] dark:fill-[#1E1F20] dark:stroke-[#3C4043]"
                  strokeWidth="1.5"
                />
                <line x1="22" y1="28" x2="258" y2="28" stroke="#EA4335" strokeOpacity="0.45" strokeWidth="1.5" />
                <line x1="22" y1="88" x2="258" y2="88" stroke="#4285F4" strokeOpacity="0.45" strokeWidth="1.5" />

                {/* Circuit Path Trace */}
                <path
                  d="M 40 58 L 80 58 M 114 58 L 136 58 M 182 58 L 204 58 M 228 58 L 244 58"
                  fill="none"
                  stroke={previewPowerOn ? activePreviewLed.hex : "#9AA0A6"}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeOpacity={previewPowerOn ? 0.5 : 0.4}
                />

                {previewPowerOn && (
                  <motion.path
                    d="M 40 58 L 244 58"
                    fill="none"
                    stroke={activePreviewLed.hex}
                    strokeWidth={heroHover ? "3" : "2"}
                    strokeDasharray="5 7"
                    strokeLinecap="round"
                    strokeOpacity={heroHover ? 0.95 : 0.72}
                    initial={{ strokeDashoffset: 24 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={WIRE_FLOW_TRANSITION}
                  />
                )}

                {/* +5V Source Badge */}
                <rect x="20" y="45" width="34" height="26" rx="8" fill="#1A73E8" />
                <text
                  x="37"
                  y="62"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  +5V
                </text>

                {/* Clickable Switch Lever */}
                <g
                  onClick={() => setPreviewPowerOn((on) => !on)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={previewPowerOn ? "Matikan saklar pratinjau" : "Nyalakan saklar pratinjau"}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPreviewPowerOn((on) => !on);
                    }
                  }}
                >
                  <circle cx="80" cy="58" r="4.5" fill="#5F6368" />
                  <circle cx="114" cy="58" r="4.5" fill="#5F6368" />
                  <motion.line
                    x1="80"
                    y1="58"
                    initial={false}
                    animate={{
                      x2: previewPowerOn ? 114 : 108,
                      y2: previewPowerOn ? 58 : 41,
                    }}
                    transition={SNAPPY_SPRING}
                    stroke={previewPowerOn ? "#34A853" : "#EA4335"}
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <text
                    x="97"
                    y="78"
                    textAnchor="middle"
                    className="fill-[#5F6368] dark:fill-[#9AA0A6]"
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {previewPowerOn ? "ON" : "OFF"}
                  </text>
                </g>

                {/* 220 Ohm Resistor */}
                <g>
                  <rect x="136" y="49" width="46" height="18" rx="6" fill="#FDE293" stroke="#B06000" strokeWidth="1.2" />
                  <rect x="144" y="49.5" width="4" height="17" fill="#D93025" />
                  <rect x="153" y="49.5" width="4" height="17" fill="#D93025" />
                  <rect x="162" y="49.5" width="4" height="17" fill="#795548" />
                  <rect x="172" y="49.5" width="3" height="17" fill="#F9AB00" />
                  <text
                    x="159"
                    y="78"
                    textAnchor="middle"
                    className="fill-[#5F6368] dark:fill-[#9AA0A6]"
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    220Ω
                  </text>
                </g>

                {/* Clickable Glowing LED */}
                <g
                  onClick={() =>
                    setPreviewLedIdx((i) => (i + 1) % HERO_LED_COLORS.length)
                  }
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label="Ganti warna LED pratinjau"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPreviewLedIdx((i) => (i + 1) % HERO_LED_COLORS.length);
                    }
                  }}
                >
                  <motion.circle
                    cx="216"
                    cy="54"
                    r={heroHover ? 25 : 21}
                    fill="url(#hero-led-glow)"
                    initial={false}
                    animate={
                      previewPowerOn
                        ? {
                            opacity: [0.65, 1, 0.65],
                            scale: [0.95, 1.15, 0.95],
                          }
                        : {
                            opacity: 0,
                            scale: 0.6,
                          }
                    }
                    transition={
                      previewPowerOn
                        ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" }
                        : PLAYFUL_SPRING
                    }
                    style={{ transformOrigin: "216px 54px" }}
                  />
                  <circle
                    cx="216"
                    cy="54"
                    r="11"
                    fill={previewPowerOn ? activePreviewLed.hex : "#9AA0A6"}
                    fillOpacity={previewPowerOn ? 1 : 0.45}
                    stroke="#FFFFFF"
                    strokeOpacity="0.8"
                    strokeWidth="1.5"
                  />
                  <circle cx="212" cy="50" r="3" fill="#FFFFFF" fillOpacity="0.6" />
                  <text
                    x="216"
                    y="78"
                    textAnchor="middle"
                    className="fill-[#5F6368] dark:fill-[#9AA0A6]"
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    LED
                  </text>
                </g>

                {/* GND Terminal */}
                <rect x="239" y="47" width="23" height="22" rx="6" fill="#202124" />
                <text
                  x="250.5"
                  y="61.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  GND
                </text>
              </svg>

              {/* Bottom Mini Interactive Controls */}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <motion.button
                  type="button"
                  whileHover={TACTILE_HOVER}
                  whileTap={TACTILE_TAP}
                  transition={SNAPPY_SPRING}
                  onClick={() => setPreviewPowerOn((on) => !on)}
                  className={`g-btn inline-flex min-h-[30px] min-w-[106px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 font-mono text-[11px] font-bold uppercase ${
                    previewPowerOn
                      ? "border-[#1E8E3E] bg-[#1E8E3E] text-white dark:border-[#34A853] dark:bg-[#34A853] dark:text-[#131314]"
                      : "border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#9AA0A6]"
                  }`}
                >
                  <Power className="h-3 w-3" />
                  <span>Saklar {previewPowerOn ? "ON" : "OFF"}</span>
                </motion.button>

                <div className="flex items-center gap-1.5">
                  {HERO_LED_COLORS.map((c, idx) => {
                    const isPicked = previewLedIdx === idx;
                    return (
                      <motion.button
                        key={c.name}
                        type="button"
                        whileHover={{ scale: 1.15 }}
                        whileTap={{ scale: 0.9 }}
                        animate={{ scale: isPicked ? 1.1 : 1 }}
                        transition={SNAPPY_SPRING}
                        onClick={() => setPreviewLedIdx(idx)}
                        className={`g-btn h-5 w-5 rounded-full border-2 ${
                          isPicked
                            ? "border-[#202124] ring-2 ring-[#1A73E8]/40 dark:border-white"
                            : "border-white/90 opacity-75 hover:opacity-100 dark:border-[#3C4043]"
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={`LED ${c.name}`}
                        aria-label={`Pilih warna LED ${c.name}`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Slim inline progress strip */}
          <div className="mt-5 sm:mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#DADCE0] pt-3.5 sm:pt-4 dark:border-[#3C4043]">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="font-mono text-xs font-bold text-[#202124] dark:text-[#E8EAED]">
                {completedCount}/{totalQuests} SELESAI
              </span>
              <div className="h-2 max-w-xs flex-1 overflow-hidden rounded-full bg-[#E8EAED] dark:bg-[#3C4043]">
                <motion.div
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={GENTLE_SPRING}
                  className="h-full rounded-full bg-[#34A853]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                whileHover={TACTILE_HOVER}
                whileTap={TACTILE_TAP}
                transition={SNAPPY_SPRING}
                onClick={() => setProgressModalOpen(true)}
                className="g-btn inline-flex items-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-1 font-mono text-[11px] font-bold text-[#1A73E8] uppercase hover:border-[#AECBFA] hover:bg-[#F8FAFD] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#8AB4F8] dark:hover:bg-[#303236]"
              >
                <Download className="h-3 w-3" />
                <span>BACKUP / RESTORE</span>
              </motion.button>

              {completedCount > 0 &&
                (confirmReset ? (
                  <div className="flex items-center gap-2">
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      onClick={() => void handleResetProgress()}
                      className="g-btn rounded-full bg-[#D93025] px-3 py-1 font-mono text-[11px] font-bold text-white uppercase hover:bg-[#B31412]"
                    >
                      YA, RESET
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      onClick={() => setConfirmReset(false)}
                      className="g-btn rounded-full border border-[#DADCE0] bg-white px-3 py-1 font-mono text-[11px] font-bold text-[#202124] uppercase dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED]"
                    >
                      BATAL
                    </motion.button>
                  </div>
                ) : (
                  <motion.button
                    type="button"
                    whileHover={TACTILE_HOVER}
                    whileTap={TACTILE_TAP}
                    onClick={() => setConfirmReset(true)}
                    className="g-btn inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-[11px] font-bold text-[#5F6368] uppercase hover:text-[#D93025] dark:text-[#9AA0A6] dark:hover:text-[#F28B82]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    RESET PROGRES
                  </motion.button>
                ))}
            </div>
          </div>
        </motion.section>

        {/* Tabbed Chapter Bar + Status Filter + Clean Google Quest Cards */}
        <section className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="grid w-full grid-cols-3 gap-1 rounded-2xl border border-white/75 bg-white/55 p-1.5 shadow-sm backdrop-blur-md sm:inline-flex sm:w-auto sm:flex-wrap sm:items-center sm:rounded-full sm:p-1 dark:border-white/15 dark:bg-[#202124]/55"
              role="tablist"
              aria-label="Filter Bab Misi"
            >
              {CHAPTER_TAB_META.map((tab) => {
                const isSelected = activeTab === tab.id;
                const tabQuests = getQuestsByChapter(tab.id);
                const tabDone = tabQuests.filter((q) =>
                  completedSet.has(q.id)
                ).length;
                const allTabDone =
                  tabQuests.length > 0 && tabDone === tabQuests.length;

                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`${tab.label}, ${tabDone} dari ${tabQuests.length} selesai`}
                    whileTap={TACTILE_TAP}
                    onClick={() => setSelectedTab(tab.id)}
                    className={`g-btn relative inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wider uppercase sm:rounded-full sm:px-3.5 sm:text-xs ${
                      isSelected
                        ? "text-[#1A73E8] dark:text-[#8AB4F8]"
                        : "text-[#5F6368] hover:bg-white/65 hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:bg-white/10 dark:hover:text-[#E8EAED]"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="campaign-chapter-pill"
                        transition={SNAPPY_SPRING}
                        className="absolute inset-0 rounded-xl bg-[#E8F0FE]/90 shadow-2xs sm:rounded-full dark:bg-[#1F334D]/90"
                      />
                    )}
                    <span className="relative z-10 flex items-center justify-center gap-1.5">
                      <span className="truncate">{tab.label}</span>{" "}
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                          allTabDone
                            ? "bg-[#E6F4EA] text-[#137333] dark:bg-[#133622] dark:text-[#81C995]"
                            : isSelected
                              ? "bg-white/95 text-[#1A73E8] dark:bg-[#131314]/90 dark:text-[#8AB4F8]"
                              : "bg-white/65 text-[#5F6368] dark:bg-white/10 dark:text-[#9AA0A6]"
                        }`}
                      >
                        {tabDone}/{tabQuests.length}
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Quick Status Filter Chips (Translucent glassmorphic bar matched to Chapter Bar) */}
            <div
              className="grid w-full grid-cols-3 gap-1 rounded-2xl border border-white/75 bg-white/55 p-1.5 shadow-sm backdrop-blur-md sm:inline-flex sm:w-auto sm:flex-wrap sm:items-center sm:rounded-full sm:p-1 dark:border-white/15 dark:bg-[#202124]/55"
              role="group"
              aria-label="Filter Status Misi"
            >
              {(
                [
                  { id: "all", label: "Semua", mobileLabel: "Semua" },
                  { id: "todo", label: "Belum Selesai", mobileLabel: "Belum" },
                  { id: "done", label: "Selesai", mobileLabel: "Selesai" },
                ] as const
              ).map((chip) => {
                const isChipActive = statusFilter === chip.id;
                return (
                  <motion.button
                    key={chip.id}
                    type="button"
                    whileTap={TACTILE_TAP}
                    onClick={() => setStatusFilter(chip.id)}
                    className={`g-btn relative inline-flex items-center justify-center whitespace-nowrap rounded-xl px-1.5 py-1.5 font-mono text-[10px] font-bold tracking-wider uppercase sm:rounded-full sm:px-3.5 sm:text-xs ${
                      isChipActive
                        ? "text-white dark:text-[#131314]"
                        : "text-[#5F6368] hover:bg-white/65 hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:bg-white/10 dark:hover:text-[#E8EAED]"
                    }`}
                  >
                    {isChipActive && (
                      <motion.span
                        layoutId="campaign-status-pill"
                        transition={SNAPPY_SPRING}
                        className="absolute inset-0 rounded-xl bg-[#202124]/92 shadow-2xs sm:rounded-full dark:bg-[#E8EAED]/92"
                      />
                    )}
                    <span className="relative z-10">
                      {isNarrowViewport ? chip.mobileLabel : chip.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {(() => {
            const chaptersWithItems = visibleChapters
              .map((chapter) => {
                const quests = getQuestsByChapter(chapter.id).filter((q) => {
                  const done = completedSet.has(q.id);
                  if (statusFilter === "done") return done;
                  if (statusFilter === "todo") return !done;
                  return true;
                });
                return { chapter, quests };
              })
              .filter((entry) => entry.quests.length > 0);

            if (chaptersWithItems.length === 0) {
              return (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activeTab}-${statusFilter}-empty`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={FAST_FADE}
                    className="flex flex-col items-center justify-center rounded-3xl border border-[#DADCE0] bg-white p-8 text-center shadow-xs dark:border-[#3C4043] dark:bg-[#242629]"
                  >
                    <p className="font-display text-base text-[#202124] dark:text-[#E8EAED]">
                      Belum ada misi yang cocok dengan filter ini.
                    </p>
                    <motion.button
                      type="button"
                      whileHover={TACTILE_HOVER}
                      whileTap={TACTILE_TAP}
                      onClick={() => setStatusFilter("all")}
                      className="g-btn mt-4 rounded-full bg-[#1A73E8] px-5 py-2 font-mono text-xs font-bold text-white uppercase hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314]"
                    >
                      Tampilkan Semua
                    </motion.button>
                  </motion.div>
                </AnimatePresence>
              );
            }

            return (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activeTab}-${statusFilter}`}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={FAST_FADE}
                    className="space-y-6 sm:space-y-8"
                  >
                    {chaptersWithItems.map(({ chapter, quests: chapterQuests }) => (
                      <div key={chapter.id} className="space-y-4 sm:space-y-6 pt-1 sm:pt-2">
                        <div>
                          <h2 className="font-display text-lg sm:text-xl tracking-tight text-[#202124] uppercase dark:text-[#E8EAED]">
                            {chapter.title}
                          </h2>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
                          {chapterQuests.map((quest, qIdx) => (
                            <QuestPosterCard
                              key={quest.id}
                              quest={quest}
                              chapterNumber={chapter.number}
                              indexInChapter={qIdx}
                              isCompleted={completedSet.has(quest.id)}
                              onPreview={(q) => setPreviewQuest(q)}
                              onStart={(id) => void startQuest(id)}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>
            );
          })()}
        </section>
      </div>

      <ProjectManagerModal
        open={progressModalOpen}
        initialTab="progress"
        onClose={() => setProgressModalOpen(false)}
      />
      </div>

      {/* Expanded Module Detail Modal: Mounted outside z-10 scroll container so TopHeader & FloatingActionRail never clip or overlap */}
      <AnimatePresence>
        {previewQuest && (() => {
          const pChapter = CHAPTERS.find((c) => c.id === previewQuest.chapterId);
          const pList = getQuestsByChapter(previewQuest.chapterId);
          const pIdx = Math.max(
            0,
            pList.findIndex((q) => q.id === previewQuest.id)
          );
          const pTheme = getQuestPosterTheme(previewQuest.id, pIdx);
          const pCompleted = completedSet.has(previewQuest.id);
          const pNumLabel = `${pChapter?.number ?? 1}.${String(pIdx + 1).padStart(2, "0")}`;

          return (
            <motion.div
              key={`preview-${previewQuest.id}`}
              variants={MODAL_BACKDROP}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={POPOVER_SPRING}
              onClick={() => setPreviewQuest(null)}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/60 p-3 sm:p-5 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-label={`Detail Modul ${previewQuest.title}`}
            >
              <motion.div
                layoutId={`quest-card-${previewQuest.id}`}
                data-poster-card=""
                transition={GENTLE_SPRING}
                onClick={(e) => e.stopPropagation()}
                style={pTheme.surfaceStyle}
                className={`relative flex max-h-[calc(100dvh-24px)] sm:max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border shadow-2xl ${pTheme.borderClass} ${pTheme.bottomLipClass} ${
                  pTheme.isLightSurface ? "text-[#202124]" : "text-white"
                }`}
              >
                {/* Raised LEGO Stud Strip at Top of Expanded Poster */}
                <TopLegoStuds
                  isLightSurface={pTheme.isLightSurface}
                  isHovered={true}
                />

                {/* Decorative LEGO Artwork Layer peeking softly behind details */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-30">
                  <PosterArtwork
                    kind={pTheme.artwork}
                    studPlateTone={pTheme.studPlateTone}
                    isHovered={false}
                  />
                </div>

                {/* Subtle legibility scrim on colored posters */}
                {!pTheme.isLightSurface && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(160deg, rgba(10,12,18,0.28) 0%, rgba(10,12,18,0.14) 55%, rgba(10,12,18,0.34) 100%)",
                    }}
                  />
                )}

                {/* Poster Header */}
                <div className="relative z-10 shrink-0 px-4 pt-6 pb-2.5 sm:px-6 sm:pt-8 sm:pb-4">
                  <button
                    type="button"
                    onClick={() => setPreviewQuest(null)}
                    className={`g-btn absolute top-4 sm:top-6 right-3.5 sm:right-5 inline-flex h-8 w-8 items-center justify-center rounded-full ${
                      pTheme.isLightSurface
                        ? "bg-[#F1F3F4] text-[#202124] hover:bg-[#E8EAED]"
                        : "bg-white/20 text-white backdrop-blur-xs hover:bg-white/30"
                    }`}
                    aria-label="Tutup detail modul"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <div className="flex flex-wrap items-center gap-2 pr-10">
                    <span
                      className={`inline-flex items-center rounded-lg border-b-2 px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        pTheme.isLightSurface
                          ? "border-b-[#CBD5E1] bg-[#F1F3F4] text-[#202124]"
                          : "border-b-black/25 bg-white/20 text-white backdrop-blur-xs"
                      }`}
                    >
                      {pNumLabel}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold tracking-[0.14em] uppercase ${
                        pTheme.isLightSurface ? "text-[#5F6368]" : "text-white/85"
                      }`}
                    >
                      {previewQuest.difficulty}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold ${
                        pTheme.isLightSurface ? "text-[#5F6368]" : "text-white/85"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      ~{previewQuest.estimatedMinutes} mnt
                    </span>
                    {pCompleted && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          pTheme.isLightSurface
                            ? "bg-[#E6F4EA] text-[#137333]"
                            : "bg-white/22 text-white backdrop-blur-xs"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        SELESAI
                      </span>
                    )}
                  </div>

                  <motion.h3
                    layout="position"
                    className={`mt-2 font-display text-xl sm:text-2xl leading-tight tracking-tight ${
                      pTheme.isLightSurface
                        ? "text-[#202124]"
                        : "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]"
                    }`}
                  >
                    {previewQuest.title}
                  </motion.h3>
                  <p
                    className={`mt-1.5 text-xs sm:text-sm leading-relaxed ${
                      pTheme.isLightSurface ? "text-[#5F6368]" : "text-white/92"
                    }`}
                  >
                    {previewQuest.story}
                  </p>
                </div>

                {/* Detailed Learning Objectives & Components inside scrollable flex-1 min-h-0 container */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.18, delay: 0.05 }}
                  className="rakit-scroll relative z-10 min-h-0 flex-1 space-y-3 sm:space-y-4 overflow-y-auto px-4 py-2 pb-3 sm:px-6"
                >
                  <div>
                    <p
                      className={`font-mono text-[10px] font-bold tracking-widest uppercase ${
                        pTheme.isLightSurface ? "text-[#5F6368]" : "text-white/80"
                      }`}
                    >
                      TARGET &amp; KRITERIA LOLOS
                    </p>
                    <ul className="mt-1.5 sm:mt-2 space-y-1.5">
                      {previewQuest.objectives.map((obj, idx) => (
                        <li
                          key={idx}
                          className={`flex items-start gap-2.5 rounded-2xl border px-3 py-2 text-xs ${
                            pTheme.isLightSurface
                              ? "border-[#DADCE0] bg-[#F8F9FA] text-[#202124]"
                              : "border-white/20 bg-black/22 text-white backdrop-blur-md"
                          }`}
                        >
                          <span
                            style={
                              pTheme.isLightSurface
                                ? {
                                    backgroundColor: pTheme.accentBg,
                                    color: pTheme.accentText,
                                  }
                                : { color: pTheme.accentBg }
                            }
                            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-extrabold ${
                              pTheme.isLightSurface ? "" : "bg-white shadow-2xs"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p
                      className={`font-mono text-[10px] font-bold tracking-widest uppercase ${
                        pTheme.isLightSurface ? "text-[#5F6368]" : "text-white/80"
                      }`}
                    >
                      ALUR RANGKAIAN
                    </p>
                    <div
                      className={`mt-1.5 flex flex-wrap items-center gap-1.5 rounded-2xl border px-3 py-2 ${
                        pTheme.isLightSurface
                          ? "border-[#DADCE0] bg-[#F8F9FA] text-[#202124]"
                          : "border-white/20 bg-black/22 text-white backdrop-blur-md"
                      }`}
                    >
                      {previewQuest.flowDiagram.map((node, idx) => (
                        <React.Fragment key={node}>
                          <span className="font-mono text-[11px] font-bold">
                            {node}
                          </span>
                          {idx < previewQuest.flowDiagram.length - 1 && (
                            <ArrowRight
                              style={
                                pTheme.isLightSurface
                                  ? { color: pTheme.accentBg }
                                  : undefined
                              }
                              className={`h-3 w-3 shrink-0 ${
                                pTheme.isLightSurface ? "" : "text-white/85"
                              }`}
                            />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p
                      className={`font-mono text-[10px] font-bold tracking-widest uppercase ${
                        pTheme.isLightSurface ? "text-[#5F6368]" : "text-white/80"
                      }`}
                    >
                      KOMPONEN UTAMA
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {previewQuest.recommendedComponents.map((cType) => (
                        <span
                          key={cType}
                          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                            pTheme.isLightSurface
                              ? "border-[#DADCE0] bg-[#F1F3F4] text-[#202124]"
                              : "border-white/25 bg-white/16 text-white backdrop-blur-xs"
                          }`}
                        >
                          {COMPONENT_CATALOG[cType]?.name ?? cType}
                        </span>
                      ))}
                    </div>
                  </div>
                </motion.div>

                {/* Footer mirrors the unclicked poster card CTA */}
                <div
                  className={`relative z-10 shrink-0 flex items-center justify-between gap-2.5 border-t px-4 py-2.5 sm:px-6 sm:py-4 ${
                    pTheme.isLightSurface
                      ? "border-[#DADCE0] bg-[#F8F9FA]/85"
                      : "border-white/18 bg-black/20 backdrop-blur-xs"
                  }`}
                >
                  <motion.button
                    type="button"
                    whileTap={TACTILE_TAP}
                    onClick={() => setPreviewQuest(null)}
                    className={`g-btn rounded-xl border px-4 py-2 font-mono text-xs font-bold uppercase ${
                      pTheme.isLightSurface
                        ? "border-[#DADCE0] bg-white text-[#5F6368] hover:bg-[#F1F3F4]"
                        : "border-white/25 bg-white/14 text-white hover:bg-white/24"
                    }`}
                  >
                    Tutup
                  </motion.button>
                  <motion.button
                    type="button"
                    whileHover={TACTILE_HOVER}
                    whileTap={TACTILE_TAP}
                    transition={SNAPPY_SPRING}
                    onClick={() => {
                      const targetId = previewQuest.id;
                      setPreviewQuest(null);
                      void startQuest(targetId);
                    }}
                    className={`g-btn inline-flex items-center gap-2 rounded-xl px-5 py-2 font-mono text-xs font-bold tracking-wider uppercase ${
                      pTheme.isLightSurface
                        ? "bg-[#202124] text-white shadow-[0_3px_0_#000000] hover:bg-[#3C4043]"
                        : "bg-white text-[#202124] shadow-[0_3px_0_rgba(0,0,0,0.25)] hover:bg-white/95"
                    }`}
                  >
                    <span>{pCompleted ? "Ulangi Misi" : "Mulai Misi"}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </LayoutGroup>
  );
}
