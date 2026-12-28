"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BuzzerAudioController } from "@/components/BuzzerAudioController";
import { PlacementGuideModal } from "@/components/PlacementGuideModal";
import { PlacementMistakeMonitor } from "@/components/PlacementMistakeMonitor";
import { CampaignHub } from "@/components/campaign/CampaignHub";
import { QuestBanner } from "@/components/campaign/QuestBanner";
import { CircuitCanvas } from "@/components/canvas/CircuitCanvas";
import { AiTutorDrawer } from "@/components/layout/AiTutorDrawer";
import { McuCodeDrawer } from "@/components/layout/McuCodeDrawer";
import { SafetyLogPanel } from "@/components/layout/BottomDock";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { FloatingActionRail } from "@/components/layout/FloatingActionRail";
import { FreeLabBar } from "@/components/layout/FreeLabBar";
import { LeftSidebar } from "@/components/layout/LeftSidebar";
import { ShortcutsModal } from "@/components/layout/ShortcutsModal";
import { TopHeader } from "@/components/layout/TopHeader";
import { TruthTableModal } from "@/components/layout/TruthTableModal";
import { FAST_FADE, FLOATING_TOAST_TOP, TOAST_SPRING } from "@/lib/motion";
import {
  buildShareableCircuitUrl,
  decodeCircuitFromHash,
  SHARE_HASH_PREFIX,
} from "@/lib/shareCircuit";
import {
  buildAppRouteUrl,
  parseAppRouteFromSearch,
} from "@/lib/urlNavigation";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";

