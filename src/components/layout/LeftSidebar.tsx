"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Cpu,
  Gauge,
  Plus,
  Search,
  Sparkles,
  Star,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { SmoothCollapse } from "@/components/SmoothCollapse";
import {
  AvometerPanel,
  MistakeTrackerPanel,
  OscilloscopePanel,
} from "@/components/layout/BottomDock";
import {
  CATALOG_LIST,
  COMPONENT_CATALOG,
} from "@/data/componentCatalog";
import { getQuestById } from "@/data/quests";
import { useCommandPaletteItems } from "@/hooks/useCommandPaletteItems";
import {
  ICON_TAP,
  SNAPPY_SPRING,
  TACTILE_TAP,
} from "@/lib/motion";
import { playUiClick } from "@/lib/uiSound";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type {
  ComponentCategory,
  ComponentDefinition,
  ComponentType,
} from "@/types/circuit";

function renderComponentMiniGlyph(type: ComponentType) {
  if (type === "battery-9v") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="6" y="4" width="24" height="17" rx="3" fill="#202124" />
        <rect x="6" y="4" width="24" height="6" rx="2" fill="#F9AB00" />
        <circle cx="13" cy="3" r="2" fill="#9AA0A6" />
        <circle cx="23" cy="3" r="2" fill="#EA4335" />
        <text x="18" y="17" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="700" fontFamily="monospace">
          9V
        </text>
      </svg>
    );
  }
  if (type === "battery-aa") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="5" y="7" width="24" height="10" rx="2.5" fill="#1A73E8" />
        <rect x="20" y="7" width="9" height="10" rx="2" fill="#FBBC04" />
        <rect x="29" y="9.5" width="3" height="5" rx="1" fill="#9AA0A6" />
        <text x="13" y="14" textAnchor="middle" fill="#FFFFFF" fontSize="5.5" fontWeight="700" fontFamily="monospace">
          AA
        </text>
      </svg>
    );
  }
  if (type === "dc-supply") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="4" y="3" width="28" height="18" rx="4" fill="#202124" />
        <text x="18" y="14" textAnchor="middle" fill="#34A853" fontSize="7.5" fontWeight="700" fontFamily="monospace">
          5.0V
        </text>
      </svg>
    );
  }
  if (type === "resistor") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <line x1="2" y1="12" x2="9" y2="12" stroke="#9AA0A6" strokeWidth="2" />
        <line x1="27" y1="12" x2="34" y2="12" stroke="#9AA0A6" strokeWidth="2" />
        <rect x="9" y="7" width="18" height="10" rx="3" fill="#FDE293" stroke="#B06000" strokeWidth="1" />
        <rect x="13" y="7.5" width="2.5" height="9" fill="#D93025" />
        <rect x="18" y="7.5" width="2.5" height="9" fill="#795548" />
        <rect x="23" y="7.5" width="2" height="9" fill="#F9AB00" />
      </svg>
    );
  }
  if (type === "potentiometer") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <circle cx="18" cy="11" r="8.5" fill="#1A73E8" />
        <circle cx="18" cy="11" r="5" fill="#E8F0FE" />
        <line x1="18" y1="11" x2="22" y2="6.5" stroke="#174EA6" strokeWidth="2" strokeLinecap="round" />
        <line x1="13" y1="19" x2="13" y2="23" stroke="#9AA0A6" strokeWidth="1.6" />
        <line x1="18" y1="19" x2="18" y2="23" stroke="#9AA0A6" strokeWidth="1.6" />
        <line x1="23" y1="19" x2="23" y2="23" stroke="#9AA0A6" strokeWidth="1.6" />
      </svg>
    );
  }
  if (type === "led") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <circle cx="18" cy="10" r="7" fill="#EA4335" fillOpacity="0.92" />
        <circle cx="16" cy="8" r="2" fill="#FFFFFF" fillOpacity="0.7" />
        <line x1="15" y1="17" x2="15" y2="23" stroke="#9AA0A6" strokeWidth="1.8" />
        <line x1="21" y1="17" x2="21" y2="22" stroke="#9AA0A6" strokeWidth="1.8" />
      </svg>
    );
  }
  if (type === "slide-switch") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="6" y="7" width="24" height="10" rx="5" fill="#5F6368" />
        <circle cx="23" cy="12" r="4" fill="#34A853" />
      </svg>
    );
  }
  if (type === "push-button") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="9" y="5" width="18" height="14" rx="3" fill="#E8EAED" stroke="#9AA0A6" strokeWidth="1.2" />
        <circle cx="18" cy="12" r="4.8" fill="#EA4335" />
      </svg>
    );
  }
  if (type === "buzzer") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <circle cx="18" cy="12" r="9" fill="#202124" />
        <circle cx="18" cy="12" r="3" fill="#FBBC04" />
      </svg>
    );
  }
  if (type === "diode-1n4007") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <line x1="2" y1="12" x2="10" y2="12" stroke="#9AA0A6" strokeWidth="2" />
        <line x1="26" y1="12" x2="34" y2="12" stroke="#9AA0A6" strokeWidth="2" />
        <rect x="10" y="7" width="16" height="10" rx="2" fill="#202124" />
        <rect x="21" y="7" width="3" height="10" fill="#E8EAED" />
      </svg>
    );
  }
  if (type === "transistor-2n2222") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <path d="M 10 15 A 8 8 0 0 1 26 15 Z" fill="#202124" />
        <line x1="13" y1="15" x2="13" y2="22" stroke="#9AA0A6" strokeWidth="1.8" />
        <line x1="18" y1="15" x2="18" y2="22" stroke="#9AA0A6" strokeWidth="1.8" />
        <line x1="23" y1="15" x2="23" y2="22" stroke="#9AA0A6" strokeWidth="1.8" />
      </svg>
    );
  }
  if (type.startsWith("ic-74ls")) {
    const code = type.replace("ic-74ls", "");
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="6" y="5" width="24" height="14" rx="2" fill="#202124" />
        <circle cx="10" cy="12" r="1.5" fill="#9AA0A6" />
        <text x="20" y="14.2" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="700" fontFamily="monospace">
          {code}
        </text>
      </svg>
    );
  }
  if (type === "avo-probe") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="9" y="2" width="18" height="20" rx="3" fill="#FBBC04" />
        <rect x="12" y="5" width="12" height="6" rx="1" fill="#C3D3BC" />
        <circle cx="18" cy="16" r="3.5" fill="#202124" />
      </svg>
    );
  }
  if (type === "oscilloscope") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="4" y="3" width="28" height="18" rx="3" fill="#1E2229" stroke="#3C4043" strokeWidth="1.2" />
        <rect x="7" y="6" width="22" height="9" rx="1.5" fill="#0B1318" />
        <polyline points="8,12 12,12 14,8 20,8 22,12 28,12" fill="none" stroke="#F59E0B" strokeWidth="1.3" />
        <circle cx="12" cy="18" r="1.4" fill="#F59E0B" />
        <circle cx="24" cy="18" r="1.4" fill="#10B981" />
      </svg>
    );
  }
  if (type === "arduino-uno") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="4" y="3" width="28" height="18" rx="2.5" fill="#00878F" />
        <rect x="2" y="6" width="5" height="6" rx="1" fill="#CBD5E1" />
        <rect x="2" y="14" width="5" height="5" rx="1" fill="#1E293B" />
        <rect x="13" y="11" width="14" height="5" rx="1" fill="#1E293B" />
      </svg>
    );
  }
  if (type === "esp32-devkit") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="4" y="4" width="28" height="16" rx="2.5" fill="#1E2229" />
        <rect x="9" y="7" width="11" height="10" rx="1" fill="#CBD5E1" />
        <line x1="6" y1="8" x2="6" y2="16" stroke="#F59E0B" strokeWidth="1.5" />
      </svg>
    );
  }
  if (type === "servo-sg90") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="7" y="7" width="22" height="13" rx="2.5" fill="#2563EB" />
        <circle cx="22" cy="9" r="3" fill="#1E40AF" />
        <line x1="22" y1="9" x2="29" y2="4" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === "rgb-led") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <path d="M12 15 V10 A6 6 0 0 1 24 10 V15 Z" fill="#EC4899" />
        <line x1="13" y1="15" x2="13" y2="21" stroke="#EA4335" strokeWidth="1.6" />
        <line x1="16.5" y1="15" x2="16.5" y2="21" stroke="#3C4043" strokeWidth="1.6" />
        <line x1="20" y1="15" x2="20" y2="21" stroke="#34A853" strokeWidth="1.6" />
        <line x1="23.5" y1="15" x2="23.5" y2="21" stroke="#4285F4" strokeWidth="1.6" />
      </svg>
    );
  }
  if (type === "ldr") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <ellipse cx="18" cy="11" rx="9" ry="6" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
        <path d="M12 11 Q15 8 18 11 T24 11" fill="none" stroke="#B91C1C" strokeWidth="1.4" />
        <line x1="13" y1="16" x2="13" y2="21" stroke="#9AA0A6" strokeWidth="1.8" />
        <line x1="23" y1="16" x2="23" y2="21" stroke="#9AA0A6" strokeWidth="1.8" />
      </svg>
    );
  }
  if (type === "capacitor") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="12" y="4" width="12" height="13" rx="2" fill="#1E3A8A" />
        <rect x="20" y="5" width="3" height="11" fill="#E2E8F0" />
        <line x1="15" y1="17" x2="15" y2="22" stroke="#9AA0A6" strokeWidth="1.8" />
        <line x1="21" y1="17" x2="21" y2="22" stroke="#9AA0A6" strokeWidth="1.8" />
      </svg>
    );
  }
  if (type === "dc-motor") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <circle cx="18" cy="12" r="8" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.2" />
        <line x1="12" y1="12" x2="24" y2="12" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="18" cy="12" r="2.2" fill="#334155" />
      </svg>
    );
  }
  if (type === "seven-segment") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="8" y="3" width="20" height="18" rx="2.5" fill="#111827" />
        <line x1="14" y1="7" x2="22" y2="7" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="22" y1="8" x2="22" y2="16" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="14" y1="12" x2="22" y2="12" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="14" y1="17" x2="22" y2="17" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === "ultrasonic-hcsr04") {
    return (
      <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
        <rect x="4" y="5" width="28" height="12" rx="2" fill="#1D4ED8" />
        <circle cx="11" cy="11" r="4.2" fill="#E2E8F0" stroke="#64748B" strokeWidth="1" />
        <circle cx="25" cy="11" r="4.2" fill="#E2E8F0" stroke="#64748B" strokeWidth="1" />
        <line x1="13" y1="17" x2="13" y2="21" stroke="#9AA0A6" strokeWidth="1.5" />
        <line x1="18" y1="17" x2="18" y2="21" stroke="#9AA0A6" strokeWidth="1.5" />
        <line x1="23" y1="17" x2="23" y2="21" stroke="#9AA0A6" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 24" className="h-5 w-8 shrink-0">
      <rect x="3" y="4" width="30" height="16" rx="3" fill="#F8F9FA" stroke="#DADCE0" strokeWidth="1.5" />
      <line x1="6" y1="8" x2="30" y2="8" stroke="#EA4335" strokeWidth="1.2" />
      <line x1="6" y1="16" x2="30" y2="16" stroke="#4285F4" strokeWidth="1.2" />
      <line x1="6" y1="12" x2="30" y2="12" stroke="#DADCE0" strokeWidth="1" />
    </svg>
  );
}

