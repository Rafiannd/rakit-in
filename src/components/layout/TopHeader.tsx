"use client";

import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft } from "lucide-react";
import { RakitLogo } from "@/components/RakitLogo";
import {
  ICON_TAP,
  PLAYFUL_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
} from "@/lib/motion";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";

export function TopHeader() {
  const leftSidebarOpen = useCircuitStore((s) => s.leftSidebarOpen);
  const toggleLeftSidebar = useCircuitStore((s) => s.toggleLeftSidebar);

  const appMode = useQuestStore((s) => s.appMode);
  const openCampaignHub = useQuestStore((s) => s.openCampaignHub);
  const enterFreeLab = useQuestStore((s) => s.enterFreeLab);

  const isWorkbench = appMode === "quest" || appMode === "free-lab";

  return (
    <header className="relative z-30 flex h-12 sm:h-13 shrink-0 items-center justify-between gap-1.5 sm:gap-2.5 border-b border-[#DADCE0] bg-white/95 px-3 sm:px-6 shadow-[0_4px_14px_rgba(32,33,36,0.09)] backdrop-blur-md dark:border-[#3C4043] dark:bg-[#181A1D]/95 dark:shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
      {/* Left: Stationary RAKIT.IN Logo + Compact Animated Sidebar Arrow beside it in Workspace */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <motion.button
          type="button"
          whileHover={TACTILE_HOVER}
          whileTap={TACTILE_TAP}
          transition={SNAPPY_SPRING}
          onClick={openCampaignHub}
          className="g-btn flex min-w-0 items-center gap-2 rounded-full px-1 py-0.5 text-left"
          title="Kembali ke Menu Utama"
        >
          <RakitLogo size={28} className="h-7 w-7 shrink-0 rounded-lg" />
          <span className="font-display text-sm tracking-tight text-[#202124] uppercase sm:text-base dark:text-[#E8EAED]">
            RAKIT.IN
          </span>
        </motion.button>

        <div className="flex h-6 w-6 shrink-0 items-center justify-center">
          <AnimatePresence initial={false}>
            {isWorkbench && (
              <motion.button
                key="sidebar-arrow-toggle"
                type="button"
                initial={{ opacity: 0, x: -10, scale: 0.55 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -8, scale: 0.55 }}
                whileHover={{
                  x: leftSidebarOpen ? -2.5 : 2.5,
                  scale: 1.12,
                }}
                whileTap={ICON_TAP}
                transition={PLAYFUL_SPRING}
                onClick={toggleLeftSidebar}
                className={`g-btn inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  leftSidebarOpen
                    ? "bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#D2E3FC] dark:bg-[#1F334D] dark:text-[#8AB4F8] dark:hover:bg-[#294466]"
                    : "bg-[#F1F3F4] text-[#5F6368] hover:bg-[#E8F0FE] hover:text-[#1A73E8] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:bg-[#1F334D] dark:hover:text-[#8AB4F8]"
                }`}
                title={
                  leftSidebarOpen
                    ? "Tutup Panel Komponen & Avometer"
                    : "Buka Panel Komponen & Avometer"
                }
                aria-label="Toggle Panel Komponen"
                aria-expanded={leftSidebarOpen}
              >
                <motion.span
                  initial={{ x: -3 }}
                  animate={{ x: 0, rotate: leftSidebarOpen ? 0 : 180 }}
                  transition={SNAPPY_SPRING}
                  className="inline-flex items-center justify-center"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </motion.span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Center: Locked 2-Item Navigation */}
      <nav
        className="flex shrink-0 items-center gap-0.5 sm:gap-1 rounded-full border border-[#C5D9F8] bg-[#DCE8F8] p-0.5 sm:p-1 sm:absolute sm:left-1/2 sm:-translate-x-1/2 dark:border-[#2E3A4E] dark:bg-[#242E3F]"
        role="tablist"
        aria-label="Pilih Mode Rakit.in"
      >
        <button
          type="button"
          role="tab"
          aria-selected={appMode !== "free-lab"}
          onClick={openCampaignHub}
          className={`g-btn relative inline-flex min-h-[26px] sm:min-h-[28px] items-center whitespace-nowrap rounded-full px-2.5 sm:px-3.5 font-mono text-[10px] sm:text-xs font-bold tracking-wider uppercase ${
            appMode !== "free-lab"
              ? "text-[#1A73E8] dark:text-[#8AB4F8]"
              : "text-[#5F6368] hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED]"
          }`}
        >
          {appMode !== "free-lab" && (
            <motion.span
              layoutId="top-mode-pill"
              transition={SNAPPY_SPRING}
              className="absolute inset-0 rounded-full bg-white shadow-xs dark:bg-[#131314]"
            />
          )}
          <span className="relative z-10">MISI</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={appMode === "free-lab"}
          onClick={() => void enterFreeLab()}
          className={`g-btn relative inline-flex min-h-[26px] sm:min-h-[28px] items-center whitespace-nowrap rounded-full px-2.5 sm:px-3.5 font-mono text-[10px] sm:text-xs font-bold tracking-wider uppercase ${
            appMode === "free-lab"
              ? "text-[#1E8E3E] dark:text-[#81C995]"
              : "text-[#5F6368] hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED]"
          }`}
        >
          {appMode === "free-lab" && (
            <motion.span
              layoutId="top-mode-pill"
              transition={SNAPPY_SPRING}
              className="absolute inset-0 rounded-full bg-white shadow-xs dark:bg-[#131314]"
            />
          )}
          <span className="relative z-10">LAB BEBAS</span>
        </button>
      </nav>

      {/* Clean Right Spacer (hidden on mobile so nav aligns cleanly without gaps) */}
      <div className="hidden w-8 shrink-0 sm:block" aria-hidden="true" />
    </header>
  );
}
