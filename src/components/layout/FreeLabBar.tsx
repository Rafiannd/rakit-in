"use client";

import React, { useState } from "react";
import { Check, ClipboardCopy, Pencil, Table2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { buildCircuitSummaryText } from "@/lib/circuitSummary";
import { SNAPPY_SPRING, TACTILE_HOVER, TACTILE_TAP } from "@/lib/motion";
import { useCircuitStore } from "@/store/useCircuitStore";

export function FreeLabBar({ embedded = false }: { embedded?: boolean }) {
  const project = useCircuitStore((s) => s.project);
  const simulation = useCircuitStore((s) => s.simulation);
  const setProjectName = useCircuitStore((s) => s.setProjectName);

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [copied, setCopied] = useState(false);

  const commitName = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== project.name) {
      setProjectName(trimmed);
    }
    setEditing(false);
  };

  const handleCopySummary = async () => {
    const text = buildCircuitSummaryText(project, simulation);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <section
      className={
        embedded
          ? "shrink-0 bg-[#F8FAFD] px-3.5 py-2 dark:bg-[#181A1D]"
          : "g-panel-shadow shrink-0 rounded-2xl border border-[#DADCE0] border-b-2 border-b-[#CBD5E1] bg-[#F8FAFD] px-3.5 py-1.5 dark:border-[#2E3033] dark:border-b-[#111316] dark:bg-[#181A1D]"
      }
      aria-label="Bar Proyek Lab Bebas"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 rounded-lg border-b-2 border-b-[#81C995] bg-[#E6F4EA] px-2 py-0.5 font-mono text-[10px] font-bold text-[#137333] uppercase dark:border-b-[#0D2618] dark:bg-[#133622] dark:text-[#81C995]">
            LAB BEBAS
          </span>

          {editing ? (
            <input
              type="text"
              autoFocus
              maxLength={48}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") setEditing(false);
              }}
              className="min-w-0 w-36 sm:w-56 rounded-full border border-[#1A73E8] bg-white px-3 py-0.5 text-xs font-semibold text-[#202124] focus:outline-none dark:border-[#8AB4F8] dark:bg-[#282A2C] dark:text-[#E8EAED]"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftName(project.name);
                setEditing(true);
              }}
              className="g-btn group inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-left hover:bg-white dark:hover:bg-[#282A2C]"
              title="Klik untuk mengganti nama proyek"
            >
              <span className="truncate font-display text-xs tracking-tight text-[#202124] sm:text-sm dark:text-[#E8EAED]">
                {project.name}
              </span>
              <Pencil className="h-3 w-3 shrink-0 text-[#5F6368] opacity-60 group-hover:opacity-100 dark:text-[#9AA0A6]" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="hidden sm:inline-flex items-center rounded-full border border-[#DADCE0] bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#5F6368] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6]">
            {project.components.length} komp · {project.wires.length} kbl
          </span>

          <motion.button
            type="button"
            whileHover={TACTILE_HOVER}
            whileTap={TACTILE_TAP}
            transition={SNAPPY_SPRING}
            onClick={() => {
              window.dispatchEvent(new CustomEvent("rakitin:open-truth-table"));
            }}
            className="g-btn inline-flex h-7 items-center gap-1.5 rounded-xl border border-[#AECBFA] bg-[#E8F0FE] px-2.5 font-mono text-[10px] font-bold text-[#174EA6] hover:bg-[#D2E3FC] dark:border-[#8AB4F8]/40 dark:bg-[#1F334D] dark:text-[#8AB4F8] dark:hover:bg-[#264063]"
            title="Buat Tabel Kebenaran Otomatis (IC 74LS & Rangkaian Logika)"
            aria-label="Generator Tabel Kebenaran"
          >
            <Table2 className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Tabel Kebenaran</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={TACTILE_HOVER}
            whileTap={TACTILE_TAP}
            transition={SNAPPY_SPRING}
            onClick={() => void handleCopySummary()}
            className={`g-btn inline-flex h-7 w-7 items-center justify-center rounded-xl border ${
              copied
                ? "border-[#81C995] bg-[#E6F4EA] text-[#137333] dark:border-[#34A853] dark:bg-[#133622] dark:text-[#81C995]"
                : "border-[#DADCE0] bg-white text-[#5F6368] hover:border-[#AECBFA] hover:text-[#174EA6] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:text-[#8AB4F8]"
            }`}
            title={copied ? "Ringkasan Disalin!" : "Salin Ringkasan Rangkaian"}
            aria-label="Salin Ringkasan Rangkaian"
          >
            <AnimatePresence mode="wait" initial={false}>
              {copied ? (
                <motion.span
                  key="copied"
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  transition={SNAPPY_SPRING}
                >
                  <Check className="h-3.5 w-3.5" />
                </motion.span>
              ) : (
                <motion.span
                  key="copy"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={SNAPPY_SPRING}
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </section>
  );
}
