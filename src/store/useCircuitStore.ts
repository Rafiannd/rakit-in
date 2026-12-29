"use client";

import { create } from "zustand";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  createLogicAndDemoProject,
  createStarterProject,
} from "@/data/starterCircuit";
import { simulateCircuit } from "@/engine/simulateCircuit";
import { isBreadboardType, snapToGrid } from "@/lib/breadboardMath";
import {
  checkSameBreadboardStripWire,
  findEmptyPeerHolesInSameStrip,
  getOccupiedBreadboardHoles,
  holeOccupancyKey,
  isInstrumentProbeAnchor,
  resolveSeatedBreadboardHole,
} from "@/lib/breadboardOccupancy";
import { findSmartComponentPlacement } from "@/lib/breadboardSeating";
import { assignTidyWireLanes } from "@/lib/wireRouter";
import {
  getActiveOrLatestProject,
  loadProgress,
  saveProgress,
  saveProject,
} from "@/lib/storage";
import type {
  AvometerMode,
  CanvasNote,
  CircuitProject,
  ComponentProperties,
  ComponentType,
  CurrentFlowMode,
  LearningProgress,
  NoteColor,
  PlacedComponent,
  RotationDeg,
  SimulationResult,
  Wire,
  WireAnchor,
  WireRouteMode,
  WireWaypoint,
} from "@/types/circuit";

export interface WireFeedbackNotice {
  id: number;
  tone: "info" | "warning";
  message: string;
  breadboardId?: string;
  occupiedHoleId?: string;
  suggestedHoleIds?: string[];
}

export const WIRE_COLOR_PALETTE = [
  { label: "Merah (+V)", hex: "#EF4444" },
  { label: "Hitam (GND)", hex: "#111827" },
  { label: "Biru (Sinyal)", hex: "#3B82F6" },
  { label: "Kuning / Oranye", hex: "#F59E0B" },
  { label: "Hijau (Output)", hex: "#10B981" },
  { label: "Ungu", hex: "#8B5CF6" },
];

let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleAutoSave(project: CircuitProject, onSaved: (ts: number) => void) {
  if (typeof window === "undefined") return;
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    saveProject(project)
      .then(() => onSaved(Date.now()))
      .catch(() => {
        // Ignore IndexedDB transient errors
      });
  }, 350);
}

function sameAnchor(a: WireAnchor, b: WireAnchor): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "pin" && b.kind === "pin") {
    return a.componentId === b.componentId && a.pinId === b.pinId;
  }
  if (a.kind === "hole" && b.kind === "hole") {
    return a.breadboardId === b.breadboardId && a.holeId === b.holeId;
  }
  return false;
}

function isFreeMoveComponent(type: ComponentType): boolean {
  return (
    type === "avo-probe" ||
    type === "oscilloscope" ||
    type === "dc-supply" ||
    type === "battery-9v" ||
    type === "battery-aa" ||
    type === "arduino-uno" ||
    type === "esp32-devkit" ||
    type === "servo-sg90" ||
    type === "dc-motor"
  );
}

function snapComponentCoord(type: ComponentType, value: number): number {
  return isFreeMoveComponent(type) ? Math.round(value / 4) * 4 : snapToGrid(value);
}

const MAX_HISTORY = 50;

interface HistorySnapshot {
  id: string;
  name: string;
  description?: string;
  components: PlacedComponent[];
  wires: Wire[];
  notes: CanvasNote[];
  mcuCodes?: CircuitProject["mcuCodes"];
}

export function cloneComponentProps(
  props: ComponentProperties
): ComponentProperties {
  if (typeof structuredClone === "function") {
    return structuredClone(props);
  }
  return JSON.parse(JSON.stringify(props)) as ComponentProperties;
}

export function cloneSnapshot(project: CircuitProject): HistorySnapshot {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    components: project.components.map((c) => ({
      ...c,
      props: cloneComponentProps(c.props),
    })),
    wires: project.wires.map((w) => ({
      ...w,
      from: { ...w.from },
      to: { ...w.to },
      ...(w.waypoints ? { waypoints: w.waypoints.map((pt) => ({ ...pt })) } : {}),
    })),
    notes: (project.notes ?? []).map((n) => ({ ...n })),
    ...(project.mcuCodes ? { mcuCodes: { ...project.mcuCodes } } : {}),
  };
}

const initialProject = createStarterProject();
const initialSimulation: SimulationResult = {
  ...simulateCircuit(
    initialProject.components,
    initialProject.wires,
    "VDC",
    true
  ),
  solvedInMs: 0,
};

interface CircuitStoreState {
  project: CircuitProject;
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  canUndo: boolean;
  canRedo: boolean;
  masterPowerOn: boolean;
  avometerMode: AvometerMode;
  xrayMode: boolean;
  breadboardLocked: boolean;
  canvasLocked: boolean;
  showWireLabels: boolean;
  showCurrentFlow: boolean;
  currentFlowMode: CurrentFlowMode;
  wireRouteMode: WireRouteMode;

  selectedComponentId: string | null;
  selectedComponentIds: string[];
  selectedWireId: string | null;
  selectedNoteId: string | null;
  pendingWireStart: WireAnchor | null;
  pendingWireWaypoints: WireWaypoint[];
  wireFeedbackNotice: WireFeedbackNotice | null;
  selectedWireColor: string;
  lastAddedWireId: string | null;
  visualRotationAngles: Record<string, number>;
  favoriteComponents: ComponentType[];

  leftSidebarOpen: boolean;
  rightDrawerOpen: boolean;
  codeDrawerOpen: boolean;
  codeDrawerWidth: number;
  codeTargetMcuId: string | null;
  codeBoardType: "arduino-uno" | "esp32-devkit";
  codeRunning: boolean;
  codeDiagnostics: Array<{
    line: number;
    message: string;
    severity: "error" | "warning" | "info";
  }>;
  bottomDockOpen: boolean;
  avometerOpen: boolean;
  oscilloscopeOpen: boolean;
  safetyLogOpen: boolean;
  leftSidebarWidth: number;
  rightDrawerWidth: number;
  bottomDockHeight: number;
  avometerHeight: number;
  oscilloscopeHeight: number;
  avometerSplitPct: number;
  zenMode: boolean;
  zenSnapshot: { left: boolean; right: boolean; avo: boolean; log: boolean } | null;
  isCompactViewport: boolean;
  isMobileViewport: boolean;

  simulation: SimulationResult;
  storageReady: boolean;
  lastSavedAt: number | null;
  progress: LearningProgress;

  hydrateFromStorage: () => Promise<void>;
  setProjectName: (name: string) => void;
  addComponent: (
    type: ComponentType,
    x?: number,
    y?: number,
    autoSelect?: boolean
  ) => void;
  moveComponent: (id: string, x: number, y: number, skipHistory?: boolean) => void;
  moveComponentsBatch: (
    updates: { id: string; x: number; y: number }[],
    skipHistory?: boolean
  ) => void;
  rotateComponent: (id: string, direction?: 1 | -1) => void;
  flipComponent180: (id: string) => void;
  toggleFavoriteComponent: (type: ComponentType) => void;
  tidyWires: () => void;
  duplicateSelected: () => void;
  pushHistoryCheckpoint: () => void;
  undo: () => void;
  redo: () => void;
  updateComponentProps: (
    id: string,
    patch: Partial<ComponentProperties>,
    skipHistory?: boolean
  ) => void;
  updateComponentLabel: (
    id: string,
    label: string,
    skipHistory?: boolean
  ) => void;
  disconnectComponentWires: (id: string) => void;
  parkAllAvoProbes: (avoCompId?: string) => void;
  swapAvoProbes: (avoCompId?: string) => void;
  clearAllWires: () => void;
  toggleSwitch: (id: string) => void;
  setPushButtonPressed: (id: string, pressed: boolean) => void;
  togglePushButtonLatch: (id: string) => void;
  selectComponent: (id: string | null) => void;
  toggleComponentSelection: (id: string) => void;
  setSelectedComponentIds: (ids: string[]) => void;
  selectWire: (id: string | null) => void;
  selectNote: (id: string | null) => void;
  addNote: (
    x?: number,
    y?: number,
    text?: string,
    color?: NoteColor,
    title?: string
  ) => string;
  updateNote: (
    id: string,
    patch: Partial<Pick<CanvasNote, "title" | "text" | "color">>,
    skipHistory?: boolean
  ) => void;
  moveNote: (id: string, x: number, y: number, skipHistory?: boolean) => void;
  removeNote: (id: string) => void;
  removeSelected: () => void;
  removeComponent: (id: string) => void;
  removeWire: (id: string) => void;

