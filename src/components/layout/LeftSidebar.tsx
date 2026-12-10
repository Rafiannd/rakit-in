"use client";

import React, { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { CATALOG_CATEGORIES, CATALOG_LIST } from "@/data/componentCatalog";
import { useCircuitStore } from "@/store/useCircuitStore";

export function LeftSidebar() {
  const [query, setQuery] = useState("");
  const leftSidebarOpen = useCircuitStore((s) => s.leftSidebarOpen);
  const isCompactViewport = useCircuitStore((s) => s.isCompactViewport);
  const addComponent = useCircuitStore((s) => s.addComponent);
  const setLeftSidebarOpen = useCircuitStore((s) => s.setLeftSidebarOpen);

  const filteredByCategory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATALOG_CATEGORIES.map((cat) => {
      const items = CATALOG_LIST.filter((item) => {
        if (item.category !== cat.id) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.chapter.toLowerCase().includes(q)
        );
      });
      return { ...cat, items };
    }).filter((cat) => cat.items.length > 0);
  }, [query]);

  if (!leftSidebarOpen) return null;

  return (
    <aside
      className="fixed md:relative top-14 md:top-0 bottom-0 left-0 z-30 md:z-auto shadow-2xl md:shadow-none shrink-0 flex w-64 sm:w-72 flex-col border-r border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#1E293B]"
      aria-label="Katalog Komponen Elektronika"
    >
      {/* Header + Search */}
      <div className="border-b border-[#E2E8F0] p-3 dark:border-[#334155]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Katalog Komponen
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Seret ke kanvas atau ketuk +
            </p>
          </div>
          {isCompactViewport && (
            <button
              type="button"
              onClick={() => setLeftSidebarOpen(false)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Tutup katalog"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari resistor, LED, 74LS..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-100"
          />
        </div>
      </div>

      {/* Component List */}
      <div className="rakit-scroll flex-1 space-y-4 overflow-y-auto p-3">
        {filteredByCategory.map((group) => (
          <section key={group.id}>
            <div className="mb-1.5 flex items-baseline justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {group.label}
              </h3>
              <span className="text-[10px] text-slate-400">{group.subtitle}</span>
            </div>

            <div className="space-y-1.5">
              {group.items.map((item) => (
                <div
                  key={item.type}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-rakitin-component",
                      item.type
                    );
                  }}
                  className="group flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 transition hover:border-blue-300 hover:bg-blue-50/60 dark:border-[#334155] dark:bg-[#0F172A]/70 dark:hover:border-blue-700 dark:hover:bg-slate-800"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {item.name}
                      </span>
                      <span className="shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {item.chapter}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      addComponent(item.type);
                      if (isCompactViewport) setLeftSidebarOpen(false);
                    }}
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 shadow-xs ring-1 ring-slate-200 transition hover:bg-blue-600 hover:text-white dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-600 dark:hover:bg-blue-600 dark:hover:text-white"
                    title={`Tambah ${item.name} ke kanvas`}
                    aria-label={`Tambah ${item.name}`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        ))}

        {filteredByCategory.length === 0 && (
          <p className="py-6 text-center text-xs text-slate-400">
            Komponen tidak ditemukan.
          </p>
        )}
      </div>
    </aside>
  );
}
