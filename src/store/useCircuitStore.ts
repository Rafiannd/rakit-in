"use client";

import { create } from "zustand";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  createLogicAndDemoProject,
  createStarterProject,
} from "@/data/starterCircuit";
import { simulateCircuit } from "@/engine/simulateCircuit";
import { isBreadboardType, snapToGrid } from "@/lib/breadboardMath";
import { findSmartComponentPlacement } from "@/lib/breadboardSeating";
import {
  getActiveOrLatestProject,
  loadProgress,
  saveProgress,
  saveProject,
} from "@/lib/storage";
import type {
  AvometerMode,
  CircuitProject,
  ComponentProperties,
  ComponentType,
  CurrentFlowMode,
  LearningProgress,
  PlacedComponent,
  RotationDeg,
  SimulationResult,
  Wire,
  WireAnchor,
  WireRouteMode,
} from "@/types/circuit";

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

const MAX_HISTORY = 50;

interface HistorySnapshot {
  id: string;
  name: string;
  description?: string;
  components: PlacedComponent[];
  wires: Wire[];
}

function cloneSnapshot(project: CircuitProject): HistorySnapshot {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    components: project.components.map((c) => ({
      ...c,
      props: { ...c.props },
    })),
    wires: project.wires.map((w) => ({
      ...w,
      from: { ...w.from },
      to: { ...w.to },
    })),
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
  showCurrentFlow: boolean;
  currentFlowMode: CurrentFlowMode;
  wireRouteMode: WireRouteMode;

  selectedComponentId: string | null;
  selectedWireId: string | null;
  pendingWireStart: WireAnchor | null;
  selectedWireColor: string;

  leftSidebarOpen: boolean;
  rightDrawerOpen: boolean;
  bottomDockOpen: boolean;
  isCompactViewport: boolean;

  simulation: SimulationResult;
  storageReady: boolean;
  lastSavedAt: number | null;
  progress: LearningProgress;

  hydrateFromStorage: () => Promise<void>;
  setProjectName: (name: string) => void;
  addComponent: (type: ComponentType, x?: number, y?: number) => void;
  moveComponent: (id: string, x: number, y: number, skipHistory?: boolean) => void;
  moveComponentsBatch: (
    updates: { id: string; x: number; y: number }[],
    skipHistory?: boolean
  ) => void;
  rotateComponent: (id: string, direction?: 1 | -1) => void;
  duplicateSelected: () => void;
  pushHistoryCheckpoint: () => void;
  undo: () => void;
  redo: () => void;
  updateComponentProps: (
    id: string,
    patch: Partial<ComponentProperties>,
    skipHistory?: boolean
  ) => void;
  toggleSwitch: (id: string) => void;
  setPushButtonPressed: (id: string, pressed: boolean) => void;
  togglePushButtonLatch: (id: string) => void;
  selectComponent: (id: string | null) => void;
  selectWire: (id: string | null) => void;
  removeSelected: () => void;
  removeComponent: (id: string) => void;
  removeWire: (id: string) => void;

  setSelectedWireColor: (color: string) => void;
  startOrFinishTapWire: (anchor: WireAnchor) => void;
  addWire: (from: WireAnchor, to: WireAnchor, color?: string) => void;
  setAvoProbeTarget: (
    avoCompId: string,
    probePin: "red" | "black",
    target: WireAnchor | null
  ) => void;
  updateWire: (
    id: string,
    patch: Partial<Pick<Wire, "color" | "label" | "routeMode">>,
    skipHistory?: boolean
  ) => void;
  cancelPendingWire: () => void;

  setAvometerMode: (mode: AvometerMode) => void;
  setMasterPowerOn: (on: boolean) => void;
  toggleXrayMode: () => void;
  toggleBreadboardLock: () => void;
  toggleShowCurrentFlow: () => void;
  setCurrentFlowMode: (mode: CurrentFlowMode) => void;
  setWireRouteMode: (mode: WireRouteMode) => void;
  toggleWireRouteMode: () => void;

  setCompactViewport: (compact: boolean) => void;
  toggleLeftSidebar: () => void;
  toggleRightDrawer: () => void;
  toggleBottomDock: () => void;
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
    showCurrentFlow: true,
    currentFlowMode: "conventional",
    wireRouteMode: "curved",

    selectedComponentId: null,
    selectedWireId: null,
    pendingWireStart: null,
    selectedWireColor: "#3B82F6",

    leftSidebarOpen: true,
    rightDrawerOpen: false,
    bottomDockOpen: true,
    isCompactViewport: false,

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

    addComponent: (type, x, y) => {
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
        props: { ...def.defaultProps },
      };
      commitProject(
        {
          ...curr,
          components: [...curr.components, placed],
          updatedAt: Date.now(),
        },
        { selectedComponentId: placed.id, selectedWireId: null }
      );
    },

    moveComponent: (id, x, y, skipHistory = false) => {
      const curr = get().project;
      const sx = snapToGrid(x);
      const sy = snapToGrid(y);
      const nextComps = curr.components.map((c) =>
        c.id === id ? { ...c, x: sx, y: sy } : c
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
      const map = new Map(
        updates.map((u) => [u.id, { x: snapToGrid(u.x), y: snapToGrid(u.y) }])
      );
      const nextComps = curr.components.map((c) => {
        const pos = map.get(c.id);
        return pos ? { ...c, x: pos.x, y: pos.y } : c;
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
      const curr = get().project;
      const target = curr.components.find((c) => c.id === id);
      if (!target || isBreadboardType(target.type)) return;
      const delta = direction === -1 ? 270 : 90;
      const nextComps = curr.components.map((c) => {
        if (c.id !== id) return c;
        const nextRot = ((c.rotation + delta) % 360) as RotationDeg;
        return { ...c, rotation: nextRot };
      });
      commitProject({
        ...curr,
        components: nextComps,
        updatedAt: Date.now(),
      });
    },

    duplicateSelected: () => {
      const state = get();
      if (!state.selectedComponentId) return;
      const source = state.project.components.find(
        (c) => c.id === state.selectedComponentId
      );
      if (!source) return;
      const isBb = isBreadboardType(source.type);
      const copy: PlacedComponent = {
        ...source,
        id: `${source.type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        x: snapToGrid(isBb ? source.x : source.x + 32),
        y: snapToGrid(isBb ? source.y + 336 : source.y + 32),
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
        components: previous.components,
        wires: previous.wires,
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
        components: nextSnap.components,
        wires: nextSnap.wires,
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
      set({ selectedComponentId: id, selectedWireId: null }),

    selectWire: (id) =>
      set({ selectedWireId: id, selectedComponentId: null }),

    removeSelected: () => {
      const state = get();
      if (state.selectedWireId) {
        state.removeWire(state.selectedWireId);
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
      if (!state.pendingWireStart) {
        set({
          pendingWireStart: anchor,
          selectedComponentId: null,
          selectedWireId: null,
        });
        return;
      }

      if (sameAnchor(state.pendingWireStart, anchor)) {
        set({ pendingWireStart: null });
        return;
      }

      state.addWire(state.pendingWireStart, anchor);
      set({ pendingWireStart: null });
    },

    addWire: (from, to, color) => {
      if (sameAnchor(from, to)) return;
      const state = get();
      const curr = state.project;

      // Auto-pick smart color if drawing from AVO PROBE or GND/VCC
      let wireColor = color ?? state.selectedWireColor;
      if (!color) {
        if (from.kind === "pin" && from.pinId === "red") wireColor = "#DC2626";
        else if (from.kind === "pin" && from.pinId === "black") wireColor = "#111827";
        else if (to.kind === "pin" && to.pinId === "red") wireColor = "#DC2626";
        else if (to.kind === "pin" && to.pinId === "black") wireColor = "#111827";
        else if (
          (from.kind === "pin" && from.pinId === "neg") ||
          (to.kind === "pin" && to.pinId === "neg")
        ) {
          wireColor = "#111827";
        } else if (
          (from.kind === "pin" && from.pinId === "pos") ||
          (to.kind === "pin" && to.pinId === "pos")
        ) {
          wireColor = "#EF4444";
        }
      }

      const newWire: Wire = {
        id: `wire-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        from,
        to,
        color: wireColor,
      };
      // Each multimeter probe jack (red/black) supports 1 active probe lead at a time
      const isAvoAnchor = (a: WireAnchor) => {
        if (a.kind !== "pin") return false;
        const c = curr.components.find((comp) => comp.id === a.componentId);
        return c?.type === "avo-probe" && (a.pinId === "red" || a.pinId === "black");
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
      commitProject(
        {
          ...curr,
          wires: [...cleanWires, newWire],
          updatedAt: Date.now(),
        },
        { selectedWireId: newWire.id, selectedComponentId: null }
      );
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

    cancelPendingWire: () => set({ pendingWireStart: null }),

    setAvometerMode: (mode) => {
      const state = get();
      const sim = simulateCircuit(
        state.project.components,
        state.project.wires,
        mode,
        state.masterPowerOn
      );
      set({ avometerMode: mode, simulation: sim });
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
        if (compact && s.leftSidebarOpen && s.rightDrawerOpen) {
          // On <1280px, enforce mutual exclusivity
          return { isCompactViewport: compact, rightDrawerOpen: false };
        }
        return { isCompactViewport: compact };
      }),

    toggleLeftSidebar: () =>
      set((s) => {
        const next = !s.leftSidebarOpen;
        return {
          leftSidebarOpen: next,
          rightDrawerOpen:
            next && s.isCompactViewport ? false : s.rightDrawerOpen,
        };
      }),

    toggleRightDrawer: () =>
      set((s) => {
        const next = !s.rightDrawerOpen;
        return {
          rightDrawerOpen: next,
          leftSidebarOpen:
            next && s.isCompactViewport ? false : s.leftSidebarOpen,
        };
      }),

    toggleBottomDock: () => set((s) => ({ bottomDockOpen: !s.bottomDockOpen })),

    setLeftSidebarOpen: (open) =>
      set((s) => ({
        leftSidebarOpen: open,
        rightDrawerOpen:
          open && s.isCompactViewport ? false : s.rightDrawerOpen,
      })),

    setRightDrawerOpen: (open) =>
      set((s) => ({
        rightDrawerOpen: open,
        leftSidebarOpen:
          open && s.isCompactViewport ? false : s.leftSidebarOpen,
      })),

    loadProjectData: (project) => {
      commitProject(project, {
        selectedComponentId: null,
        selectedWireId: null,
        pendingWireStart: null,
      });
    },

    resetToStarter: () => {
      const starter = createStarterProject();
      commitProject(starter, {
        selectedComponentId: null,
        selectedWireId: null,
        pendingWireStart: null,
        masterPowerOn: true,
      });
    },

    loadLogicDemo: () => {
      const demo = createLogicAndDemoProject();
      commitProject(demo, {
        selectedComponentId: null,
        selectedWireId: null,
        pendingWireStart: null,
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
          updatedAt: Date.now(),
        },
        {
          selectedComponentId: null,
          selectedWireId: null,
          pendingWireStart: null,
        }
      );
    },
  };
});