  setSelectedWireColor: (color: string) => void;
  startOrFinishTapWire: (anchor: WireAnchor) => boolean;
  addPendingWireWaypoint: (pt: WireWaypoint) => void;
  popPendingWireWaypoint: () => void;
  addWire: (
    from: WireAnchor,
    to: WireAnchor,
    color?: string,
    waypoints?: WireWaypoint[]
  ) => boolean;
  moveWireEndpoint: (
    wireId: string,
    end: "from" | "to",
    newAnchor: WireAnchor
  ) => boolean;
  insertWireWaypoint: (wireId: string, index: number, pt: WireWaypoint) => void;
  moveWireWaypoint: (
    wireId: string,
    index: number,
    pt: WireWaypoint,
    skipHistory?: boolean
  ) => void;
  removeWireWaypoint: (wireId: string, index: number) => void;
  dismissWireFeedbackNotice: () => void;
  setAvoProbeTarget: (
    avoCompId: string,
    probePin: "red" | "black",
    target: WireAnchor | null
  ) => void;
  updateWire: (
    id: string,
    patch: Partial<Pick<Wire, "color" | "label" | "routeMode" | "waypoints">>,
    skipHistory?: boolean
  ) => void;
  cancelPendingWire: () => void;

  setAvometerMode: (mode: AvometerMode, avoCompId?: string) => void;
  setMasterPowerOn: (on: boolean) => void;
  toggleXrayMode: () => void;
  toggleBreadboardLock: () => void;
  toggleCanvasLock: () => void;
  toggleShowWireLabels: () => void;
  toggleShowCurrentFlow: () => void;
  setCurrentFlowMode: (mode: CurrentFlowMode) => void;
  setWireRouteMode: (mode: WireRouteMode) => void;
  toggleWireRouteMode: () => void;

  setCompactViewport: (compact: boolean) => void;
  setMobileViewport: (mobile: boolean) => void;
  toggleLeftSidebar: () => void;
  toggleRightDrawer: () => void;
  toggleCodeDrawer: () => void;
  setCodeDrawerOpen: (open: boolean) => void;
  openCodeEditorForMcu: (
    compId: string | null,
    board: "arduino-uno" | "esp32-devkit"
  ) => void;
  setCodeDrawerWidth: (width: number) => void;
  setCodeBoardType: (board: "arduino-uno" | "esp32-devkit") => void;
  setCodeRunning: (running: boolean) => void;
  setCodeDiagnostics: (
    diagnostics: Array<{
      line: number;
      message: string;
      severity: "error" | "warning" | "info";
    }>
  ) => void;
  setProjectMcuCode: (
    board: "arduino-uno" | "esp32-devkit",
    code: string
  ) => void;
  toggleBottomDock: () => void;
  toggleAvometerOpen: () => void;
  toggleOscilloscopeOpen: () => void;
  toggleSafetyLogOpen: () => void;
  setLeftSidebarWidth: (width: number) => void;
  setRightDrawerWidth: (width: number) => void;
  setBottomDockHeight: (height: number) => void;
  setAvometerHeight: (height: number) => void;
  setOscilloscopeHeight: (height: number) => void;
  setAvometerSplitPct: (pct: number) => void;
  toggleZenMode: () => void;
  setLeftSidebarOpen: (open: boolean) => void;
  setRightDrawerOpen: (open: boolean) => void;

  loadProjectData: (project: CircuitProject) => void;
  resetToStarter: () => void;
  loadLogicDemo: () => void;
  clearWorkspace: () => void;
}