const CONSOLIDATED_GROUPS: {
  id: string;
  label: string;
  accentHex: string;
  Icon: React.ComponentType<{ className?: string }>;
  categories: ComponentCategory[];
}[] = [
  {
    id: "power-passive",
    label: "DASAR & DAYA",
    accentHex: "#4285F4",
    Icon: Zap,
    categories: ["power", "passive"],
  },
  {
    id: "io-ic",
    label: "INPUT, OUTPUT & IC",
    accentHex: "#34A853",
    Icon: Cpu,
    categories: ["io", "active-ic"],
  },
  {
    id: "microcontrollers",
    label: "MIKROKONTROLER",
    accentHex: "#EA4335",
    Icon: Cpu,
    categories: ["microcontroller"],
  },
  {
    id: "board-meter",
    label: "PAPAN & ALAT UKUR",
    accentHex: "#F9AB00",
    Icon: Gauge,
    categories: ["breadboard", "instrument"],
  },
];

export function LeftSidebar() {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<"component" | "command">(
    "component"
  );
  const [cmdActiveIdx, setCmdActiveIdx] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [recentlyAddedType, setRecentlyAddedType] =
    useState<ComponentType | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const leftSidebarOpen = useCircuitStore((s) => s.leftSidebarOpen);
  const leftSidebarWidth = useCircuitStore((s) => s.leftSidebarWidth);
  const setLeftSidebarWidth = useCircuitStore((s) => s.setLeftSidebarWidth);
  const isCompactViewport = useCircuitStore((s) => s.isCompactViewport);
  const isMobileViewport = useCircuitStore((s) => s.isMobileViewport);
  const addComponent = useCircuitStore((s) => s.addComponent);
  const setLeftSidebarOpen = useCircuitStore((s) => s.setLeftSidebarOpen);
  const favoriteComponents = useCircuitStore((s) => s.favoriteComponents);
  const toggleFavoriteComponent = useCircuitStore(
    (s) => s.toggleFavoriteComponent
  );

  const appMode = useQuestStore((s) => s.appMode);
  const activeQuestId = useQuestStore((s) => s.activeQuestId);
  const soundEnabled = useQuestStore((s) => s.soundEnabled);
  const activeQuest = appMode === "quest" ? getQuestById(activeQuestId) : undefined;

  const commandPaletteItems = useCommandPaletteItems({
    onOpenShortcuts: () =>
      window.dispatchEvent(new CustomEvent("rakitin:open-shortcuts")),
    onShareLink: () =>
      window.dispatchEvent(new CustomEvent("rakitin:share-circuit")),
  });

  useEffect(() => {
    const onFocusSearch = (e: Event) => {
      const custom = e as CustomEvent<{ mode?: "component" | "command" }>;
      const requestedMode = custom.detail?.mode ?? "component";
      setSearchMode(requestedMode);
      setCmdActiveIdx(0);
      setSearchOpen(true);
      setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }, 30);
    };
    window.addEventListener("rakitin:focus-search", onFocusSearch);
    return () =>
      window.removeEventListener("rakitin:focus-search", onFocusSearch);
  }, []);

  const openSearchBar = () => {
    setSearchOpen(true);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
  };

  const closeSearchBar = () => {
    setQuery("");
    setSearchMode("component");
    setCmdActiveIdx(0);
    setSearchOpen(false);
  };

  const toggleSearchMode = () => {
    setSearchMode((prev) => (prev === "component" ? "command" : "component"));
    setCmdActiveIdx(0);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
  };

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = leftSidebarWidth;
    setIsResizing(true);

    const onMove = (moveEvt: PointerEvent) => {
      setLeftSidebarWidth(startW + (moveEvt.clientX - startX));
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const questRecommendedItems = useMemo(() => {
    if (!activeQuest || (searchMode === "component" && query.trim())) return [];
    return activeQuest.recommendedComponents
      .map((t) => COMPONENT_CATALOG[t])
      .filter((item): item is ComponentDefinition => Boolean(item));
  }, [activeQuest, query, searchMode]);

  const favoriteItems = useMemo(() => {
    const q = searchMode === "component" ? query.trim().toLowerCase() : "";
    return favoriteComponents
      .map((t) => COMPONENT_CATALOG[t])
      .filter((item): item is ComponentDefinition => {
        if (!item) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.chapter.toLowerCase().includes(q)
        );
      });
  }, [favoriteComponents, query, searchMode]);

  const filteredCommands = useMemo(() => {
    if (!searchOpen || searchMode !== "command") return [];
    const q = query.trim().toLowerCase();
    if (!q) return commandPaletteItems.slice(0, 20);
    const terms = q.split(/\s+/).filter(Boolean);
    return commandPaletteItems.filter((item) => {
      const hay =
        `${item.title} ${item.subtitle} ${item.keywords} ${item.group}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [commandPaletteItems, query, searchMode, searchOpen]);

  const safeCmdIdx =
    filteredCommands.length > 0
      ? Math.min(cmdActiveIdx, filteredCommands.length - 1)
      : 0;

  const filteredByGroup = useMemo(() => {
    const q = searchMode === "component" ? query.trim().toLowerCase() : "";
    return CONSOLIDATED_GROUPS.map((group) => {
      const catSet = new Set(group.categories);
      const items = CATALOG_LIST.filter((item) => {
        if (!catSet.has(item.category)) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.chapter.toLowerCase().includes(q)
        );
      });
      return { ...group, items };
    }).filter((group) => group.items.length > 0);
  }, [query, searchMode]);

  const handleQuickAddComponent = (item: ComponentDefinition) => {
    addComponent(item.type);
    playUiClick("snap", soundEnabled);
    setRecentlyAddedType(item.type);
    if (addedTimerRef.current) {
      clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = setTimeout(() => {
      setRecentlyAddedType(null);
    }, 900);
    if (isCompactViewport) setLeftSidebarOpen(false);
  };

  const renderComponentCard = (
    item: ComponentDefinition,
    highlighted = false,
    keyPrefix = ""
  ) => {
    const justAdded = recentlyAddedType === item.type;
    const isFav = favoriteComponents.includes(item.type);

    return (
      <div
        key={`${keyPrefix}${highlighted ? "rec-" : ""}${item.type}`}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("application/x-rakitin-component", item.type);
        }}
        onClick={() => {
          if (typeof window !== "undefined" && window.innerWidth < 768) {
            handleQuickAddComponent(item);
          }
        }}
        title={item.description}
        className={`g-btn group flex items-center gap-2 rounded-xl border border-b-2 px-2 py-2 shadow-xs cursor-pointer md:cursor-grab ${
          highlighted
            ? "border-[#AECBFA] border-b-[#8AB4F8] border-l-4 border-l-[#4285F4] bg-white hover:border-[#1A73E8] hover:bg-[#F8FAFD] dark:border-[#4285F4]/60 dark:border-b-[#174EA6] dark:border-l-[#8AB4F8] dark:bg-[#282A2C] dark:hover:border-[#8AB4F8] dark:hover:bg-[#303236]"
            : "border-[#DADCE0] border-b-[#CBD5E1] bg-white hover:border-[#1A73E8] hover:bg-[#F8FAFD] dark:border-[#3C4043] dark:border-b-[#131314] dark:bg-[#282A2C] dark:hover:border-[#8AB4F8] dark:hover:bg-[#303236]"
        }`}
      >
        {/* Bordered Mini SVG Box Left of Name */}
        <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg border border-[#DADCE0] bg-[#F8F9FA] dark:border-[#3C4043] dark:bg-[#1E1F20]">
          {renderComponentMiniGlyph(item.type)}
        </div>

        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#202124] dark:text-[#E8EAED]">
          {item.name}
        </span>

        {/* Small Star Favorite Pin Toggle */}
        <motion.button
          type="button"
          whileTap={ICON_TAP}
          onClick={(e) => {
            e.stopPropagation();
            const willPin = !isFav;
            toggleFavoriteComponent(item.type);
            playUiClick("toggle", soundEnabled);
            if (willPin) {
              setOpenGroups((prev) => ({ ...prev, favorites: true }));
            }
          }}
          className={`g-btn inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
            isFav
              ? "text-[#F9AB00] hover:bg-[#FEF7E0] dark:text-[#FDD663] dark:hover:bg-[#3D2E05]"
              : "text-[#9AA0A6] hover:bg-[#F1F3F4] hover:text-[#F9AB00] dark:text-[#5F6368] dark:hover:bg-[#35373B] dark:hover:text-[#FDD663]"
          }`}
          title={
            isFav
              ? `Hapus ${item.name} dari Favorit`
              : `Sematkan ${item.name} ke Favorit`
          }
          aria-label={
            isFav
              ? `Hapus ${item.name} dari Favorit`
              : `Tambahkan ${item.name} ke Favorit`
          }
          aria-pressed={isFav}
        >
          <Star
            className={`h-3.5 w-3.5 ${isFav ? "fill-[#FBBC04]" : ""}`}
          />
        </motion.button>

        <motion.button
          type="button"
          whileTap={ICON_TAP}
          transition={SNAPPY_SPRING}
          onClick={(e) => {
            e.stopPropagation();
            handleQuickAddComponent(item);
          }}
          className={`g-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
            justAdded
              ? "bg-[#1E8E3E] text-white dark:bg-[#34A853] dark:text-[#131314]"
              : "bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#1A73E8] hover:text-white dark:bg-[#1F334D] dark:text-[#8AB4F8] dark:hover:bg-[#8AB4F8] dark:hover:text-[#131314]"
          }`}
          title={`Tambah ${item.name}`}
          aria-label={`Tambah ${item.name}`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {justAdded ? (
              <motion.span
                key="check"
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={SNAPPY_SPRING}
              >
                <Check className="h-4 w-4" />
              </motion.span>
            ) : (
              <motion.span
                key="plus"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={SNAPPY_SPRING}
              >
                <Plus className="h-4 w-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    );
  };

  const asideStyle: React.CSSProperties = isMobileViewport
    ? {
        width: "min(86vw, 310px)",
        transform: leftSidebarOpen
          ? "translate3d(0, 0, 0)"
          : "translate3d(-110%, 0, 0)",
        opacity: leftSidebarOpen ? 1 : 0,
        pointerEvents: leftSidebarOpen ? "auto" : "none",
        transition:
          "transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out",
        willChange: "transform, opacity",
      }
    : {
        width: leftSidebarOpen ? leftSidebarWidth : 0,
        marginRight: leftSidebarOpen ? 8 : 0,
        opacity: leftSidebarOpen ? 1 : 0,
        borderWidth: leftSidebarOpen ? 1 : 0,
        pointerEvents: leftSidebarOpen ? "auto" : "none",
        transition: isResizing
          ? "none"
          : "width 300ms cubic-bezier(0.22, 1, 0.36, 1), margin-right 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out, border-width 300ms cubic-bezier(0.22, 1, 0.36, 1)",
        willChange: "width, opacity",
      };

  return (
    <aside
      inert={!leftSidebarOpen || undefined}
      aria-hidden={!leftSidebarOpen}
      style={asideStyle}
      className="g-panel-shadow fixed md:relative top-[54px] sm:top-[60px] md:top-0 bottom-2 md:bottom-0 left-2 md:left-0 z-40 md:z-auto shrink-0 flex overflow-hidden rounded-3xl border border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
      aria-label="Katalog Komponen Elektronika"
    >
      <div
        style={{
          width: isMobileViewport
            ? "min(86vw, 310px)"
            : Math.max(200, leftSidebarWidth - 8),
          transform:
            !isMobileViewport && !leftSidebarOpen
              ? "translate3d(-14px, 0, 0)"
              : "translate3d(0, 0, 0)",
          transition: isResizing
            ? "none"
            : "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "transform",
        }}
        className="flex h-full min-w-0 shrink-0 flex-col overflow-hidden"
      >
            {/* Header + Icon-Only Expandable Search */}
            <div className="border-b border-[#DADCE0] p-3 dark:border-[#3C4043]">
              <div className="flex items-center justify-between gap-1.5">
                <h2 className="font-mono text-sm font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
                  KOMPONEN
                </h2>
                <div className="flex items-center gap-1">
                  {!searchOpen && (
                    <motion.button
                      type="button"
                      whileTap={ICON_TAP}
                      onClick={openSearchBar}
                      className="g-btn inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DADCE0] bg-white text-[#5F6368] hover:border-[#1A73E8] hover:text-[#1A73E8] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:text-[#8AB4F8]"
                      title="Cari Komponen (/)"
                      aria-label="Buka Pencarian Komponen"
                    >
                      <Search className="h-4 w-4" />
                    </motion.button>
                  )}
                  {isCompactViewport && (
                    <button
                      type="button"
                      onClick={() => setLeftSidebarOpen(false)}
                      className="g-btn inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-white dark:text-[#9AA0A6] dark:hover:bg-[#282A2C]"
                      aria-label="Tutup katalog"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <SmoothCollapse open={searchOpen}>
                <div className="relative mt-2.5">
                  {searchMode === "command" ? (
                    <Terminal className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#1A73E8] dark:text-[#8AB4F8]" />
                  ) : (
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5F6368] dark:text-[#9AA0A6]" />
                  )}
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (searchMode === "command") setCmdActiveIdx(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        closeSearchBar();
                        return;
                      }
                      if (searchMode !== "command") return;
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        if (filteredCommands.length > 0) {
                          setCmdActiveIdx(
                            (i) => (i + 1) % filteredCommands.length
                          );
                        }
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        if (filteredCommands.length > 0) {
                          setCmdActiveIdx(
                            (i) =>
                              (i - 1 + filteredCommands.length) %
                              filteredCommands.length
                          );
                        }
                      } else if (
                        e.key === "Enter" &&
                        filteredCommands[safeCmdIdx]
                      ) {
                        e.preventDefault();
                        const cmd = filteredCommands[safeCmdIdx];
                        closeSearchBar();
                        cmd.run();
                      }
                    }}
                    placeholder={
                      searchMode === "command"
                        ? "Command Palette: aksi, misi..."
                        : "Cari komponen..."
                    }
                    className={`w-full rounded-full border bg-white py-1.5 pr-14 pl-9 text-sm text-[#202124] shadow-2xs placeholder:text-[#5F6368] focus:outline-none dark:bg-[#282A2C] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] ${
                      searchMode === "command"
                        ? "border-[#1A73E8] ring-2 ring-[#4285F4]/20 dark:border-[#8AB4F8]"
                        : "border-[#DADCE0] focus:border-[#1A73E8] dark:border-[#3C4043] dark:focus:border-[#8AB4F8]"
                    }`}
                  />
                  {/* Right-Side Arrow to Toggle Between Component Search & Command Palette */}
                  <button
                    type="button"
                    onClick={toggleSearchMode}
                    title={
                      searchMode === "component"
                        ? "Beralih ke Command Palette (Ctrl+K)"
                        : "Kembali ke Pencarian Komponen"
                    }
                    aria-label={
                      searchMode === "component"
                        ? "Ganti mode ke Command Palette"
                        : "Ganti mode ke Cari Komponen"
                    }
                    aria-pressed={searchMode === "command"}
                    className={`g-btn absolute top-1/2 right-7.5 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full transition-colors ${
                      searchMode === "command"
                        ? "bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                        : "text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#1A73E8] dark:text-[#9AA0A6] dark:hover:bg-[#35373B] dark:hover:text-[#8AB4F8]"
                    }`}
                  >
                    <motion.span
                      animate={{ rotate: searchMode === "command" ? 180 : 0 }}
                      transition={SNAPPY_SPRING}
                      className="inline-flex"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </motion.span>
                  </button>
                  <button
                    type="button"
                    onClick={closeSearchBar}
                    className="absolute top-1/2 right-2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
                    aria-label="Tutup pencarian"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </SmoothCollapse>

              <p className="mt-1 text-xs text-[#5F6368] md:hidden dark:text-[#9AA0A6]">
                Ketuk komponen untuk menambahkan ke papan
              </p>
            </div>

            {/* Unified Catalog List OR Embedded Command Palette List */}
            {searchOpen && searchMode === "command" ? (
              <div
                className="rakit-scroll min-h-[120px] flex-1 space-y-1 overflow-y-auto p-2.5"
                role="listbox"
                aria-label="Hasil Command Palette"
              >
                <div className="mb-1 flex items-center justify-between px-1 font-mono text-[10px] font-bold tracking-wider text-[#1A73E8] uppercase dark:text-[#8AB4F8]">
                  <span>COMMAND PALETTE</span>
                  <span className="text-[#5F6368] dark:text-[#9AA0A6]">↑↓ Enter</span>
                </div>
                {filteredCommands.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#80868B]">
                    Tidak ada perintah cocok dengan &ldquo;{query}&rdquo;.
                  </p>
                ) : (
                  filteredCommands.map((cmd, idx) => {
                    const isActive = idx === safeCmdIdx;
                    const prevGroup =
                      idx > 0 ? filteredCommands[idx - 1].group : null;
                    const showHeader = cmd.group !== prevGroup;
                    return (
                      <React.Fragment key={cmd.id}>
                        {showHeader && (
                          <p className="px-1.5 pt-2 pb-0.5 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                            {cmd.group}
                          </p>
                        )}
                        <button
                          type="button"
                          onMouseEnter={() => setCmdActiveIdx(idx)}
                          onClick={() => {
                            closeSearchBar();
                            cmd.run();
                          }}
                          className={`g-btn flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                            isActive
                              ? "border-[#AECBFA] bg-[#E8F0FE] text-[#174EA6] dark:border-[#4285F4]/60 dark:bg-[#1F334D] dark:text-[#D3E3FD]"
                              : "border-[#DADCE0] bg-white text-[#202124] hover:bg-[#F8F9FA] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:hover:bg-[#303236]"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#DADCE0] bg-[#F8F9FA] dark:border-[#3C4043] dark:bg-[#1E1F20]">
                              {cmd.icon}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold">
                                {cmd.title}
                              </span>
                              <span className="block truncate text-[10px] opacity-75">
                                {cmd.subtitle}
                              </span>
                            </span>
                          </span>
                          {cmd.badge && (
                            <span className="shrink-0 rounded-full border border-[#DADCE0] bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold dark:border-[#3C4043] dark:bg-[#1E1F20]">
                              {cmd.badge}
                            </span>
                          )}
                        </button>
                      </React.Fragment>
                    );
                  })
                )}
              </div>
            ) : (
            <div className="rakit-scroll min-h-[120px] flex-1 space-y-3 overflow-y-auto p-2.5">
              {questRecommendedItems.length > 0 && (
                <section>
                  <div className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-bold tracking-wider text-[#1A73E8] uppercase dark:text-[#8AB4F8]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>MISI INI</span>
                  </div>
                  <div className="space-y-1.5">
                    {questRecommendedItems.map((item) =>
                      renderComponentCard(item, true, "rec-")
                    )}
                  </div>
                </section>
              )}

              {/* Favorit Sub-Menu (Star-only logo, keeps original category copies intact) */}
              {(!query.trim() || favoriteItems.length > 0) && (() => {
                const isFavOpen =
                  Boolean(query.trim()) ||
                  (openGroups["favorites"] ?? favoriteItems.length > 0);
                return (
                  <section>
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      onClick={() =>
                        setOpenGroups((prev) => ({
                          ...prev,
                          favorites: !isFavOpen,
                        }))
                      }
                      aria-expanded={isFavOpen}
                      className="g-btn flex w-full items-center justify-between gap-2 rounded-xl border border-[#DADCE0] border-b-2 border-b-[#CBD5E1] bg-white px-2.5 py-2.5 text-left shadow-2xs hover:border-[#F9AB00]/70 hover:bg-[#FFFDF5] dark:border-[#3C4043] dark:border-b-[#131314] dark:bg-[#282A2C] dark:hover:border-[#FDD663]/60 dark:hover:bg-[#303236]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: "#F9AB00" }}
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white shadow-[0_1.5px_0_rgba(0,0,0,0.2)]"
                        >
                          <Star className="h-3.5 w-3.5 fill-current" />
                        </span>
                        <span className="truncate font-mono text-xs leading-none font-bold tracking-wide text-[#202124] uppercase dark:text-[#E8EAED]">
                          FAVORIT
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-full bg-[#EEF2F6] px-2 py-0.5 font-mono text-[11px] font-bold text-[#5F6368] dark:bg-[#1E1F20] dark:text-[#9AA0A6]">
                          {favoriteItems.length}
                        </span>
                        <motion.span
                          animate={{ rotate: isFavOpen ? 90 : 0 }}
                          transition={SNAPPY_SPRING}
                          className="inline-flex text-[#5F6368] dark:text-[#9AA0A6]"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </motion.span>
                      </span>
                    </motion.button>

                    <SmoothCollapse open={isFavOpen}>
                      <div className="mt-1.5 space-y-1.5">
                        {favoriteItems.length > 0 ? (
                          favoriteItems.map((item) =>
                            renderComponentCard(item, false, "fav-")
                          )
                        ) : (
                          <p className="rounded-xl border border-dashed border-[#DADCE0] bg-white/70 px-3 py-2 text-center text-[11px] text-[#5F6368] dark:border-[#3C4043] dark:bg-[#282A2C]/60 dark:text-[#9AA0A6]">
                            Klik ikon ★ pada komponen untuk menambah ke Favorit.
                          </p>
                        )}
                      </div>
                    </SmoothCollapse>
                  </section>
                );
              })()}

              {filteredByGroup.map((group) => {
                const isGroupOpen =
                  Boolean(query.trim()) ||
                  (openGroups[group.id] ?? (appMode !== "quest"));
                const GroupIcon = group.Icon;

                return (
                  <section key={group.id}>
                    <motion.button
                      type="button"
                      whileTap={TACTILE_TAP}
                      onClick={() =>
                        setOpenGroups((prev) => ({
                          ...prev,
                          [group.id]: !isGroupOpen,
                        }))
                      }
                      aria-expanded={isGroupOpen}
                      className="g-btn flex w-full items-center justify-between gap-2 rounded-xl border border-[#DADCE0] border-b-2 border-b-[#CBD5E1] bg-white px-2.5 py-2.5 text-left shadow-2xs hover:border-[#1A73E8]/60 hover:bg-[#F8FAFD] dark:border-[#3C4043] dark:border-b-[#131314] dark:bg-[#282A2C] dark:hover:border-[#8AB4F8]/60 dark:hover:bg-[#303236]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: group.accentHex }}
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white shadow-[0_1.5px_0_rgba(0,0,0,0.2)]"
                        >
                          <GroupIcon className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate font-mono text-xs leading-none font-bold tracking-wide text-[#202124] uppercase dark:text-[#E8EAED]">
                          {group.label}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-full bg-[#EEF2F6] px-2 py-0.5 font-mono text-[11px] font-bold text-[#5F6368] dark:bg-[#1E1F20] dark:text-[#9AA0A6]">
                          {group.items.length}
                        </span>
                        <motion.span
                          animate={{ rotate: isGroupOpen ? 90 : 0 }}
                          transition={SNAPPY_SPRING}
                          className="inline-flex text-[#5F6368] dark:text-[#9AA0A6]"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </motion.span>
                      </span>
                    </motion.button>

                    <SmoothCollapse open={isGroupOpen}>
                      <div className="mt-1.5 space-y-1.5">
                        {group.items.map((item) =>
                          renderComponentCard(item, false, `cat-${group.id}-`)
                        )}
                      </div>
                    </SmoothCollapse>
                  </section>
                );
              })}

              {filteredByGroup.length === 0 && (
                <p className="py-6 text-center text-sm text-[#80868B]">
                  Tidak ditemukan.
                </p>
              )}
            </div>
            )}

            {/* Unified Avometer, Oscilloscope & Kesalahan Docked Below Component Menu */}
            <AvometerPanel />
            <OscilloscopePanel />
            <MistakeTrackerPanel />
          </div>

          {/* Right-edge Resize Handle (resizes Komponen, Avometer & Kesalahan width together) */}
          <div
            onPointerDown={handleStartResize}
            onDoubleClick={() => setLeftSidebarWidth(280)}
            title="Seret untuk mengatur lebar Menu Komponen, Avometer & Kesalahan (klik 2× untuk reset)"
            className="hidden md:flex w-2 shrink-0 cursor-col-resize items-center justify-center hover:bg-[#1A73E8]/15 dark:hover:bg-[#8AB4F8]/15"
          >
            <span className="h-10 w-0.5 rounded-full bg-[#CBD5E1] dark:bg-[#3C4043]" />
          </div>
        </aside>
  );
}
