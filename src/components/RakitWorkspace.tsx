"use client";

import React, { useEffect } from "react";
import { CircuitCanvas } from "@/components/canvas/CircuitCanvas";
import { AiTutorDrawer } from "@/components/layout/AiTutorDrawer";
import { BottomDock } from "@/components/layout/BottomDock";
import { LeftSidebar } from "@/components/layout/LeftSidebar";
import { TopHeader } from "@/components/layout/TopHeader";
import { useCircuitStore } from "@/store/useCircuitStore";

export function RakitWorkspace() {
  const hydrateFromStorage = useCircuitStore((s) => s.hydrateFromStorage);
  const setCompactViewport = useCircuitStore((s) => s.setCompactViewport);
  const setLeftSidebarOpen = useCircuitStore((s) => s.setLeftSidebarOpen);

  useEffect(() => {
    hydrateFromStorage();
  }, [hydrateFromStorage]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1279px)");
    const update = () => {
      const compact = window.innerWidth < 1280;
      setCompactViewport(compact);
      if (window.innerWidth < 768) {
        setLeftSidebarOpen(false);
      }
    };
    update();
    mq.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      mq.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, [setCompactViewport, setLeftSidebarOpen]);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#F8FAFC] text-slate-900 dark:bg-[#0F172A] dark:text-slate-100">
      <TopHeader />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <LeftSidebar />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <CircuitCanvas />
          <BottomDock />
        </main>
        <AiTutorDrawer />
      </div>
    </div>
  );
}
