"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import {
  AlertCircle,
  AlertTriangle,
  Blocks,
  CheckCircle2,
  Code2,
  Cpu,
  Download,
  Play,
  Plus,
  RotateCcw,
  Send,
  Square,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
const McuCodeEditor = dynamic(
  () =>
    import("@/components/layout/McuCodeEditor").then((m) => m.McuCodeEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center font-mono text-xs text-[#5F6368] dark:text-[#9AA0A6]">
        Memuat Code Editor...
      </div>
    ),
  }
);
import { QuickBlockBar } from "@/components/layout/QuickBlockBar";
import {
  getDefaultTemplate,
  getTemplatesForBoard,
} from "@/data/mcuCodeTemplates";
import {
  MCU_BOARD_SPECS,
  type McuBoardType,
} from "@/engine/mcuBoardSpec";
import {
  McuExecutionRunner,
  verifySketch,
  type CodeDiagnostic,
} from "@/engine/mcuCodeEngine";
import { ICON_TAP, SNAPPY_SPRING, TACTILE_HOVER, TACTILE_TAP } from "@/lib/motion";
import { useIsClient } from "@/lib/useIsClient";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";

const CODE_STORAGE_PREFIX = "rakitin:mcu-code:v1:";
const BAUD_STORAGE_KEY = "rakitin:mcu-baud:v1";

function loadSavedCode(board: McuBoardType): string {
  if (typeof window === "undefined") return getDefaultTemplate(board).code;
  try {
    const raw = window.localStorage.getItem(`${CODE_STORAGE_PREFIX}${board}`);
    if (raw && raw.trim().length > 0) return raw;
  } catch {
    // Ignore storage restriction
  }
  return getDefaultTemplate(board).code;
}

