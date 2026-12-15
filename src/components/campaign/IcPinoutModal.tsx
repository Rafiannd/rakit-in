"use client";

import React, { useState } from "react";
import { Cpu, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  FAST_FADE,
  GENTLE_SPRING,
  ICON_TAP,
  MODAL_BACKDROP,
  MODAL_CARD,
  POPOVER_SPRING,
  SNAPPY_SPRING,
  TACTILE_TAP,
} from "@/lib/motion";

type IcKey = "74LS04" | "74LS08" | "74LS32" | "74LS86";

interface PinMeta {
  num: number;
  label: string;
  role: "power" | "ground" | "input" | "output";
}

interface IcSpec {
  key: IcKey;
  title: string;
  rule: string;
  topPins: PinMeta[]; // Left -> Right (Pin 14 down to Pin 8)
  bottomPins: PinMeta[]; // Left -> Right (Pin 1 up to Pin 7)
}

const IC_SPECS: Record<IcKey, IcSpec> = {
  "74LS04": {
    key: "74LS04",
    title: "74LS04 — Hex Inverter (NOT)",
    rule: "Output = kebalikan Input (0 → 1, 1 → 0)",
    topPins: [
      { num: 14, label: "VCC +5V", role: "power" },
      { num: 13, label: "6A", role: "input" },
      { num: 12, label: "6Y", role: "output" },
      { num: 11, label: "5A", role: "input" },
      { num: 10, label: "5Y", role: "output" },
      { num: 9, label: "4A", role: "input" },
      { num: 8, label: "4Y", role: "output" },
    ],
    bottomPins: [
      { num: 1, label: "1A", role: "input" },
      { num: 2, label: "1Y", role: "output" },
      { num: 3, label: "2A", role: "input" },
      { num: 4, label: "2Y", role: "output" },
      { num: 5, label: "3A", role: "input" },
      { num: 6, label: "3Y", role: "output" },
      { num: 7, label: "GND 0V", role: "ground" },
    ],
  },
  "74LS08": {
    key: "74LS08",
    title: "74LS08 — Quad 2-Input AND",
    rule: "Output = 1 HANYA jika A = 1 dan B = 1",
    topPins: [
      { num: 14, label: "VCC +5V", role: "power" },
      { num: 13, label: "4B", role: "input" },
      { num: 12, label: "4A", role: "input" },
      { num: 11, label: "4Y", role: "output" },
      { num: 10, label: "3B", role: "input" },
      { num: 9, label: "3A", role: "input" },
      { num: 8, label: "3Y", role: "output" },
    ],
    bottomPins: [
      { num: 1, label: "1A", role: "input" },
      { num: 2, label: "1B", role: "input" },
      { num: 3, label: "1Y", role: "output" },
      { num: 4, label: "2A", role: "input" },
      { num: 5, label: "2B", role: "input" },
      { num: 6, label: "2Y", role: "output" },
      { num: 7, label: "GND 0V", role: "ground" },
    ],
  },
  "74LS32": {
    key: "74LS32",
    title: "74LS32 — Quad 2-Input OR",
    rule: "Output = 1 jika minimal satu input = 1",
    topPins: [
      { num: 14, label: "VCC +5V", role: "power" },
      { num: 13, label: "4B", role: "input" },
      { num: 12, label: "4A", role: "input" },
      { num: 11, label: "4Y", role: "output" },
      { num: 10, label: "3B", role: "input" },
      { num: 9, label: "3A", role: "input" },
      { num: 8, label: "3Y", role: "output" },
    ],
    bottomPins: [
      { num: 1, label: "1A", role: "input" },
      { num: 2, label: "1B", role: "input" },
      { num: 3, label: "1Y", role: "output" },
      { num: 4, label: "2A", role: "input" },
      { num: 5, label: "2B", role: "input" },
      { num: 6, label: "2Y", role: "output" },
      { num: 7, label: "GND 0V", role: "ground" },
    ],
  },
  "74LS86": {
    key: "74LS86",
    title: "74LS86 — Quad 2-Input XOR",
    rule: "Output = 1 HANYA jika A dan B berbeda",
    topPins: [
      { num: 14, label: "VCC +5V", role: "power" },
      { num: 13, label: "4B", role: "input" },
      { num: 12, label: "4A", role: "input" },
      { num: 11, label: "4Y", role: "output" },
      { num: 10, label: "3B", role: "input" },
      { num: 9, label: "3A", role: "input" },
      { num: 8, label: "3Y", role: "output" },
    ],
    bottomPins: [
      { num: 1, label: "1A", role: "input" },
      { num: 2, label: "1B", role: "input" },
      { num: 3, label: "1Y", role: "output" },
      { num: 4, label: "2A", role: "input" },
      { num: 5, label: "2B", role: "input" },
      { num: 6, label: "2Y", role: "output" },
      { num: 7, label: "GND 0V", role: "ground" },
    ],
  },
};

function pinFill(role: PinMeta["role"]): string {
  switch (role) {
    case "power":
      return "#EF4444";
    case "ground":
      return "#334155";
    case "output":
      return "#10B981";
    default:
      return "#3B82F6";
  }
}

interface IcPinoutModalProps {
  open: boolean;
  initialIc?: IcKey;
  onClose: () => void;
}

