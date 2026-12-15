"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Compass, Keyboard, Sparkles, X } from "lucide-react";
import {
  GENTLE_SPRING,
  ICON_TAP,
  MODAL_BACKDROP,
  MODAL_CARD,
  POPOVER_SPRING,
} from "@/lib/motion";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_ITEMS: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Buka Command Palette (cari misi, komponen, aksi)" },
  { keys: ["/"], label: "Cari komponen di panel kiri" },
  { keys: ["?"], label: "Tampilkan / tutup ringkasan pintasan" },
  { keys: ["R"], label: "Putar komponen terpilih +90° (Shift+R = −90°)" },
  { keys: ["Ctrl", "D"], label: "Duplikat komponen terpilih" },
  { keys: ["Del"], label: "Hapus komponen atau kabel terpilih" },
  { keys: ["Ctrl", "Z"], label: "Undo (Ctrl+Shift+Z / Ctrl+Y = Redo)" },
  { keys: ["Shift", "Tarik"], label: "Kotak seleksi banyak komponen sekaligus" },
  { keys: ["Shift", "Klik"], label: "Tambah / lepas komponen dari multi-seleksi" },
  { keys: ["Alt", "Hover"], label: "Mode Live Probe tegangan & logika (HIGH/LOW)" },
  { keys: ["Space", "Tarik"], label: "Geser kanvas (atau drag area kosong)" },
  { keys: ["Esc"], label: "Batalkan kabel / hapus pilihan / tutup modal" },
];

const QUICK_STEPS = [
  {
    step: "1",
    color: "#4285F4",
    title: "Tambahkan & Tancapkan",
    desc: "Klik komponen di panel KOMPONEN (atau tekan Ctrl+K), lalu seret hingga lubang breadboard menyala hijau.",
  },
  {
    step: "2",
    color: "#FBBC04",
    title: "Hubungkan & Ukur Cepat",
    desc: "Tarik dari pin atau lubang ke tujuan untuk memasang kabel. Arahkan kursor (tahan Alt) untuk cek V & HIGH/LOW instan.",
  },
  {
    step: "3",
    color: "#34A853",
    title: "Nyalakan Daya & Uji Misi",
    desc: "Tekan ikon Daya (kanan atas) dan klik tombol Play hijau untuk menguji apakah rangkaianmu lolos target misi.",
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="shortcuts-modal-backdrop"
          variants={MODAL_BACKDROP}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={POPOVER_SPRING}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/50 p-3 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Pintasan Keyboard dan Panduan Cepat"
        >
          <motion.div
            variants={MODAL_CARD}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={GENTLE_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[calc(100dvh-24px)] sm:max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#DADCE0] bg-white shadow-2xl dark:border-[#3C4043] dark:bg-[#242629]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#DADCE0] px-5 py-4 dark:border-[#3C4043]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1F334D] dark:text-[#8AB4F8]">
                  <Keyboard className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-base tracking-tight text-[#202124] dark:text-[#E8EAED]">
                    Pintasan Keyboard &amp; Panduan Cepat
                  </h2>
                  <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                    Tekan <kbd className="rounded border border-[#DADCE0] bg-[#F8F9FA] px-1 font-mono text-[10px] dark:border-[#3C4043] dark:bg-[#1E1F20]">?</kbd> kapan saja untuk membuka ringkasan ini
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileTap={ICON_TAP}
                onClick={onClose}
                className="g-btn inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
                aria-label="Tutup pintasan"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>

            <div className="rakit-scroll flex-1 space-y-5 overflow-y-auto p-5">
              {/* 3-Step Walkthrough */}
              <div>
                <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  <Compass className="h-3.5 w-3.5 text-[#1A73E8] dark:text-[#8AB4F8]" />
                  <span>ALUR MERANGKAI CEPAT (3 LANGKAH)</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {QUICK_STEPS.map((item) => (
                    <div
                      key={item.step}
                      className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-3 dark:border-[#3C4043] dark:bg-[#1E1F20]"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          style={{ backgroundColor: item.color }}
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-extrabold text-white"
                        >
                          {item.step}
                        </span>
                        <h3 className="text-xs font-bold text-[#202124] dark:text-[#E8EAED]">
                          {item.title}
                        </h3>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shortcuts Grid */}
              <div>
                <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  <Sparkles className="h-3.5 w-3.5 text-[#34A853] dark:text-[#81C995]" />
                  <span>DAFTAR PINTASAN KEYBOARD &amp; MOUSE</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SHORTCUT_ITEMS.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#DADCE0] bg-white px-3 py-2 text-xs dark:border-[#3C4043] dark:bg-[#282A2C]"
                    >
                      <span className="min-w-0 leading-snug text-[#202124] dark:text-[#E8EAED]">
                        {item.label}
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {item.keys.map((k, idx) => (
                          <React.Fragment key={`${item.label}-${k}`}>
                            {idx > 0 && (
                              <span className="text-[10px] text-[#5F6368] dark:text-[#9AA0A6]">
                                +
                              </span>
                            )}
                            <kbd className="rounded-lg border border-b-2 border-[#DADCE0] bg-[#F8F9FA] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#202124] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E8EAED]">
                              {k}
                            </kbd>
                          </React.Fragment>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
