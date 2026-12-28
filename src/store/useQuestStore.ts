"use client";

import { create } from "zustand";
import { getDefaultTemplate } from "@/data/mcuCodeTemplates";
import { getQuestById } from "@/data/quests";
import { createStarterProject } from "@/data/starterCircuit";
import {
  analyzeCircuitWithCbm,
  answerQuestionOffline,
  buildCircuitTelemetrySummary,
} from "@/engine/cbmTutor";
import { validateQuestCircuit } from "@/engine/questValidator";
import {
  getFreeLabProjectId,
  loadProject,
  markQuestCompleted,
  saveFreeLabProjectId,
  saveProject,
} from "@/lib/storage";
import { useCircuitStore } from "@/store/useCircuitStore";
import type { CircuitProject } from "@/types/circuit";
import type {
  AppMode,
  PlacementMistake,
  QuestValidationResult,
  TutorMessage,
} from "@/types/quest";

const PLACEMENT_MISTAKE_THRESHOLD = 3;
export const PLACEMENT_GUIDE_REOPEN_INTERVAL = 5;

export function shouldAutoOpenPlacementGuide(mistakeCount: number): boolean {
  if (mistakeCount < PLACEMENT_MISTAKE_THRESHOLD) return false;
  if (mistakeCount === PLACEMENT_MISTAKE_THRESHOLD) return true;
  return (
    (mistakeCount - PLACEMENT_MISTAKE_THRESHOLD) %
      PLACEMENT_GUIDE_REOPEN_INTERVAL ===
    0
  );
}

export type ColorblindMode =
  | "off"
  | "deuteranopia"
  | "tritanopia"
  | "high-contrast";

const COLORBLIND_ORDER: ColorblindMode[] = [
  "off",
  "deuteranopia",
  "tritanopia",
  "high-contrast",
];

interface QuestStoreState {
  appMode: AppMode;
  activeQuestId: string | null;
  validationResult: QuestValidationResult | null;
  showCompletionModal: boolean;
  isOnline: boolean;
  geminiStatus: "ready" | "offline" | "fallback";
  soundEnabled: boolean;
  colorblindMode: ColorblindMode;
  tutorLoading: boolean;
  tutorMessages: TutorMessage[];

  placementMistakeCount: number;
  placementMistakeThreshold: number;
  activeMistakes: PlacementMistake[];
  placementGuideUnlocked: boolean;
  placementGuideOpen: boolean;
  ghostOverlayVisible: boolean;
  mistakeNotice: string | null;

  setOnlineStatus: (online: boolean) => void;
  toggleSound: () => void;
  cycleColorblindMode: () => void;
  setColorblindMode: (mode: ColorblindMode) => void;
  openCampaignHub: () => void;
  enterFreeLab: (overrideProject?: CircuitProject) => Promise<void>;
  startQuest: (questId: string) => Promise<void>;
  resetActiveQuest: () => void;
  dismissCompletionModal: () => void;
  clearValidation: () => void;
  runTestbench: () => Promise<QuestValidationResult | null>;
  requestCbmHint: () => void;
  askTutor: (question: string) => Promise<void>;
  clearTutorMessages: () => void;

  recordPlacementSnapshot: (
    mistakes: PlacementMistake[],
    hasNewMistake: boolean
  ) => void;
  openPlacementGuide: () => void;
  closePlacementGuide: () => void;
  toggleGhostOverlay: () => void;
  setGhostOverlayVisible: (visible: boolean) => void;
  dismissMistakeNotice: () => void;
  resetPlacementTracking: () => void;
}

function makeMessage(
  role: TutorMessage["role"],
  content: string,
  layer?: TutorMessage["layer"]
): TutorMessage {
  return {
    id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    role,
    content,
    layer,
    timestamp: Date.now(),
  };
}