export function IcPinoutModal({
  open,
  initialIc = "74LS08",
  onClose,
}: IcPinoutModalProps) {
  const [selected, setSelected] = useState<IcKey>(initialIc);

  const spec = IC_SPECS[selected];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="ic-pinout-backdrop"
          variants={MODAL_BACKDROP}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={POPOVER_SPRING}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/50 p-3 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Pinout IC 74LS"
        >
          <motion.div
            variants={MODAL_CARD}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={GENTLE_SPRING}
            className="rakit-scroll relative max-h-[calc(100dvh-24px)] w-full max-w-xl overflow-y-auto overflow-x-hidden rounded-3xl border border-[#DADCE0] bg-white p-5 sm:p-6 shadow-2xl dark:border-[#3C4043] dark:bg-[#242629]"
          >
        <div className="-mx-5 sm:-mx-6 -mt-5 sm:-mt-6 mb-5 flex h-1 w-[calc(100%+2.5rem)] sm:w-[calc(100%+3rem)]">
          <div className="flex-1 bg-[#4285F4]" />
          <div className="flex-1 bg-[#EA4335]" />
          <div className="flex-1 bg-[#FBBC04]" />
          <div className="flex-1 bg-[#34A853]" />
        </div>

        <motion.button
          type="button"
          whileTap={ICON_TAP}
          onClick={onClose}
          className="g-btn absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
          aria-label="Tutup pinout IC"
        >
          <X className="h-5 w-5" />
        </motion.button>

        <div className="flex items-center gap-2.5">
          <Cpu className="h-5 w-5 text-[#1A73E8] dark:text-[#8AB4F8]" />
          <h3 className="font-display text-lg tracking-tight text-[#202124] uppercase dark:text-[#E8EAED]">
            PINOUT IC 74LS
          </h3>
        </div>

        {/* IC Tabs */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(Object.keys(IC_SPECS) as IcKey[]).map((key) => (
            <motion.button
              key={key}
              type="button"
              whileTap={TACTILE_TAP}
              onClick={() => setSelected(key)}
              className={`g-btn relative rounded-full px-3.5 py-1.5 font-mono text-xs font-bold tracking-wider uppercase ${
                selected === key
                  ? "text-white dark:text-[#131314]"
                  : "border border-[#DADCE0] bg-[#F8F9FA] text-[#202124] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
              }`}
            >
              {selected === key && (
                <motion.span
                  layoutId="ic-pinout-tab-pill"
                  transition={SNAPPY_SPRING}
                  className="absolute inset-0 rounded-full bg-[#1A73E8] dark:bg-[#8AB4F8]"
                />
              )}
              <span className="relative z-10">{key}</span>
            </motion.button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selected}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={FAST_FADE}
          >
        <p className="mt-3 text-sm font-semibold text-[#202124] dark:text-[#E8EAED]">
          {spec.title}
        </p>
        <p className="text-sm text-[#5F6368] dark:text-[#9AA0A6]">{spec.rule}</p>

        {/* Visual DIP-14 Diagram */}
        <div className="mt-4 overflow-x-auto rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-3 dark:border-[#3C4043] dark:bg-[#1E1F20]">
          <svg
            viewBox="0 0 560 190"
            className="mx-auto w-full max-w-[520px]"
            role="img"
            aria-label={`Diagram pinout ${spec.key}`}
          >
            {/* IC Body */}
            <rect
              x="40"
              y="52"
              width="480"
              height="86"
              rx="10"
              fill="#1E293B"
              stroke="#475569"
              strokeWidth="2"
            />
            {/* Notch on left side */}
            <path
              d="M40 80 A15 15 0 0 1 40 110"
              fill="#0F172A"
              stroke="#64748B"
              strokeWidth="2"
            />
            <text
              x="280"
              y="100"
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="20"
              fontWeight="800"
              fontFamily="monospace"
            >
              {spec.key}
            </text>

            {/* Top pins (14 -> 8) */}
            {spec.topPins.map((pin, idx) => {
              const cx = 82 + idx * 66;
              const color = pinFill(pin.role);
              return (
                <g key={pin.num}>
                  <rect x={cx - 8} y="34" width="16" height="18" rx="3" fill={color} />
                  <text
                    x={cx}
                    y="24"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill={color}
                  >
                    {pin.label}
                  </text>
                  <text
                    x={cx}
                    y="69"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#CBD5E1"
                    fontFamily="monospace"
                  >
                    {pin.num}
                  </text>
                </g>
              );
            })}

            {/* Bottom pins (1 -> 7) */}
            {spec.bottomPins.map((pin, idx) => {
              const cx = 82 + idx * 66;
              const color = pinFill(pin.role);
              return (
                <g key={pin.num}>
                  <rect x={cx - 8} y="138" width="16" height="18" rx="3" fill={color} />
                  <text
                    x={cx}
                    y="175"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill={color}
                  >
                    {pin.label}
                  </text>
                  <text
                    x={cx}
                    y="129"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#CBD5E1"
                    fontFamily="monospace"
                  >
                    {pin.num}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Color Legend + Pull-down Rule */}
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#5F6368] dark:text-[#9AA0A6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-red-500" /> Pin 14: VCC (+5V)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-slate-700" /> Pin 7: GND (0V)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-blue-500" /> Input (A/B)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-emerald-500" /> Output (Y)
          </span>
        </div>

        <p className="mt-3 rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] px-3.5 py-2.5 text-xs font-medium text-[#202124] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED]">
          Aturan TTL: gunakan resistor pull-down ≤ 1 kΩ pada input.
        </p>
          </motion.div>
        </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
