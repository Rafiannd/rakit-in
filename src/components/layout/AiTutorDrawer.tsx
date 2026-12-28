"use client";

import React, { useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Lightbulb,
  Send,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { getQuestById } from "@/data/quests";
import { analyzeCircuitWithCbm } from "@/engine/cbmTutor";
import {
  GENTLE_SPRING,
  ICON_TAP,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
} from "@/lib/motion";
import {
  parseTutorRichBlocks,
  renderLatexToHtml,
  type TutorInlineNode,
} from "@/lib/tutorMath";
import { useIsClient } from "@/lib/useIsClient";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type { QuestDefinition } from "@/types/quest";

export function getQuickPromptsForContext(
  activeQuest: QuestDefinition | null,
  hasMcuOnCanvas: boolean,
  hasCodeErrors: boolean
): string[] {
  if (hasCodeErrors) {
    return ["Kenapa kode error?", "Cek pin MCU", "Langkah lanjut"];
  }
  if (activeQuest) {
    switch (activeQuest.chapterId) {
      case "bab-1":
        return ["LED mati?", "Rumus resistor LED", "Cara ukur Avometer"];
      case "bab-2":
        return ["Pin IC 74LS", "Kenapa pull-down?", "Cek output logika"];
      case "bab-3":
        return ["Arah Dioda 1N4007?", "Kaki E-B-C 2N2222", "Rumus resistor basis"];
      case "bab-4":
        return ["Cek kode & pin", "Rumus PWM / ADC", "Kenapa tidak merespons?"];
      default:
        break;
    }
  }
  if (hasMcuOnCanvas) {
    return ["Cek kode & pin", "Rumus PWM / ADC", "Rumus resistor LED"];
  }
  return ["LED mati?", "Rumus resistor LED", "Cara ukur Avometer"];
}

function renderInlineNodes(
  nodes: TutorInlineNode[],
  keyPrefix: string
): React.ReactNode {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case "text":
        return <React.Fragment key={key}>{node.content}</React.Fragment>;
      case "code":
        return (
          <code
            key={key}
            className="rounded bg-slate-200/80 px-1 py-0.5 font-mono text-xs dark:bg-slate-800"
          >
            {node.content}
          </code>
        );
      case "math-inline":
        return (
          <span
            key={key}
            data-tutor-math="inline"
            className="inline-block align-middle"
            dangerouslySetInnerHTML={{
              __html: renderLatexToHtml(node.content, false),
            }}
          />
        );
      case "strong":
        return (
          <strong key={key} className="font-bold">
            {renderInlineNodes(node.children, key)}
          </strong>
        );
      case "em":
        return (
          <em key={key} className="italic">
            {renderInlineNodes(node.children, key)}
          </em>
        );
    }
  });
}

