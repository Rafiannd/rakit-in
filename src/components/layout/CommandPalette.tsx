"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Search, X } from "lucide-react";
import { useCommandPaletteItems } from "@/hooks/useCommandPaletteItems";
import {
  MODAL_BACKDROP,
  MODAL_CARD,
  POPOVER_SPRING,
  SNAPPY_SPRING,
} from "@/lib/motion";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenShortcuts: () => void;
  onShareLink: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onOpenShortcuts,
  onShareLink,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const allItems = useCommandPaletteItems({ onOpenShortcuts, onShareLink });

  const closeAndReset = () => {
    setQuery("");
    setActiveIdx(0);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => clearTimeout(t);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    const terms = q.split(/\s+/).filter(Boolean);
    return allItems.filter((item) => {
      const hay =
        `${item.title} ${item.subtitle} ${item.keywords} ${item.group}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [allItems, query]);

  const safeIdx =
    filtered.length > 0 ? Math.min(activeIdx, filtered.length - 1) : 0;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeAndReset();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIdx((i) => (i + 1) % filtered.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
      }
      return;
    }
    if (e.key === "Enter" && filtered[safeIdx]) {
      e.preventDefault();
      const target = filtered[safeIdx];
      closeAndReset();
      target.run();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="command-palette-backdrop"
          variants={MODAL_BACKDROP}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={POPOVER_SPRING}
          onClick={closeAndReset}
          className="fixed inset-0 z-[60] flex items-start justify-center bg-[#202124]/45 px-3 sm:px-4 pt-[6vh] sm:pt-[10vh] backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Command Palette"
        >
          <motion.div
            variants={MODAL_CARD}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SNAPPY_SPRING}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="flex max-h-[76dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#DADCE0] bg-white shadow-2xl dark:border-[#3C4043] dark:bg-[#242629]"
          >
            {/* Search Input Bar */}
            <div className="flex items-center gap-2.5 border-b border-[#DADCE0] px-4 py-3 dark:border-[#3C4043]">
              <Search className="h-4 w-4 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                placeholder="Cari komponen, misi Bab 1–3, X-Ray, tema, atau aksi..."
                className="w-full bg-transparent text-sm text-[#202124] placeholder-[#5F6368] focus:outline-none dark:text-[#E8EAED] dark:placeholder-[#9AA0A6]"
              />
              <button
                type="button"
                onClick={closeAndReset}
                className="g-btn inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
                aria-label="Tutup Command Palette"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filtered Results */}
            <div className="rakit-scroll flex-1 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                  Tidak ada hasil untuk &ldquo;{query}&rdquo;. Coba kata kunci
                  seperti Resistor, LED, X-Ray, atau Bab 2.
                </div>
              ) : (
                <div className="space-y-1">
                  {filtered.map((item, idx) => {
                    const isActive = idx === safeIdx;
                    const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
                    const showGroupHeader = item.group !== prevGroup;
                    return (
                      <React.Fragment key={item.id}>
                        {showGroupHeader && (
                          <p className="px-3 pt-2 pb-0.5 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                            {item.group}
                          </p>
                        )}
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => {
                            closeAndReset();
                            item.run();
                          }}
                          className={`g-btn flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${
                            isActive
                              ? "bg-[#E8F0FE] text-[#174EA6] dark:bg-[#1F334D] dark:text-[#D3E3FD]"
                              : "text-[#202124] hover:bg-[#F8F9FA] dark:text-[#E8EAED] dark:hover:bg-[#2E3033]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#DADCE0] bg-white dark:border-[#3C4043] dark:bg-[#1E1F20]">
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold">
                                {item.title}
                              </div>
                              <div className="truncate text-[11px] opacity-75">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          {item.badge && (
                            <span className="shrink-0 rounded-full border border-[#DADCE0] bg-white px-2 py-0.5 font-mono text-[10px] font-bold dark:border-[#3C4043] dark:bg-[#1E1F20]">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Hints */}
            <div className="flex items-center justify-between border-t border-[#DADCE0] bg-[#F8F9FA] px-4 py-2 font-mono text-[10px] text-[#5F6368] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#9AA0A6]">
              <span>↑↓ Navigasi · Enter Jalankan · Esc Tutup</span>
              <span>Ctrl+K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
