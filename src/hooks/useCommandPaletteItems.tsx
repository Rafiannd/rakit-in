"use client";

import React, { useMemo } from "react";
import { useTheme } from "next-themes";
import {
  Activity,
  Bot,
  Code2,
  Compass,
  CornerDownRight,
  Eye,
  FlaskConical,
  Home,
  Keyboard,
  Link2,
  Moon,
  Plus,
  Power,
  StickyNote,
  Sun,
  Table2,
  Wand2,
} from "lucide-react";
import { CATALOG_LIST } from "@/data/componentCatalog";
import { QUESTS } from "@/data/quests";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";

export interface PaletteItem {
  id: string;
  group: "Aksi Cepat" | "Tambah Komponen" | "Misi (Bab 1–4)";
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  badge?: string;
  run: () => void;
}

export function useCommandPaletteItems({
  onOpenShortcuts,
  onShareLink,
}: {
  onOpenShortcuts: () => void;
  onShareLink: () => void;
}): PaletteItem[] {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const masterPowerOn = useCircuitStore((s) => s.masterPowerOn);
  const xrayMode = useCircuitStore((s) => s.xrayMode);
  const showCurrentFlow = useCircuitStore((s) => s.showCurrentFlow);
  const wireRouteMode = useCircuitStore((s) => s.wireRouteMode);
  const rightDrawerOpen = useCircuitStore((s) => s.rightDrawerOpen);
  const setMasterPowerOn = useCircuitStore((s) => s.setMasterPowerOn);
  const toggleXrayMode = useCircuitStore((s) => s.toggleXrayMode);
  const toggleShowCurrentFlow = useCircuitStore((s) => s.toggleShowCurrentFlow);
  const toggleWireRouteMode = useCircuitStore((s) => s.toggleWireRouteMode);
  const tidyWires = useCircuitStore((s) => s.tidyWires);
  const addNote = useCircuitStore((s) => s.addNote);
  const toggleRightDrawer = useCircuitStore((s) => s.toggleRightDrawer);
  const addComponent = useCircuitStore((s) => s.addComponent);

  const appMode = useQuestStore((s) => s.appMode);
  const startQuest = useQuestStore((s) => s.startQuest);
  const enterFreeLab = useQuestStore((s) => s.enterFreeLab);
  const openCampaignHub = useQuestStore((s) => s.openCampaignHub);

  return useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: "act-power",
        group: "Aksi Cepat",
        title: masterPowerOn
          ? "Matikan Daya Utama (OFF)"
          : "Nyalakan Daya Utama (ON)",
        subtitle: "Kontrol suplai daya simulasi papan",
        keywords: "daya power supply on off listrik",
        icon: <Power className="h-4 w-4 text-[#34A853]" />,
        badge: masterPowerOn ? "ON" : "OFF",
        run: () => setMasterPowerOn(!masterPowerOn),
      },
      {
        id: "act-tidy-wires",
        group: "Aksi Cepat",
        title: "Rapikan Jalur Kabel Otomatis",
        subtitle: "Ubah semua kabel ke rute siku 90° bebas tumpang tindih",
        keywords: "rapikan kabel tidy wire route siku 90 orthogonal",
        icon: <Wand2 className="h-4 w-4 text-[#1A73E8]" />,
        run: () => {
          if (appMode === "campaign") {
            void enterFreeLab().then(() => {
              useCircuitStore.getState().tidyWires();
            });
          } else {
            tidyWires();
          }
        },
      },
      {
        id: "act-xray",
        group: "Aksi Cepat",
        title: xrayMode
          ? "Matikan Mode X-Ray Breadboard"
          : "Aktifkan Mode X-Ray Breadboard",
        subtitle: "Lihat jalur konduktor internal 5-lubang & rel daya",
        keywords: "xray x-ray jalur internal breadboard transparan",
        icon: <Eye className="h-4 w-4 text-[#F9AB00]" />,
        badge: xrayMode ? "AKTIF" : undefined,
        run: () => toggleXrayMode(),
      },
      {
        id: "act-flow",
        group: "Aksi Cepat",
        title: showCurrentFlow
          ? "Sembunyikan Animasi Arus"
          : "Tampilkan Animasi Arus",
        subtitle: "Toggle visualisasi partikel aliran arus di kabel",
        keywords: "arus flow elektron konvensional animasi kabel",
        icon: <Activity className="h-4 w-4 text-[#FBBC04]" />,
        run: () => toggleShowCurrentFlow(),
      },
      {
        id: "act-route",
        group: "Aksi Cepat",
        title: `Ganti Gaya Kabel (${wireRouteMode === "curved" ? "Lengkung → Siku 90°" : "Siku 90° → Lengkung"})`,
        subtitle: "Ubah rute rendering kabel di kanvas",
        keywords: "kabel wire route orthogonal lengkung siku",
        icon: <CornerDownRight className="h-4 w-4 text-[#5F6368]" />,
        run: () => toggleWireRouteMode(),
      },
      {
        id: "act-code-editor",
        group: "Aksi Cepat",
        title: "Buka Code Editor (Arduino & ESP32)",
        subtitle: "Tulis, verify & jalankan kode .ino langsung ke simulasi",
        keywords: "code editor koding arduino esp32 ino serial monitor",
        icon: <Code2 className="h-4 w-4 text-[#34A853]" />,
        run: () => {
          if (appMode === "campaign") {
            void enterFreeLab().then(() => {
              useCircuitStore.getState().setCodeDrawerOpen(true);
            });
          } else {
            useCircuitStore.getState().toggleCodeDrawer();
          }
        },
      },
      {
        id: "act-tutor",
        group: "Aksi Cepat",
        title: rightDrawerOpen
          ? "Tutup Panel Tutor AI"
          : "Buka Panel Tutor AI",
        subtitle: "Tanya asisten CBM Offline & Gemini Sokratik",
        keywords: "tutor ai bantuan chat diagnosis",
        icon: <Bot className="h-4 w-4 text-[#1A73E8]" />,
        run: () => {
          if (appMode === "campaign") {
            void enterFreeLab().then(() => {
              useCircuitStore.getState().setRightDrawerOpen(true);
            });
          } else {
            toggleRightDrawer();
          }
        },
      },
      {
        id: "act-theme",
        group: "Aksi Cepat",
        title: isDark
          ? "Ganti ke Light Mode (Terang)"
          : "Ganti ke Dark Mode (Gelap)",
        subtitle: "Ubah tampilan warna tema aplikasi",
        keywords: "tema theme dark light gelap terang mode",
        icon: isDark ? (
          <Sun className="h-4 w-4 text-[#FBBC04]" />
        ) : (
          <Moon className="h-4 w-4 text-[#1A73E8]" />
        ),
        run: () => setTheme(isDark ? "light" : "dark"),
      },
      {
        id: "act-share",
        group: "Aksi Cepat",
        title: "Salin Link Rangkaian (#circuit=)",
        subtitle: "Bagikan rangkaian aktif lewat URL tanpa file JSON",
        keywords: "share link url bagikan salin circuit",
        icon: <Link2 className="h-4 w-4 text-[#34A853]" />,
        run: () => onShareLink(),
      },
      {
        id: "act-truth-table",
        group: "Aksi Cepat",
        title: "Generator Tabel Kebenaran (Lab Bebas)",
        subtitle: "Simulasikan seluruh kombinasi input (00, 01, 10, 11) IC 74LS",
        keywords: "tabel kebenaran truth table gerbang logika 74ls simulasikan",
        icon: <Table2 className="h-4 w-4 text-[#1A73E8]" />,
        run: () => {
          if (appMode === "campaign") {
            void enterFreeLab().then(() => {
              window.dispatchEvent(new CustomEvent("rakitin:open-truth-table"));
            });
          } else {
            window.dispatchEvent(new CustomEvent("rakitin:open-truth-table"));
          }
        },
      },
      {
        id: "act-add-note",
        group: "Aksi Cepat",
        title: "Tambah Catatan Kanvas (Sticky Note)",
        subtitle: "Tambahkan label teks catatan langsung di kanvas Lab Bebas",
        keywords: "catatan sticky note anotasi teks label kanvas",
        icon: <StickyNote className="h-4 w-4 text-[#F9AB00]" />,
        run: () => {
          if (appMode === "campaign") {
            void enterFreeLab().then(() => {
              useCircuitStore.getState().addNote();
            });
          } else {
            addNote();
          }
        },
      },
      {
        id: "act-shortcuts",
        group: "Aksi Cepat",
        title: "Lihat Pintasan Keyboard & Panduan (?)",
        subtitle: "Daftar shortcut R, Del, Ctrl+Z, Shift+Tarik, Alt+Hover",
        keywords: "shortcut keyboard bantuan panduan ?",
        icon: <Keyboard className="h-4 w-4 text-[#EA4335]" />,
        run: () => onOpenShortcuts(),
      },
      {
        id: "act-freelab",
        group: "Aksi Cepat",
        title: "Masuk Mode Lab Bebas",
        subtitle: "Kanvas eksperimen bebas tanpa batas misi",
        keywords: "lab bebas free sandbox eksperimen",
        icon: <FlaskConical className="h-4 w-4 text-[#34A853]" />,
        run: () => void enterFreeLab(),
      },
      {
        id: "act-home",
        group: "Aksi Cepat",
        title: "Kembali ke Menu Utama (Daftar Misi)",
        subtitle: "Pilih bab atau lihat progres belajar",
        keywords: "menu utama home daftar misi campaign",
        icon: <Home className="h-4 w-4 text-[#5F6368]" />,
        run: () => openCampaignHub(),
      },
    ];

    const compItems: PaletteItem[] = CATALOG_LIST.map((def) => ({
      id: `comp-${def.type}`,
      group: "Tambah Komponen",
      title: `Tambah ${def.name}`,
      subtitle: def.description,
      keywords: `${def.name} ${def.shortName} ${def.type} ${def.chapter} ${def.category}`,
      icon: <Plus className="h-4 w-4 text-[#1A73E8]" />,
      badge: def.shortName,
      run: () => {
        if (appMode === "campaign") {
          void enterFreeLab().then(() => {
            useCircuitStore.getState().addComponent(def.type);
          });
        } else {
          addComponent(def.type);
        }
      },
    }));

    const questItems: PaletteItem[] = QUESTS.map((q) => ({
      id: `quest-${q.id}`,
      group: "Misi (Bab 1–4)",
      title: `${q.title}`,
      subtitle: q.subtitle,
      keywords: `${q.title} ${q.subtitle} ${q.chapterId} ${q.difficulty}`,
      icon: <Compass className="h-4 w-4 text-[#EA4335]" />,
      badge: q.chapterId.toUpperCase(),
      run: () => void startQuest(q.id),
    }));

    return [...actions, ...compItems, ...questItems];
  }, [
    addComponent,
    addNote,
    appMode,
    enterFreeLab,
    isDark,
    masterPowerOn,
    onOpenShortcuts,
    onShareLink,
    openCampaignHub,
    rightDrawerOpen,
    setMasterPowerOn,
    setTheme,
    showCurrentFlow,
    startQuest,
    tidyWires,
    toggleRightDrawer,
    toggleShowCurrentFlow,
    toggleWireRouteMode,
    toggleXrayMode,
    wireRouteMode,
    xrayMode,
  ]);
}