function renderFormattedText(text: string): React.ReactNode {
  const blocks = parseTutorRichBlocks(text);
  return blocks.map((block, bIdx) => {
    if (block.type === "math-block") {
      return (
        <div
          key={`mb-${bIdx}`}
          data-tutor-math="block"
          className="my-2 overflow-x-auto rounded-xl border border-[#DADCE0]/70 bg-[#F8FAFD] px-3 py-2 text-center dark:border-[#3C4043]/70 dark:bg-[#181A1D]"
          dangerouslySetInnerHTML={{
            __html: renderLatexToHtml(block.content, true),
          }}
        />
      );
    }
    return (
      <React.Fragment key={`tb-${bIdx}`}>
        {block.richLines.map((rl, lIdx) => {
          const key = `tb-${bIdx}-l-${lIdx}`;
          const content = renderInlineNodes(rl.nodes, key);

          if (rl.heading) {
            return (
              <div
                key={key}
                className="mt-1.5 mb-0.5 font-bold text-[#202124] dark:text-[#E8EAED]"
              >
                {content}
              </div>
            );
          }

          if (rl.quoted || rl.bullet) {
            const inner = rl.bullet ? (
              <div className="flex items-start gap-1.5">
                <span
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 font-bold text-[#1A73E8] dark:text-[#8AB4F8]"
                >
                  •
                </span>
                <span className="min-w-0 flex-1">{content}</span>
              </div>
            ) : (
              <div>{content}</div>
            );

            if (rl.quoted) {
              return (
                <div
                  key={key}
                  className="my-0.5 border-l-2 border-[#1A73E8]/50 pl-2.5 text-[#3C4043] dark:border-[#8AB4F8]/50 dark:text-[#BDC1C6]"
                >
                  {inner}
                </div>
              );
            }

            return (
              <div key={key} className="my-0.5">
                {inner}
              </div>
            );
          }

          return (
            <React.Fragment key={key}>
              {content}
              {lIdx < block.richLines.length - 1 && <br />}
            </React.Fragment>
          );
        })}
      </React.Fragment>
    );
  });
}

export function AiTutorDrawer() {
  const mounted = useIsClient();
  const [input, setInput] = useState("");
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const rightDrawerOpen = useCircuitStore((s) => s.rightDrawerOpen);
  const setRightDrawerOpen = useCircuitStore((s) => s.setRightDrawerOpen);
  const rightDrawerWidth = useCircuitStore((s) => s.rightDrawerWidth);
  const setRightDrawerWidth = useCircuitStore((s) => s.setRightDrawerWidth);
  const isMobileViewport = useCircuitStore((s) => s.isMobileViewport);
  const project = useCircuitStore((s) => s.project);
  const simulation = useCircuitStore((s) => s.simulation);
  const codeDiagnostics = useCircuitStore((s) => s.codeDiagnostics);
  const [isResizing, setIsResizing] = useState(false);

  const activeQuestId = useQuestStore((s) => s.activeQuestId);
  const validationResult = useQuestStore((s) => s.validationResult);
  const tutorMessages = useQuestStore((s) => s.tutorMessages);
  const tutorLoading = useQuestStore((s) => s.tutorLoading);
  const isOnline = useQuestStore((s) => s.isOnline);
  const effectiveOnline = mounted ? isOnline : true;
  const geminiStatus = useQuestStore((s) => s.geminiStatus);
  const askTutor = useQuestStore((s) => s.askTutor);
  const requestCbmHint = useQuestStore((s) => s.requestCbmHint);
  const clearTutorMessages = useQuestStore((s) => s.clearTutorMessages);

  const activeQuest = getQuestById(activeQuestId) ?? null;
  const hasMcuOnCanvas = project.components.some(
    (c) => c.type === "arduino-uno" || c.type === "esp32-devkit"
  );
  const hasCodeErrors = codeDiagnostics.some((d) => d.severity === "error");
  const quickPrompts = useMemo(
    () =>
      getQuickPromptsForContext(activeQuest, hasMcuOnCanvas, hasCodeErrors),
    [activeQuest, hasMcuOnCanvas, hasCodeErrors]
  );

  const cbmDiagnosis = useMemo(
    () =>
      analyzeCircuitWithCbm(project, simulation, activeQuest, validationResult),
    [project, simulation, activeQuest, validationResult]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || tutorLoading) return;
    setInput("");
    await askTutor(q);
    setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  const handleQuickPrompt = async (prompt: string) => {
    if (tutorLoading) return;
    await askTutor(prompt);
    setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = rightDrawerWidth;
    setIsResizing(true);

    const onMove = (moveEvt: PointerEvent) => {
      setRightDrawerWidth(startW + (startX - moveEvt.clientX));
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

  const asideStyle: React.CSSProperties = isMobileViewport
    ? {
        width: "min(92vw, 350px)",
        transform: rightDrawerOpen
          ? "translate3d(0, 0, 0)"
          : "translate3d(110%, 0, 0)",
        opacity: rightDrawerOpen ? 1 : 0,
        pointerEvents: rightDrawerOpen ? "auto" : "none",
        transition:
          "transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out",
        willChange: "transform, opacity",
      }
    : {
        width: rightDrawerOpen ? rightDrawerWidth : 0,
        marginLeft: rightDrawerOpen ? 8 : 0,
        opacity: rightDrawerOpen ? 1 : 0,
        borderWidth: rightDrawerOpen ? 1 : 0,
        pointerEvents: rightDrawerOpen ? "auto" : "none",
        transition: isResizing
          ? "none"
          : "width 300ms cubic-bezier(0.22, 1, 0.36, 1), margin-left 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out, border-width 300ms cubic-bezier(0.22, 1, 0.36, 1)",
        willChange: "width, opacity",
      };

  return (
    <aside
      inert={!rightDrawerOpen || undefined}
      aria-hidden={!rightDrawerOpen}
      style={asideStyle}
      className="g-panel-shadow fixed md:relative top-[54px] sm:top-[60px] md:top-0 right-2 md:right-0 bottom-2 md:bottom-0 z-40 md:z-auto shrink-0 flex overflow-hidden rounded-3xl border border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
      aria-label="Panel Tutor AI Hibrida Rakit.in"
    >
      {/* Left-edge Resize Handle (Desktop/Tablet) */}
      <div
        onPointerDown={handleStartResize}
        onDoubleClick={() => setRightDrawerWidth(340)}
        title="Seret untuk mengatur lebar panel Tutor AI (klik 2× untuk reset)"
        className="hidden md:flex w-2 shrink-0 cursor-col-resize items-center justify-center hover:bg-[#1A73E8]/15 dark:hover:bg-[#8AB4F8]/15"
      >
        <span className="h-10 w-0.5 rounded-full bg-[#CBD5E1] dark:bg-[#3C4043]" />
      </div>

      <div
        style={{
          width: isMobileViewport
            ? "min(92vw, 350px)"
            : Math.max(250, rightDrawerWidth - 8),
          transform:
            !isMobileViewport && !rightDrawerOpen
              ? "translate3d(14px, 0, 0)"
              : "translate3d(0, 0, 0)",
          transition: isResizing
            ? "none"
            : "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "transform",
        }}
        className="flex h-full min-w-0 shrink-0 flex-col overflow-hidden"
      >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#DADCE0] px-4 py-2.5 dark:border-[#3C4043]">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]">
            <Bot className="h-4 w-4" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="truncate font-display text-sm tracking-tight text-[#202124] uppercase dark:text-[#E8EAED]">
              TUTOR AI
            </h2>
            {!effectiveOnline ? (
              <WifiOff
                className="h-3.5 w-3.5 shrink-0 text-[#F9AB00]"
                aria-label="Mode Offline"
              />
            ) : (
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  geminiStatus === "fallback" ? "bg-[#34A853]" : "bg-[#1A73E8]"
                }`}
                title={geminiStatus === "fallback" ? "Offline CBM" : "Online + CBM"}
              />
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={clearTutorMessages}
            className="g-btn inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-white hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:bg-[#282A2C] dark:hover:text-[#E8EAED]"
            title="Bersihkan riwayat chat"
            aria-label="Bersihkan riwayat chat"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightDrawerOpen(false)}
            className="g-btn inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-white dark:text-[#9AA0A6] dark:hover:bg-[#282A2C]"
            aria-label="Tutup panel Tutor AI"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body: Live CBM Summary + Socratic Chat */}
      <div className="rakit-scroll flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* Layer 1: Live CBM Offline Diagnosis (Elevated Google Card) */}
        <div className="rounded-2xl border border-[#DADCE0] bg-white p-3 shadow-xs dark:border-[#3C4043] dark:bg-[#282A2C]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
              <Cpu className="h-3.5 w-3.5 text-[#1A73E8] dark:text-[#8AB4F8]" />
              <span>DIAGNOSIS</span>
            </div>
          </div>

          {cbmDiagnosis.hits.length === 0 ? (
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#81C995] bg-[#E6F4EA] p-2.5 text-xs text-[#137333] dark:border-[#1E8E3E]/60 dark:bg-[#133622] dark:text-[#C4EED0]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E8E3E] dark:text-[#81C995]" />
              <span>{cbmDiagnosis.nextSocraticPrompt}</span>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {cbmDiagnosis.hits.slice(0, 1).map((hit) => (
                <div
                  key={hit.id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    hit.severity === "error"
                      ? "border-[#F6AEA9] bg-[#FCE8E6] text-[#A50E0E] dark:border-[#D93025]/50 dark:bg-[#4D1A17] dark:text-[#FAD2CF]"
                      : hit.severity === "warning"
                        ? "border-[#FDE293] bg-[#FEF7E0] text-[#B06000] dark:border-[#F9AB00]/50 dark:bg-[#3D2E05] dark:text-[#FEF7E0]"
                        : "border-[#AECBFA] bg-[#E8F0FE] text-[#174EA6] dark:border-[#004A77] dark:bg-[#004A77]/50 dark:text-[#D3E3FD]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{hit.title}</span>
                  </div>
                  <p className="mt-1 leading-snug opacity-95">
                    {hit.socraticQuestion}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Conversation Feed */}
        <div className="space-y-2.5">
          {tutorMessages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={GENTLE_SPRING}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[92%] rounded-3xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                    isUser
                      ? "bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]"
                      : "border border-[#DADCE0] bg-white text-[#202124] shadow-2xs dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED]"
                  }`}
                >
                  {!isUser && msg.layer && (
                    <span
                      className={`mb-1 inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        msg.layer === "gemini-online"
                          ? "bg-[#E8F0FE] text-[#174EA6] dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                          : msg.layer === "rag-guardrail"
                            ? "bg-[#FEF7E0] text-[#B06000] dark:bg-[#3D2E05] dark:text-[#FDD663]"
                            : "bg-[#EEF2F6] text-[#5F6368] dark:bg-[#1E1F20] dark:text-[#9AA0A6]"
                      }`}
                    >
                      {msg.layer === "gemini-online"
                        ? "GEMINI"
                        : msg.layer === "rag-guardrail"
                          ? "BATASAN RAG"
                          : "OFFLINE"}
                    </span>
                  )}
                  <div className="break-words">{renderFormattedText(msg.content)}</div>
                </div>
              </motion.div>
            );
          })}

          {tutorLoading && (
            <div className="flex items-start">
              <div className="rounded-3xl border border-[#DADCE0] bg-[#F1F3F4] px-3.5 py-2 text-xs text-[#5F6368] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6]">
                Menganalisis...
              </div>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Quick Prompts + Icon-Only Lightbulb Beside Prompts + Chat Input */}
      <div className="space-y-2 border-t border-[#DADCE0] p-3 dark:border-[#3C4043]">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            {quickPrompts.map((qp) => (
              <motion.button
                key={qp}
                type="button"
                whileHover={TACTILE_HOVER}
                whileTap={TACTILE_TAP}
                transition={SNAPPY_SPRING}
                disabled={tutorLoading}
                onClick={() => void handleQuickPrompt(qp)}
                className="g-btn whitespace-nowrap rounded-full border border-[#DADCE0] bg-white px-2 py-1 font-mono text-[10.5px] font-medium text-[#202124] hover:border-[#AECBFA] hover:bg-[#E8F0FE] hover:text-[#174EA6] disabled:opacity-50 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:hover:border-[#8AB4F8]"
              >
                {qp}
              </motion.button>
            ))}
          </div>

          <motion.button
            type="button"
            whileHover={TACTILE_HOVER}
            whileTap={ICON_TAP}
            transition={SNAPPY_SPRING}
            onClick={() => {
              requestCbmHint();
              setTimeout(
                () => scrollEndRef.current?.scrollIntoView({ behavior: "smooth" }),
                50
              );
            }}
            className="g-btn inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-[#F9AB00] bg-[#FBBC04] text-[#202124] shadow-[0_2px_0_#B06000] hover:bg-[#F9AB00] dark:border-[#FDD663]/80 dark:text-[#131314]"
            title="Minta Petunjuk Rangkaian"
            aria-label="Petunjuk Tutor AI"
          >
            <Lightbulb className="h-3.5 w-3.5" />
          </motion.button>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanya tentang rangkaianmu..."
            className="min-h-[40px] flex-1 rounded-full border border-[#DADCE0] bg-white px-4 text-sm text-[#202124] shadow-2xs placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] dark:focus:border-[#8AB4F8]"
          />
          <motion.button
            type="submit"
            whileHover={TACTILE_HOVER}
            whileTap={ICON_TAP}
            transition={SNAPPY_SPRING}
            disabled={!input.trim() || tutorLoading}
            className="g-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white hover:bg-[#1765CC] disabled:opacity-50 dark:bg-[#8AB4F8] dark:text-[#131314]"
            aria-label="Kirim pertanyaan ke Tutor AI"
          >
            <Send className="h-4 w-4" />
          </motion.button>
        </form>
      </div>
          </div>
    </aside>
  );
}
