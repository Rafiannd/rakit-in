"use client";

import React, { useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useIsClient } from "@/lib/useIsClient";
import {
  Bot,
  ChevronDown,
  Download,
  HardDrive,
  Menu,
  Moon,
  Power,
  RotateCcw,
  Sun,
  Upload,
} from "lucide-react";
import { RakitLogo } from "@/components/RakitLogo";
import {
  downloadProjectJson,
  parseImportedProjectJson,
} from "@/lib/storage";
import { useCircuitStore } from "@/store/useCircuitStore";

export function TopHeader() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useIsClient();
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const project = useCircuitStore((s) => s.project);
  const masterPowerOn = useCircuitStore((s) => s.masterPowerOn);
  const leftSidebarOpen = useCircuitStore((s) => s.leftSidebarOpen);
  const rightDrawerOpen = useCircuitStore((s) => s.rightDrawerOpen);
  const lastSavedAt = useCircuitStore((s) => s.lastSavedAt);

  const setMasterPowerOn = useCircuitStore((s) => s.setMasterPowerOn);
  const toggleLeftSidebar = useCircuitStore((s) => s.toggleLeftSidebar);
  const toggleRightDrawer = useCircuitStore((s) => s.toggleRightDrawer);
  const loadProjectData = useCircuitStore((s) => s.loadProjectData);
  const resetToStarter = useCircuitStore((s) => s.resetToStarter);
  const loadLogicDemo = useCircuitStore((s) => s.loadLogicDemo);

  const isDark = mounted && resolvedTheme === "dark";

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3200);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedProjectJson(text);
      loadProjectData(imported);
      showNotice(`Proyek "${imported.name}" berhasil dimuat.`);
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : "Gagal mengimpor file JSON."
      );
    }
  };

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#FFFFFF] px-2.5 sm:px-4 dark:border-[#334155] dark:bg-[#1E293B]">
      {/* Left: Sidebar toggle + Logo + Tagline */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleLeftSidebar}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border transition ${
            leftSidebarOpen
              ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          }`}
          title="Tampilkan/Sembunyikan Katalog Komponen"
          aria-label="Toggle Katalog Komponen"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <RakitLogo
            size={32}
            className="h-8 w-8 shrink-0 rounded-lg shadow-sm dark:border dark:border-slate-700"
          />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                Rakit.in
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <HardDrive className="h-3 w-3" />
                {lastSavedAt ? "Offline Siap" : "Memuat..."}
              </span>
            </div>
            <p className="hidden sm:block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Main &amp; Belajar Elektronika
            </p>
          </div>
        </div>
      </div>

      {/* Center: Project / Preset selector + Master Power Switch */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setPresetMenuOpen((o) => !o)}
            className="inline-flex min-h-[44px] max-w-[155px] sm:max-w-[260px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
            title="Pilih rangkaian contoh atau reset starter"
          >
            <span className="truncate">{project.name}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
          </button>

          {presetMenuOpen && (
            <div className="absolute left-0 top-12 z-40 w-64 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl dark:border-[#334155] dark:bg-[#1E293B]">
              <button
                type="button"
                onClick={() => {
                  resetToStarter();
                  setPresetMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5 text-blue-600" />
                <div>
                  <p className="font-semibold">Starter: LED + Resistor + Saklar</p>
                  <p className="text-[10px] text-slate-500">Bab 1 • Siap langsung diuji</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  loadLogicDemo();
                  setPresetMenuOpen(false);
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Bot className="h-3.5 w-3.5 text-emerald-600" />
                <div>
                  <p className="font-semibold">Bab 2: Gerbang AND (74LS08)</p>
                  <p className="text-[10px] text-slate-500">IC TTL + Pull-down 1 kΩ</p>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Master Supply Power Toggle */}
        <button
          type="button"
          onClick={() => setMasterPowerOn(!masterPowerOn)}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
            masterPowerOn
              ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
              : "border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          }`}
          title="Saklar Daya Utama (Matikan untuk mengukur hambatan Ω dengan Avometer)"
        >
          <Power className="h-4 w-4" />
          <span className="hidden md:inline">
            {masterPowerOn ? "Daya ON" : "Daya OFF"}
          </span>
        </button>
      </div>

      {/* Right: Export/Import JSON + Theme Toggle + AI Drawer Toggle */}
      <div className="flex items-center gap-1 sm:gap-1.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => downloadProjectJson(project)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#334155] dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          title="Ekspor proyek ke file .json"
          aria-label="Ekspor proyek JSON"
        >
          <Download className="h-4 w-4" />
          <span className="hidden lg:inline">Ekspor</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#334155] dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          title="Impor proyek dari file .json"
          aria-label="Impor proyek JSON"
        >
          <Upload className="h-4 w-4" />
          <span className="hidden lg:inline">Impor</span>
        </button>

        <button
          type="button"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 dark:border-[#334155] dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
          title={isDark ? "Ganti ke Light Mode" : "Ganti ke Dark Mode Soft Slate"}
          aria-label="Toggle tema terang dan gelap"
        >
          {mounted ? (
            isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4 opacity-50" />
          )}
        </button>

        <button
          type="button"
          onClick={toggleRightDrawer}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
            rightDrawerOpen
              ? "border-blue-200 bg-blue-600 text-white"
              : "border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 dark:border-[#334155] dark:bg-slate-800 dark:text-slate-200"
          }`}
          title="Buka/Tutup Panel Tutor AI (Fase 2)"
          aria-label="Toggle Panel Tutor AI"
        >
          <Bot className="h-4 w-4" />
          <span className="hidden md:inline">Tutor AI</span>
        </button>
      </div>

      {/* Transient import/export feedback toast */}
      {statusMessage && (
        <div className="absolute top-16 right-4 z-50 rounded-xl border border-blue-200 bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
          {statusMessage}
        </div>
      )}
    </header>
  );
}
