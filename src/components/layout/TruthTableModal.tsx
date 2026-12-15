"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  RefreshCw,
  Table2,
  X,
} from "lucide-react";
import { generateTruthTable } from "@/engine/truthTableGenerator";
import {
  FAST_FADE,
  POPOVER_SPRING,
  SNAPPY_SPRING,
  TACTILE_TAP,
} from "@/lib/motion";
import { useCircuitStore } from "@/store/useCircuitStore";

export function TruthTableModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const project = useCircuitStore((s) => s.project);
  const loadLogicDemo = useCircuitStore((s) => s.loadLogicDemo);
  const [evalTick, setEvalTick] = useState(0);
  const [copied, setCopied] = useState(false);

  const table = useMemo(() => {
    void evalTick;
    if (!open) return null;
    return generateTruthTable(project);
  }, [open, project, evalTick]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleCopyText = async () => {
    if (!table || table.rows.length === 0) return;
    const header = [
      ...table.inputs.map((i) => i.key),
      "|",
      ...table.outputs.map((o) => o.label),
    ].join("\t");
    const body = table.rows.map((row) =>
      [
        ...row.inputBits.map(String),
        "|",
        ...table.outputs.map((o) => {
          const val = row.outputs[o.key]?.value;
          return val === 1 ? "1" : val === 0 ? "0" : "-";
        }),
      ].join("\t")
    );
    const full = `${project.name} — Tabel Kebenaran\n${header}\n${body.join("\n")}`;
    try {
      await navigator.clipboard.writeText(full);
    } catch {
      // Ignore restricted clipboard environments
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <AnimatePresence>
      {open && table && (
        <motion.div
          key="truth-table-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FAST_FADE}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/45 p-3 backdrop-blur-[2px] sm:p-4 dark:bg-black/65"
        >
          <motion.div
            key="truth-table-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={POPOVER_SPRING}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Generator Tabel Kebenaran"
            className="g-panel-shadow flex max-h-[calc(100dvh-24px)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#DADCE0] bg-white dark:border-[#3C4043] dark:bg-[#1E1F20]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#DADCE0] px-4 py-3 sm:px-5 dark:border-[#3C4043]">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1F334D] dark:text-[#8AB4F8]">
                  <Table2 className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-bold text-[#202124] sm:text-base dark:text-[#E8EAED]">
                    Generator Tabel Kebenaran
                  </h2>
                  <p className="truncate text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                    Simulasi otomatis seluruh kombinasi input Saklar &amp; Push Button
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <motion.button
                  type="button"
                  whileTap={TACTILE_TAP}
                  transition={SNAPPY_SPRING}
                  onClick={() => setEvalTick((t) => t + 1)}
                  title="Simulasikan ulang"
                  aria-label="Simulasikan ulang tabel kebenaran"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </motion.button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup Tabel Kebenaran"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#2E3033]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="rakit-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {table.truncatedNote && (
                <div className="mb-3 rounded-xl border border-[#FDE293] bg-[#FEF7E0] px-3 py-2 text-xs text-[#B06000] dark:border-[#F9AB00]/40 dark:bg-[#3D2E05]/60 dark:text-[#FDD663]">
                  {table.truncatedNote}
                </div>
              )}

              {table.errorMessage ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#DADCE0] bg-[#F8FAFD] px-4 py-7 text-center dark:border-[#3C4043] dark:bg-[#181A1D]">
                  <p className="max-w-md text-xs leading-relaxed text-[#5F6368] sm:text-sm dark:text-[#9AA0A6]">
                    {table.errorMessage}
                  </p>
                  <motion.button
                    type="button"
                    whileTap={TACTILE_TAP}
                    onClick={() => {
                      loadLogicDemo();
                      setEvalTick((t) => t + 1);
                    }}
                    className="g-btn inline-flex items-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 font-mono text-xs font-bold text-white shadow-sm hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314]"
                  >
                    Muat Demo 74LS08 (AND)
                  </motion.button>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Legend mapping A, B, C... */}
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {table.inputs.map((inp) => (
                      <span
                        key={inp.componentId}
                        className="inline-flex items-center gap-1 rounded-full border border-[#AECBFA] bg-[#E8F0FE] px-2.5 py-0.5 font-mono font-semibold text-[#174EA6] dark:border-[#8AB4F8]/40 dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                      >
                        <span className="font-bold">{inp.key}</span>
                        <span className="opacity-75">= {inp.label}</span>
                      </span>
                    ))}
                  </div>

                  {/* Responsive Truth Table */}
                  <div className="overflow-x-auto rounded-2xl border border-[#DADCE0] dark:border-[#3C4043]">
                    <table className="w-full border-collapse text-left font-mono text-xs">
                      <thead>
                        <tr className="border-b border-[#DADCE0] bg-[#F8FAFD] text-[11px] text-[#5F6368] uppercase dark:border-[#3C4043] dark:bg-[#242629] dark:text-[#9AA0A6]">
                          {table.inputs.map((inp) => (
                            <th
                              key={inp.componentId}
                              className="px-3 py-2 text-center font-bold text-[#1A73E8] dark:text-[#8AB4F8]"
                            >
                              {inp.key}
                            </th>
                          ))}
                          <th className="w-px bg-[#DADCE0] p-0 dark:bg-[#3C4043]" />
                          {table.outputs.map((out) => (
                            <th
                              key={out.key}
                              className="px-3 py-2 text-center font-bold text-[#137333] dark:text-[#81C995]"
                            >
                              {out.label}
                            </th>
                          ))}
                          <th className="px-3 py-2 text-center font-bold">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8EAED] dark:divide-[#2E3033]">
                        {table.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="bg-white transition-colors hover:bg-[#F8FAFD] dark:bg-[#1E1F20] dark:hover:bg-[#25272A]"
                          >
                            {row.inputBits.map((bit, bIdx) => (
                              <td key={bIdx} className="px-3 py-2 text-center">
                                <span
                                  className={`inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-1.5 font-bold ${
                                    bit === 1
                                      ? "bg-[#E8F0FE] text-[#174EA6] dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                                      : "bg-[#F1F3F4] text-[#5F6368] dark:bg-[#2E3033] dark:text-[#9AA0A6]"
                                  }`}
                                >
                                  {bit}
                                </span>
                              </td>
                            ))}
                            <td className="w-px bg-[#DADCE0] p-0 dark:bg-[#3C4043]" />
                            {table.outputs.map((out) => {
                              const cell = row.outputs[out.key];
                              const val = cell?.value;
                              return (
                                <td
                                  key={out.key}
                                  title={cell?.detail}
                                  className="px-3 py-2 text-center"
                                >
                                  {val === 1 ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 font-bold text-[#137333] dark:bg-[#133622] dark:text-[#81C995]">
                                      1 · HIGH
                                    </span>
                                  ) : val === 0 ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F3F4] px-2.5 py-0.5 font-semibold text-[#5F6368] dark:bg-[#2E3033] dark:text-[#9AA0A6]">
                                      0 · LOW
                                    </span>
                                  ) : (
                                    <span className="text-[#80868B]">Z / --</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-3 py-2 text-center">
                              {row.hasError ? (
                                <span
                                  title={row.errorSummary}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2 py-0.5 text-[10px] font-bold text-[#C5221F] dark:bg-[#4D1A17] dark:text-[#F28B82]"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  Cek
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-[#137333] dark:text-[#81C995]">
                                  OK
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DADCE0] bg-[#F8FAFD] px-4 py-2.5 sm:px-5 dark:border-[#3C4043] dark:bg-[#181A1D]">
              <span className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                Disimulasikan otomatis dengan Daya ON untuk setiap kombinasi input.
              </span>
              {table.rows.length > 0 && (
                <motion.button
                  type="button"
                  whileTap={TACTILE_TAP}
                  onClick={() => void handleCopyText()}
                  className={`g-btn inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-bold ${
                    copied
                      ? "border-[#81C995] bg-[#E6F4EA] text-[#137333] dark:border-[#34A853] dark:bg-[#133622] dark:text-[#81C995]"
                      : "border-[#DADCE0] bg-white text-[#202124] hover:border-[#AECBFA] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED]"
                  }`}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? "Tersalin!" : "Salin Tabel"}</span>
                </motion.button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