export const useCircuitStore = create<CircuitStoreState>((set, get) => {
  const commitProject = (
    nextProject: CircuitProject,
    extraPartial: Partial<CircuitStoreState> = {},
    skipHistory = false
  ) => {
    const state = get();
    const sim = simulateCircuit(
      nextProject.components,
      nextProject.wires,
      state.avometerMode,
      state.masterPowerOn
    );
    let nextPast = state.past;
    let nextFuture = state.future;
    if (!skipHistory) {
      nextPast = [...state.past, cloneSnapshot(state.project)].slice(
        -MAX_HISTORY
      );
      nextFuture = [];
    }
    set({
      project: nextProject,
      simulation: sim,
      past: nextPast,
      future: nextFuture,
      canUndo: nextPast.length > 0,
      canRedo: nextFuture.length > 0,
      ...extraPartial,
    });
    scheduleAutoSave(nextProject, (ts) => set({ lastSavedAt: ts }));
  };

  return {
    project: initialProject,
    past: [],
    future: [],
    canUndo: false,
    canRedo: false,
    masterPowerOn: true,
    avometerMode: "VDC",
    xrayMode: false,
    breadboardLocked: false,
    canvasLocked: false,
    showWireLabels: true,
    showCurrentFlow: true,
    currentFlowMode: "conventional",
    wireRouteMode: "curved",

    selectedComponentId: null,
    selectedComponentIds: [],
    selectedWireId: null,
    selectedNoteId: null,
    pendingWireStart: null,
    pendingWireWaypoints: [],
    wireFeedbackNotice: null,
    selectedWireColor: "#3B82F6",
    lastAddedWireId: null,
    visualRotationAngles: {},
    favoriteComponents: [],

    leftSidebarOpen: true,
    rightDrawerOpen: false,
    codeDrawerOpen: false,
    codeDrawerWidth: 440,
    codeTargetMcuId: null,
    codeBoardType: "arduino-uno",
    codeRunning: false,
    codeDiagnostics: [],
    bottomDockOpen: true,
    avometerOpen: true,
    oscilloscopeOpen: true,
    safetyLogOpen: true,
    leftSidebarWidth: 280,
    rightDrawerWidth: 340,
    bottomDockHeight: 104,
    avometerHeight: 216,
    oscilloscopeHeight: 204,
    avometerSplitPct: 44,
    zenMode: false,
    zenSnapshot: null,
    isCompactViewport: false,
    isMobileViewport: false,

    simulation: initialSimulation,
    storageReady: false,
    lastSavedAt: null,
    progress: {
      id: "default-student-progress",
      completedExperiments: [],
      totalSimulationsRun: 1,
      safetyWarningsResolved: 0,
      lastActivityAt: Date.now(),
    },

    hydrateFromStorage: async () => {
      try {
        let savedFavorites: ComponentType[] = [];
        if (typeof window !== "undefined") {
          try {
            const rawFav = window.localStorage.getItem("rakitin:favorite-components");
            if (rawFav) {
              const parsed = JSON.parse(rawFav) as unknown;
              if (Array.isArray(parsed)) {
                savedFavorites = parsed.filter(
                  (t): t is ComponentType =>
                    typeof t === "string" && t in COMPONENT_CATALOG
                );
              }
            }
          } catch {
            // Ignore malformed favorites storage
          }
        }

        const [storedProject, storedProgress] = await Promise.all([
          getActiveOrLatestProject(),
          loadProgress(),
        ]);

        if (storedProject) {
          const state = get();
          const sim = simulateCircuit(
            storedProject.components,
            storedProject.wires,
            state.avometerMode,
            state.masterPowerOn
          );
          set({
            project: storedProject,
            past: [],
            future: [],
            canUndo: false,
            canRedo: false,
            simulation: sim,
            progress: storedProgress,
            storageReady: true,
            lastSavedAt: storedProject.updatedAt,
            favoriteComponents: savedFavorites,
            visualRotationAngles: {},
          });
        } else {
          await saveProject(get().project);
          const updatedProg = await saveProgress({
            totalSimulationsRun: storedProgress.totalSimulationsRun + 1,
          });
          set({
            progress: updatedProg,
            storageReady: true,
            lastSavedAt: Date.now(),
            favoriteComponents: savedFavorites,
            visualRotationAngles: {},
          });
        }
      } catch {
        set({ storageReady: true });
      }
    },

    setProjectName: (name) => {
      const curr = get().project;
      commitProject({
        ...curr,
        name: name.trim() || "Rangkaian Tanpa Nama",
        updatedAt: Date.now(),
      });
    },

    addComponent: (type, x, y, autoSelect = true) => {
      const def = COMPONENT_CATALOG[type];
      if (!def) return;
      const curr = get().project;
      const pos =
        x !== undefined && y !== undefined
          ? { x: snapToGrid(x), y: snapToGrid(y) }
          : findSmartComponentPlacement(type, curr.components, curr.wires);
      const placed: PlacedComponent = {
        id: `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        type,
        x: pos.x,
        y: pos.y,
        rotation: 0,
        label: def.shortName,
        props:
          type === "avo-probe"
            ? { ...def.defaultProps, avometerMode: "VDC" }
            : { ...def.defaultProps },
      };
      commitProject(
        {
          ...curr,
          components: [...curr.components, placed],
          updatedAt: Date.now(),
        },
        autoSelect ? { selectedComponentId: placed.id, selectedWireId: null } : {}
      );
    },

    moveComponent: (id, x, y, skipHistory = false) => {
      const curr = get().project;
      const nextComps = curr.components.map((c) =>
        c.id === id
          ? {
              ...c,
              x: snapComponentCoord(c.type, x),
              y: snapComponentCoord(c.type, y),
            }
          : c
      );
      commitProject(
        {
          ...curr,
          components: nextComps,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    moveComponentsBatch: (updates, skipHistory = false) => {
      if (updates.length === 0) return;
      const curr = get().project;
      const rawMap = new Map(updates.map((u) => [u.id, { x: u.x, y: u.y }]));
      const nextComps = curr.components.map((c) => {
        const pos = rawMap.get(c.id);
        return pos
          ? {
              ...c,
              x: snapComponentCoord(c.type, pos.x),
              y: snapComponentCoord(c.type, pos.y),
            }
          : c;
      });
      commitProject(
        {
          ...curr,
          components: nextComps,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    rotateComponent: (id, direction = 1) => {
      const state = get();
      const curr = state.project;
      const target = curr.components.find((c) => c.id === id);
      if (!target || isBreadboardType(target.type)) return;
      const stepDeg = direction === -1 ? -90 : 90;
      const delta = direction === -1 ? 270 : 90;
      const nextComps = curr.components.map((c) => {
        if (c.id !== id) return c;
        const nextRot = ((c.rotation + delta) % 360) as RotationDeg;
        return { ...c, rotation: nextRot };
      });
      const prevVisual = state.visualRotationAngles[id] ?? target.rotation;
      commitProject(
        {
          ...curr,
          components: nextComps,
          updatedAt: Date.now(),
        },
        {
          visualRotationAngles: {
            ...state.visualRotationAngles,
            [id]: prevVisual + stepDeg,
          },
        }
      );
    },

    flipComponent180: (id) => {
      const state = get();
      const curr = state.project;
      const target = curr.components.find((c) => c.id === id);
      if (!target || isBreadboardType(target.type)) return;
      const nextComps = curr.components.map((c) => {
        if (c.id !== id) return c;
        const nextRot = ((c.rotation + 180) % 360) as RotationDeg;
        return { ...c, rotation: nextRot };
      });
      const prevVisual = state.visualRotationAngles[id] ?? target.rotation;
      commitProject(
        {
          ...curr,
          components: nextComps,
          updatedAt: Date.now(),
        },
        {
          visualRotationAngles: {
            ...state.visualRotationAngles,
            [id]: prevVisual + 180,
          },
        }
      );
    },

    toggleFavoriteComponent: (type) => {
      set((s) => {
        const exists = s.favoriteComponents.includes(type);
        const next = exists
          ? s.favoriteComponents.filter((t) => t !== type)
          : [...s.favoriteComponents, type];
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(
              "rakitin:favorite-components",
              JSON.stringify(next)
            );
          } catch {
            // Ignore quota errors
          }
        }
        return { favoriteComponents: next };
      });
    },

    tidyWires: () => {
      const state = get();
      const curr = state.project;
      if (curr.wires.length === 0) {
        set({ wireRouteMode: "orthogonal" });
        return;
      }
      const lanes = assignTidyWireLanes(curr.wires, curr.components);
      const nextWires = curr.wires.map((w) => {
        if (!(w.id in lanes)) return w;
        return {
          ...w,
          routeMode: "orthogonal" as const,
          tidyLane: lanes[w.id],
        };
      });
      commitProject(
        {
          ...curr,
          wires: nextWires,
          updatedAt: Date.now(),
        },
        {
          wireRouteMode: "orthogonal",
          lastAddedWireId: null,
        }
      );
    },

    duplicateSelected: () => {
      const state = get();
      if (!state.selectedComponentId) return;
      const source = state.project.components.find(
        (c) => c.id === state.selectedComponentId
      );
      if (!source) return;
      const isBb = isBreadboardType(source.type);
      let nextX = snapToGrid(isBb ? source.x : source.x + 32);
      let nextY = snapToGrid(isBb ? source.y + 336 : source.y + 32);

      if (!isBb) {
        const candidates: [number, number][] = [
          [32, 0],
          [0, 32],
          [32, 32],
          [-32, 0],
          [0, -32],
          [64, 0],
          [0, 64],
          [48, 48],
        ];
        for (const [dx, dy] of candidates) {
          const cx = snapToGrid(source.x + dx);
          const cy = snapToGrid(source.y + dy);
          const collides = state.project.components.some(
            (other) =>
              !isBreadboardType(other.type) &&
              Math.hypot(other.x - cx, other.y - cy) < 20
          );
          if (!collides) {
            nextX = cx;
            nextY = cy;
            break;
          }
        }
      }

      const copy: PlacedComponent = {
        ...source,
        id: `${source.type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        x: nextX,
        y: nextY,
        props: { ...source.props },
      };
      commitProject(
        {
          ...state.project,
          components: [...state.project.components, copy],
          updatedAt: Date.now(),
        },
        { selectedComponentId: copy.id, selectedWireId: null }
      );
    },

    pushHistoryCheckpoint: () => {
      const state = get();
      const nextPast = [...state.past, cloneSnapshot(state.project)].slice(
        -MAX_HISTORY
      );
      set({
        past: nextPast,
        future: [],
        canUndo: nextPast.length > 0,
        canRedo: false,
      });
    },

    undo: () => {
      const state = get();
      if (state.past.length === 0) return;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      const nextFuture = [
        cloneSnapshot(state.project),
        ...state.future,
      ].slice(0, MAX_HISTORY);

      const restoredProject: CircuitProject = {
        ...state.project,
        id: previous.id,
        name: previous.name,
        description: previous.description,
        components: previous.components.map((c) => ({
          ...c,
          props: cloneComponentProps(c.props),
        })),
        wires: previous.wires.map((w) => ({
          ...w,
          from: { ...w.from },
          to: { ...w.to },
          ...(w.waypoints ? { waypoints: w.waypoints.map((pt) => ({ ...pt })) } : {}),
        })),
        notes: previous.notes.map((n) => ({ ...n })),
        mcuCodes: previous.mcuCodes ? { ...previous.mcuCodes } : undefined,
        updatedAt: Date.now(),
      };
      const sim = simulateCircuit(
        restoredProject.components,
        restoredProject.wires,
        state.avometerMode,
        state.masterPowerOn
      );
      const stillSelectedComp = restoredProject.components.some(
        (c) => c.id === state.selectedComponentId
      )
        ? state.selectedComponentId
        : null;
      const stillSelectedWire = restoredProject.wires.some(
        (w) => w.id === state.selectedWireId
      )
        ? state.selectedWireId
        : null;
      const stillSelectedNote = (restoredProject.notes ?? []).some(
        (n) => n.id === state.selectedNoteId
      )
        ? state.selectedNoteId
        : null;

      set({
        project: restoredProject,
        simulation: sim,
        past: nextPast,
        future: nextFuture,
        canUndo: nextPast.length > 0,
        canRedo: nextFuture.length > 0,
        pendingWireStart: null,
        selectedComponentId: stillSelectedComp,
        selectedWireId: stillSelectedWire,
        selectedNoteId: stillSelectedNote,
        visualRotationAngles: {},
      });
      scheduleAutoSave(restoredProject, (ts) => set({ lastSavedAt: ts }));
    },

    redo: () => {
      const state = get();
      if (state.future.length === 0) return;
      const nextSnap = state.future[0];
      const nextFuture = state.future.slice(1);
      const nextPast = [...state.past, cloneSnapshot(state.project)].slice(
        -MAX_HISTORY
      );

      const restoredProject: CircuitProject = {
        ...state.project,
        id: nextSnap.id,
        name: nextSnap.name,
        description: nextSnap.description,
        components: nextSnap.components.map((c) => ({
          ...c,
          props: cloneComponentProps(c.props),
        })),
        wires: nextSnap.wires.map((w) => ({
          ...w,
          from: { ...w.from },
          to: { ...w.to },
          ...(w.waypoints ? { waypoints: w.waypoints.map((pt) => ({ ...pt })) } : {}),
        })),
        notes: nextSnap.notes.map((n) => ({ ...n })),
        mcuCodes: nextSnap.mcuCodes ? { ...nextSnap.mcuCodes } : undefined,
        updatedAt: Date.now(),
      };
      const sim = simulateCircuit(
        restoredProject.components,
        restoredProject.wires,
        state.avometerMode,
        state.masterPowerOn
      );
      const stillSelectedComp = restoredProject.components.some(
        (c) => c.id === state.selectedComponentId
      )
        ? state.selectedComponentId
        : null;
      const stillSelectedWire = restoredProject.wires.some(
        (w) => w.id === state.selectedWireId
      )
        ? state.selectedWireId
        : null;
      const stillSelectedNote = (restoredProject.notes ?? []).some(
        (n) => n.id === state.selectedNoteId
      )
        ? state.selectedNoteId
        : null;

      set({
        project: restoredProject,
        simulation: sim,
        past: nextPast,
        future: nextFuture,
        canUndo: nextPast.length > 0,
        canRedo: nextFuture.length > 0,
        pendingWireStart: null,
        selectedComponentId: stillSelectedComp,
        selectedWireId: stillSelectedWire,
        selectedNoteId: stillSelectedNote,
        visualRotationAngles: {},
      });
      scheduleAutoSave(restoredProject, (ts) => set({ lastSavedAt: ts }));
    },

    updateComponentProps: (id, patch, skipHistory = false) => {
      const curr = get().project;
      const nextComps = curr.components.map((c) =>
        c.id === id ? { ...c, props: { ...c.props, ...patch } } : c
      );
      commitProject(
        {
          ...curr,
          components: nextComps,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    updateComponentLabel: (id, label, skipHistory = false) => {
      const curr = get().project;
      const nextComps = curr.components.map((c) =>
        c.id === id ? { ...c, label } : c
      );
      commitProject(
        {
          ...curr,
          components: nextComps,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    disconnectComponentWires: (id) => {
      const curr = get().project;
      const filtered = curr.wires.filter(
        (w) =>
          !(w.from.kind === "pin" && w.from.componentId === id) &&
          !(w.to.kind === "pin" && w.to.componentId === id)
      );
      if (filtered.length === curr.wires.length) return;
      commitProject(
        {
          ...curr,
          wires: filtered,
          updatedAt: Date.now(),
        },
        { pendingWireStart: null }
      );
    },

    parkAllAvoProbes: (avoCompId) => {
      const state = get();
      const curr = state.project;
      const targetId =
        avoCompId ??
        curr.components.find((c) => c.type === "avo-probe")?.id;
      if (!targetId) return;
      const filtered = curr.wires.filter((w) => {
        const isTargetPin = (a: WireAnchor) =>
          a.kind === "pin" &&
          a.componentId === targetId &&
          (a.pinId === "red" || a.pinId === "black");
        return !isTargetPin(w.from) && !isTargetPin(w.to);
      });
      if (filtered.length === curr.wires.length) return;
      commitProject(
        {
          ...curr,
          wires: filtered,
          updatedAt: Date.now(),
        },
        { pendingWireStart: null }
      );
    },

    swapAvoProbes: (avoCompId) => {
      const state = get();
      const curr = state.project;
      const targetId =
        avoCompId ??
        curr.components.find((c) => c.type === "avo-probe")?.id;
      if (!targetId) return;

      let changed = false;
      const swapAnchor = (a: WireAnchor): WireAnchor => {
        if (a.kind === "pin" && a.componentId === targetId) {
          if (a.pinId === "red") {
            changed = true;
            return { ...a, pinId: "black" };
          }
          if (a.pinId === "black") {
            changed = true;
            return { ...a, pinId: "red" };
          }
        }
        return a;
      };

      const nextWires = curr.wires.map((w) => {
        const nextFrom = swapAnchor(w.from);
        const nextTo = swapAnchor(w.to);
        if (nextFrom === w.from && nextTo === w.to) return w;
        const isNowRed =
          (nextFrom.kind === "pin" &&
            nextFrom.componentId === targetId &&
            nextFrom.pinId === "red") ||
          (nextTo.kind === "pin" &&
            nextTo.componentId === targetId &&
            nextTo.pinId === "red");
        return {
          ...w,
          from: nextFrom,
          to: nextTo,
          color: isNowRed ? "#DC2626" : "#1E293B",
        };
      });

      if (!changed) return;
      commitProject(
        {
          ...curr,
          wires: nextWires,
          updatedAt: Date.now(),
        },
        { pendingWireStart: null }
      );
    },

    clearAllWires: () => {
      const curr = get().project;
      if (curr.wires.length === 0) return;
      commitProject(
        {
          ...curr,
          wires: [],
          updatedAt: Date.now(),
        },
        { selectedWireId: null, pendingWireStart: null }
      );
    },

    toggleSwitch: (id) => {
      const curr = get().project;
      const nextComps = curr.components.map((c) =>
        c.id === id
          ? { ...c, props: { ...c.props, isClosed: !c.props.isClosed } }
          : c
      );
      commitProject({
        ...curr,
        components: nextComps,
        updatedAt: Date.now(),
      });
    },

    setPushButtonPressed: (id, pressed) => {
      const curr = get().project;
      const target = curr.components.find((c) => c.id === id);
      if (!target || Boolean(target.props.isPressed) === pressed) return;
      const nextComps = curr.components.map((c) =>
        c.id === id ? { ...c, props: { ...c.props, isPressed: pressed } } : c
      );
      commitProject(
        {
          ...curr,
          components: nextComps,
          updatedAt: Date.now(),
        },
        {},
        true
      );
    },

    togglePushButtonLatch: (id) => {
      const curr = get().project;
      const nextComps = curr.components.map((c) =>
        c.id === id
          ? { ...c, props: { ...c.props, isClosed: !c.props.isClosed } }
          : c
      );
      commitProject({
        ...curr,
        components: nextComps,
        updatedAt: Date.now(),
      });
    },

    selectComponent: (id) =>
      set({
        selectedComponentId: id,
        selectedComponentIds: id ? [id] : [],
        selectedWireId: null,
        selectedNoteId: null,
      }),

    toggleComponentSelection: (id) =>
      set((s) => {
        const exists = s.selectedComponentIds.includes(id);
        const nextIds = exists
          ? s.selectedComponentIds.filter((cid) => cid !== id)
          : [...s.selectedComponentIds, id];
        return {
          selectedComponentIds: nextIds,
          selectedComponentId:
            nextIds.length > 0 ? nextIds[nextIds.length - 1] : null,
          selectedWireId: null,
          selectedNoteId: null,
        };
      }),

    setSelectedComponentIds: (ids) => {
      const unique = Array.from(new Set(ids));
      set({
        selectedComponentIds: unique,
        selectedComponentId: unique.length > 0 ? unique[unique.length - 1] : null,
        selectedWireId: null,
        selectedNoteId: null,
      });
    },

    selectWire: (id) =>
      set({
        selectedWireId: id,
        selectedComponentId: null,
        selectedComponentIds: [],
        selectedNoteId: null,
      }),

    selectNote: (id) =>
      set({
        selectedNoteId: id,
        selectedComponentId: null,
        selectedComponentIds: [],
        selectedWireId: null,
      }),

    addNote: (x, y, text = "Catatan baru", color = "yellow", title = "Catatan") => {
      const curr = get().project;
      const existingNotes = curr.notes ?? [];
      const primaryBb = curr.components.find((c) => isBreadboardType(c.type));
      const offset = (existingNotes.length % 4) * 24;
      const defaultX = primaryBb ? snapToGrid(primaryBb.x + offset) : 288 + offset;
      const defaultY = primaryBb ? Math.max(24, snapToGrid(primaryBb.y - 84 + offset)) : 64 + offset;
      const newNote: CanvasNote = {
        id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        x: x !== undefined ? Math.round(x / 4) * 4 : defaultX,
        y: y !== undefined ? Math.round(y / 4) * 4 : defaultY,
        title: title.slice(0, 48),
        text: text.slice(0, 240),
        color,
      };
      commitProject(
        {
          ...curr,
          notes: [...existingNotes, newNote],
          updatedAt: Date.now(),
        },
        {
          selectedNoteId: newNote.id,
          selectedComponentId: null,
          selectedComponentIds: [],
          selectedWireId: null,
        }
      );
      return newNote.id;
    },

    updateNote: (id, patch, skipHistory = false) => {
      const curr = get().project;
      const notes = curr.notes ?? [];
      if (!notes.some((n) => n.id === id)) return;
      const nextNotes = notes.map((n) =>
        n.id === id
          ? {
              ...n,
              ...patch,
              title: patch.title !== undefined ? patch.title.slice(0, 48) : n.title,
              text: patch.text !== undefined ? patch.text.slice(0, 240) : n.text,
            }
          : n
      );
      commitProject(
        {
          ...curr,
          notes: nextNotes,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    moveNote: (id, x, y, skipHistory = false) => {
      const curr = get().project;
      const notes = curr.notes ?? [];
      if (!notes.some((n) => n.id === id)) return;
      const snappedX = Math.round(x / 4) * 4;
      const snappedY = Math.round(y / 4) * 4;
      const nextNotes = notes.map((n) =>
        n.id === id ? { ...n, x: snappedX, y: snappedY } : n
      );
      commitProject(
        {
          ...curr,
          notes: nextNotes,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    removeNote: (id) => {
      const state = get();
      const curr = state.project;
      const notes = curr.notes ?? [];
      if (!notes.some((n) => n.id === id)) return;
      commitProject(
        {
          ...curr,
          notes: notes.filter((n) => n.id !== id),
          updatedAt: Date.now(),
        },
        {
          selectedNoteId: state.selectedNoteId === id ? null : state.selectedNoteId,
        }
      );
    },

    removeSelected: () => {
      const state = get();
      if (state.selectedNoteId) {
        state.removeNote(state.selectedNoteId);
        return;
      }
      if (state.selectedWireId) {
        state.removeWire(state.selectedWireId);
      } else if (state.selectedComponentIds.length > 1) {
        const dropSet = new Set(state.selectedComponentIds);
        const curr = state.project;
        const nextComps = curr.components.filter((c) => !dropSet.has(c.id));
        const nextWires = curr.wires.filter((w) => {
          if (w.from.kind === "pin" && dropSet.has(w.from.componentId)) return false;
          if (w.to.kind === "pin" && dropSet.has(w.to.componentId)) return false;
          if (w.from.kind === "hole" && dropSet.has(w.from.breadboardId)) return false;
          if (w.to.kind === "hole" && dropSet.has(w.to.breadboardId)) return false;
          return true;
        });
        commitProject(
          {
            ...curr,
            components: nextComps,
            wires: nextWires,
            updatedAt: Date.now(),
          },
          {
            selectedComponentId: null,
            selectedComponentIds: [],
          }
        );
      } else if (state.selectedComponentId) {
        state.removeComponent(state.selectedComponentId);
      }
    },

    removeComponent: (id) => {
      const curr = get().project;
      const nextComps = curr.components.filter((c) => c.id !== id);
      const nextWires = curr.wires.filter((w) => {
        if (w.from.kind === "pin" && w.from.componentId === id) return false;
        if (w.to.kind === "pin" && w.to.componentId === id) return false;
        if (w.from.kind === "hole" && w.from.breadboardId === id) return false;
        if (w.to.kind === "hole" && w.to.breadboardId === id) return false;
        return true;
      });
      commitProject(
        {
          ...curr,
          components: nextComps,
          wires: nextWires,
          updatedAt: Date.now(),
        },
        {
          selectedComponentId:
            get().selectedComponentId === id ? null : get().selectedComponentId,
          selectedComponentIds: get().selectedComponentIds.filter(
            (cid) => cid !== id
          ),
        }
      );
    },

    removeWire: (id) => {
      const curr = get().project;
      commitProject(
        {
          ...curr,
          wires: curr.wires.filter((w) => w.id !== id),
          updatedAt: Date.now(),
        },
        {
          selectedWireId:
            get().selectedWireId === id ? null : get().selectedWireId,
        }
      );
    },

    setSelectedWireColor: (color) => set({ selectedWireColor: color }),

    startOrFinishTapWire: (anchor) => {
      const state = get();
      const curr = state.project;

      const checkHoleAllowed = (targetAnchor: WireAnchor, probeExempt: boolean) => {
        if (probeExempt) return true;
        const resolvedHole = resolveSeatedBreadboardHole(
          targetAnchor,
          curr.components
        );
        if (!resolvedHole) return true;
        const occupied = getOccupiedBreadboardHoles(curr.components, curr.wires);
        const occ = occupied.get(
          holeOccupancyKey(resolvedHole.breadboardId, resolvedHole.holeId)
        );
        if (!occ) return true;
        const bb = curr.components.find((c) => c.id === resolvedHole.breadboardId);
        const suggested = bb
          ? findEmptyPeerHolesInSameStrip(bb, resolvedHole.holeId, occupied)
          : [];
        const hintList =
          suggested.length > 0
            ? ` Pilih lubang kosong yang disorot hijau di jalur yang sama (${suggested
                .slice(0, 3)
                .map((h) => h.toUpperCase())
                .join(", ")}).`
            : " Semua lubang di jalur tersebut sedang terpakai.";
        set({
          wireFeedbackNotice: {
            id: Date.now(),
            tone: "warning",
            message: `Lubang ${resolvedHole.holeId.toUpperCase()} sudah terisi (${occ.label}).${hintList}`,
            breadboardId: resolvedHole.breadboardId,
            occupiedHoleId: resolvedHole.holeId,
            suggestedHoleIds: suggested,
          },
        });
        return false;
      };

      if (!state.pendingWireStart) {
        const probeExempt = isInstrumentProbeAnchor(anchor, curr.components);
        if (!checkHoleAllowed(anchor, probeExempt)) {
          return false;
        }
        set({
          pendingWireStart: anchor,
          pendingWireWaypoints: [],
          wireFeedbackNotice: null,
          selectedComponentId: null,
          selectedWireId: null,
        });
        return true;
      }

      if (sameAnchor(state.pendingWireStart, anchor)) {
        set({ pendingWireStart: null, pendingWireWaypoints: [] });
        return false;
      }

      const probeExempt =
        isInstrumentProbeAnchor(state.pendingWireStart, curr.components) ||
        isInstrumentProbeAnchor(anchor, curr.components);
      if (!checkHoleAllowed(anchor, probeExempt)) {
        // Keep pendingWireStart & waypoints alive so student can immediately tap one of the green peer holes!
        return false;
      }

      const added = state.addWire(
        state.pendingWireStart,
        anchor,
        undefined,
        state.pendingWireWaypoints
      );
      if (added) {
        set({ pendingWireStart: null, pendingWireWaypoints: [] });
      }
      return added;
    },

    addPendingWireWaypoint: (pt) => {
      const state = get();
      if (!state.pendingWireStart) return;
      if (state.pendingWireWaypoints.length >= 24) return;
      const rounded = { x: Math.round(pt.x), y: Math.round(pt.y) };
      const last = state.pendingWireWaypoints[state.pendingWireWaypoints.length - 1];
      if (last && Math.hypot(last.x - rounded.x, last.y - rounded.y) < 6) {
        return;
      }
      set({
        pendingWireWaypoints: [...state.pendingWireWaypoints, rounded],
      });
    },

    popPendingWireWaypoint: () => {
      const state = get();
      if (!state.pendingWireStart) return;
      if (state.pendingWireWaypoints.length > 0) {
        set({
          pendingWireWaypoints: state.pendingWireWaypoints.slice(0, -1),
        });
      } else {
        set({ pendingWireStart: null, pendingWireWaypoints: [] });
      }
    },

    addWire: (from, to, color, waypoints) => {
      if (sameAnchor(from, to)) return false;
      const state = get();
      const curr = state.project;

      const isProbe =
        isInstrumentProbeAnchor(from, curr.components) ||
        isInstrumentProbeAnchor(to, curr.components);

      if (!isProbe) {
        const occupied = getOccupiedBreadboardHoles(curr.components, curr.wires);
        for (const end of [from, to]) {
          const resolvedHole = resolveSeatedBreadboardHole(end, curr.components);
          if (!resolvedHole) continue;
          const occ = occupied.get(
            holeOccupancyKey(resolvedHole.breadboardId, resolvedHole.holeId)
          );
          if (occ) {
            const bb = curr.components.find(
              (c) => c.id === resolvedHole.breadboardId
            );
            const suggested = bb
              ? findEmptyPeerHolesInSameStrip(bb, resolvedHole.holeId, occupied)
              : [];
            const hintList =
              suggested.length > 0
                ? ` Pilih lubang kosong yang disorot hijau di jalur yang sama (${suggested
                    .slice(0, 3)
                    .map((h) => h.toUpperCase())
                    .join(", ")}).`
                : " Semua lubang di jalur tersebut sedang terpakai.";
            set({
              wireFeedbackNotice: {
                id: Date.now(),
                tone: "warning",
                message: `Lubang ${resolvedHole.holeId.toUpperCase()} sudah terisi (${occ.label}).${hintList}`,
                breadboardId: resolvedHole.breadboardId,
                occupiedHoleId: resolvedHole.holeId,
                suggestedHoleIds: suggested,
              },
            });
            return false;
          }
        }
      }

      // Auto-pick smart color if drawing from AVO PROBE, DC Supply, or Breadboard Power Rails
      let wireColor = color ?? state.selectedWireColor;
      if (!color) {
        const isPosRail = (a: WireAnchor) =>
          a.kind === "hole" &&
          (a.holeId.startsWith("tp") || a.holeId.startsWith("bp"));
        const isNegRail = (a: WireAnchor) =>
          a.kind === "hole" &&
          (a.holeId.startsWith("tm") || a.holeId.startsWith("bm"));

        if (from.kind === "pin" && from.pinId === "red") wireColor = "#DC2626";
        else if (from.kind === "pin" && from.pinId === "black") wireColor = "#111827";
        else if (to.kind === "pin" && to.pinId === "red") wireColor = "#DC2626";
        else if (to.kind === "pin" && to.pinId === "black") wireColor = "#111827";
        else if (
          (from.kind === "pin" && from.pinId === "ch1") ||
          (to.kind === "pin" && to.pinId === "ch1")
        ) {
          wireColor = "#F59E0B";
        } else if (
          (from.kind === "pin" && from.pinId === "ch2") ||
          (to.kind === "pin" && to.pinId === "ch2")
        ) {
          wireColor = "#10B981";
        } else if (
          (from.kind === "pin" &&
            (from.pinId === "neg" ||
              from.pinId === "gnd" ||
              from.pinId === "gnd_top" ||
              from.pinId === "com")) ||
          (to.kind === "pin" &&
            (to.pinId === "neg" ||
              to.pinId === "gnd" ||
              to.pinId === "gnd_top" ||
              to.pinId === "com")) ||
          isNegRail(from) ||
          isNegRail(to)
        ) {
          wireColor = "#111827";
        } else if (
          (from.kind === "pin" &&
            (from.pinId === "pos" ||
              from.pinId === "vcc" ||
              from.pinId === "v5" ||
              from.pinId === "v33" ||
              from.pinId === "vin")) ||
          (to.kind === "pin" &&
            (to.pinId === "pos" ||
              to.pinId === "vcc" ||
              to.pinId === "v5" ||
              to.pinId === "v33" ||
              to.pinId === "vin")) ||
          isPosRail(from) ||
          isPosRail(to)
        ) {
          wireColor = "#EF4444";
        } else if (
          (from.kind === "pin" && from.pinId === "sig") ||
          (to.kind === "pin" && to.pinId === "sig")
        ) {
          wireColor = "#F59E0B";
        }
      }

      const cleanWaypoints =
        waypoints && waypoints.length > 0
          ? waypoints
              .slice(0, 24)
              .map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }))
          : undefined;

      const newWire: Wire = {
        id: `wire-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        from,
        to,
        color: wireColor,
        ...(cleanWaypoints ? { waypoints: cleanWaypoints } : {}),
      };
      // Each multimeter probe jack (red/black) or oscilloscope probe jack (ch1/ch2) supports 1 active probe lead at a time
      const isAvoAnchor = (a: WireAnchor) => {
        if (a.kind !== "pin") return false;
        const c = curr.components.find((comp) => comp.id === a.componentId);
        return (
          (c?.type === "avo-probe" && (a.pinId === "red" || a.pinId === "black")) ||
          (c?.type === "oscilloscope" && (a.pinId === "ch1" || a.pinId === "ch2"))
        );
      };
      const cleanWires = curr.wires.filter((w) => {
        if (isAvoAnchor(from) && (sameAnchor(w.from, from) || sameAnchor(w.to, from))) {
          return false;
        }
        if (isAvoAnchor(to) && (sameAnchor(w.from, to) || sameAnchor(w.to, to))) {
          return false;
        }
        return true;
      });

      const sameStrip = !isProbe
        ? checkSameBreadboardStripWire(from, to, curr.components)
        : { redundant: false };

      commitProject(
        {
          ...curr,
          wires: [...cleanWires, newWire],
          updatedAt: Date.now(),
        },
        {
          selectedWireId: newWire.id,
          selectedComponentId: null,
          selectedComponentIds: [],
          lastAddedWireId: newWire.id,
          wireFeedbackNotice:
            sameStrip.redundant && sameStrip.message
              ? {
                  id: Date.now(),
                  tone: "info",
                  message: sameStrip.message,
                }
              : null,
        }
      );
      return true;
    },

    setAvoProbeTarget: (avoCompId, probePin, target) => {
      const state = get();
      const curr = state.project;
      const probeAnchor: WireAnchor = {
        kind: "pin",
        componentId: avoCompId,
        pinId: probePin,
      };
      if (target && sameAnchor(probeAnchor, target)) return;

      if (target) {
        const alreadySame = curr.wires.some(
          (w) =>
            (sameAnchor(w.from, probeAnchor) && sameAnchor(w.to, target)) ||
            (sameAnchor(w.to, probeAnchor) && sameAnchor(w.from, target))
        );
        if (alreadySame) return;
      }

      const filtered = curr.wires.filter(
        (w) => !sameAnchor(w.from, probeAnchor) && !sameAnchor(w.to, probeAnchor)
      );

      if (!target) {
        if (filtered.length === curr.wires.length) return;
        commitProject(
          {
            ...curr,
            wires: filtered,
            updatedAt: Date.now(),
          },
          { pendingWireStart: null }
        );
        return;
      }

      const newWire: Wire = {
        id: `wire-avo-${probePin}-${Date.now().toString(36)}`,
        from: probeAnchor,
        to: target,
        color: probePin === "red" ? "#DC2626" : "#1E293B",
      };
      commitProject(
        {
          ...curr,
          wires: [...filtered, newWire],
          updatedAt: Date.now(),
        },
        {
          pendingWireStart: null,
          selectedComponentId: avoCompId,
          selectedWireId: null,
        }
      );
    },

    updateWire: (id, patch, skipHistory = false) => {
      const curr = get().project;
      const nextWires = curr.wires.map((w) =>
        w.id === id ? { ...w, ...patch } : w
      );
      commitProject(
        {
          ...curr,
          wires: nextWires,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    moveWireEndpoint: (wireId, end, newAnchor) => {
      const curr = get().project;
      const wire = curr.wires.find((w) => w.id === wireId);
      if (!wire) return false;
      const otherAnchor = end === "from" ? wire.to : wire.from;
      const currentAnchor = end === "from" ? wire.from : wire.to;
      if (sameAnchor(newAnchor, otherAnchor) || sameAnchor(newAnchor, currentAnchor)) {
        return false;
      }

      const isProbe =
        isInstrumentProbeAnchor(otherAnchor, curr.components) ||
        isInstrumentProbeAnchor(newAnchor, curr.components);

      if (!isProbe && newAnchor.kind === "hole") {
        const occupied = getOccupiedBreadboardHoles(curr.components, curr.wires, {
          ignoreWireId: wireId,
        });
        const occ = occupied.get(
          holeOccupancyKey(newAnchor.breadboardId, newAnchor.holeId)
        );
        if (occ) {
          const bb = curr.components.find((c) => c.id === newAnchor.breadboardId);
          const suggested = bb
            ? findEmptyPeerHolesInSameStrip(bb, newAnchor.holeId, occupied)
            : [];
          const hintList =
            suggested.length > 0
              ? ` Pilih lubang kosong yang disorot hijau di jalur yang sama (${suggested
                  .slice(0, 3)
                  .map((h) => h.toUpperCase())
                  .join(", ")}).`
              : "";
          set({
            wireFeedbackNotice: {
              id: Date.now(),
              tone: "warning",
              message: `Lubang ${newAnchor.holeId.toUpperCase()} sudah terisi (${occ.label}).${hintList}`,
              breadboardId: newAnchor.breadboardId,
              occupiedHoleId: newAnchor.holeId,
              suggestedHoleIds: suggested,
            },
          });
          return false;
        }
      }

      const nextFrom = end === "from" ? newAnchor : wire.from;
      const nextTo = end === "to" ? newAnchor : wire.to;
      const sameStrip = !isProbe
        ? checkSameBreadboardStripWire(nextFrom, nextTo, curr.components)
        : { redundant: false };

      const nextWires = curr.wires.map((w) =>
        w.id === wireId
          ? {
              ...w,
              ...(end === "from" ? { from: newAnchor } : { to: newAnchor }),
            }
          : w
      );
      commitProject(
        {
          ...curr,
          wires: nextWires,
          updatedAt: Date.now(),
        },
        {
          selectedWireId: wireId,
          selectedComponentId: null,
          selectedComponentIds: [],
          selectedNoteId: null,
          pendingWireStart: null,
          pendingWireWaypoints: [],
          wireFeedbackNotice:
            sameStrip.redundant && sameStrip.message
              ? {
                  id: Date.now(),
                  tone: "info",
                  message: sameStrip.message,
                }
              : null,
        }
      );
      return true;
    },

    insertWireWaypoint: (wireId, index, pt) => {
      const curr = get().project;
      const wire = curr.wires.find((w) => w.id === wireId);
      if (!wire) return;
      const existing = wire.waypoints ?? [];
      if (existing.length >= 24) return;
      const clampedIdx = Math.max(0, Math.min(existing.length, index));
      const nextWaypoints = [
        ...existing.slice(0, clampedIdx),
        { x: Math.round(pt.x), y: Math.round(pt.y) },
        ...existing.slice(clampedIdx),
      ];
      const nextWires = curr.wires.map((w) =>
        w.id === wireId ? { ...w, waypoints: nextWaypoints } : w
      );
      commitProject(
        {
          ...curr,
          wires: nextWires,
          updatedAt: Date.now(),
        },
        {
          selectedWireId: wireId,
          selectedComponentId: null,
          selectedComponentIds: [],
        }
      );
    },

    moveWireWaypoint: (wireId, index, pt, skipHistory = false) => {
      const curr = get().project;
      const wire = curr.wires.find((w) => w.id === wireId);
      if (!wire || !wire.waypoints || index < 0 || index >= wire.waypoints.length) {
        return;
      }
      const rounded = { x: Math.round(pt.x), y: Math.round(pt.y) };
      const nextWaypoints = wire.waypoints.map((wp, idx) =>
        idx === index ? rounded : { ...wp }
      );
      const nextWires = curr.wires.map((w) =>
        w.id === wireId ? { ...w, waypoints: nextWaypoints } : w
      );
      commitProject(
        {
          ...curr,
          wires: nextWires,
          updatedAt: Date.now(),
        },
        {},
        skipHistory
      );
    },

    removeWireWaypoint: (wireId, index) => {
      const curr = get().project;
      const wire = curr.wires.find((w) => w.id === wireId);
      if (!wire || !wire.waypoints || index < 0 || index >= wire.waypoints.length) {
        return;
      }
      const nextWaypoints = wire.waypoints.filter((_, idx) => idx !== index);
      const nextWires = curr.wires.map((w) =>
        w.id === wireId
          ? {
              ...w,
              waypoints: nextWaypoints.length > 0 ? nextWaypoints : undefined,
            }
          : w
      );
      commitProject({
        ...curr,
        wires: nextWires,
        updatedAt: Date.now(),
      });
    },

    dismissWireFeedbackNotice: () => set({ wireFeedbackNotice: null }),

    cancelPendingWire: () =>
      set({ pendingWireStart: null, pendingWireWaypoints: [] }),

    setAvometerMode: (mode, avoCompId) => {
      const state = get();
      const curr = state.project;
      const avoComps = curr.components.filter((c) => c.type === "avo-probe");
      const selectedIsAvo = Boolean(
        state.selectedComponentId &&
          avoComps.some((c) => c.id === state.selectedComponentId)
      );
      const targetId =
        avoCompId ??
        (selectedIsAvo ? state.selectedComponentId : avoComps[0]?.id);

      const nextComponents = targetId
        ? curr.components.map((c) => {
            if (c.type !== "avo-probe") return c;
            if (c.id === targetId) {
              return { ...c, props: { ...c.props, avometerMode: mode } };
            }
            if (c.props.avometerMode === undefined) {
              return {
                ...c,
                props: { ...c.props, avometerMode: state.avometerMode },
              };
            }
            return c;
          })
        : curr.components;

      const nextGlobalMode =
        !targetId || targetId === avoComps[0]?.id ? mode : state.avometerMode;
      const nextProject: CircuitProject =
        nextComponents === curr.components
          ? curr
          : {
              ...curr,
              components: nextComponents,
              updatedAt: Date.now(),
            };

      const sim = simulateCircuit(
        nextProject.components,
        nextProject.wires,
        nextGlobalMode,
        state.masterPowerOn
      );
      set({
        project: nextProject,
        avometerMode: nextGlobalMode,
        simulation: sim,
      });
      if (nextProject !== curr) {
        scheduleAutoSave(nextProject, (ts) => set({ lastSavedAt: ts }));
      }
    },

    setMasterPowerOn: (on) => {
      const state = get();
      const sim = simulateCircuit(
        state.project.components,
        state.project.wires,
        state.avometerMode,
        on
      );
      set({ masterPowerOn: on, simulation: sim });
    },

    toggleXrayMode: () => set((s) => ({ xrayMode: !s.xrayMode })),
    toggleBreadboardLock: () =>
      set((s) => ({ breadboardLocked: !s.breadboardLocked })),
    toggleCanvasLock: () => set((s) => ({ canvasLocked: !s.canvasLocked })),
    toggleShowWireLabels: () =>
      set((s) => ({ showWireLabels: !s.showWireLabels })),
    toggleShowCurrentFlow: () =>
      set((s) => ({ showCurrentFlow: !s.showCurrentFlow })),
    setCurrentFlowMode: (mode) => set({ currentFlowMode: mode }),
    setWireRouteMode: (mode) => set({ wireRouteMode: mode }),
    toggleWireRouteMode: () =>
      set((s) => ({
        wireRouteMode: s.wireRouteMode === "curved" ? "orthogonal" : "curved",
      })),

    setCompactViewport: (compact) =>
      set((s) => {
        if (compact && s.leftSidebarOpen && (s.rightDrawerOpen || s.codeDrawerOpen)) {
          // On <1280px, enforce mutual exclusivity
          return {
            isCompactViewport: compact,
            rightDrawerOpen: false,
            codeDrawerOpen: false,
          };
        }
        return { isCompactViewport: compact };
      }),

    setMobileViewport: (mobile) => set({ isMobileViewport: mobile }),

    toggleLeftSidebar: () =>
      set((s) => {
        const next = !s.leftSidebarOpen;
        return {
          leftSidebarOpen: next,
          zenMode: false,
          rightDrawerOpen:
            next && s.isCompactViewport ? false : s.rightDrawerOpen,
          codeDrawerOpen:
            next && s.isCompactViewport ? false : s.codeDrawerOpen,
        };
      }),

    toggleRightDrawer: () =>
      set((s) => {
        const next = !s.rightDrawerOpen;
        return {
          rightDrawerOpen: next,
          codeDrawerOpen: next ? false : s.codeDrawerOpen,
          zenMode: false,
          leftSidebarOpen:
            next && s.isCompactViewport ? false : s.leftSidebarOpen,
        };
      }),

    toggleCodeDrawer: () =>
      set((s) => {
        const next = !s.codeDrawerOpen;
        let detectedBoard = s.codeBoardType;
        let detectedTargetId = s.codeTargetMcuId;
        if (next) {
          const mcus = s.project.components.filter(
            (c) => c.type === "arduino-uno" || c.type === "esp32-devkit"
          );
          const selectedMcu = mcus.find((c) => c.id === s.selectedComponentId);
          if (selectedMcu) {
            detectedBoard = selectedMcu.type as "arduino-uno" | "esp32-devkit";
            detectedTargetId = selectedMcu.id;
          } else if (mcus.length > 0 && !mcus.some((c) => c.id === s.codeTargetMcuId)) {
            detectedBoard = mcus[0].type as "arduino-uno" | "esp32-devkit";
            detectedTargetId = mcus[0].id;
          }
        }
        return {
          codeDrawerOpen: next,
          rightDrawerOpen: next ? false : s.rightDrawerOpen,
          codeBoardType: detectedBoard,
          codeTargetMcuId: detectedTargetId,
          zenMode: false,
          leftSidebarOpen:
            next && s.isCompactViewport ? false : s.leftSidebarOpen,
        };
      }),

    setCodeDrawerOpen: (open) =>
      set((s) => ({
        codeDrawerOpen: open,
        rightDrawerOpen: open ? false : s.rightDrawerOpen,
        leftSidebarOpen:
          open && s.isCompactViewport ? false : s.leftSidebarOpen,
      })),

    openCodeEditorForMcu: (compId, board) =>
      set((s) => ({
        codeDrawerOpen: true,
        rightDrawerOpen: false,
        codeTargetMcuId: compId,
        codeBoardType: board,
        zenMode: false,
        leftSidebarOpen: s.isCompactViewport ? false : s.leftSidebarOpen,
      })),

    setCodeDrawerWidth: (width) =>
      set({
        codeDrawerWidth: Math.max(320, Math.min(760, Math.round(width))),
      }),

    setCodeBoardType: (board) => set({ codeBoardType: board }),

    setCodeRunning: (running) => set({ codeRunning: running }),

    setCodeDiagnostics: (codeDiagnostics) => set({ codeDiagnostics }),

    setProjectMcuCode: (board, code) => {
      const curr = get().project;
      const nextProject: CircuitProject = {
        ...curr,
        mcuCodes: {
          ...(curr.mcuCodes ?? {}),
          [board]: code,
        },
        updatedAt: Date.now(),
      };
      set({ project: nextProject });
      scheduleAutoSave(nextProject, (ts) => set({ lastSavedAt: ts }));
    },

    toggleBottomDock: () =>
      set((s) => {
        const next = !(s.avometerOpen || s.safetyLogOpen);
        return {
          avometerOpen: next,
          safetyLogOpen: next,
          bottomDockOpen: next,
          zenMode: false,
        };
      }),

    toggleAvometerOpen: () =>
      set((s) => {
        const nextAvo = !s.avometerOpen;
        return {
          avometerOpen: nextAvo,
          bottomDockOpen: nextAvo || s.safetyLogOpen,
          zenMode: false,
        };
      }),

    toggleOscilloscopeOpen: () =>
      set((s) => ({
        oscilloscopeOpen: !s.oscilloscopeOpen,
        zenMode: false,
      })),

    toggleSafetyLogOpen: () =>
      set((s) => {
        const nextLog = !s.safetyLogOpen;
        return {
          safetyLogOpen: nextLog,
          bottomDockOpen: s.avometerOpen || nextLog,
          zenMode: false,
        };
      }),

    setLeftSidebarWidth: (width) =>
      set({
        leftSidebarWidth: Math.max(236, Math.min(440, Math.round(width))),
      }),

    setRightDrawerWidth: (width) =>
      set({
        rightDrawerWidth: Math.max(260, Math.min(520, Math.round(width))),
      }),

    setBottomDockHeight: (height) =>
      set({
        bottomDockHeight: Math.max(76, Math.min(260, Math.round(height))),
      }),

    setAvometerHeight: (height) =>
      set({
        avometerHeight: Math.max(148, Math.min(360, Math.round(height))),
      }),

    setOscilloscopeHeight: (height) =>
      set({
        oscilloscopeHeight: Math.max(156, Math.min(340, Math.round(height))),
      }),

    setAvometerSplitPct: (pct) =>
      set({
        avometerSplitPct: Math.max(28, Math.min(72, Math.round(pct))),
      }),

    toggleZenMode: () =>
      set((s) => {
        if (!s.zenMode) {
          return {
            zenMode: true,
            zenSnapshot: {
              left: s.leftSidebarOpen,
              right: s.rightDrawerOpen,
              avo: s.avometerOpen,
              log: s.safetyLogOpen,
            },
            leftSidebarOpen: false,
            rightDrawerOpen: false,
            codeDrawerOpen: false,
            avometerOpen: false,
            safetyLogOpen: false,
            bottomDockOpen: false,
          };
        }
        const snap = s.zenSnapshot ?? {
          left: true,
          right: false,
          avo: true,
          log: true,
        };
        return {
          zenMode: false,
          zenSnapshot: null,
          leftSidebarOpen: snap.left,
          rightDrawerOpen: snap.right,
          avometerOpen: snap.avo,
          safetyLogOpen: snap.log,
          bottomDockOpen: snap.avo || snap.log,
        };
      }),

    setLeftSidebarOpen: (open) =>
      set((s) => ({
        leftSidebarOpen: open,
        rightDrawerOpen:
          open && s.isCompactViewport ? false : s.rightDrawerOpen,
        codeDrawerOpen:
          open && s.isCompactViewport ? false : s.codeDrawerOpen,
      })),

    setRightDrawerOpen: (open) =>
      set((s) => ({
        rightDrawerOpen: open,
        codeDrawerOpen: open ? false : s.codeDrawerOpen,
        leftSidebarOpen:
          open && s.isCompactViewport ? false : s.leftSidebarOpen,
      })),

    loadProjectData: (project) => {
      commitProject(project, {
        selectedComponentId: null,
        selectedComponentIds: [],
        selectedWireId: null,
        pendingWireStart: null,
        pendingWireWaypoints: [],
        wireFeedbackNotice: null,
        lastAddedWireId: null,
        visualRotationAngles: {},
      });
    },

    resetToStarter: () => {
      const starter = createStarterProject();
      commitProject(starter, {
        selectedComponentId: null,
        selectedComponentIds: [],
        selectedWireId: null,
        pendingWireStart: null,
        pendingWireWaypoints: [],
        wireFeedbackNotice: null,
        lastAddedWireId: null,
        visualRotationAngles: {},
        masterPowerOn: true,
      });
    },

    loadLogicDemo: () => {
      const demo = createLogicAndDemoProject();
      commitProject(demo, {
        selectedComponentId: null,
        selectedComponentIds: [],
        selectedWireId: null,
        pendingWireStart: null,
        pendingWireWaypoints: [],
        wireFeedbackNotice: null,
        lastAddedWireId: null,
        visualRotationAngles: {},
        masterPowerOn: true,
      });
    },

    clearWorkspace: () => {
      const curr = get().project;
      commitProject(
        {
          ...curr,
          components: curr.components.filter((c) => c.type === "breadboard-400" || c.type === "breadboard-830").slice(0, 1),
          wires: [],
          notes: [],
          updatedAt: Date.now(),
        },
        {
          selectedComponentId: null,
          selectedComponentIds: [],
          selectedWireId: null,
          selectedNoteId: null,
          pendingWireStart: null,
          pendingWireWaypoints: [],
          wireFeedbackNotice: null,
          lastAddedWireId: null,
          visualRotationAngles: {},
        }
      );
    },
  };
});