function saveCodeToStorage(board: McuBoardType, code: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${CODE_STORAGE_PREFIX}${board}`, code);
  } catch {
    // Ignore storage quota errors
  }
}

export function McuCodeDrawer() {
  const mounted = useIsClient();
  const { resolvedTheme } = useTheme();
  const isDark = mounted && resolvedTheme === "dark";

  const codeDrawerOpen = useCircuitStore((s) => s.codeDrawerOpen);
  const setCodeDrawerOpen = useCircuitStore((s) => s.setCodeDrawerOpen);
  const codeDrawerWidth = useCircuitStore((s) => s.codeDrawerWidth);
  const setCodeDrawerWidth = useCircuitStore((s) => s.setCodeDrawerWidth);
  const codeTargetMcuId = useCircuitStore((s) => s.codeTargetMcuId);
  const codeBoardType = useCircuitStore((s) => s.codeBoardType);
  const setCodeBoardType = useCircuitStore((s) => s.setCodeBoardType);
  const setCodeRunning = useCircuitStore((s) => s.setCodeRunning);
  const isMobileViewport = useCircuitStore((s) => s.isMobileViewport);
  const project = useCircuitStore((s) => s.project);
  const appMode = useQuestStore((s) => s.appMode);
  const addComponent = useCircuitStore((s) => s.addComponent);
  const openCodeEditorForMcu = useCircuitStore((s) => s.openCodeEditorForMcu);

  const [codesByBoard, setCodesByBoard] = useState<Record<McuBoardType, string>>(() => ({
    "arduino-uno": getDefaultTemplate("arduino-uno").code,
    "esp32-devkit": getDefaultTemplate("esp32-devkit").code,
  }));
  const hydratedCodeRef = useRef(false);

  const [isRunning, setIsRunning] = useState(false);
  const [bottomTab, setBottomTab] = useState<"serial" | "console">("serial");
  const [baudRate, setBaudRate] = useState<9600 | 115200>(9600);
  const [serialLog, setSerialLog] = useState<string>("");
  const [serialInput, setSerialInput] = useState<string>("");
  const [diagnostics, setDiagnostics] = useState<CodeDiagnostic[]>([]);
  const [verifyBanner, setVerifyBanner] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [focusLineRequest, setFocusLineRequest] = useState<{
    line: number;
    seq: number;
  } | null>(null);
  const [quickBlocksOpen, setQuickBlocksOpen] = useState(false);
  const [insertSnippetRequest, setInsertSnippetRequest] = useState<{
    code: string;
    seq: number;
  } | null>(null);
  const [panelHeight, setPanelHeight] = useState(195);
  const [isResizingWidth, setIsResizingWidth] = useState(false);
  const [hasOpenedOnce, setHasOpenedOnce] = useState(codeDrawerOpen);

  useEffect(() => {
    if (codeDrawerOpen && !hasOpenedOnce) {
      queueMicrotask(() => setHasOpenedOnce(true));
    }
  }, [codeDrawerOpen, hasOpenedOnce]);

  const runnerRef = useRef<McuExecutionRunner | null>(null);
  const preRunSnapshotRef = useRef<{
    compId: string;
    gpioOutputs?: Record<string, boolean>;
    gpioModes?: Record<string, "OUTPUT" | "INPUT" | "INPUT_PULLUP">;
    pwmOutputs?: Record<string, number>;
    pwmDuty?: number;
  } | null>(null);
  const serialEndRef = useRef<HTMLDivElement | null>(null);

  const getRunner = useCallback(() => {
    if (!runnerRef.current) {
      runnerRef.current = new McuExecutionRunner();
    }
    return runnerRef.current;
  }, []);

  // Hydrate saved sketches from localStorage on client mount
  useEffect(() => {
    if (!mounted || hydratedCodeRef.current) return;
    hydratedCodeRef.current = true;
    queueMicrotask(() => {
      setCodesByBoard({
        "arduino-uno": loadSavedCode("arduino-uno"),
        "esp32-devkit": loadSavedCode("esp32-devkit"),
      });
      try {
        const savedBaud = Number(window.localStorage.getItem(BAUD_STORAGE_KEY));
        if (savedBaud === 9600 || savedBaud === 115200) {
          setBaudRate(savedBaud);
        }
      } catch {
        // Ignore storage error
      }
    });
  }, [mounted]);

  const activeBoard: McuBoardType = codeBoardType;
  const activeCode = codesByBoard[activeBoard];
  const boardSpec = MCU_BOARD_SPECS[activeBoard];
  const templates = useMemo(() => getTemplatesForBoard(activeBoard), [activeBoard]);

  // Match target MCU component on canvas (selected target ID or first matching board type)
  const targetMcu = useMemo(() => {
    const byId = codeTargetMcuId
      ? project.components.find(
          (c) => c.id === codeTargetMcuId && c.type === activeBoard
        )
      : undefined;
    if (byId) return byId;
    return project.components.find((c) => c.type === activeBoard) ?? null;
  }, [activeBoard, codeTargetMcuId, project.components]);

  const restorePreRunPinSnapshot = useCallback(() => {
    const snap = preRunSnapshotRef.current;
    if (!snap) return;
    preRunSnapshotRef.current = null;
    const exists = useCircuitStore
      .getState()
      .project.components.some((c) => c.id === snap.compId);
    if (!exists) return;
    useCircuitStore.getState().updateComponentProps(
      snap.compId,
      {
        gpioOutputs: snap.gpioOutputs ? { ...snap.gpioOutputs } : undefined,
        gpioModes: snap.gpioModes ? { ...snap.gpioModes } : undefined,
        pwmOutputs: snap.pwmOutputs ? { ...snap.pwmOutputs } : undefined,
        pwmDuty: snap.pwmDuty,
      },
      true
    );
  }, []);

  const handleStop = useCallback(() => {
    runnerRef.current?.stop();
    setIsRunning(false);
    setCodeRunning(false);
    restorePreRunPinSnapshot();
  }, [restorePreRunPinSnapshot, setCodeRunning]);

  // Cleanup runner cleanly if component unmounts or workspace project switches
  useEffect(() => {
    return () => {
      runnerRef.current?.stop();
      useCircuitStore.getState().setCodeRunning(false);
    };
  }, []);

  useEffect(() => {
    return () => {
      runnerRef.current?.stop();
      preRunSnapshotRef.current = null;
      queueMicrotask(() => {
        setIsRunning(false);
        setCodeRunning(false);
      });
    };
  }, [project.id, setCodeRunning]);

  // Stop MCU runner immediately when navigating back to Campaign Hub (before exit animation unmounts)
  useEffect(() => {
    if (appMode !== "campaign") return;
    runnerRef.current?.stop();
    preRunSnapshotRef.current = null;
    queueMicrotask(() => {
      setIsRunning(false);
      setCodeRunning(false);
    });
  }, [appMode, setCodeRunning]);

  // Auto-scroll serial monitor
  useEffect(() => {
    if (bottomTab === "serial") {
      serialEndRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [serialLog, bottomTab]);

  const updateActiveCode = (nextCode: string) => {
    setCodesByBoard((prev) => ({ ...prev, [activeBoard]: nextCode }));
    saveCodeToStorage(activeBoard, nextCode);
    setVerifyBanner(null);
  };

  const handleSwitchBoard = (nextBoard: McuBoardType) => {
    if (nextBoard === activeBoard) return;
    handleStop();
    setCodeBoardType(nextBoard);
    setDiagnostics([]);
    setVerifyBanner(null);
    setBaudRate(MCU_BOARD_SPECS[nextBoard].defaultBaud);
  };

  const handleVerify = () => {
    const res = verifySketch(activeCode, activeBoard);
    const allDiags = [...res.errors, ...res.warnings];
    setDiagnostics(allDiags);
    if (!res.ok) {
      setBottomTab("console");
      const firstErr = res.errors[0];
      if (firstErr) {
        setFocusLineRequest((prev) => ({
          line: firstErr.line,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
      setVerifyBanner({
        ok: false,
        message: `${res.errors.length} error ditemukan — lihat tab Console`,
      });
    } else {
      setVerifyBanner({
        ok: true,
        message:
          res.warnings.length > 0
            ? `Verify lolos (${res.warnings.length} peringatan)`
            : `Verify lolos — siap dijalankan di ${boardSpec.shortName}`,
      });
    }
  };

  const handleRun = () => {
    if (isRunning) {
      handleStop();
      return;
    }

    const res = verifySketch(activeCode, activeBoard);
    if (!res.ok) {
      setDiagnostics([...res.errors, ...res.warnings]);
      setBottomTab("console");
      const firstErr = res.errors[0];
      if (firstErr) {
        setFocusLineRequest((prev) => ({
          line: firstErr.line,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
      setVerifyBanner({
        ok: false,
        message: `${res.errors.length} error sintaks/pin`,
      });
      return;
    }

    setDiagnostics(res.warnings);
    setVerifyBanner({
      ok: true,
      message: `Menjalankan di ${boardSpec.displayName}...`,
    });
    setSerialLog("");
    setBottomTab("serial");

    // Ensure a matching MCU exists on canvas so user immediately sees LED/pin response
    let activeMcuId = targetMcu?.id ?? null;
    const storeState = useCircuitStore.getState();
    if (!activeMcuId) {
      storeState.addComponent(activeBoard, 120, 140);
      const afterAdd = useCircuitStore.getState();
      const created = afterAdd.project.components.find(
        (c) => c.type === activeBoard
      );
      if (created) {
        activeMcuId = created.id;
        openCodeEditorForMcu(created.id, activeBoard);
      }
    }

    if (activeMcuId) {
      const mcuComp = useCircuitStore
        .getState()
        .project.components.find((c) => c.id === activeMcuId);
      if (mcuComp) {
        preRunSnapshotRef.current = {
          compId: mcuComp.id,
          gpioOutputs: mcuComp.props.gpioOutputs
            ? { ...mcuComp.props.gpioOutputs }
            : undefined,
          gpioModes: mcuComp.props.gpioModes
            ? { ...mcuComp.props.gpioModes }
            : undefined,
          pwmOutputs: mcuComp.props.pwmOutputs
            ? { ...mcuComp.props.pwmOutputs }
            : undefined,
          pwmDuty: mcuComp.props.pwmDuty,
        };
        if (!useCircuitStore.getState().masterPowerOn) {
          useCircuitStore.getState().setMasterPowerOn(true);
        }
        if (mcuComp.props.enabled === false) {
          useCircuitStore
            .getState()
            .updateComponentProps(mcuComp.id, { enabled: true }, true);
        }
      }
    }

    const runProjectId = useCircuitStore.getState().project.id;
    const getLiveMcu = () => {
      if (!activeMcuId) return null;
      const state = useCircuitStore.getState();
      if (state.project.id !== runProjectId) return null;
      return state.project.components.find((c) => c.id === activeMcuId) ?? null;
    };

    const runResult = getRunner().start(activeCode, activeBoard, {
      setPinMode: (pinId, mode) => {
        const comp = getLiveMcu();
        if (!comp) return;
        const currModes = { ...(comp.props.gpioModes ?? {}), [pinId]: mode };
        const patch: {
          gpioModes: Record<string, "OUTPUT" | "INPUT" | "INPUT_PULLUP">;
          gpioOutputs?: Record<string, boolean>;
        } = { gpioModes: currModes };
        if (mode === "OUTPUT" && comp.props.gpioOutputs?.[pinId] === undefined) {
          patch.gpioOutputs = { ...(comp.props.gpioOutputs ?? {}), [pinId]: false };
        }
        useCircuitStore.getState().updateComponentProps(comp.id, patch, true);
      },

      digitalWrite: (pinId, high) => {
        const comp = getLiveMcu();
        if (!comp) return;
        const nextModes = { ...(comp.props.gpioModes ?? {}), [pinId]: "OUTPUT" as const };
        const nextOutputs = { ...(comp.props.gpioOutputs ?? {}), [pinId]: high };
        const nextPwm = { ...(comp.props.pwmOutputs ?? {}) };
        delete nextPwm[pinId];
        useCircuitStore.getState().updateComponentProps(
          comp.id,
          {
            gpioModes: nextModes,
            gpioOutputs: nextOutputs,
            pwmOutputs: nextPwm,
            ...(pinId === "d9" || pinId === "gpio18"
              ? { pwmDuty: high ? 1 : 0 }
              : {}),
          },
          true
        );
      },

      analogWrite: (pinId, duty01) => {
        const comp = getLiveMcu();
        if (!comp) return;
        const clamped = Math.max(0, Math.min(1, duty01));
        const nextModes = { ...(comp.props.gpioModes ?? {}), [pinId]: "OUTPUT" as const };
        const nextPwm = { ...(comp.props.pwmOutputs ?? {}), [pinId]: clamped };
        useCircuitStore.getState().updateComponentProps(
          comp.id,
          {
            gpioModes: nextModes,
            pwmOutputs: nextPwm,
            ...(pinId === "d9" || pinId === "gpio18" ? { pwmDuty: clamped } : {}),
          },
          true
        );
      },

      digitalRead: (pinId) => {
        if (!activeMcuId) return false;
        const state = useCircuitStore.getState();
        const mState = state.simulation.mcuStates?.[activeMcuId];
        if (!mState || !mState.powered) return false;
        const voltage = mState.pinVoltages?.[pinId] ?? 0;
        const threshold = activeBoard === "arduino-uno" ? 2.5 : 1.65;
        return voltage >= threshold;
      },

      analogReadVoltage: (pinId) => {
        if (!activeMcuId) return 0;
        const state = useCircuitStore.getState();
        const mState = state.simulation.mcuStates?.[activeMcuId];
        if (!mState || !mState.powered) return 0;
        return mState.analogVoltages?.[pinId] ?? mState.pinVoltages?.[pinId] ?? 0;
      },

      onSerialBegin: (baud) => {
        if (baud === 9600 || baud === 115200) {
          setBaudRate(baud);
        }
      },

      onSerialOutput: (text) => {
        setSerialLog((prev) => {
          const combined = prev + text;
          return combined.length > 12_000 ? combined.slice(-10_000) : combined;
        });
      },

      onDiagnostic: (diag) => {
        setDiagnostics((prev) => [...prev, diag]);
        if (diag.severity === "error") {
          setBottomTab("console");
          setFocusLineRequest((prev) => ({
            line: diag.line,
            seq: (prev?.seq ?? 0) + 1,
          }));
          setVerifyBanner({ ok: false, message: `Error baris ${diag.line}` });
        }
      },

      onStateChange: (running) => {
        setIsRunning(running);
        setCodeRunning(running);
        if (!running) {
          restorePreRunPinSnapshot();
        }
      },
    });

    if (runResult.ok) {
      setIsRunning(true);
      setCodeRunning(true);
    }
  };

  const handleTemplateSelect = (templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    handleStop();
    updateActiveCode(tpl.code);
    setDiagnostics([]);
    setVerifyBanner({ ok: true, message: `Contoh dimuat: ${tpl.title}` });
  };

  const handleResetCode = () => {
    handleStop();
    const def = getDefaultTemplate(activeBoard);
    updateActiveCode(def.code);
    setDiagnostics([]);
    setSerialLog("");
    setVerifyBanner({ ok: true, message: `Kode direset ke ${def.title}` });
  };

  const handleDownloadIno = () => {
    const blob = new Blob([activeCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      activeBoard === "arduino-uno"
        ? "rakitin_arduino_uno.ino"
        : "rakitin_esp32_devkit.ino";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSendSerial = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = serialInput;
    if (!msg) return;
    setSerialInput("");
    setSerialLog((prev) => `${prev}> ${msg}\n`);
    runnerRef.current?.sendSerialInput(msg, true);
  };

  const handleStartWidthResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = codeDrawerWidth;
    setIsResizingWidth(true);
    const onMove = (ev: PointerEvent) => {
      setCodeDrawerWidth(startW + (startX - ev.clientX));
    };
    const onUp = () => {
      setIsResizingWidth(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const handleStartPanelHeightResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startH = panelHeight;
    const onMove = (ev: PointerEvent) => {
      setPanelHeight(Math.max(120, Math.min(340, startH + (startY - ev.clientY))));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const firstErrorLine =
    diagnostics.find((d) => d.severity === "error")?.line ?? null;
  const errorCount = diagnostics.filter((d) => d.severity === "error").length;

  const asideStyle: React.CSSProperties = isMobileViewport
    ? {
        width: "min(96vw, 440px)",
        transform: codeDrawerOpen
          ? "translate3d(0, 0, 0)"
          : "translate3d(110%, 0, 0)",
        opacity: codeDrawerOpen ? 1 : 0,
        pointerEvents: codeDrawerOpen ? "auto" : "none",
        transition:
          "transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out",
        willChange: "transform, opacity",
      }
    : {
        width: codeDrawerOpen ? codeDrawerWidth : 0,
        marginLeft: codeDrawerOpen ? 8 : 0,
        opacity: codeDrawerOpen ? 1 : 0,
        borderWidth: codeDrawerOpen ? 1 : 0,
        pointerEvents: codeDrawerOpen ? "auto" : "none",
        transition: isResizingWidth
          ? "none"
          : "width 300ms cubic-bezier(0.22, 1, 0.36, 1), margin-left 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out, border-width 300ms cubic-bezier(0.22, 1, 0.36, 1)",
        willChange: "width, opacity",
      };

  return (
    <aside
      inert={!codeDrawerOpen || undefined}
      aria-hidden={!codeDrawerOpen}
      style={asideStyle}
      className="g-panel-shadow fixed md:relative top-[54px] sm:top-[60px] md:top-0 right-2 md:right-0 bottom-2 md:bottom-0 z-40 md:z-auto shrink-0 flex overflow-hidden rounded-3xl border border-[#DADCE0] bg-[#EEF2F6] dark:border-[#3C4043] dark:bg-[#1E1F20]"
      aria-label="Panel Code Editor Arduino & ESP32"
    >
      {/* Left-edge Resize Handle (Desktop/Tablet) */}
      <div
        onPointerDown={handleStartWidthResize}
        onDoubleClick={() => setCodeDrawerWidth(440)}
        title="Seret untuk mengatur lebar Code Editor (klik 2× untuk reset)"
        className="hidden md:flex w-2 shrink-0 cursor-col-resize items-center justify-center hover:bg-[#1A73E8]/15 dark:hover:bg-[#8AB4F8]/15"
      >
        <span className="h-10 w-0.5 rounded-full bg-[#CBD5E1] dark:bg-[#3C4043]" />
      </div>

      <div
        style={{
          width: isMobileViewport
            ? "min(96vw, 440px)"
            : Math.max(312, codeDrawerWidth - 8),
        }}
        className="flex h-full min-w-0 shrink-0 flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#DADCE0] px-3.5 py-2 dark:border-[#3C4043]">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]">
              <Code2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate font-display text-xs tracking-tight text-[#202124] uppercase dark:text-[#E8EAED]">
                  CODE EDITOR (.INO)
                </h2>
                {isRunning && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#137333] dark:bg-[#133622] dark:text-[#81C995]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34A853]" />
                    RUN
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Quick Block Toggle (default closed) */}
            <button
              type="button"
              onClick={() => setQuickBlocksOpen((prev) => !prev)}
              aria-pressed={quickBlocksOpen}
              title="Tampilkan atau sembunyikan bilah Blok Cepat"
              className={`g-btn inline-flex h-7 items-center gap-1 rounded-xl border px-2 font-mono text-[10px] font-bold transition ${
                quickBlocksOpen
                  ? "border-[#AECBFA] bg-[#E8F0FE] text-[#174EA6] dark:border-[#8AB4F8]/45 dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                  : "border-[#DADCE0] bg-white text-[#5F6368] hover:border-[#AECBFA] hover:text-[#202124] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED]"
              }`}
            >
              <Blocks className="h-3.5 w-3.5" />
              Blok
            </button>

            {/* Board Switcher */}
            <div
              className="flex rounded-xl border border-[#DADCE0] bg-white p-0.5 dark:border-[#3C4043] dark:bg-[#282A2C]"
              role="group"
              aria-label="Pilih Board Mikrokontroler"
            >
              {(["arduino-uno", "esp32-devkit"] as const).map((b) => {
                const active = activeBoard === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => handleSwitchBoard(b)}
                    className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                      active
                        ? "bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]"
                        : "text-[#5F6368] hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED]"
                    }`}
                  >
                    {MCU_BOARD_SPECS[b].shortName}
                  </button>
                );
              })}
            </div>

            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={() => setCodeDrawerOpen(false)}
              className="g-btn inline-flex h-7 w-7 items-center justify-center rounded-full text-[#5F6368] hover:bg-black/5 dark:text-[#9AA0A6] dark:hover:bg-white/10"
              aria-label="Tutup Code Editor"
            >
              <X className="h-4 w-4" />
            </motion.button>
          </div>
        </div>

        {/* Target MCU Status Strip */}
        <div className="flex items-center justify-between gap-2 border-b border-[#DADCE0]/70 bg-[#F8FAFD] px-3.5 py-1.5 text-[11px] dark:border-[#3C4043]/70 dark:bg-[#181A1D]">
          <div className="flex min-w-0 items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
            {targetMcu ? (
              <span className="truncate font-mono text-[10.5px] text-[#137333] dark:text-[#81C995]">
                Terhubung: {targetMcu.label || boardSpec.displayName}
              </span>
            ) : (
              <span className="truncate text-[11px] text-[#B06000] dark:text-[#FDD663]">
                Belum ada {boardSpec.shortName} di kanvas
              </span>
            )}
          </div>
          {!targetMcu && (
            <button
              type="button"
              onClick={() => addComponent(activeBoard, 120, 140)}
              className="g-btn inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#AECBFA] bg-[#E8F0FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#174EA6] hover:bg-[#D2E3FC] dark:border-[#8AB4F8]/40 dark:bg-[#1F334D] dark:text-[#8AB4F8]"
            >
              <Plus className="h-3 w-3" />
              Tambah
            </button>
          )}
        </div>

        {/* Editor Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#DADCE0] bg-white/80 px-3 py-1.5 dark:border-[#3C4043] dark:bg-[#202225]">
          <motion.button
            type="button"
            whileHover={TACTILE_HOVER}
            whileTap={TACTILE_TAP}
            transition={SNAPPY_SPRING}
            onClick={handleVerify}
            disabled={isRunning}
            className="g-btn inline-flex items-center gap-1 rounded-xl border border-[#DADCE0] bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#202124] hover:border-[#AECBFA] hover:bg-[#E8F0FE] disabled:opacity-50 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:hover:border-[#8AB4F8]/50"
            title="Periksa sintaks & validasi nomor pin board aktif"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#1A73E8] dark:text-[#8AB4F8]" />
            Verify
          </motion.button>

          <motion.button
            type="button"
            whileHover={TACTILE_HOVER}
            whileTap={TACTILE_TAP}
            transition={SNAPPY_SPRING}
            onClick={handleRun}
            data-code-run-btn="true"
            className={`g-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold text-white shadow-xs ${
              isRunning
                ? "bg-[#EA4335] hover:bg-[#D93025]"
                : "bg-[#34A853] hover:bg-[#1E8E3E]"
            }`}
            title={
              isRunning
                ? "Hentikan eksekusi & reset status pin"
                : "Kompilasi & jalankan kode ke rangkaian simulasi"
            }
          >
            {isRunning ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                Stop
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                Run
              </>
            )}
          </motion.button>

          <select
            aria-label="Pilih Contoh Kode"
            value=""
            onChange={(e) => {
              if (e.target.value) handleTemplateSelect(e.target.value);
            }}
            className="min-w-0 flex-1 rounded-xl border border-[#DADCE0] bg-white px-2 py-1 font-sans text-[11px] text-[#202124] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED]"
          >
            <option value="" disabled>
              Contoh Kode ({boardSpec.shortName})...
            </option>
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleResetCode}
            className="g-btn inline-flex h-7 w-7 items-center justify-center rounded-xl border border-[#DADCE0] bg-white text-[#5F6368] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
            title="Reset ke template awal"
            aria-label="Reset Kode"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleDownloadIno}
            className="g-btn inline-flex h-7 w-7 items-center justify-center rounded-xl border border-[#DADCE0] bg-white text-[#5F6368] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
            title="Unduh file .ino"
            aria-label="Download .ino"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Status Banner */}
        {verifyBanner && (
          <div
            className={`flex items-center justify-between gap-2 border-b px-3.5 py-1 text-[11px] font-medium ${
              verifyBanner.ok
                ? "border-[#CEEAD6] bg-[#E6F4EA] text-[#137333] dark:border-[#34A853]/30 dark:bg-[#133622] dark:text-[#81C995]"
                : "border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F] dark:border-[#EA4335]/30 dark:bg-[#3B1E1D] dark:text-[#F28B82]"
            }`}
          >
            <span className="truncate">{verifyBanner.message}</span>
            <button
              type="button"
              onClick={() => setVerifyBanner(null)}
              className="opacity-70 hover:opacity-100"
              aria-label="Tutup status"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Optional Quick Block Command Builder Bar (default closed) */}
        {quickBlocksOpen && (
          <QuickBlockBar
            board={activeBoard}
            disabled={isRunning}
            onInsert={(code) =>
              setInsertSnippetRequest((prev) => ({
                code,
                seq: (prev?.seq ?? 0) + 1,
              }))
            }
          />
        )}

        {/* CodeMirror 6 Editor Surface (lazy-mounted on first open) */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {hasOpenedOnce && (
            <McuCodeEditor
              value={activeCode}
              onChange={updateActiveCode}
              isDark={isDark}
              errorLine={firstErrorLine}
              focusLineRequest={focusLineRequest}
              insertSnippetRequest={insertSnippetRequest}
              readOnly={isRunning}
            />
          )}
        </div>

        {/* Bottom Panel Height Drag Handle */}
        <div
          onPointerDown={handleStartPanelHeightResize}
          className="flex h-2 shrink-0 cursor-row-resize items-center justify-center border-t border-[#DADCE0] bg-[#E5EAF0] hover:bg-[#1A73E8]/15 dark:border-[#3C4043] dark:bg-[#25272B]"
          title="Seret untuk mengubah tinggi Serial Monitor / Console"
        >
          <span className="h-0.5 w-10 rounded-full bg-[#9AA0A6]/60" />
        </div>

        {/* Bottom 2-Tab Panel: Serial Monitor & Console / Error */}
        <div
          style={{ height: panelHeight }}
          className="flex shrink-0 flex-col overflow-hidden bg-white dark:bg-[#181A1D]"
        >
          {/* Tab Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#DADCE0] px-2.5 py-1 dark:border-[#3C4043]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setBottomTab("serial")}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[10.5px] font-bold transition ${
                  bottomTab === "serial"
                    ? "bg-[#E8F0FE] text-[#174EA6] dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                    : "text-[#5F6368] hover:bg-black/5 dark:text-[#9AA0A6] dark:hover:bg-white/5"
                }`}
              >
                <Terminal className="h-3 w-3" />
                Serial Monitor
              </button>
              <button
                type="button"
                onClick={() => setBottomTab("console")}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[10.5px] font-bold transition ${
                  bottomTab === "console"
                    ? "bg-[#E8F0FE] text-[#174EA6] dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                    : "text-[#5F6368] hover:bg-black/5 dark:text-[#9AA0A6] dark:hover:bg-white/5"
                }`}
              >
                <AlertCircle className="h-3 w-3" />
                Console
                {diagnostics.length > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[9px] ${
                      errorCount > 0
                        ? "bg-[#EA4335] text-white"
                        : "bg-[#FBBC04] text-[#202124]"
                    }`}
                  >
                    {diagnostics.length}
                  </span>
                )}
              </button>
            </div>

            {bottomTab === "serial" && (
              <div className="flex items-center gap-1">
                <select
                  aria-label="Baud Rate Serial"
                  value={baudRate}
                  onChange={(e) => {
                    const next = Number(e.target.value) === 115200 ? 115200 : 9600;
                    setBaudRate(next);
                    try {
                      window.localStorage.setItem(BAUD_STORAGE_KEY, String(next));
                    } catch {
                      // Ignore
                    }
                  }}
                  className="rounded-lg border border-[#DADCE0] bg-[#F8FAFD] px-1.5 py-0.5 font-mono text-[10px] text-[#5F6368] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED]"
                >
                  <option value={9600}>9600 baud</option>
                  <option value={115200}>115200 baud</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSerialLog("")}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[#5F6368] hover:bg-black/5 dark:text-[#9AA0A6] dark:hover:bg-white/10"
                  title="Bersihkan Serial Monitor"
                  aria-label="Clear Serial"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {bottomTab === "serial" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div
                data-serial-output="true"
                className="min-h-0 flex-1 overflow-y-auto bg-[#0F172A] px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[#A7F3D0]"
              >
                {serialLog || (
                  <span className="text-slate-400">
                    {isRunning
                      ? `Menunggu output Serial (${baudRate} baud)...`
                      : `Serial Monitor siap (${baudRate} baud). Klik Run untuk memulai.`}
                  </span>
                )}
                <div ref={serialEndRef} />
              </div>

              <form
                onSubmit={handleSendSerial}
                className="flex items-center gap-1.5 border-t border-[#DADCE0] bg-[#F8FAFD] px-2 py-1.5 dark:border-[#3C4043] dark:bg-[#1E1F20]"
              >
                <input
                  type="text"
                  value={serialInput}
                  onChange={(e) => setSerialInput(e.target.value)}
                  placeholder={
                    isRunning
                      ? "Kirim input ke Serial.read()..."
                      : "Jalankan kode untuk mengirim input Serial..."
                  }
                  className="min-w-0 flex-1 rounded-lg border border-[#DADCE0] bg-white px-2.5 py-1 font-mono text-[11px] text-[#202124] placeholder:text-[#80868B] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED]"
                />
                <button
                  type="submit"
                  disabled={!isRunning || !serialInput}
                  className="g-btn inline-flex items-center gap-1 rounded-lg bg-[#1A73E8] px-2.5 py-1 font-mono text-[10.5px] font-bold text-white disabled:opacity-40 dark:bg-[#8AB4F8] dark:text-[#131314]"
                >
                  <Send className="h-3 w-3" />
                  Kirim
                </button>
              </form>
            </div>
          ) : (
            <div
              data-code-console="true"
              className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-1.5"
            >
              {diagnostics.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                  Tidak ada error. Klik Verify untuk memeriksa kode.
                </div>
              ) : (
                diagnostics.map((diag, idx) => (
                  <button
                    key={`${diag.line}-${idx}`}
                    type="button"
                    onClick={() =>
                      setFocusLineRequest((prev) => ({
                        line: diag.line,
                        seq: (prev?.seq ?? 0) + 1,
                      }))
                    }
                    className={`flex w-full items-start gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition ${
                      diag.severity === "error"
                        ? "border-[#FAD2CF] bg-[#FCE8E6]/70 text-[#C5221F] hover:bg-[#FCE8E6] dark:border-[#EA4335]/40 dark:bg-[#3B1E1D]/70 dark:text-[#F28B82]"
                        : "border-[#FEEFC3] bg-[#FEF7E0]/70 text-[#B06000] hover:bg-[#FEF7E0] dark:border-[#FBBC04]/40 dark:bg-[#3A2E14]/70 dark:text-[#FDD663]"
                    }`}
                  >
                    {diag.severity === "error" ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="mr-1.5 inline-block rounded bg-black/10 px-1 py-0.2 font-mono text-[10px] font-bold dark:bg-white/10">
                        Baris {diag.line}
                      </span>
                      <span>{diag.message}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