export const useQuestStore = create<QuestStoreState>((set, get) => ({
  appMode: "campaign",
  activeQuestId: null,
  validationResult: null,
  showCompletionModal: false,
  isOnline: true,
  geminiStatus: "ready",
  soundEnabled: true,
  colorblindMode: "off",
  tutorLoading: false,
  placementMistakeCount: 0,
  placementMistakeThreshold: PLACEMENT_MISTAKE_THRESHOLD,
  activeMistakes: [],
  placementGuideUnlocked: false,
  placementGuideOpen: false,
  ghostOverlayVisible: false,
  mistakeNotice: null,
  tutorMessages: [
    {
      id: "msg-welcome",
      role: "tutor",
      content:
        "Halo! Aku **Tutor Hibrida Rakit.in**. Aku siap membantumu menganalisis rangkaian dengan **Lapis 1 CBM Offline** kapan saja, atau **Lapis 2 Gemini Sokratik** saat online. Aku tidak akan memasang kabel untukmu — aku akan membimbingmu menemukannya sendiri!",
      layer: "cbm-offline",
      timestamp: 0,
    },
  ],

  setOnlineStatus: (online) =>
    set((s) => ({
      isOnline: online,
      geminiStatus: online
        ? s.geminiStatus === "offline"
          ? "ready"
          : s.geminiStatus
        : "offline",
    })),

  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),

  cycleColorblindMode: () =>
    set((s) => {
      const idx = COLORBLIND_ORDER.indexOf(s.colorblindMode);
      const next = COLORBLIND_ORDER[(idx + 1) % COLORBLIND_ORDER.length];
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem("rakitin:colorblind", next);
        } catch {
          // ignore storage quota
        }
      }
      return { colorblindMode: next };
    }),

  setColorblindMode: (mode) => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("rakitin:colorblind", mode);
      } catch {
        // ignore storage quota
      }
    }
    set({ colorblindMode: mode });
  },

  openCampaignHub: () => {
    const circuitState = useCircuitStore.getState();
    const currProject = circuitState.project;
    if (get().appMode === "free-lab" && !currProject.id.startsWith("quest-")) {
      void saveProject(currProject);
      void saveFreeLabProjectId(currProject.id);
    } else if (get().appMode === "quest" && currProject.id.startsWith("quest-")) {
      void saveProject(currProject);
    }
    set({
      appMode: "campaign",
      showCompletionModal: false,
      placementMistakeCount: 0,
      activeMistakes: [],
      placementGuideUnlocked: false,
      placementGuideOpen: false,
      ghostOverlayVisible: false,
      mistakeNotice: null,
    });
  },

  enterFreeLab: async (overrideProject) => {
    const circuitState = useCircuitStore.getState();
    const currProject = circuitState.project;
    if (get().appMode === "quest" && currProject.id.startsWith("quest-")) {
      await saveProject(currProject).catch(() => {});
    }

    let freeProject: CircuitProject | undefined = overrideProject;
    if (!freeProject) {
      freeProject = !currProject.id.startsWith("quest-")
        ? currProject
        : undefined;
      try {
        const savedFreeId = await getFreeLabProjectId();
        if (savedFreeId) {
          const loaded = await loadProject(savedFreeId);
          if (loaded && !loaded.id.startsWith("quest-")) {
            freeProject = loaded;
          }
        }
      } catch {
        // Fallback safely
      }
    }

    if (!freeProject) {
      freeProject = createStarterProject();
    }

    circuitState.loadProjectData(freeProject);
    void saveFreeLabProjectId(freeProject.id);
    set({
      appMode: "free-lab",
      activeQuestId: null,
      validationResult: null,
      showCompletionModal: false,
      placementMistakeCount: 0,
      activeMistakes: [],
      placementGuideUnlocked: false,
      placementGuideOpen: false,
      ghostOverlayVisible: false,
      mistakeNotice: null,
    });
  },

  startQuest: async (questId) => {
    const quest = getQuestById(questId);
    if (!quest) return;

    const circuitState = useCircuitStore.getState();
    const currProject = circuitState.project;

    // Preserve current Free Lab or Quest work before switching
    if (!currProject.id.startsWith("quest-") && get().appMode === "free-lab") {
      await saveProject(currProject).catch(() => {});
      await saveFreeLabProjectId(currProject.id).catch(() => {});
    } else if (currProject.id.startsWith("quest-")) {
      await saveProject(currProject).catch(() => {});
    }

    let questProject = quest.createStarterProject();
    try {
      const saved = await loadProject(questProject.id);
      if (saved) {
        questProject = saved;
      }
    } catch {
      // Use fresh starter if IndexedDB unavailable
    }

    circuitState.loadProjectData(questProject);
    circuitState.setMasterPowerOn(true);

    set({
      appMode: "quest",
      activeQuestId: questId,
      validationResult: null,
      showCompletionModal: false,
      placementMistakeCount: 0,
      activeMistakes: [],
      placementGuideUnlocked: false,
      placementGuideOpen: false,
      ghostOverlayVisible: false,
      mistakeNotice: null,
      tutorMessages: [
        makeMessage(
          "tutor",
          `Misi dimulai: **${quest.title}**. Baca daftar target misi di atas kanvas, rangkai komponennya, lalu klik **Uji Rangkaian** jika sudah siap!`,
          "cbm-offline"
        ),
      ],
    });
  },

  resetActiveQuest: () => {
    const quest = getQuestById(get().activeQuestId);
    if (!quest) return;
    const fresh = quest.createStarterProject();
    const circuitState = useCircuitStore.getState();
    circuitState.loadProjectData(fresh);
    circuitState.setMasterPowerOn(true);
    set({
      validationResult: null,
      showCompletionModal: false,
      placementMistakeCount: 0,
      activeMistakes: [],
      placementGuideUnlocked: false,
      placementGuideOpen: false,
      ghostOverlayVisible: false,
      mistakeNotice: null,
    });
  },

  dismissCompletionModal: () => set({ showCompletionModal: false }),
  clearValidation: () => set({ validationResult: null }),

  runTestbench: async () => {
    const quest = getQuestById(get().activeQuestId);
    if (!quest) return null;

    const circuitState = useCircuitStore.getState();
    const result = validateQuestCircuit(
      quest,
      circuitState.project,
      circuitState.avometerMode
    );

    set((s) => {
      if (result.passed) {
        return {
          validationResult: result,
          showCompletionModal: true,
          ghostOverlayVisible: false,
          mistakeNotice: null,
        };
      }

      const nextCount = s.placementMistakeCount + 1;
      const unlocked = nextCount >= PLACEMENT_MISTAKE_THRESHOLD;
      const shouldOpen = shouldAutoOpenPlacementGuide(nextCount);
      return {
        validationResult: result,
        showCompletionModal: false,
        placementMistakeCount: nextCount,
        placementGuideUnlocked: unlocked,
        placementGuideOpen: shouldOpen ? true : s.placementGuideOpen,
        ghostOverlayVisible: shouldOpen
          ? true
          : unlocked
            ? s.ghostOverlayVisible
            : false,
        mistakeNotice: null,
      };
    });

    if (result.passed) {
      try {
        const updatedProgress = await markQuestCompleted(
          quest.id,
          result.scorePercent
        );
        useCircuitStore.setState({ progress: updatedProgress });
      } catch {
        // Offline / storage fallback: still update in-memory progress
        const currProg = circuitState.progress;
        const completed = currProg.completedExperiments.includes(quest.id)
          ? currProg.completedExperiments
          : [...currProg.completedExperiments, quest.id];
        useCircuitStore.setState({
          progress: {
            ...currProg,
            completedExperiments: completed,
            questScores: {
              ...(currProg.questScores ?? {}),
              [quest.id]: result.scorePercent,
            },
            lastActivityAt: Date.now(),
          },
        });
      }
    }

    return result;
  },

  requestCbmHint: () => {
    const circuitState = useCircuitStore.getState();
    const quest = getQuestById(get().activeQuestId) ?? null;
    const diagnosis = analyzeCircuitWithCbm(
      circuitState.project,
      circuitState.simulation,
      quest,
      get().validationResult
    );

    const text =
      diagnosis.hits.length > 0
        ? [
            `**${diagnosis.hits[0].title}**`,
            diagnosis.hits[0].explanation,
            `**Pertanyaan Pemandu:** ${diagnosis.hits[0].socraticQuestion}`,
            `💡 *Petunjuk:* ${diagnosis.hits[0].hint}`,
          ].join("\n\n")
        : [
            `**Analisis CBM Offline:** ${diagnosis.summary}`,
            `**Langkah Berikutnya:** ${diagnosis.nextSocraticPrompt}`,
          ].join("\n\n");

    circuitState.setRightDrawerOpen(true);
    set((s) => ({
      tutorMessages: [
        ...s.tutorMessages,
        makeMessage("tutor", text, "cbm-offline"),
      ],
    }));
  },

  askTutor: async (rawQuestion) => {
    const question = rawQuestion.trim();
    if (!question || get().tutorLoading) return;

    const circuitState = useCircuitStore.getState();
    const quest = getQuestById(get().activeQuestId) ?? null;
    const validationResult = get().validationResult;

    const userMsg = makeMessage("user", question);
    set((s) => ({
      tutorMessages: [...s.tutorMessages, userMsg],
      tutorLoading: true,
    }));

    const diagnosis = analyzeCircuitWithCbm(
      circuitState.project,
      circuitState.simulation,
      quest,
      validationResult
    );

    const hasEsp32 = circuitState.project.components.some(
      (c) => c.type === "esp32-devkit"
    );
    const hasUno = circuitState.project.components.some(
      (c) => c.type === "arduino-uno"
    );
    const activeBoard =
      hasEsp32 && !hasUno
        ? "esp32-devkit"
        : hasUno && !hasEsp32
          ? "arduino-uno"
          : circuitState.codeBoardType;
    const activeMcuCode =
      circuitState.project.mcuCodes?.[activeBoard] ??
      quest?.starterMcuCode?.[activeBoard] ??
      (hasUno || hasEsp32 || circuitState.codeDrawerOpen
        ? getDefaultTemplate(activeBoard).code
        : "");
    const mcuContext =
      activeMcuCode || circuitState.codeDiagnostics.length > 0
        ? {
            board: activeBoard,
            code: activeMcuCode,
            diagnostics: circuitState.codeDiagnostics,
          }
        : null;

    const browserOnline =
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      typeof navigator.onLine === "boolean"
        ? navigator.onLine
        : get().isOnline;

    if (!browserOnline) {
      const offlineReply = answerQuestionOffline(
        question,
        diagnosis,
        circuitState.project,
        circuitState.simulation,
        quest,
        mcuContext
      );
      set((s) => ({
        isOnline: false,
        geminiStatus: "offline",
        tutorLoading: false,
        tutorMessages: [
          ...s.tutorMessages,
          makeMessage("tutor", offlineReply, "cbm-offline"),
        ],
      }));
      return;
    }

    try {
      const telemetry = buildCircuitTelemetrySummary(
        circuitState.project,
        circuitState.simulation,
        quest,
        validationResult,
        mcuContext
      );
      const historyPayload = get()
        .tutorMessages.slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/ai-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          history: historyPayload,
          telemetry,
          mcuContext,
          cbmSummary: `${diagnosis.summary} ${diagnosis.hits.map((h) => `${h.title}: ${h.explanation}`).join(" | ")}`,
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        fallback?: boolean;
        guarded?: boolean;
        layer?: "cbm-offline" | "gemini-online" | "rag-guardrail";
        reason?: string;
        reply?: string;
      };

      if (!data.fallback && data.reply) {
        const replyLayer =
          data.layer === "rag-guardrail" || data.guarded
            ? "rag-guardrail"
            : "gemini-online";
        set((s) => ({
          geminiStatus: replyLayer === "gemini-online" ? "ready" : s.geminiStatus,
          tutorLoading: false,
          tutorMessages: [
            ...s.tutorMessages,
            makeMessage("tutor", data.reply as string, replyLayer),
          ],
        }));
        return;
      }

      // Graceful fallback to Layer 1 CBM Offline when no API key / rate limit
      const offlineReply = answerQuestionOffline(
        question,
        diagnosis,
        circuitState.project,
        circuitState.simulation,
        quest,
        mcuContext
      );
      set((s) => ({
        geminiStatus: "fallback",
        tutorLoading: false,
        tutorMessages: [
          ...s.tutorMessages,
          makeMessage("tutor", offlineReply, "cbm-offline"),
        ],
      }));
    } catch {
      const offlineReply = answerQuestionOffline(
        question,
        diagnosis,
        circuitState.project,
        circuitState.simulation,
        quest,
        mcuContext
      );
      set((s) => ({
        geminiStatus: "fallback",
        tutorLoading: false,
        tutorMessages: [
          ...s.tutorMessages,
          makeMessage("tutor", offlineReply, "cbm-offline"),
        ],
      }));
    }
  },

  clearTutorMessages: () =>
    set({
      tutorMessages: [
        makeMessage(
          "tutor",
          "Riwayat diskusi dibersihkan. Tanyakan apa saja tentang rangkaianmu atau minta analisis CBM Offline kapan saja!",
          "cbm-offline"
        ),
      ],
    }),

  recordPlacementSnapshot: (mistakes, hasNewMistake) =>
    set((s) => {
      if (!hasNewMistake) {
        return {
          activeMistakes: mistakes,
          mistakeNotice: null,
        };
      }

      const nextCount = s.placementMistakeCount + 1;
      const unlocked = nextCount >= PLACEMENT_MISTAKE_THRESHOLD;
      const shouldOpen = shouldAutoOpenPlacementGuide(nextCount);

      return {
        activeMistakes: mistakes,
        placementMistakeCount: nextCount,
        placementGuideUnlocked: unlocked,
        placementGuideOpen: shouldOpen ? true : s.placementGuideOpen,
        ghostOverlayVisible: shouldOpen
          ? true
          : unlocked
            ? s.ghostOverlayVisible
            : false,
        mistakeNotice: null,
      };
    }),

  openPlacementGuide: () =>
    set((s) =>
      s.placementGuideUnlocked
        ? { placementGuideOpen: true, ghostOverlayVisible: true }
        : s
    ),

  closePlacementGuide: () => set({ placementGuideOpen: false }),

  toggleGhostOverlay: () =>
    set((s) =>
      s.placementGuideUnlocked
        ? { ghostOverlayVisible: !s.ghostOverlayVisible }
        : s
    ),

  setGhostOverlayVisible: (visible) =>
    set((s) =>
      s.placementGuideUnlocked ? { ghostOverlayVisible: visible } : s
    ),

  dismissMistakeNotice: () => set({ mistakeNotice: null }),

  resetPlacementTracking: () =>
    set({
      placementMistakeCount: 0,
      activeMistakes: [],
      placementGuideUnlocked: false,
      placementGuideOpen: false,
      ghostOverlayVisible: false,
      mistakeNotice: null,
    }),
}));
