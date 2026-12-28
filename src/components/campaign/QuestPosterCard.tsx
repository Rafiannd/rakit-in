"use client";

import React, { useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  CARD_HOVER,
  CARD_TAP,
  GENTLE_SPRING,
  PLAYFUL_SPRING,
  SMOOTH_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
} from "@/lib/motion";
import type { QuestDefinition } from "@/types/quest";

type PosterArtworkKind =
  | "flame-orb"
  | "cobalt-chevron"
  | "obsidian-prism"
  | "amber-frames"
  | "red-inset"
  | "editorial-light"
  | "emerald-orbs"
  | "navy-prism"
  | "crimson-arc"
  | "charcoal-green";

export interface PosterTheme {
  artwork: PosterArtworkKind;
  surfaceStyle: React.CSSProperties;
  isLightSurface: boolean;
  borderClass: string;
  bottomLipClass: string;
  studPlateTone: "dark" | "light" | "neutral";
  accentBg: string;
  accentText: string;
}

const POSTER_THEMES: Record<string, PosterTheme> = {
  "q1-1-led-aman": {
    artwork: "flame-orb",
    surfaceStyle: {
      background:
        "linear-gradient(145deg, #D93025 0%, #EA4335 55%, #F9AB00 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#D93025",
    accentText: "#FFFFFF",
  },
  "q1-2-saklar-kendali": {
    artwork: "cobalt-chevron",
    surfaceStyle: {
      background:
        "linear-gradient(145deg, #174EA6 0%, #1A73E8 55%, #4285F4 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#1A73E8",
    accentText: "#FFFFFF",
  },
  "q1-3-debug-led": {
    artwork: "obsidian-prism",
    surfaceStyle: {
      background: "#202124",
    },
    isLightSurface: false,
    borderClass: "border-white/12",
    bottomLipClass: "border-b-4 border-b-black/50",
    studPlateTone: "dark",
    accentBg: "#3C4043",
    accentText: "#FFFFFF",
  },
  "q1-4-potensiometer-buzzer": {
    artwork: "amber-frames",
    surfaceStyle: {
      background:
        "linear-gradient(155deg, #B06000 0%, #E37400 56%, #F9AB00 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#E37400",
    accentText: "#FFFFFF",
  },
  "q2-1-gerbang-not": {
    artwork: "red-inset",
    surfaceStyle: {
      background:
        "linear-gradient(150deg, #C5221F 0%, #D93025 58%, #EA4335 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#D93025",
    accentText: "#FFFFFF",
  },
  "q2-2-gerbang-and": {
    artwork: "editorial-light",
    surfaceStyle: {
      background: "#FFFFFF",
    },
    isLightSurface: true,
    borderClass: "border-[#DADCE0]",
    bottomLipClass: "border-b-4 border-b-[#DADCE0]",
    studPlateTone: "neutral",
    accentBg: "#202124",
    accentText: "#FFFFFF",
  },
  "q2-3-gerbang-xor": {
    artwork: "emerald-orbs",
    surfaceStyle: {
      background:
        "linear-gradient(145deg, #137333 0%, #1E8E3E 52%, #34A853 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#1E8E3E",
    accentText: "#FFFFFF",
  },
  "q2-4-gerbang-or": {
    artwork: "navy-prism",
    surfaceStyle: {
      background:
        "linear-gradient(150deg, #174EA6 0%, #1967D2 60%, #1A73E8 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#1A73E8",
    accentText: "#FFFFFF",
  },
  "q3-1-dioda-penyearah": {
    artwork: "crimson-arc",
    surfaceStyle: {
      background:
        "linear-gradient(145deg, #A50E0E 0%, #D93025 56%, #EA4335 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#D93025",
    accentText: "#FFFFFF",
  },
  "q3-2-transistor-saklar": {
    artwork: "charcoal-green",
    surfaceStyle: {
      background: "#202124",
    },
    isLightSurface: false,
    borderClass: "border-white/12",
    bottomLipClass: "border-b-4 border-b-black/50",
    studPlateTone: "dark",
    accentBg: "#1E8E3E",
    accentText: "#FFFFFF",
  },
  "q4-1-arduino-led": {
    artwork: "cobalt-chevron",
    surfaceStyle: {
      background:
        "linear-gradient(145deg, #006D77 0%, #00878F 54%, #1A73E8 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#00878F",
    accentText: "#FFFFFF",
  },
  "q4-2-arduino-servo-pwm": {
    artwork: "amber-frames",
    surfaceStyle: {
      background:
        "linear-gradient(145deg, #174EA6 0%, #1D4ED8 54%, #F9AB00 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/25",
    studPlateTone: "light",
    accentBg: "#1D4ED8",
    accentText: "#FFFFFF",
  },
  "q4-3-esp32-ldr-rgb": {
    artwork: "emerald-orbs",
    surfaceStyle: {
      background:
        "linear-gradient(145deg, #1E2229 0%, #137333 56%, #1E8E3E 100%)",
    },
    isLightSurface: false,
    borderClass: "border-white/15",
    bottomLipClass: "border-b-4 border-b-black/40",
    studPlateTone: "dark",
    accentBg: "#34A853",
    accentText: "#FFFFFF",
  },
};

const QUEST_SHORT_SUMMARIES: Record<string, string> = {
  "q1-1-led-aman": "Nyalakan LED 5V dengan resistor pembatas aman.",
  "q1-2-saklar-kendali": "Kontrol LED pakai saklar & ukur tegangan V DC.",
  "q1-3-debug-led": "Ganti resistor 47 Ω agar arus LED kembali aman.",
  "q1-4-potensiometer-buzzer": "Atur bunyi Buzzer Aktif lewat pembagi tegangan.",
  "q2-1-gerbang-not": "Balikkan sinyal input dengan gerbang logika NOT.",
  "q2-2-gerbang-and": "Nyalakan LED hanya saat kedua input bernilai 1.",
  "q2-3-gerbang-xor": "Nyalakan LED saat nilai kedua input berbeda.",
  "q2-4-gerbang-or": "Aktifkan alarm LED bila salah satu input aktif.",
  "q3-1-dioda-penyearah": "Alirkan arus satu arah ke LED memakai Dioda.",
  "q3-2-transistor-saklar": "Kendalikan LED melalui kaki Basis transistor NPN.",
  "q4-1-arduino-led": "Nyalakan LED aman lewat pin GPIO D13 Arduino Uno R3.",
  "q4-2-arduino-servo-pwm": "Kendalikan sudut Servo SG90 dengan sinyal PWM D9~.",
  "q4-3-esp32-ldr-rgb": "Baca pembagi LDR ke ADC D32 & kontrol LED RGB ESP32.",
};

const GOOGLE_TOP_STUDS = [
  "#4285F4",
  "#EA4335",
  "#FBBC04",
  "#34A853",
  "#4285F4",
  "#34A853",
] as const;

const FALLBACK_THEMES: PosterTheme[] = Object.values(POSTER_THEMES);

function getPosterTheme(questId: string, index: number): PosterTheme {
  return (
    POSTER_THEMES[questId] ?? FALLBACK_THEMES[index % FALLBACK_THEMES.length]
  );
}

export function getQuestPosterTheme(questId: string, index = 0): PosterTheme {
  return getPosterTheme(questId, index);
}

interface LegoBrickProps {
  studs?: 1 | 2 | 3;
  color: string;
  sideColor: string;
  topHighlight?: string;
  width?: number;
  className?: string;
}

function LegoBrick({
  studs = 2,
  color,
  sideColor,
  topHighlight = "rgba(255,255,255,0.42)",
  width = 88,
  className = "",
}: LegoBrickProps) {
  const vbWidth = studs === 1 ? 56 : studs === 2 ? 96 : 136;
  const vbHeight = 64;
  const studCenters =
    studs === 1 ? [28] : studs === 2 ? [29, 67] : [29, 68, 107];
  const height = Math.round((width * vbHeight) / vbWidth);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      fill="none"
      aria-hidden="true"
      className={`drop-shadow-[0_10px_14px_rgba(0,0,0,0.28)] ${className}`}
    >
      {/* Raised LEGO Studs */}
      {studCenters.map((cx) => (
        <g key={cx}>
          <rect
            x={cx - 12}
            y={8}
            width={24}
            height={13}
            rx={5}
            fill={sideColor}
          />
          <rect
            x={cx - 12}
            y={5}
            width={24}
            height={11}
            rx={5}
            fill={color}
          />
          <rect
            x={cx - 8}
            y={7}
            width={16}
            height={3.5}
            rx={2}
            fill={topHighlight}
          />
        </g>
      ))}

      {/* Lower Brick Skirt / Depth Lip */}
      <rect
        x={4}
        y={23}
        width={vbWidth - 8}
        height={35}
        rx={9}
        fill={sideColor}
      />
      {/* Main Brick Body */}
      <rect
        x={4}
        y={17}
        width={vbWidth - 8}
        height={33}
        rx={9}
        fill={color}
      />
      {/* Top Bevel Specular Highlight */}
      <rect
        x={10}
        y={20}
        width={vbWidth - 20}
        height={5}
        rx={2.5}
        fill={topHighlight}
      />
      {/* Bottom Edge Shadow Line */}
      <rect
        x={6}
        y={49}
        width={vbWidth - 12}
        height={2}
        rx={1}
        fill="rgba(0,0,0,0.12)"
      />
    </svg>
  );
}

function LegoStudGrid({ tone }: { tone: "dark" | "light" | "neutral" }) {
  const studClass =
    tone === "neutral"
      ? "border-[#E2E8F0] bg-[#F1F5F9]/85 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_2px_0_rgba(148,163,184,0.25)]"
      : tone === "dark"
        ? "border-white/10 bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_2px_0_rgba(0,0,0,0.35)]"
        : "border-white/20 bg-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_2px_0_rgba(0,0,0,0.16)]";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-4 bottom-3.5 grid grid-cols-4 gap-2.5 opacity-85"
    >
      {Array.from({ length: 12 }).map((_, idx) => (
        <span
          key={idx}
          className={`h-4 w-4 rounded-full border ${studClass}`}
        />
      ))}
    </div>
  );
}

export function TopLegoStuds({
  isLightSurface,
  isHovered,
}: {
  isLightSurface: boolean;
  isHovered: boolean;
}) {
  return (
    <motion.div
      aria-hidden="true"
      initial={false}
      animate={{ y: isHovered ? -1.5 : 0 }}
      transition={PLAYFUL_SPRING}
      className="pointer-events-none absolute top-2.5 right-6 left-6 z-10 flex items-center justify-between gap-2"
    >
      {GOOGLE_TOP_STUDS.map((hex, idx) => (
        <span
          key={idx}
          style={isLightSurface ? { backgroundColor: hex } : undefined}
          className={
            isLightSurface
              ? "h-1.5 w-7 rounded-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1.5px_0_rgba(0,0,0,0.16)]"
              : "h-1.5 w-7 rounded-[3px] border border-white/30 bg-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_1.5px_0_rgba(0,0,0,0.2)]"
          }
        />
      ))}
    </motion.div>
  );
}

export function PosterArtwork({
  kind,
  studPlateTone,
  isHovered,
}: {
  kind: PosterArtworkKind;
  studPlateTone: "dark" | "light" | "neutral";
  isHovered: boolean;
}) {
  if (kind === "flame-orb") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute right-3 bottom-4"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? -12 : -6,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={2}
              color="#FBBC04"
              sideColor="#E37400"
              width={98}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-20 bottom-1"
          initial={false}
          animate={{
            y: isHovered ? -6 : 0,
            rotate: isHovered ? 15 : 8,
            scale: isHovered ? 1.07 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{
              duration: 4.3,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.4,
            }}
          >
            <LegoBrick
              studs={1}
              color="#FEF7E0"
              sideColor="#FDD663"
              width={52}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  if (kind === "cobalt-chevron") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute right-3 bottom-4"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? 12 : 6,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 4.0, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={2}
              color="#8AB4F8"
              sideColor="#4285F4"
              width={96}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-20 bottom-1"
          initial={false}
          animate={{
            y: isHovered ? -6 : 0,
            rotate: isHovered ? -14 : -8,
            scale: isHovered ? 1.06 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{
              duration: 3.6,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.3,
            }}
          >
            <LegoBrick
              studs={1}
              color="#D2E3FC"
              sideColor="#8AB4F8"
              width={52}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  if (kind === "obsidian-prism") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute right-14 bottom-8"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? -14 : -8,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 4.1, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={2}
              color="#EA4335"
              sideColor="#B31412"
              width={86}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-2 bottom-2"
          initial={false}
          animate={{
            y: isHovered ? -7 : 0,
            rotate: isHovered ? 13 : 7,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3.5, 0] }}
            transition={{
              duration: 3.7,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.5,
            }}
          >
            <LegoBrick
              studs={2}
              color="#4285F4"
              sideColor="#174EA6"
              width={92}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  if (kind === "amber-frames") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute right-3 bottom-4"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? -10 : -5,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3.9, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={2}
              color="#FDD663"
              sideColor="#E37400"
              width={96}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-18 bottom-1"
          initial={false}
          animate={{
            y: isHovered ? -6 : 0,
            rotate: isHovered ? 14 : 7,
            scale: isHovered ? 1.06 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{
              duration: 4.4,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.35,
            }}
          >
            <LegoBrick
              studs={1}
              color="#FEF7E0"
              sideColor="#FBBC04"
              width={52}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  if (kind === "red-inset") {
    return (
      <motion.div
        initial={false}
        animate={{
          y: isHovered ? -8 : 0,
          rotate: isHovered ? -5 : -3,
          scale: isHovered ? 1.04 : 1,
        }}
        transition={PLAYFUL_SPRING}
        className="absolute right-[-12px] bottom-[-14px] w-48"
      >
        {/* 3 Raised LEGO Studs on Top Edge of Logic Block */}
        <div className="mb-[-2px] flex items-center gap-3 px-4">
          <span className="h-2 w-7 rounded-t-md border border-b-0 border-white/20 bg-[#2C2E33]" />
          <span className="h-2 w-7 rounded-t-md border border-b-0 border-white/20 bg-[#2C2E33]" />
          <span className="h-2 w-7 rounded-t-md border border-b-0 border-white/20 bg-[#2C2E33]" />
        </div>
        <div className="rounded-2xl border border-white/15 bg-[#202124] p-3.5 shadow-2xl">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#EA4335]" />
            <span className="h-2 w-2 rounded-full bg-[#FBBC04]" />
            <span className="h-2 w-2 rounded-full bg-[#34A853]" />
            <span className="h-2 w-2 rounded-full bg-[#4285F4]" />
          </div>
          <p className="mt-2.5 font-mono text-[10px] font-bold tracking-wider text-white/90">
            74LS04 · INVERTER
          </p>
          <div className="mt-2 space-y-1.5 font-mono text-[10px] text-white/75">
            <div className="flex items-center justify-between rounded-md bg-white/8 px-2 py-1">
              <span>IN: 0</span>
              <span className="text-[#81C995]">OUT: 1</span>
            </div>
            <div className="flex items-center justify-between rounded-md bg-white/8 px-2 py-1">
              <span>IN: 1</span>
              <span className="text-[#F28B82]">OUT: 0</span>
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  if (kind === "editorial-light") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute top-8 right-3"
          initial={false}
          animate={{
            y: isHovered ? -5 : 0,
            rotate: isHovered ? 12 : -8,
            scale: isHovered ? 1.1 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={1}
              color="#34A853"
              sideColor="#137333"
              width={44}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute top-22 right-2"
          initial={false}
          animate={{
            y: isHovered ? -8 : 0,
            rotate: isHovered ? -12 : 7,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{
              duration: 4.1,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.25,
            }}
          >
            <LegoBrick
              studs={2}
              color="#FBBC04"
              sideColor="#E37400"
              width={66}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-2 bottom-2"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? 8 : -6,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{
              duration: 3.8,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.5,
            }}
          >
            <LegoBrick
              studs={2}
              color="#4285F4"
              sideColor="#174EA6"
              width={86}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  if (kind === "emerald-orbs") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute right-3 bottom-4"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? 11 : 5,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3.9, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={2}
              color="#81C995"
              sideColor="#137333"
              width={96}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-20 bottom-1"
          initial={false}
          animate={{
            y: isHovered ? -6 : 0,
            rotate: isHovered ? -14 : -7,
            scale: isHovered ? 1.06 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{
              duration: 4.3,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.3,
            }}
          >
            <LegoBrick
              studs={1}
              color="#CEEAD6"
              sideColor="#34A853"
              width={52}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  if (kind === "navy-prism") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute right-14 bottom-8"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? -13 : -7,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 4.0, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={2}
              color="#FBBC04"
              sideColor="#E37400"
              width={86}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-2 bottom-2"
          initial={false}
          animate={{
            y: isHovered ? -7 : 0,
            rotate: isHovered ? 12 : 6,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3.5, 0] }}
            transition={{
              duration: 3.7,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.45,
            }}
          >
            <LegoBrick
              studs={2}
              color="#8AB4F8"
              sideColor="#1A73E8"
              width={92}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  if (kind === "crimson-arc") {
    return (
      <>
        <LegoStudGrid tone={studPlateTone} />
        <motion.div
          className="absolute right-3 bottom-4"
          initial={false}
          animate={{
            y: isHovered ? -10 : 0,
            rotate: isHovered ? -12 : -6,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
          >
            <LegoBrick
              studs={2}
              color="#FBBC04"
              sideColor="#E37400"
              width={94}
            />
          </motion.div>
        </motion.div>
        <motion.div
          className="absolute right-20 bottom-1"
          initial={false}
          animate={{
            y: isHovered ? -6 : 0,
            rotate: isHovered ? 14 : 8,
            scale: isHovered ? 1.06 : 1,
          }}
          transition={PLAYFUL_SPRING}
        >
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{
              duration: 4.2,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.3,
            }}
          >
            <LegoBrick
              studs={1}
              color="#FAD2CF"
              sideColor="#EA4335"
              width={52}
            />
          </motion.div>
        </motion.div>
      </>
    );
  }

  // charcoal-green
  return (
    <>
      <LegoStudGrid tone={studPlateTone} />
      <motion.div
        className="absolute right-3 bottom-4"
        initial={false}
        animate={{
          y: isHovered ? -10 : 0,
          rotate: isHovered ? 11 : 6,
          scale: isHovered ? 1.08 : 1,
        }}
        transition={PLAYFUL_SPRING}
      >
        <motion.div
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 4.0, repeat: Infinity, ease: "easeInOut" }}
        >
          <LegoBrick
            studs={2}
            color="#34A853"
            sideColor="#137333"
            width={94}
          />
        </motion.div>
      </motion.div>
      <motion.div
        className="absolute right-20 bottom-1"
        initial={false}
        animate={{
          y: isHovered ? -6 : 0,
          rotate: isHovered ? -14 : -8,
          scale: isHovered ? 1.06 : 1,
        }}
        transition={PLAYFUL_SPRING}
      >
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{
            duration: 3.6,
            repeat: Infinity,
            ease: "easeInOut",
            delay: 0.4,
          }}
        >
          <LegoBrick
            studs={1}
            color="#FBBC04"
            sideColor="#E37400"
            width={52}
          />
        </motion.div>
      </motion.div>
    </>
  );
}

interface QuestPosterCardProps {
  quest: QuestDefinition;
  chapterNumber: number;
  indexInChapter: number;
  isCompleted: boolean;
  onPreview: (quest: QuestDefinition) => void;
  onStart: (questId: string) => void;
}

export function QuestPosterCard({
  quest,
  chapterNumber,
  indexInChapter,
  isCompleted,
  onPreview,
  onStart,
}: QuestPosterCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const theme = getPosterTheme(quest.id, indexInChapter);
  const numLabel = String(indexInChapter + 1).padStart(2, "0");
  const previewComps = quest.recommendedComponents.slice(0, 3);
  const extraComps = Math.max(
    0,
    quest.recommendedComponents.length - previewComps.length
  );
  const shortSummary =
    QUEST_SHORT_SUMMARIES[quest.id] ?? quest.subtitle;

  return (
    <motion.article
      layoutId={`quest-card-${quest.id}`}
      layout="position"
      initial={{ opacity: 0, y: 26, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={CARD_HOVER}
      whileTap={CARD_TAP}
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
      transition={{
        opacity: {
          duration: 0.28,
          delay: Math.min(indexInChapter * 0.05, 0.28),
        },
        y: {
          ...SMOOTH_SPRING,
          delay: Math.min(indexInChapter * 0.05, 0.28),
        },
        scale: SNAPPY_SPRING,
        layout: GENTLE_SPRING,
      }}
      onClick={() => onPreview(quest)}
      data-poster-card=""
      style={theme.surfaceStyle}
      className={`group relative flex min-h-[244px] sm:min-h-[304px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border p-4 pt-7 sm:p-6 sm:pt-8 shadow-md transition-shadow duration-200 hover:shadow-xl ${theme.borderClass} ${theme.bottomLipClass}`}
    >
      {/* Raised LEGO Stud Strip at Top of Card */}
      <TopLegoStuds
        isLightSurface={theme.isLightSurface}
        isHovered={isHovered}
      />

      {/* Soft Diagonal Sheen Sweep on Hover */}
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{
          opacity: isHovered ? 1 : 0,
          x: isHovered ? 24 : -24,
        }}
        transition={SMOOTH_SPRING}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(120deg, transparent 22%, rgba(255,255,255,0.14) 48%, transparent 72%)",
        }}
      />

      {/* Decorative LEGO Artwork Layer */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <PosterArtwork
          kind={theme.artwork}
          studPlateTone={theme.studPlateTone}
          isHovered={isHovered}
        />
      </div>

      {/* Subtle legibility scrim on colored posters */}
      {!theme.isLightSurface && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(155deg, rgba(10,12,18,0.28) 0%, rgba(10,12,18,0.08) 55%, rgba(10,12,18,0.22) 100%)",
          }}
        />
      )}

      {/* Top Content Block */}
      <div
        className={`relative z-10 ${
          theme.isLightSurface ? "max-w-[78%]" : "max-w-[88%]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-lg border-b-2 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase ${
                theme.isLightSurface
                  ? "border-b-[#CBD5E1] bg-[#F1F3F4] text-[#202124]"
                  : "border-b-black/25 bg-white/20 text-white backdrop-blur-xs"
              }`}
            >
              {chapterNumber}.{numLabel}
            </span>
            <span
              className={`font-mono text-[10px] font-bold tracking-[0.14em] uppercase ${
                theme.isLightSurface ? "text-[#5F6368]" : "text-white/85"
              }`}
            >
              {quest.difficulty}
            </span>
          </div>

          {isCompleted && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                theme.isLightSurface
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
          className={`mt-2 sm:mt-2.5 font-display text-[19px] sm:text-[23px] leading-[1.12] tracking-tight ${
            theme.isLightSurface
              ? "text-[#202124]"
              : "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]"
          }`}
        >
          {quest.title}
        </motion.h3>

        <p
          className={`mt-2 text-xs sm:text-[13px] leading-relaxed ${
            theme.isLightSurface ? "text-[#5F6368]" : "text-white/90"
          }`}
        >
          {shortSummary}
        </p>

        {/* Compact Component Chips */}
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {previewComps.map((cType) => {
            const def = COMPONENT_CATALOG[cType];
            return (
              <span
                key={cType}
                className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  theme.isLightSurface
                    ? "border-[#DADCE0] bg-[#F1F3F4] text-[#202124]"
                    : "border-white/25 bg-white/16 text-white backdrop-blur-xs"
                }`}
              >
                {def?.name ?? cType}
              </span>
            );
          })}
          {extraComps > 0 && (
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                theme.isLightSurface
                  ? "border-[#DADCE0] bg-[#F1F3F4] text-[#202124]"
                  : "border-white/25 bg-white/16 text-white backdrop-blur-xs"
              }`}
            >
              +{extraComps}
            </span>
          )}
        </div>
      </div>

      {/* Bottom-Left Tactile LEGO CTA Button */}
      <div className="relative z-10 mt-4 sm:mt-6 self-start">
        <motion.button
          type="button"
          whileHover={TACTILE_HOVER}
          whileTap={TACTILE_TAP}
          transition={SNAPPY_SPRING}
          onClick={(e) => {
            e.stopPropagation();
            onStart(quest.id);
          }}
          className={`g-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-[11px] font-bold tracking-wider uppercase ${
            theme.isLightSurface
              ? "bg-[#202124] text-white shadow-[0_3px_0_#000000] hover:bg-[#3C4043]"
              : "bg-white text-[#202124] shadow-[0_3px_0_rgba(0,0,0,0.22)] hover:bg-white/95"
          }`}
        >
          <span>{isCompleted ? "Ulangi Misi" : "Mulai Misi"}</span>
          <motion.span
            initial={false}
            animate={{ x: isHovered ? 4 : 0 }}
            transition={PLAYFUL_SPRING}
            className="inline-flex"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </motion.span>
        </motion.button>
      </div>
    </motion.article>
  );
}
