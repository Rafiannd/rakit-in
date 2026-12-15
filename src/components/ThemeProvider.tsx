"use client";

import React, { useEffect } from "react";
import { MotionConfig } from "motion/react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { PointerGlowOverlay } from "@/components/PointerGlowOverlay";
import { type ColorblindMode, useQuestStore } from "@/store/useQuestStore";

function ColorblindAccessibilitySync() {
  const colorblindMode = useQuestStore((s) => s.colorblindMode);
  const setColorblindMode = useQuestStore((s) => s.setColorblindMode);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("rakitin:colorblind");
      if (saved === "on") {
        setColorblindMode("deuteranopia");
      } else if (
        saved === "deuteranopia" ||
        saved === "tritanopia" ||
        saved === "high-contrast" ||
        saved === "off"
      ) {
        setColorblindMode(saved as ColorblindMode);
      }
    } catch {
      // ignore storage access issues
    }
  }, [setColorblindMode]);

  useEffect(() => {
    document.documentElement.dataset.colorblind = colorblindMode;
  }, [colorblindMode]);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        {/* Shift Red -> vivid Vermilion-Orange & Green -> clear Cyan-Blue while keeping neutrals (row sum = 1.00) pure */}
        <filter id="cb-deuteranopia" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values="
              1.00 -0.15  0.15  0  0
              0.40  0.55  0.05  0  0
             -0.35  0.65  0.70  0  0
              0     0     0     1  0
            "
          />
        </filter>
        {/* Shift Blue -> deep Electric Cyan-Teal & Yellow -> warm Coral-Rose while keeping neutrals pure */}
        <filter id="cb-tritanopia" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values="
              0.95  0.25 -0.20  0  0
             -0.10  0.65  0.45  0  0
              0.30 -0.15  0.85  0  0
              0     0     0     1  0
            "
          />
        </filter>
      </defs>
    </svg>
  );
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
    >
      <MotionConfig reducedMotion="user">
        <ColorblindAccessibilitySync />
        {children}
        <PointerGlowOverlay />
      </MotionConfig>
    </NextThemesProvider>
  );
}