export function RakitWorkspace() {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [truthTableOpen, setTruthTableOpen] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const shareBootstrappedRef = useRef(false);
  const urlBootstrappedRef = useRef(false);
  const isApplyingPopstateRef = useRef(false);
  const navSyncSeqRef = useRef(0);

  const hydrateFromStorage = useCircuitStore((s) => s.hydrateFromStorage);
  const setCompactViewport = useCircuitStore((s) => s.setCompactViewport);
  const setMobileViewport = useCircuitStore((s) => s.setMobileViewport);
  const setLeftSidebarOpen = useCircuitStore((s) => s.setLeftSidebarOpen);
  const setRightDrawerOpen = useCircuitStore((s) => s.setRightDrawerOpen);
  const setCodeDrawerOpen = useCircuitStore((s) => s.setCodeDrawerOpen);
  const leftSidebarOpen = useCircuitStore((s) => s.leftSidebarOpen);
  const rightDrawerOpen = useCircuitStore((s) => s.rightDrawerOpen);
  const codeDrawerOpen = useCircuitStore((s) => s.codeDrawerOpen);

  const appMode = useQuestStore((s) => s.appMode);
  const activeQuestId = useQuestStore((s) => s.activeQuestId);
  const setOnlineStatus = useQuestStore((s) => s.setOnlineStatus);

  const showShareNotice = useCallback((msg: string) => {
    setShareToast(msg);
    setTimeout(() => setShareToast(null), 3600);
  }, []);

  const handleShareActiveCircuit = useCallback(async () => {
    const currProject = useCircuitStore.getState().project;
    const shareUrl = buildShareableCircuitUrl(currProject);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showShareNotice("Link rangkaian disalin! Bagikan untuk membuka langsung.");
    } catch {
      window.location.hash = shareUrl.slice(shareUrl.indexOf("#"));
      showShareNotice("Link rangkaian disematkan ke URL address bar.");
    }
  }, [showShareNotice]);

  const applyRouteFromLocation = useCallback(
    async (seq: number, isInitialBoot: boolean) => {
      const parsed = parseAppRouteFromSearch(window.location.search);

      // If user already interacted before async hydration finished, keep their navigation
      if (isInitialBoot && useQuestStore.getState().appMode !== "campaign") {
        if (navSyncSeqRef.current === seq) {
          urlBootstrappedRef.current = true;
        }
        return;
      }

      if (parsed.needsCanonicalize) {
        const canonical = buildAppRouteUrl(
          parsed.appMode,
          parsed.questId,
          window.location.pathname,
          window.location.search
        );
        window.history.replaceState(
          { appMode: parsed.appMode, activeQuestId: parsed.questId },
          "",
          canonical
        );
      }

      isApplyingPopstateRef.current = true;
      try {
        const questStore = useQuestStore.getState();
        if (parsed.appMode === "quest" && parsed.questId) {
          if (
            questStore.appMode !== "quest" ||
            questStore.activeQuestId !== parsed.questId
          ) {
            await questStore.startQuest(parsed.questId);
          }
        } else if (parsed.appMode === "free-lab") {
          if (questStore.appMode !== "free-lab") {
            await questStore.enterFreeLab();
          }
        } else if (questStore.appMode !== "campaign") {
          questStore.openCampaignHub();
        }
      } finally {
        if (navSyncSeqRef.current === seq) {
          urlBootstrappedRef.current = true;
          setTimeout(() => {
            if (navSyncSeqRef.current === seq) {
              isApplyingPopstateRef.current = false;
            }
          }, 0);
        }
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;

    const loadFromShareHash = (rawHash: string): boolean => {
      if (!rawHash || !rawHash.startsWith(SHARE_HASH_PREFIX)) return false;
      const decoded = decodeCircuitFromHash(rawHash);
      if (!decoded) return false;
      shareBootstrappedRef.current = true;
      const seq = ++navSyncSeqRef.current;
      isApplyingPopstateRef.current = true;
      void useQuestStore
        .getState()
        .enterFreeLab(decoded)
        .then(() => {
          if (cancelled || navSyncSeqRef.current !== seq) return;
          const nextUrl = buildAppRouteUrl(
            "free-lab",
            null,
            window.location.pathname,
            window.location.search
          );
          window.history.replaceState(
            { appMode: "free-lab", activeQuestId: null },
            "",
            nextUrl
          );
          urlBootstrappedRef.current = true;
          setTimeout(() => {
            if (navSyncSeqRef.current === seq) {
              isApplyingPopstateRef.current = false;
            }
          }, 0);
          showShareNotice(
            `Rangkaian "${decoded.name}" dimuat dari link berbagi!`
          );
        });
      return true;
    };

    if (!shareBootstrappedRef.current) {
      if (!loadFromShareHash(window.location.hash)) {
        const seq = ++navSyncSeqRef.current;
        void hydrateFromStorage().then(() => {
          if (cancelled || shareBootstrappedRef.current) return;
          void applyRouteFromLocation(seq, true);
        });
      }
    }

    const onHashChange = () => {
      loadFromShareHash(window.location.hash);
    };
    const onPopState = () => {
      if (loadFromShareHash(window.location.hash)) return;
      const seq = ++navSyncSeqRef.current;
      void applyRouteFromLocation(seq, false);
    };

    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("popstate", onPopState);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("popstate", onPopState);
    };
  }, [applyRouteFromLocation, hydrateFromStorage, showShareNotice]);

  // Sync in-app mode transitions to browser history (guarded against popstate feedback loops)
  useEffect(() => {
    if (!urlBootstrappedRef.current || isApplyingPopstateRef.current) return;
    const targetUrl = buildAppRouteUrl(
      appMode,
      activeQuestId,
      window.location.pathname,
      window.location.search
    );
    const currentUrl = window.location.pathname + window.location.search;
    if (targetUrl !== currentUrl) {
      window.history.pushState({ appMode, activeQuestId }, "", targetUrl);
    }
  }, [appMode, activeQuestId]);

  useEffect(() => {
    const syncOnline = () => setOnlineStatus(navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, [setOnlineStatus]);

  useEffect(() => {
    const mqCompact = window.matchMedia("(max-width: 1279px)");
    const mqMobile = window.matchMedia("(max-width: 767px)");
    const syncCompact = () => {
      setCompactViewport(mqCompact.matches);
    };
    const handleMobileChange = () => {
      setMobileViewport(mqMobile.matches);
      if (mqMobile.matches) {
        setLeftSidebarOpen(false);
        setRightDrawerOpen(false);
        setCodeDrawerOpen(false);
      }
    };
    syncCompact();
    handleMobileChange();
    mqCompact.addEventListener("change", syncCompact);
    mqMobile.addEventListener("change", handleMobileChange);
    return () => {
      mqCompact.removeEventListener("change", syncCompact);
      mqMobile.removeEventListener("change", handleMobileChange);
    };
  }, [
    setCompactViewport,
    setMobileViewport,
    setLeftSidebarOpen,
    setRightDrawerOpen,
    setCodeDrawerOpen,
  ]);

  // Global "/" shortcut opens LeftSidebar and focuses component search
  useEffect(() => {
    if (appMode === "campaign") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el?.isContentEditable ||
        Boolean(el?.closest?.(".cm-editor"))
      ) {
        return;
      }
      e.preventDefault();
      setLeftSidebarOpen(true);
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("rakitin:focus-search"));
      }, 20);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [appMode, setLeftSidebarOpen]);

  // Global Ctrl+K (opens unified Search+Command Palette inside workbench, or modal on Main Menu),
  // ? Shortcuts Modal, and custom triggers from FloatingActionRail / LeftSidebar
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShortcutsOpen(false);
        if (appMode === "campaign") {
          setCommandPaletteOpen((o) => !o);
        } else {
          setLeftSidebarOpen(true);
          setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent("rakitin:focus-search", {
                detail: { mode: "command" },
              })
            );
          }, 20);
        }
        return;
      }
      if (e.key === "?" && !mod && !e.altKey) {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          el?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        setCommandPaletteOpen(false);
        setShortcutsOpen((o) => !o);
      }
    };
    const onOpenPalette = () => {
      setShortcutsOpen(false);
      if (appMode === "campaign") {
        setCommandPaletteOpen(true);
      } else {
        setLeftSidebarOpen(true);
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("rakitin:focus-search", {
              detail: { mode: "command" },
            })
          );
        }, 20);
      }
    };
    const onOpenShortcuts = () => {
      setCommandPaletteOpen(false);
      setShortcutsOpen(true);
    };
    const onShareCircuit = () => {
      void handleShareActiveCircuit();
    };
    const onOpenTruthTable = () => {
      setCommandPaletteOpen(false);
      setShortcutsOpen(false);
      setTruthTableOpen(true);
    };
    window.addEventListener("keydown", onGlobalKey);
    window.addEventListener("rakitin:open-command-palette", onOpenPalette);
    window.addEventListener("rakitin:open-shortcuts", onOpenShortcuts);
    window.addEventListener("rakitin:share-circuit", onShareCircuit);
    window.addEventListener("rakitin:open-truth-table", onOpenTruthTable);
    return () => {
      window.removeEventListener("keydown", onGlobalKey);
      window.removeEventListener("rakitin:open-command-palette", onOpenPalette);
      window.removeEventListener("rakitin:open-shortcuts", onOpenShortcuts);
      window.removeEventListener("rakitin:share-circuit", onShareCircuit);
      window.removeEventListener("rakitin:open-truth-table", onOpenTruthTable);
    };
  }, [appMode, handleShareActiveCircuit, setLeftSidebarOpen]);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#E3E8EF] text-[#202124] dark:bg-[#0D0E10] dark:text-[#E3E3E3]">
      <BuzzerAudioController />
      <PlacementMistakeMonitor />
      <PlacementGuideModal />
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onShareLink={() => void handleShareActiveCircuit()}
      />
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      <TruthTableModal
        open={truthTableOpen}
        onClose={() => setTruthTableOpen(false)}
      />
      <AnimatePresence>
        {shareToast && (
          <motion.div
            key="share-circuit-toast"
            variants={FLOATING_TOAST_TOP}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={TOAST_SPRING}
            className="fixed top-14 left-1/2 z-[60] max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-full border border-[#81C995] bg-[#E6F4EA] px-4 py-1.5 text-center font-mono text-xs font-bold text-[#137333] shadow-lg dark:border-[#34A853]/50 dark:bg-[#133622] dark:text-[#81C995]"
          >
            {shareToast}
          </motion.div>
        )}
      </AnimatePresence>
      <TopHeader />

      <AnimatePresence mode="wait" initial={false}>
        {appMode === "campaign" ? (
          <motion.div
            key="campaign-mode"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FAST_FADE}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <CampaignHub />
            <FloatingActionRail />
          </motion.div>
        ) : (
          <motion.div
            key="workbench-mode"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FAST_FADE}
            className="relative flex min-h-0 flex-1 overflow-hidden p-1.5 sm:p-2"
          >
            <AnimatePresence>
              {(leftSidebarOpen || rightDrawerOpen || codeDrawerOpen) && (
                <motion.div
                  key="mobile-drawer-scrim"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={FAST_FADE}
                  className="fixed inset-0 z-[35] bg-[#202124]/40 backdrop-blur-[1px] md:hidden"
                  onClick={() => {
                    setLeftSidebarOpen(false);
                    setRightDrawerOpen(false);
                    setCodeDrawerOpen(false);
                  }}
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>
            <LeftSidebar />
            <main className="flex min-w-0 flex-1 flex-col gap-2 overflow-hidden">
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                <CircuitCanvas />
                <FloatingActionRail inCanvas />
              </div>
              <div className="g-panel-shadow flex shrink-0 flex-col overflow-hidden rounded-3xl border border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]">
                {appMode === "quest" && <QuestBanner embedded />}
                {appMode === "free-lab" && <FreeLabBar embedded />}
                <SafetyLogPanel embedded />
              </div>
            </main>
            <AiTutorDrawer />
            <McuCodeDrawer />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
