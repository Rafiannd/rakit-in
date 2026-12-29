"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { AnimatePresence, motion } from "motion/react";
import { useIsClient } from "@/lib/useIsClient";
import {
  FLOATING_TOAST_BOTTOM,
  FLOATING_TOAST_TOP,
  GENTLE_SPRING,
  ICON_TAP,
  POPOVER_MENU,
  POPOVER_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
  TOAST_SPRING,
  WIRE_FLOW_TRANSITION,
} from "@/lib/motion";
import {
  Activity,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Code2,
  Copy,
  CornerDownRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Play,
  Plus,
  Power,
  Redo2,
  RotateCcw,
  RotateCw,
  Scan,
  SlidersHorizontal,
  StickyNote,
  Tag,
  Trash2,
  Undo2,
  Unlock,
  Unplug,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import {
  BreadboardSvg,
  type PoweredRailsState,
} from "@/components/canvas/BreadboardSvg";
import { ComponentSvg } from "@/components/canvas/ComponentSvg";
import { PlacementGhostLayer } from "@/components/canvas/PlacementGhostLayer";
import {
  buildWireCurvePath,
  buildWirePreviewPath,
  describeWireAnchor,
  findNearestWaypointInsertIndex,
  resolveAnchorCoords,
  WireLayer,
} from "@/components/canvas/WireLayer";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  getOccupiedBreadboardHoles,
  holeOccupancyKey,
} from "@/lib/breadboardOccupancy";
import {
  buildBreadboardStripHighlightPath,
  getHoleNetKey,
  getHoleWorldCoords,
  getPinWorldCoords,
  getStripKeyForHole,
  isBreadboardType,
  snapToGrid,
  snapWorldToBreadboardHole,
} from "@/lib/breadboardMath";
import {
  getComponentBreadboardPinMatches,
  getComponentsSeatedOnBreadboard,
  isBreadboardSnappableType,
  snapComponentToBreadboardIfNear,
  type PinHoleMatch,
} from "@/lib/breadboardSeating";
import { formatOhms, getResistorColorBandDetails } from "@/lib/resistorColors";
import { getLdrResistance } from "@/engine/mnaSolver";
import { playUiClick } from "@/lib/uiSound";
import { useCircuitStore, WIRE_COLOR_PALETTE } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type {
  AvometerMode,
  LedColor,
  NoteColor,
  WireAnchor,
} from "@/types/circuit";

const RESISTOR_PRESETS = [100, 220, 330, 470, 1000, 4700, 10000];
const VOLTAGE_PRESETS = [3.3, 5, 9, 12];

const NOTE_PALETTE: Record<
  NoteColor,
  { fill: string; border: string; header: string; text: string; dot: string; label: string }
> = {
  yellow: {
    fill: "#FEF7E0",
    border: "#F9AB00",
    header: "#FBBC04",
    text: "#3C2A00",
    dot: "#FBBC04",
    label: "Kuning",
  },
  blue: {
    fill: "#E8F0FE",
    border: "#1A73E8",
    header: "#4285F4",
    text: "#174EA6",
    dot: "#4285F4",
    label: "Biru",
  },
  green: {
    fill: "#E6F4EA",
    border: "#34A853",
    header: "#34A853",
    text: "#0D652D",
    dot: "#34A853",
    label: "Hijau",
  },
  red: {
    fill: "#FCE8E6",
    border: "#EA4335",
    header: "#EA4335",
    text: "#A50E0E",
    dot: "#EA4335",
    label: "Merah",
  },
};

function wrapNoteLines(text: string, maxChars = 22, maxLines = 6): string[] {
  const clean = (text || "").trim();
  if (!clean) return ["(Kosong)"];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      if (word.length > maxChars) {
        if (current) {
          lines.push(current);
          current = "";
        }
        lines.push(word.slice(0, maxChars - 1) + "…");
        continue;
      }
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.slice(0, maxLines);
}

export function CircuitCanvas() {
  const { resolvedTheme } = useTheme();
  const mounted = useIsClient();
  const isDark = mounted && resolvedTheme === "dark";

  const project = useCircuitStore((s) => s.project);
  const simulation = useCircuitStore((s) => s.simulation);
  const masterPowerOn = useCircuitStore((s) => s.masterPowerOn);
  const avometerMode = useCircuitStore((s) => s.avometerMode);
  const xrayMode = useCircuitStore((s) => s.xrayMode);
  const breadboardLocked = useCircuitStore((s) => s.breadboardLocked);
  const canvasLocked = useCircuitStore((s) => s.canvasLocked);
  const showWireLabels = useCircuitStore((s) => s.showWireLabels);
  const zenMode = useCircuitStore((s) => s.zenMode);
  const showCurrentFlow = useCircuitStore((s) => s.showCurrentFlow);
  const currentFlowMode = useCircuitStore((s) => s.currentFlowMode);
  const wireRouteMode = useCircuitStore((s) => s.wireRouteMode);
  const selectedComponentId = useCircuitStore((s) => s.selectedComponentId);
  const selectedComponentIds = useCircuitStore((s) => s.selectedComponentIds);
  const selectedWireId = useCircuitStore((s) => s.selectedWireId);
  const selectedNoteId = useCircuitStore((s) => s.selectedNoteId);
  const pendingWireStart = useCircuitStore((s) => s.pendingWireStart);
  const pendingWireWaypoints = useCircuitStore((s) => s.pendingWireWaypoints);
  const wireFeedbackNotice = useCircuitStore((s) => s.wireFeedbackNotice);
  const selectedWireColor = useCircuitStore((s) => s.selectedWireColor);
  const lastAddedWireId = useCircuitStore((s) => s.lastAddedWireId);
  const visualRotationAngles = useCircuitStore((s) => s.visualRotationAngles);
  const canUndo = useCircuitStore((s) => s.canUndo);
  const canRedo = useCircuitStore((s) => s.canRedo);

  const selectComponent = useCircuitStore((s) => s.selectComponent);
  const toggleComponentSelection = useCircuitStore(
    (s) => s.toggleComponentSelection
  );
  const setSelectedComponentIds = useCircuitStore(
    (s) => s.setSelectedComponentIds
  );
  const selectWire = useCircuitStore((s) => s.selectWire);
  const selectNote = useCircuitStore((s) => s.selectNote);
  const addNote = useCircuitStore((s) => s.addNote);
  const updateNote = useCircuitStore((s) => s.updateNote);
  const moveNote = useCircuitStore((s) => s.moveNote);
  const removeNote = useCircuitStore((s) => s.removeNote);
  const moveComponentsBatch = useCircuitStore((s) => s.moveComponentsBatch);
  const rotateComponent = useCircuitStore((s) => s.rotateComponent);
  const flipComponent180 = useCircuitStore((s) => s.flipComponent180);
  const duplicateSelected = useCircuitStore((s) => s.duplicateSelected);
  const pushHistoryCheckpoint = useCircuitStore((s) => s.pushHistoryCheckpoint);
  const undo = useCircuitStore((s) => s.undo);
  const redo = useCircuitStore((s) => s.redo);
  const updateComponentProps = useCircuitStore((s) => s.updateComponentProps);
  const updateComponentLabel = useCircuitStore((s) => s.updateComponentLabel);
  const disconnectComponentWires = useCircuitStore(
    (s) => s.disconnectComponentWires
  );
  const parkAllAvoProbes = useCircuitStore((s) => s.parkAllAvoProbes);
  const swapAvoProbes = useCircuitStore((s) => s.swapAvoProbes);
  const toggleSwitch = useCircuitStore((s) => s.toggleSwitch);
  const setPushButtonPressed = useCircuitStore((s) => s.setPushButtonPressed);
  const togglePushButtonLatch = useCircuitStore((s) => s.togglePushButtonLatch);
  const removeSelected = useCircuitStore((s) => s.removeSelected);
  const removeComponent = useCircuitStore((s) => s.removeComponent);
  const removeWire = useCircuitStore((s) => s.removeWire);
  const startOrFinishTapWire = useCircuitStore((s) => s.startOrFinishTapWire);
  const addPendingWireWaypoint = useCircuitStore((s) => s.addPendingWireWaypoint);
  const popPendingWireWaypoint = useCircuitStore((s) => s.popPendingWireWaypoint);
  const addWire = useCircuitStore((s) => s.addWire);
  const moveWireEndpoint = useCircuitStore((s) => s.moveWireEndpoint);
  const insertWireWaypoint = useCircuitStore((s) => s.insertWireWaypoint);
  const moveWireWaypoint = useCircuitStore((s) => s.moveWireWaypoint);
  const removeWireWaypoint = useCircuitStore((s) => s.removeWireWaypoint);
  const dismissWireFeedbackNotice = useCircuitStore(
    (s) => s.dismissWireFeedbackNotice
  );
  const setAvoProbeTarget = useCircuitStore((s) => s.setAvoProbeTarget);
  const updateWire = useCircuitStore((s) => s.updateWire);
  const setAvometerMode = useCircuitStore((s) => s.setAvometerMode);
  const cancelPendingWire = useCircuitStore((s) => s.cancelPendingWire);
  const setSelectedWireColor = useCircuitStore((s) => s.setSelectedWireColor);
  const toggleXrayMode = useCircuitStore((s) => s.toggleXrayMode);
  const toggleBreadboardLock = useCircuitStore((s) => s.toggleBreadboardLock);
  const toggleCanvasLock = useCircuitStore((s) => s.toggleCanvasLock);
  const toggleShowWireLabels = useCircuitStore((s) => s.toggleShowWireLabels);
  const toggleZenMode = useCircuitStore((s) => s.toggleZenMode);
  const toggleShowCurrentFlow = useCircuitStore((s) => s.toggleShowCurrentFlow);
  const setCurrentFlowMode = useCircuitStore((s) => s.setCurrentFlowMode);
  const toggleWireRouteMode = useCircuitStore((s) => s.toggleWireRouteMode);
  const tidyWires = useCircuitStore((s) => s.tidyWires);
  const addComponent = useCircuitStore((s) => s.addComponent);
  const setMasterPowerOn = useCircuitStore((s) => s.setMasterPowerOn);
  const clearAllWires = useCircuitStore((s) => s.clearAllWires);
  const clearWorkspace = useCircuitStore((s) => s.clearWorkspace);
  const resetToStarter = useCircuitStore((s) => s.resetToStarter);
  const appMode = useQuestStore((s) => s.appMode);
  const soundEnabled = useQuestStore((s) => s.soundEnabled);
  const colorblindMode = useQuestStore((s) => s.colorblindMode);
  const placementGuideUnlocked = useQuestStore(
    (s) => s.placementGuideUnlocked
  );
  const ghostOverlayVisible = useQuestStore((s) => s.ghostOverlayVisible);
  const toggleGhostOverlay = useQuestStore((s) => s.toggleGhostOverlay);
  const resetActiveQuest = useQuestStore((s) => s.resetActiveQuest);
  const runTestbench = useQuestStore((s) => s.runTestbench);
  const [testingQuest, setTestingQuest] = useState(false);
  const [testBtnFeedback, setTestBtnFeedback] = useState<
    "passed" | "failed" | null
  >(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [mcuInspectorOpenForId, setMcuInspectorOpenForId] = useState<string | null>(
    null
  );
  const resetPopoverRef = useRef<HTMLDivElement | null>(null);
  const testFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wireLabelCheckpointRef = useRef<string | null>(null);
  const compLabelCheckpointRef = useRef<string | null>(null);

  // Pan & Zoom state
  const [pan, setPan] = useState({ x: 24, y: 12 });
  const [zoom, setZoom] = useState(1);
  const [zoomInput, setZoomInput] = useState("100");
  const [undoToast, setUndoToast] = useState<{ id: number; message: string } | null>(null);
  const [openCanvasMenu, setOpenCanvasMenu] = useState<"view" | "wire" | "zoom" | null>(
    null
  );
  const [contextMenu, setContextMenu] = useState<
    | { kind: "component"; id: string; x: number; y: number }
    | { kind: "wire"; id: string; x: number; y: number }
    | null
  >(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem("rakitin_onboarded_v1") === "1";
    } catch {
      return false;
    }
  });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasMenusRef = useRef<HTMLDivElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const activeTouchPointsRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchStateRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  // Pointer interaction states
  const [isDraggingComponent, setIsDraggingComponent] = useState(false);
  const [isDraggingNote, setIsDraggingNote] = useState(false);
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(
    null
  );
  const hoverRafRef = useRef<number | null>(null);
  const pendingHoverWorldRef = useRef<{ x: number; y: number } | null>(null);
  const [hoveredSnap, setHoveredSnap] = useState<{
    anchor: WireAnchor;
    x: number;
    y: number;
    label: string;
  } | null>(null);
  const [pinTooltip, setPinTooltip] = useState<{
    title: string;
    detail: string;
    x: number;
    y: number;
  } | null>(null);
  const [dragHoleHighlights, setDragHoleHighlights] = useState<PinHoleMatch[]>(
    []
  );
  const [activeWireDragOrigin, setActiveWireDragOrigin] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [activeWireEndpointDrag, setActiveWireEndpointDrag] = useState<{
    wireId: string;
    end: "from" | "to";
    fixedPos: { x: number; y: number };
    color: string;
  } | null>(null);
  const [activeProbeDrag, setActiveProbeDrag] = useState<{
    avoId: string;
    pin: "red" | "black";
    x: number;
    y: number;
  } | null>(null);
  const [activePotBadge, setActivePotBadge] = useState<{
    compId: string;
    x: number;
    y: number;
    pct: number;
    ohms: number;
  } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const marqueeRectRef = useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [snapFx, setSnapFx] = useState<{
    compId: string;
    token: number;
    holes: { x: number; y: number }[];
  } | null>(null);
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapSeqRef = useRef(0);
  const [altHeld, setAltHeld] = useState(false);
  const [powerPulseKey, setPowerPulseKey] = useState(0);
  const noteTextCheckpointRef = useRef<string | null>(null);
  const noteTitleCheckpointRef = useRef<string | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<
    { orientation: "vertical" | "horizontal"; pos: number; from: number; to: number }[]
  >([]);

  const dragRef = useRef<
    | {
        mode: "pan";
        startClientX: number;
        startClientY: number;
        startPanX: number;
        startPanY: number;
      }
    | {
        mode: "marquee";
        startWorldX: number;
        startWorldY: number;
      }
    | {
        mode: "note";
        noteId: string;
        startWorldX: number;
        startWorldY: number;
        origX: number;
        origY: number;
        movedFar: boolean;
      }
    | {
        mode: "pot-turn";
        componentId: string;
        startClientX: number;
        startClientY: number;
        origWiper: number;
        movedFar: boolean;
      }
    | {
        mode: "component";
        componentId: string;
        startWorldX: number;
        startWorldY: number;
        origX: number;
        origY: number;
        movedFar: boolean;
        actuator:
          | "slide-handle"
          | "push-cap"
          | "supply-power"
          | "avo-dial"
          | "ldr-cycle"
          | "pot-knob"
          | null;
        avoDialMode?: AvometerMode | "next";
        shiftKey: boolean;
        isBreadboard: boolean;
        attachedOrigs: { id: string; origX: number; origY: number }[];
        groupOrigs: { id: string; origX: number; origY: number }[];
      }
    | {
        mode: "wire-drag";
        startAnchor: WireAnchor;
        startWorldX: number;
        startWorldY: number;
        movedFar: boolean;
      }
    | {
        mode: "wire-endpoint-drag";
        wireId: string;
        end: "from" | "to";
        fixedAnchor: WireAnchor;
        fixedPos: { x: number; y: number };
        origAnchor: WireAnchor;
        color: string;
        startWorldX: number;
        startWorldY: number;
        movedFar: boolean;
      }
    | {
        mode: "wire-waypoint-drag";
        wireId: string;
        index: number;
        startWorldX: number;
        startWorldY: number;
        movedFar: boolean;
      }
    | {
        mode: "probe-drag";
        avoId: string;
        pin: "red" | "black";
        startWorldX: number;
        startWorldY: number;
        movedFar: boolean;
      }
    | null
  >(null);

  useEffect(() => {
    if (!wireFeedbackNotice) return;
    const timer = window.setTimeout(() => {
      dismissWireFeedbackNotice();
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [wireFeedbackNotice, dismissWireFeedbackNotice]);

  useEffect(() => {
    if (!resetConfirmOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        resetPopoverRef.current &&
        target &&
        !resetPopoverRef.current.contains(target)
      ) {
        setResetConfirmOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setResetConfirmOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [resetConfirmOpen]);

  const breadboards = useMemo(
    () => project.components.filter((c) => isBreadboardType(c.type)),
    [project.components]
  );

  const otherComponents = useMemo(
    () => project.components.filter((c) => !isBreadboardType(c.type)),
    [project.components]
  );

  // Point 2: Connected 5-hole/rail strip highlight + instant node voltage tooltip on hover
  const hoveredInspector = useMemo(() => {
    if (!hoveredSnap) return null;

    let nodeId: string | undefined;
    let directStripKey: string | null = null;
    let label = hoveredSnap.label;
    let logicText: string | null = null;

    if (hoveredSnap.anchor.kind === "pin") {
      const { componentId, pinId } = hoveredSnap.anchor;
      nodeId = simulation.anchorToNode[`pin:${componentId}:${pinId}`];
      const seatHole = snapWorldToBreadboardHole(
        hoveredSnap.x,
        hoveredSnap.y,
        breadboards,
        8
      );
      if (seatHole) {
        directStripKey = getStripKeyForHole(
          seatHole.breadboard,
          seatHole.hole.holeId
        );
        if (nodeId === undefined && directStripKey) {
          nodeId = simulation.stripToNode[directStripKey];
        }
      }
      const icState = simulation.icStates[componentId];
      if (icState) {
        const bit = icState.pinStates?.[pinId];
        if (bit === 1) logicText = "HIGH (1)";
        else if (bit === 0) logicText = "LOW (0)";
      }
    } else {
      const bbId = hoveredSnap.anchor.breadboardId;
      const holeId = hoveredSnap.anchor.holeId;
      label = `Lubang ${holeId.toUpperCase()}`;
      const bb = breadboards.find((b) => b.id === bbId);
      directStripKey = bb ? getStripKeyForHole(bb, holeId) : null;
      nodeId =
        simulation.anchorToNode[`hole:${bbId}:${holeId}`] ??
        (directStripKey ? simulation.stripToNode[directStripKey] : undefined);
    }

    const stripKeys: string[] = [];
    if (nodeId !== undefined) {
      for (const [sKey, sNode] of Object.entries(simulation.stripToNode)) {
        if (sNode === nodeId) {
          stripKeys.push(sKey);
        }
      }
    }
    if (directStripKey && !stripKeys.includes(directStripKey)) {
      stripKeys.push(directStripKey);
    }

    const stripHighlightPath = buildBreadboardStripHighlightPath(
      breadboards,
      stripKeys
    );

    let voltageText: string;
    let badgeColor = "#94A3B8";
    let logicLevel: "HIGH" | "LOW" | "TRANSISI" | null = null;
    if (!simulation.activeSupplyOn) {
      voltageText = nodeId !== undefined ? "Daya OFF (0.00 V)" : "Daya OFF";
    } else if (nodeId === undefined) {
      voltageText = directStripKey
        ? "Belum terhubung"
        : "Pin belum terhubung";
    } else {
      const rawV = simulation.nodeVoltages[nodeId] ?? 0;
      const v = Math.abs(rawV) < 0.0005 ? 0 : rawV;
      if (nodeId === "0" && Math.abs(v) < 0.005) {
        voltageText = "0.00 V (GND)";
        badgeColor = "#38BDF8";
        logicLevel = "LOW";
      } else if (v > 0.0005) {
        voltageText = `+${v.toFixed(2)} V`;
        badgeColor = v > 0.5 ? "#22C55E" : "#FACC15";
        logicLevel = v >= 2.0 ? "HIGH" : v <= 0.8 ? "LOW" : "TRANSISI";
      } else if (v < -0.0005) {
        voltageText = `${v.toFixed(2)} V`;
        badgeColor = "#F43F5E";
        logicLevel = "LOW";
      } else {
        voltageText = "0.00 V";
        badgeColor = "#FACC15";
        logicLevel = "LOW";
      }
    }

    return {
      x: hoveredSnap.x,
      y: hoveredSnap.y,
      label,
      nodeId,
      voltageText,
      logicText,
      logicLevel,
      badgeColor,
      stripHighlightPath,
      connectedStripCount: stripKeys.length,
    };
  }, [
    hoveredSnap,
    simulation,
    breadboards,
  ]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  // Snap radius >= 28px in screen coordinates (adjusted by zoom)
  const findBestAnchorNear = useCallback(
    (wx: number, wy: number, customRadius?: number, excludeCompId?: string) => {
      const snapRadiusWorld = customRadius ?? Math.max(28, 28 / zoom);

      let bestPin: {
        anchor: WireAnchor;
        x: number;
        y: number;
        label: string;
        dist: number;
      } | null = null;

      for (const comp of otherComponents) {
        if (excludeCompId && comp.id === excludeCompId) continue;
        const def = COMPONENT_CATALOG[comp.type];
        if (!def) continue;
        for (const pin of def.pins) {
          const p = getPinWorldCoords(comp, def, pin);
          const dist = Math.hypot(wx - p.x, wy - p.y);
          if (dist <= snapRadiusWorld && (!bestPin || dist < bestPin.dist)) {
            bestPin = {
              anchor: { kind: "pin", componentId: comp.id, pinId: pin.id },
              x: p.x,
              y: p.y,
              label: `${comp.label || def.shortName} (${pin.label})`,
              dist,
            };
          }
        }
      }

      const holeSnap = snapWorldToBreadboardHole(
        wx,
        wy,
        breadboards,
        snapRadiusWorld
      );

      if (bestPin && (!holeSnap || bestPin.dist <= holeSnap.distance)) {
        return {
          anchor: bestPin.anchor,
          x: bestPin.x,
          y: bestPin.y,
          label: bestPin.label,
        };
      }

      if (holeSnap) {
        return {
          anchor: {
            kind: "hole" as const,
            breadboardId: holeSnap.breadboard.id,
            holeId: holeSnap.hole.holeId,
          },
          x: holeSnap.worldX,
          y: holeSnap.worldY,
          label: `Lubang ${holeSnap.hole.holeId.toUpperCase()}`,
        };
      }

      return null;
    },
    [breadboards, otherComponents, zoom]
  );

  const showUndoToast = (message: string) => {
    playUiClick("delete", soundEnabled);
    setUndoToast({ id: Date.now(), message });
  };

  useEffect(() => {
    if (!undoToast) return;
    const timerId = setTimeout(() => {
      setUndoToast(null);
    }, 4200);
    return () => clearTimeout(timerId);
  }, [undoToast]);

  // Center camera smoothly when Safety Log or Stepper requests focus on a component
  useEffect(() => {
    const onFocusComponent = (e: Event) => {
      const custom = e as CustomEvent<{ componentId?: string }>;
      const compId = custom.detail?.componentId;
      if (!compId) return;
      const comp = useCircuitStore
        .getState()
        .project.components.find((c) => c.id === compId);
      const rect = svgRef.current?.getBoundingClientRect();
      if (!comp || !rect) return;
      const def = COMPONENT_CATALOG[comp.type];
      const cx = comp.x + (def?.width ?? 48) / 2;
      const cy = comp.y + (def?.height ?? 32) / 2;
      setPan({
        x: rect.width / 2 - cx * zoom,
        y: rect.height / 2 - cy * zoom,
      });
    };
    window.addEventListener("rakitin:focus-component", onFocusComponent);
    return () =>
      window.removeEventListener("rakitin:focus-component", onFocusComponent);
  }, [zoom]);

  const handleRemoveSelectedWithToast = () => {
    if (!selectedComponentId && !selectedWireId && !selectedNoteId && selectedComponentIds.length === 0) {
      return;
    }
    const msg = selectedNoteId
      ? "Catatan dihapus."
      : selectedWireId
        ? "Kabel dihapus."
        : selectedComponentIds.length > 1
          ? `${selectedComponentIds.length} komponen dihapus.`
          : "Komponen dihapus.";
    removeSelected();
    showUndoToast(msg);
  };

  useEffect(() => {
    const onAltDown = (e: KeyboardEvent) => {
      if (e.key === "Alt") setAltHeld(true);
    };
    const onAltUp = (e: KeyboardEvent) => {
      if (e.key === "Alt") setAltHeld(false);
    };
    const onBlur = () => setAltHeld(false);
    window.addEventListener("keydown", onAltDown);
    window.addEventListener("keyup", onAltUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onAltDown);
      window.removeEventListener("keyup", onAltUp);
      window.removeEventListener("blur", onBlur);
      if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
    };
  }, []);

  // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Shift+Z / Ctrl+Y (Redo), Ctrl+D (Duplicate), R / Shift+R (Rotate), Del, Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        targetEl?.isContentEditable ||
        Boolean(targetEl?.closest?.(".cm-editor"))
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if (mod && key === "y") {
        e.preventDefault();
        redo();
        return;
      }

      if (mod && key === "d") {
        e.preventDefault();
        duplicateSelected();
        return;
      }

      if (!mod && !e.altKey && key === "r" && selectedComponentId) {
        e.preventDefault();
        rotateComponent(selectedComponentId, e.shiftKey ? -1 : 1);
        return;
      }

      if (e.key === "Escape") {
        setOpenCanvasMenu(null);
        setContextMenu(null);
        cancelPendingWire();
        selectComponent(null);
        selectWire(null);
        selectNote(null);
      } else if (e.key === "Backspace" && pendingWireStart) {
        e.preventDefault();
        popPendingWireWaypoint();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedComponentId || selectedWireId || selectedNoteId || selectedComponentIds.length > 0) {
          const msg = selectedNoteId
            ? "Catatan dihapus."
            : selectedWireId
              ? "Kabel dihapus."
              : selectedComponentIds.length > 1
                ? `${selectedComponentIds.length} komponen dihapus.`
                : "Komponen dihapus.";
          removeSelected();
          playUiClick("delete", soundEnabled);
          setUndoToast({ id: Date.now(), message: msg });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cancelPendingWire,
    duplicateSelected,
    pendingWireStart,
    popPendingWireWaypoint,
    redo,
    removeSelected,
    rotateComponent,
    selectComponent,
    selectNote,
    selectWire,
    selectedComponentId,
    selectedComponentIds.length,
    selectedNoteId,
    selectedWireId,
    soundEnabled,
    undo,
  ]);

  // Click-outside dismissal for canvas popovers & right-click context menu
  useEffect(() => {
    if (!openCanvasMenu && !contextMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        openCanvasMenu &&
        canvasMenusRef.current &&
        target &&
        !canvasMenusRef.current.contains(target)
      ) {
        setOpenCanvasMenu(null);
      }
      if (
        contextMenu &&
        contextMenuRef.current &&
        target &&
        !contextMenuRef.current.contains(target)
      ) {
        setContextMenu(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [openCanvasMenu, contextMenu]);

  const safeSetPointerCapture = (
    el: Element | null | undefined,
    pointerId: number
  ) => {
    if (!el || activeTouchPointsRef.current.size >= 2) return;
    try {
      el.setPointerCapture(pointerId);
    } catch {
      // Ignore synthetic/multi-touch capture failures in mobile browsers
    }
  };

  const safeReleasePointerCapture = (
    el: Element | null | undefined,
    pointerId: number
  ) => {
    if (!el) return;
    try {
      if (el.hasPointerCapture(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore capture release errors
    }
  };

  // Track multi-touch pointers for 2-finger pinch-to-zoom & pan; returns true when >= 2 touches are active
  const registerTouchPointer = (e: React.PointerEvent): boolean => {
    if (e.pointerType !== "touch") return false;
    activeTouchPointsRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
    });
    if (activeTouchPointsRef.current.size >= 2) {
      dragRef.current = null;
      setDragHoleHighlights([]);
      setAlignmentGuides([]);
      setActiveWireDragOrigin(null);
      setActiveProbeDrag(null);
      if (!canvasLocked && activeTouchPointsRef.current.size === 2) {
        const pts = Array.from(activeTouchPointsRef.current.values());
        const rect = svgRef.current?.getBoundingClientRect();
        if (pts.length === 2 && rect) {
          const dist = Math.max(
            10,
            Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
          );
          pinchStateRef.current = {
            startDist: dist,
            startZoom: zoom,
            startMidX: (pts[0].x + pts[1].x) / 2 - rect.left,
            startMidY: (pts[0].y + pts[1].y) / 2 - rect.top,
            startPanX: pan.x,
            startPanY: pan.y,
          };
        }
      }
      return true;
    }
    return false;
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setOpenCanvasMenu(null);
    setContextMenu(null);
    if (e.button === 2 && pendingWireStart) {
      e.preventDefault();
      cancelPendingWire();
      return;
    }
    if (registerTouchPointer(e)) return;

    const isTouch = e.pointerType === "touch";
    const world = clientToWorld(e.clientX, e.clientY);
    const snap = findBestAnchorNear(
      world.x,
      world.y,
      isTouch ? Math.max(34, 34 / zoom) : undefined
    );

    if (snap) {
      if (pendingWireStart) {
        startOrFinishTapWire(snap.anchor);
        return;
      }
      // Allow starting Tap-to-Connect or dragging a wire straight from any breadboard hole!
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      dragRef.current = {
        mode: "wire-drag",
        startAnchor: snap.anchor,
        startWorldX: snap.x,
        startWorldY: snap.y,
        movedFar: false,
      };
      setActiveWireDragOrigin({ x: snap.x, y: snap.y });
      setPointerWorld({ x: snap.x, y: snap.y });
      return;
    }

    if (!pendingWireStart) {
      setMcuInspectorOpenForId(null);
      selectComponent(null);
      selectWire(null);
      selectNote(null);
    }
    if (e.shiftKey && e.button === 0) {
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      const initialBox = { x: world.x, y: world.y, width: 0, height: 0 };
      marqueeRectRef.current = initialBox;
      setMarqueeRect(initialBox);
      dragRef.current = {
        mode: "marquee",
        startWorldX: world.x,
        startWorldY: world.y,
      };
      return;
    }
    if (canvasLocked) return;
    safeSetPointerCapture(e.currentTarget, e.pointerId);
    dragRef.current = {
      mode: "pan",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "touch" && activeTouchPointsRef.current.has(e.pointerId)) {
      activeTouchPointsRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });
      if (
        pinchStateRef.current &&
        activeTouchPointsRef.current.size === 2 &&
        !canvasLocked
      ) {
        const pts = Array.from(activeTouchPointsRef.current.values());
        const rect = svgRef.current?.getBoundingClientRect();
        if (pts.length === 2 && rect) {
          const p = pinchStateRef.current;
          const dist = Math.max(
            10,
            Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
          );
          const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
          const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
          const nextZoom = Math.max(
            0.38,
            Math.min(2.2, Number((p.startZoom * (dist / p.startDist)).toFixed(3)))
          );
          const ratio = nextZoom / p.startZoom;
          setZoom(nextZoom);
          setPan({
            x: midX - (p.startMidX - p.startPanX) * ratio,
            y: midY - (p.startMidY - p.startPanY) * ratio,
          });
        }
        return;
      }
    }

    const isTouch = e.pointerType === "touch";
    const world = clientToWorld(e.clientX, e.clientY);
    const drag = dragRef.current;
    if (
      pendingWireStart ||
      activeWireDragOrigin ||
      activeWireEndpointDrag ||
      drag?.mode === "wire-drag" ||
      drag?.mode === "wire-endpoint-drag"
    ) {
      setPointerWorld(world);
    }

    if (drag) {
      if (drag.mode === "pan") {
        setPan({
          x: drag.startPanX + (e.clientX - drag.startClientX),
          y: drag.startPanY + (e.clientY - drag.startClientY),
        });
        return;
      }

      if (drag.mode === "marquee") {
        const nextBox = {
          x: Math.min(drag.startWorldX, world.x),
          y: Math.min(drag.startWorldY, world.y),
          width: Math.abs(world.x - drag.startWorldX),
          height: Math.abs(world.y - drag.startWorldY),
        };
        marqueeRectRef.current = nextBox;
        setMarqueeRect(nextBox);
        return;
      }

      if (drag.mode === "note") {
        const dx = world.x - drag.startWorldX;
        const dy = world.y - drag.startWorldY;
        const dist = Math.hypot(dx, dy);
        if (!drag.movedFar && dist <= (isTouch ? 7 : 4)) {
          return;
        }
        if (!drag.movedFar) {
          drag.movedFar = true;
          setIsDraggingNote(true);
          selectNote(null);
          pushHistoryCheckpoint();
        }
        moveNote(drag.noteId, drag.origX + dx, drag.origY + dy, true);
        return;
      }

      if (drag.mode === "pot-turn") {
        const dx = e.clientX - drag.startClientX;
        const dy = e.clientY - drag.startClientY;
        if (!drag.movedFar && Math.abs(dx) + Math.abs(dy) <= (isTouch ? 5 : 3)) {
          return;
        }
        if (!drag.movedFar) {
          drag.movedFar = true;
          pushHistoryCheckpoint();
        }
        const delta = (dx - dy * 0.6) / 110;
        const nextWiper = Math.max(
          0.01,
          Math.min(0.99, Math.round((drag.origWiper + delta) * 100) / 100)
        );
        updateComponentProps(drag.componentId, { wiper: nextWiper }, true);
        const targetPot = otherComponents.find((c) => c.id === drag.componentId);
        if (targetPot) {
          setActivePotBadge({
            compId: drag.componentId,
            x: targetPot.x + 32,
            y: targetPot.y - 12,
            pct: Math.round(nextWiper * 100),
            ohms: targetPot.props.resistance ?? 10_000,
          });
        }
        return;
      }

      if (drag.mode === "component") {
        const dx = world.x - drag.startWorldX;
        const dy = world.y - drag.startWorldY;
        const dist = Math.hypot(dx, dy);

        if (!drag.movedFar && dist <= (isTouch ? 7 : 5)) {
          return;
        }

        if (!drag.movedFar) {
          drag.movedFar = true;
          setIsDraggingComponent(true);
          selectComponent(null);
          setMcuInspectorOpenForId(null);
          if (drag.actuator === "push-cap") {
            setPushButtonPressed(drag.componentId, false);
          }
          // Capture a single Undo checkpoint before applying the drag frames
          pushHistoryCheckpoint();
        }

        const draggedComp = otherComponents.find(
          (c) => c.id === drag.componentId
        );
        const draggedSource =
          draggedComp ??
          project.components.find((c) => c.id === drag.componentId);
        const isFreeInstrument = Boolean(
          draggedComp &&
            (draggedComp.type === "avo-probe" ||
              draggedComp.type === "oscilloscope" ||
              draggedComp.type === "dc-supply" ||
              draggedComp.type === "battery-9v" ||
              draggedComp.type === "battery-aa" ||
              draggedComp.type === "arduino-uno" ||
              draggedComp.type === "esp32-devkit" ||
              draggedComp.type === "servo-sg90" ||
              draggedComp.type === "dc-motor")
        );
        const mcuSnap =
          !drag.isBreadboard &&
          drag.groupOrigs.length <= 1 &&
          draggedComp &&
          (draggedComp.type === "arduino-uno" ||
            draggedComp.type === "esp32-devkit")
            ? snapComponentToBreadboardIfNear(
                draggedComp,
                drag.origX + dx,
                drag.origY + dy,
                breadboards
              )
            : null;
        let snappedX = mcuSnap
          ? mcuSnap.x
          : isFreeInstrument
            ? Math.round((drag.origX + dx) / 4) * 4
            : snapToGrid(drag.origX + dx);
        let snappedY = mcuSnap
          ? mcuSnap.y
          : isFreeInstrument
            ? Math.round((drag.origY + dy) / 4) * 4
            : snapToGrid(drag.origY + dy);

        // Compute Smart Alignment Guides when dragging free components / breadboards / non-mounted components
        let nextGuides: {
          orientation: "vertical" | "horizontal";
          pos: number;
          from: number;
          to: number;
        }[] = [];
        const preMatches =
          !drag.isBreadboard &&
          drag.groupOrigs.length <= 1 &&
          draggedComp &&
          isBreadboardSnappableType(draggedComp.type)
            ? (mcuSnap?.matches ??
              getComponentBreadboardPinMatches(
                { ...draggedComp, x: snappedX, y: snappedY },
                breadboards,
                10
              ))
            : [];

        if (
          draggedSource &&
          drag.groupOrigs.length <= 1 &&
          preMatches.length === 0
        ) {
          const def = COMPONENT_CATALOG[draggedSource.type];
          const isPortrait =
            draggedSource.rotation === 90 || draggedSource.rotation === 270;
          const dw = def ? (isPortrait ? def.height : def.width) : 48;
          const dh = def ? (isPortrait ? def.width : def.height) : 48;
          const attachedIds = new Set(drag.attachedOrigs.map((a) => a.id));

          let bestDistX = 7;
          let snapOffsetX = 0;
          let bestVGuide: {
            orientation: "vertical";
            pos: number;
            from: number;
            to: number;
          } | null = null;

          let bestDistY = 7;
          let snapOffsetY = 0;
          let bestHGuide: {
            orientation: "horizontal";
            pos: number;
            from: number;
            to: number;
          } | null = null;

          const dragAnchorX = [snappedX, snappedX + dw / 2, snappedX + dw];
          const dragAnchorY = [snappedY, snappedY + dh / 2, snappedY + dh];

          for (const other of project.components) {
            if (other.id === drag.componentId || attachedIds.has(other.id)) {
              continue;
            }
            const oDef = COMPONENT_CATALOG[other.type];
            const oPortrait = other.rotation === 90 || other.rotation === 270;
            const ow = oDef ? (oPortrait ? oDef.height : oDef.width) : 48;
            const oh = oDef ? (oPortrait ? oDef.width : oDef.height) : 48;

            const oAnchorX = [other.x, other.x + ow / 2, other.x + ow];
            const oAnchorY = [other.y, other.y + oh / 2, other.y + oh];

            for (const ax of dragAnchorX) {
              for (const ox of oAnchorX) {
                const diff = ox - ax;
                const ad = Math.abs(diff);
                if (ad < bestDistX) {
                  bestDistX = ad;
                  snapOffsetX = diff;
                  bestVGuide = {
                    orientation: "vertical",
                    pos: ox,
                    from: Math.min(snappedY, other.y) - 18,
                    to: Math.max(snappedY + dh, other.y + oh) + 18,
                  };
                }
              }
            }

            for (const ay of dragAnchorY) {
              for (const oy of oAnchorY) {
                const diff = oy - ay;
                const ad = Math.abs(diff);
                if (ad < bestDistY) {
                  bestDistY = ad;
                  snapOffsetY = diff;
                  bestHGuide = {
                    orientation: "horizontal",
                    pos: oy,
                    from: Math.min(snappedX, other.x) - 18,
                    to: Math.max(snappedX + dw, other.x + ow) + 18,
                  };
                }
              }
            }
          }

          if (bestVGuide) {
            snappedX += snapOffsetX;
            bestVGuide = {
              ...bestVGuide,
              from: bestVGuide.from + snapOffsetY,
              to: bestVGuide.to + snapOffsetY,
            };
          }
          if (bestHGuide) {
            snappedY += snapOffsetY;
            bestHGuide = {
              ...bestHGuide,
              from: bestHGuide.from + snapOffsetX,
              to: bestHGuide.to + snapOffsetX,
            };
          }
          nextGuides = [
            ...(bestVGuide ? [bestVGuide] : []),
            ...(bestHGuide ? [bestHGuide] : []),
          ];
        }

        if (drag.isBreadboard) {
          const snappedDx = snappedX - drag.origX;
          const snappedDy = snappedY - drag.origY;
          moveComponentsBatch(
            [
              { id: drag.componentId, x: snappedX, y: snappedY },
              ...drag.attachedOrigs.map((a) => ({
                id: a.id,
                x: a.origX + snappedDx,
                y: a.origY + snappedDy,
              })),
            ],
            true
          );
          setAlignmentGuides(nextGuides);
        } else if (drag.groupOrigs.length > 1) {
          const snappedDx = snappedX - drag.origX;
          const snappedDy = snappedY - drag.origY;
          moveComponentsBatch(
            drag.groupOrigs.map((g) => ({
              id: g.id,
              x: g.origX + snappedDx,
              y: g.origY + snappedDy,
            })),
            true
          );
          setDragHoleHighlights([]);
          setAlignmentGuides([]);
        } else {
          moveComponentsBatch(
            [{ id: drag.componentId, x: snappedX, y: snappedY }],
            true
          );
          if (draggedComp && isBreadboardSnappableType(draggedComp.type)) {
            const matches =
              mcuSnap?.matches ??
              getComponentBreadboardPinMatches(
                { ...draggedComp, x: snappedX, y: snappedY },
                breadboards,
                10
              );
            setDragHoleHighlights(matches);
            setAlignmentGuides(matches.length > 0 ? [] : nextGuides);
          } else {
            setDragHoleHighlights([]);
            setAlignmentGuides(nextGuides);
          }
        }
        return;
      }

      if (drag.mode === "wire-drag") {
        if (Math.hypot(world.x - drag.startWorldX, world.y - drag.startWorldY) > 12) {
          drag.movedFar = true;
        }
      }

      if (drag.mode === "wire-endpoint-drag") {
        if (
          !drag.movedFar &&
          Math.hypot(world.x - drag.startWorldX, world.y - drag.startWorldY) >
            (isTouch ? 9 : 6)
        ) {
          drag.movedFar = true;
          setActiveWireEndpointDrag({
            wireId: drag.wireId,
            end: drag.end,
            fixedPos: drag.fixedPos,
            color: drag.color,
          });
        }
      }

      if (drag.mode === "wire-waypoint-drag") {
        if (
          !drag.movedFar &&
          Math.hypot(world.x - drag.startWorldX, world.y - drag.startWorldY) > 3
        ) {
          drag.movedFar = true;
          pushHistoryCheckpoint();
        }
        if (drag.movedFar) {
          moveWireWaypoint(
            drag.wireId,
            drag.index,
            {
              x: Math.round(world.x / 4) * 4,
              y: Math.round(world.y / 4) * 4,
            },
            true
          );
        }
        return;
      }

      if (drag.mode === "probe-drag") {
        if (Math.hypot(world.x - drag.startWorldX, world.y - drag.startWorldY) > 4) {
          drag.movedFar = true;
        }
        const probeSnap = findBestAnchorNear(
          world.x,
          world.y,
          undefined,
          drag.avoId
        );
        setHoveredSnap(probeSnap);
        setActiveProbeDrag({
          avoId: drag.avoId,
          pin: drag.pin,
          x: probeSnap ? probeSnap.x : world.x,
          y: probeSnap ? probeSnap.y : world.y,
        });
        return;
      }
    }

    pendingHoverWorldRef.current = world;
    if (hoverRafRef.current === null) {
      hoverRafRef.current = window.requestAnimationFrame(() => {
        hoverRafRef.current = null;
        const hw = pendingHoverWorldRef.current;
        if (!hw) return;
        const isWiring = Boolean(
          pendingWireStart || activeWireDragOrigin || activeWireEndpointDrag
        );
        const snap = findBestAnchorNear(hw.x, hw.y, isWiring ? undefined : 18);
        setHoveredSnap((prev) => {
          if (!prev && !snap) return prev;
          if (prev && snap && prev.anchor.kind === snap.anchor.kind) {
            if (
              prev.anchor.kind === "pin" &&
              snap.anchor.kind === "pin" &&
              prev.anchor.componentId === snap.anchor.componentId &&
              prev.anchor.pinId === snap.anchor.pinId
            ) {
              return prev;
            }
            if (
              prev.anchor.kind === "hole" &&
              snap.anchor.kind === "hole" &&
              prev.anchor.breadboardId === snap.anchor.breadboardId &&
              prev.anchor.holeId === snap.anchor.holeId
            ) {
              return prev;
            }
          }
          return snap;
        });
      });
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "touch") {
      activeTouchPointsRef.current.delete(e.pointerId);
      if (activeTouchPointsRef.current.size < 2) {
        pinchStateRef.current = null;
      }
    }

    const drag = dragRef.current;
    dragRef.current = null;
    setIsDraggingComponent(false);
    setIsDraggingNote(false);
    setDragHoleHighlights([]);
    setAlignmentGuides([]);
    setActiveWireDragOrigin(null);
    setActiveWireEndpointDrag(null);
    setActiveProbeDrag(null);
    setActivePotBadge(null);
    safeReleasePointerCapture(e.currentTarget, e.pointerId);

    if (drag?.mode === "pan") {
      if (
        pendingWireStart &&
        e.button === 0 &&
        Math.hypot(
          e.clientX - drag.startClientX,
          e.clientY - drag.startClientY
        ) < 5
      ) {
        const world = clientToWorld(e.clientX, e.clientY);
        addPendingWireWaypoint({
          x: Math.round(world.x / 4) * 4,
          y: Math.round(world.y / 4) * 4,
        });
      }
      return;
    }

    if (drag?.mode === "wire-waypoint-drag") {
      return;
    }

    if (drag?.mode === "note") {
      if (!drag.movedFar) {
        selectNote(drag.noteId);
      }
      return;
    }

    if (drag?.mode === "pot-turn") {
      if (!drag.movedFar) {
        playUiClick("dial", soundEnabled);
        const steps = [0.01, 0.25, 0.5, 0.75, 0.99];
        const curr = drag.origWiper;
        const nextVal = steps.find((s) => s > curr + 0.04) ?? steps[0];
        updateComponentProps(drag.componentId, { wiper: nextVal });
      }
      return;
    }

    const touchSnapRadius =
      e.pointerType === "touch" ? Math.max(34, 34 / zoom) : undefined;

    if (drag?.mode === "marquee") {
      const box = marqueeRectRef.current;
      marqueeRectRef.current = null;
      setMarqueeRect(null);
      if (box && (box.width > 6 || box.height > 6)) {
        const hitIds = otherComponents
          .filter((c) => {
            const def = COMPONENT_CATALOG[c.type];
            const rawW = def?.width ?? 48;
            const rawH = def?.height ?? 48;
            const w = c.rotation === 90 || c.rotation === 270 ? rawH : rawW;
            const h = c.rotation === 90 || c.rotation === 270 ? rawW : rawH;
            return (
              c.x < box.x + box.width &&
              c.x + w > box.x &&
              c.y < box.y + box.height &&
              c.y + h > box.y
            );
          })
          .map((c) => c.id);
        setSelectedComponentIds(hitIds);
      }
      return;
    }

    if (drag?.mode === "probe-drag") {
      const world = clientToWorld(e.clientX, e.clientY);
      const endSnap = findBestAnchorNear(
        world.x,
        world.y,
        touchSnapRadius,
        drag.avoId
      );
      if (drag.movedFar) {
        setAvoProbeTarget(drag.avoId, drag.pin, endSnap ? endSnap.anchor : null);
      } else {
        startOrFinishTapWire({
          kind: "pin",
          componentId: drag.avoId,
          pinId: drag.pin,
        });
      }
      return;
    }

    if (drag?.mode === "component") {
      if (!drag.movedFar) {
        if (drag.actuator === "slide-handle") {
          playUiClick("toggle", soundEnabled);
          toggleSwitch(drag.componentId);
        } else if (drag.actuator === "push-cap") {
          playUiClick("toggle", soundEnabled);
          if (drag.shiftKey) {
            togglePushButtonLatch(drag.componentId);
          } else {
            setPushButtonPressed(drag.componentId, false);
          }
        } else if (drag.actuator === "supply-power") {
          playUiClick("toggle", soundEnabled);
          const target = project.components.find(
            (c) => c.id === drag.componentId
          );
          if (target) {
            updateComponentProps(drag.componentId, {
              enabled: target.props.enabled === false,
            });
          }
        } else if (drag.actuator === "ldr-cycle") {
          playUiClick("toggle", soundEnabled);
          const target = project.components.find(
            (c) => c.id === drag.componentId
          );
          if (target) {
            const curr = target.props.lightLevel ?? 0.5;
            const nextLevel = curr < 0.35 ? 0.5 : curr < 0.75 ? 0.95 : 0.1;
            updateComponentProps(drag.componentId, { lightLevel: nextLevel });
          }
        } else if (drag.actuator === "avo-dial") {
          playUiClick("dial", soundEnabled);
          const targetAvo = project.components.find(
            (c) => c.id === drag.componentId
          );
          const currMode = targetAvo?.props.avometerMode ?? avometerMode;
          if (
            drag.avoDialMode === "VDC" ||
            drag.avoDialMode === "mADC" ||
            drag.avoDialMode === "OHM"
          ) {
            setAvometerMode(drag.avoDialMode, drag.componentId);
          } else {
            const nextMode: AvometerMode =
              currMode === "VDC"
                ? "mADC"
                : currMode === "mADC"
                  ? "OHM"
                  : "VDC";
            setAvometerMode(nextMode, drag.componentId);
          }
        } else {
          // Plain click on component body (no drag) -> open component menu now
          if (selectedComponentId !== drag.componentId) {
            setMcuInspectorOpenForId(null);
          }
          selectComponent(drag.componentId);
        }
      } else if (!drag.isBreadboard && drag.groupOrigs.length <= 1) {
        const movedComp = useCircuitStore
          .getState()
          .project.components.find((c) => c.id === drag.componentId);
        if (movedComp && isBreadboardSnappableType(movedComp.type)) {
          const matches = getComponentBreadboardPinMatches(
            movedComp,
            breadboards,
            10
          );
          if (matches.length > 0) {
            playUiClick("snap", soundEnabled);
            snapSeqRef.current += 1;
            setSnapFx({
              compId: movedComp.id,
              token: snapSeqRef.current,
              holes: matches.map((m) => ({ x: m.worldX, y: m.worldY })),
            });
            if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
            snapTimerRef.current = setTimeout(() => setSnapFx(null), 520);
          }
        }
      }
      return;
    }

    if (drag?.mode === "wire-drag") {
      const world = clientToWorld(e.clientX, e.clientY);
      const endSnap = findBestAnchorNear(world.x, world.y, touchSnapRadius);
      if (drag.movedFar && endSnap) {
        addWire(drag.startAnchor, endSnap.anchor);
        cancelPendingWire();
      } else {
        // Short tap -> Tap-to-Connect!
        startOrFinishTapWire(drag.startAnchor);
      }
      return;
    }

    if (drag?.mode === "wire-endpoint-drag") {
      const world = clientToWorld(e.clientX, e.clientY);
      if (drag.movedFar) {
        const endSnap = findBestAnchorNear(world.x, world.y, touchSnapRadius);
        if (endSnap) {
          moveWireEndpoint(drag.wireId, drag.end, endSnap.anchor);
          playUiClick("snap", soundEnabled);
        }
      } else {
        selectWire(drag.wireId);
      }
    }
  };

  const handleComponentPointerDown = (
    compId: string,
    origX: number,
    origY: number,
    e: React.PointerEvent<SVGGElement>
  ) => {
    e.stopPropagation();
    if (e.button === 2 && pendingWireStart) {
      e.preventDefault();
      cancelPendingWire();
      return;
    }
    if (registerTouchPointer(e)) return;
    const isTouch = e.pointerType === "touch";
    const world = clientToWorld(e.clientX, e.clientY);

    if (pendingWireStart) {
      const snap = findBestAnchorNear(
        world.x,
        world.y,
        isTouch ? Math.max(34, 34 / zoom) : undefined
      );
      if (snap) {
        startOrFinishTapWire(snap.anchor);
        return;
      }
      const clickedComp = project.components.find((c) => c.id === compId);
      if (clickedComp && isBreadboardType(clickedComp.type)) {
        addPendingWireWaypoint({
          x: Math.round(world.x / 4) * 4,
          y: Math.round(world.y / 4) * 4,
        });
        return;
      }
    }

    const targetEl = e.target as Element | null;
    const actuatorEl = targetEl?.closest("[data-actuator]");
    const actuatorAttr = actuatorEl?.getAttribute("data-actuator");
    const actuator =
      actuatorAttr === "slide-handle" ||
      actuatorAttr === "push-cap" ||
      actuatorAttr === "supply-power" ||
      actuatorAttr === "avo-dial" ||
      actuatorAttr === "pot-knob" ||
      actuatorAttr === "ldr-cycle"
        ? actuatorAttr
        : null;
    const rawDialMode = actuatorEl?.getAttribute("data-avo-mode");
    const avoDialMode: AvometerMode | "next" | undefined =
      rawDialMode === "VDC" ||
      rawDialMode === "mADC" ||
      rawDialMode === "OHM" ||
      rawDialMode === "next"
        ? rawDialMode
        : undefined;

    const comp = project.components.find((c) => c.id === compId);
    if (actuator === "pot-knob" && comp) {
      safeSetPointerCapture(svgRef.current, e.pointerId);
      const wiperVal = Number.isFinite(comp.props.wiper)
        ? Math.max(0.01, Math.min(0.99, comp.props.wiper as number))
        : 0.5;
      dragRef.current = {
        mode: "pot-turn",
        componentId: compId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origWiper: wiperVal,
        movedFar: false,
      };
      setActivePotBadge({
        compId,
        x: comp.x + 32,
        y: comp.y - 12,
        pct: Math.round(wiperVal * 100),
        ohms: comp.props.resistance ?? 10_000,
      });
      return;
    }
    const isBb = Boolean(comp && isBreadboardType(comp.type));

    // A1: Clicking/dragging on any breadboard hole always starts/connects a wire instead of moving the breadboard
    if (isBb && comp) {
      const bbHoleRadius = isTouch
        ? breadboardLocked
          ? 17
          : 12
        : breadboardLocked
          ? 14
          : 8.5;
      const holeSnap = snapWorldToBreadboardHole(
        world.x,
        world.y,
        [comp],
        bbHoleRadius
      );
      if (holeSnap) {
        const holeAnchor: WireAnchor = {
          kind: "hole",
          breadboardId: holeSnap.breadboard.id,
          holeId: holeSnap.hole.holeId,
        };
        if (selectedWireId && !pendingWireStart && !e.shiftKey) {
          const selWire = project.wires.find((w) => w.id === selectedWireId);
          if (selWire) {
            const matchesFrom =
              selWire.from.kind === "hole" &&
              selWire.from.breadboardId === holeAnchor.breadboardId &&
              selWire.from.holeId === holeAnchor.holeId;
            const matchesTo =
              selWire.to.kind === "hole" &&
              selWire.to.breadboardId === holeAnchor.breadboardId &&
              selWire.to.holeId === holeAnchor.holeId;
            if (matchesFrom || matchesTo) {
              handleWireEndpointPointerDown(
                selWire.id,
                matchesFrom ? "from" : "to",
                e
              );
              return;
            }
          }
        }
        safeSetPointerCapture(svgRef.current, e.pointerId);
        dragRef.current = {
          mode: "wire-drag",
          startAnchor: holeAnchor,
          startWorldX: holeSnap.worldX,
          startWorldY: holeSnap.worldY,
          movedFar: false,
        };
        setActiveWireDragOrigin({ x: holeSnap.worldX, y: holeSnap.worldY });
        setPointerWorld({ x: holeSnap.worldX, y: holeSnap.worldY });
        return;
      }

      selectComponent(compId);
      if (breadboardLocked) {
        // Locked breadboard cannot be dragged accidentally while wiring
        return;
      }
    }

    // A3: Pin touch target around component ports/leads (larger on touch devices)
    if (!actuator && comp && !isBb) {
      const def = COMPONENT_CATALOG[comp.type];
      const pinHitRadius = isTouch
        ? comp.type === "slide-switch" || comp.type === "push-button"
          ? 10
          : 15
        : comp.type === "slide-switch" || comp.type === "push-button"
          ? 7.5
          : 11;
      if (def) {
        for (const pin of def.pins) {
          const p = getPinWorldCoords(comp, def, pin);
          if (Math.hypot(world.x - p.x, world.y - p.y) <= pinHitRadius) {
            handlePinClick(compId, pin.id, e);
            return;
          }
        }
      }
    }

    if (e.shiftKey && !isBb && !actuator) {
      toggleComponentSelection(compId);
      setHoveredSnap(null);
      setPinTooltip(null);
      return;
    }

    const partOfMultiSelection =
      !isBb &&
      selectedComponentIds.length > 1 &&
      selectedComponentIds.includes(compId);

    const groupOrigs = partOfMultiSelection
      ? otherComponents
          .filter((c) => selectedComponentIds.includes(c.id))
          .map((c) => ({ id: c.id, origX: c.x, origY: c.y }))
      : [];

    if (actuator === "push-cap" && !e.shiftKey) {
      setPushButtonPressed(compId, true);
    }

    const attachedOrigs =
      isBb && comp
        ? getComponentsSeatedOnBreadboard(comp, project.components).map(
            (c) => ({
              id: c.id,
              origX: c.x,
              origY: c.y,
            })
          )
        : [];

    if (!isBb && comp && isBreadboardSnappableType(comp.type)) {
      setDragHoleHighlights(
        getComponentBreadboardPinMatches(comp, breadboards, 10)
      );
    } else {
      setDragHoleHighlights([]);
    }

    safeSetPointerCapture(svgRef.current, e.pointerId);
    dragRef.current = {
      mode: "component",
      componentId: compId,
      startWorldX: world.x,
      startWorldY: world.y,
      origX,
      origY,
      movedFar: false,
      actuator,
      avoDialMode,
      shiftKey: e.shiftKey,
      isBreadboard: isBb,
      attachedOrigs,
      groupOrigs,
    };
    setHoveredSnap(null);
    setPinTooltip(null);
  };

  const handleProbePointerDown = (
    avoId: string,
    pin: "red" | "black",
    e: React.PointerEvent<SVGGElement>
  ) => {
    if (registerTouchPointer(e)) return;
    const world = clientToWorld(e.clientX, e.clientY);
    if (pendingWireStart) {
      startOrFinishTapWire({ kind: "pin", componentId: avoId, pinId: pin });
      return;
    }
    safeSetPointerCapture(svgRef.current, e.pointerId);
    dragRef.current = {
      mode: "probe-drag",
      avoId,
      pin,
      startWorldX: world.x,
      startWorldY: world.y,
      movedFar: false,
    };
    setActiveProbeDrag({ avoId, pin, x: world.x, y: world.y });
    setPinTooltip(null);
  };

  const handlePinClick = (
    compId: string,
    pinId: string,
    e: React.MouseEvent | React.PointerEvent
  ) => {
    const anchor: WireAnchor = { kind: "pin", componentId: compId, pinId };
    if (pendingWireStart) {
      startOrFinishTapWire(anchor);
      return;
    }
    const world = clientToWorld(e.clientX, e.clientY);
    const anchorPos = resolveAnchorCoords(anchor, project.components) ?? world;
    safeSetPointerCapture(svgRef.current, (e as React.PointerEvent).pointerId);
    dragRef.current = {
      mode: "wire-drag",
      startAnchor: anchor,
      startWorldX: anchorPos.x,
      startWorldY: anchorPos.y,
      movedFar: false,
    };
    setActiveWireDragOrigin(anchorPos);
    setPointerWorld(anchorPos);
  };

  const handleWireEndpointPointerDown = (
    wireId: string,
    end: "from" | "to",
    e: React.PointerEvent<SVGElement>
  ) => {
    e.stopPropagation();
    if (registerTouchPointer(e)) return;
    const wire = project.wires.find((w) => w.id === wireId);
    if (!wire) return;

    const movingAnchor = end === "from" ? wire.from : wire.to;
    const fixedAnchor = end === "from" ? wire.to : wire.from;

    if (pendingWireStart) {
      startOrFinishTapWire(movingAnchor);
      return;
    }

    if (e.shiftKey) {
      const originPos =
        resolveAnchorCoords(movingAnchor, project.components) ??
        clientToWorld(e.clientX, e.clientY);
      safeSetPointerCapture(svgRef.current, e.pointerId);
      dragRef.current = {
        mode: "wire-drag",
        startAnchor: movingAnchor,
        startWorldX: originPos.x,
        startWorldY: originPos.y,
        movedFar: false,
      };
      setActiveWireDragOrigin(originPos);
      setPointerWorld(originPos);
      return;
    }

    const fixedPos = resolveAnchorCoords(fixedAnchor, project.components);
    const movingPos =
      resolveAnchorCoords(movingAnchor, project.components) ??
      clientToWorld(e.clientX, e.clientY);
    if (!fixedPos) return;

    safeSetPointerCapture(svgRef.current, e.pointerId);
    dragRef.current = {
      mode: "wire-endpoint-drag",
      wireId,
      end,
      fixedAnchor,
      fixedPos,
      origAnchor: movingAnchor,
      color: wire.color,
      startWorldX: movingPos.x,
      startWorldY: movingPos.y,
      movedFar: false,
    };
    setPointerWorld(movingPos);
  };

  const handleWirePointerDown = (
    wireId: string,
    e: React.PointerEvent<SVGGElement>
  ) => {
    e.stopPropagation();
    if (e.button === 2 && pendingWireStart) {
      e.preventDefault();
      cancelPendingWire();
      return;
    }
    if (registerTouchPointer(e)) return;
    const isTouch = e.pointerType === "touch";
    const world = clientToWorld(e.clientX, e.clientY);

    if (pendingWireStart) {
      const snap = findBestAnchorNear(
        world.x,
        world.y,
        isTouch ? Math.max(34, 34 / zoom) : 11
      );
      if (snap) {
        startOrFinishTapWire(snap.anchor);
      } else {
        addPendingWireWaypoint({
          x: Math.round(world.x / 4) * 4,
          y: Math.round(world.y / 4) * 4,
        });
      }
      return;
    }

    // Check if pointer is near an endpoint of THIS existing wire -> allow lengthening/moving it without adding a new wire!
    const wire = project.wires.find((w) => w.id === wireId);
    if (wire) {
      const pFrom = resolveAnchorCoords(wire.from, project.components);
      const pTo = resolveAnchorCoords(wire.to, project.components);
      const dFrom = pFrom ? Math.hypot(world.x - pFrom.x, world.y - pFrom.y) : Infinity;
      const dTo = pTo ? Math.hypot(world.x - pTo.x, world.y - pTo.y) : Infinity;
      const endpointRadius = isTouch ? 18 : 13;
      if (Math.min(dFrom, dTo) <= endpointRadius) {
        handleWireEndpointPointerDown(wireId, dFrom <= dTo ? "from" : "to", e);
        return;
      }
    }

    // Prioritize clicking an EMPTY breadboard hole underneath a passing wire body (except on double-click)
    if (e.detail <= 1 && !e.altKey) {
      const holeSnap = snapWorldToBreadboardHole(
        world.x,
        world.y,
        breadboards,
        isTouch ? 10 : 7.5
      );
      if (holeSnap) {
        const occupied = getOccupiedBreadboardHoles(
          project.components,
          project.wires
        );
        if (
          !occupied.has(
            holeOccupancyKey(holeSnap.breadboard.id, holeSnap.hole.holeId)
          )
        ) {
          const holeAnchor: WireAnchor = {
            kind: "hole",
            breadboardId: holeSnap.breadboard.id,
            holeId: holeSnap.hole.holeId,
          };
          safeSetPointerCapture(svgRef.current, e.pointerId);
          dragRef.current = {
            mode: "wire-drag",
            startAnchor: holeAnchor,
            startWorldX: holeSnap.worldX,
            startWorldY: holeSnap.worldY,
            movedFar: false,
          };
          setActiveWireDragOrigin({ x: holeSnap.worldX, y: holeSnap.worldY });
          setPointerWorld({ x: holeSnap.worldX, y: holeSnap.worldY });
          return;
        }
      }
    }

    selectWire(wireId);
  };

  const handleWireDoubleClick = (
    wireId: string,
    e: React.MouseEvent<SVGGElement>
  ) => {
    e.stopPropagation();
    if (pendingWireStart) return;
    const wire = project.wires.find((w) => w.id === wireId);
    if (!wire) return;
    const p1 = resolveAnchorCoords(wire.from, project.components);
    const p2 = resolveAnchorCoords(wire.to, project.components);
    if (!p1 || !p2) return;
    const world = clientToWorld(e.clientX, e.clientY);
    if (
      Math.hypot(world.x - p1.x, world.y - p1.y) < 12 ||
      Math.hypot(world.x - p2.x, world.y - p2.y) < 12
    ) {
      return;
    }
    const segIdx = findNearestWaypointInsertIndex(
      p1,
      p2,
      wire.waypoints,
      world
    );
    insertWireWaypoint(wireId, segIdx, {
      x: Math.round(world.x / 4) * 4,
      y: Math.round(world.y / 4) * 4,
    });
  };

  const handleWireWaypointPointerDown = (
    wireId: string,
    index: number,
    e: React.PointerEvent<SVGCircleElement>
  ) => {
    e.stopPropagation();
    if (registerTouchPointer(e)) return;
    const world = clientToWorld(e.clientX, e.clientY);
    safeSetPointerCapture(svgRef.current, e.pointerId);
    dragRef.current = {
      mode: "wire-waypoint-drag",
      wireId,
      index,
      startWorldX: world.x,
      startWorldY: world.y,
      movedFar: false,
    };
  };

  const handleWireWaypointRemove = (
    wireId: string,
    index: number,
    e: React.MouseEvent<SVGCircleElement>
  ) => {
    e.stopPropagation();
    removeWireWaypoint(wireId, index);
  };

  const handleDropCatalog = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const type = e.dataTransfer.getData("application/x-rakitin-component");
    if (!type || !(type in COMPONENT_CATALOG)) return;
    const world = clientToWorld(e.clientX, e.clientY);
    const def = COMPONENT_CATALOG[type as keyof typeof COMPONENT_CATALOG];
    let dropX = world.x - def.width / 2;
    let dropY = world.y - def.height / 2;
    if (def.type === "arduino-uno" || def.type === "esp32-devkit") {
      const mcuSnap = snapComponentToBreadboardIfNear(
        { id: "drop-preview", type: def.type, x: dropX, y: dropY, rotation: 0, props: {} },
        dropX,
        dropY,
        breadboards
      );
      if (mcuSnap) {
        dropX = mcuSnap.x;
        dropY = mcuSnap.y;
      }
    }
    addComponent(def.type, dropX, dropY, false);
  };

  const applyZoomCentered = useCallback(
    (nextZoomRaw: number) => {
      const nextZoom = Math.max(
        0.25,
        Math.min(3.0, Number(nextZoomRaw.toFixed(2)))
      );
      const rect = canvasContainerRef.current?.getBoundingClientRect();
      if (rect && nextZoom !== zoom) {
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const ratio = nextZoom / zoom;
        setPan((p) => ({
          x: cx - (cx - p.x) * ratio,
          y: cy - (cy - p.y) * ratio,
        }));
      }
      setZoom(nextZoom);
    },
    [zoom]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (canvasLocked) return;
    const rect = svgRef.current?.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const nextZoom = Math.max(
      0.25,
      Math.min(3.0, Number((zoom * factor).toFixed(2)))
    );
    if (!rect || nextZoom === zoom) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const ratio = nextZoom / zoom;
    setPan({
      x: mouseX - (mouseX - pan.x) * ratio,
      y: mouseY - (mouseY - pan.y) * ratio,
    });
    setZoom(nextZoom);
  };

  const handleCanvasContextMenu = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    setOpenCanvasMenu(null);
    if (pendingWireStart) {
      cancelPendingWire();
      return;
    }
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    const world = clientToWorld(e.clientX, e.clientY);
    const localX = rect ? Math.min(rect.width - 190, Math.max(12, e.clientX - rect.left)) : 24;
    const localY = rect ? Math.min(rect.height - 190, Math.max(12, e.clientY - rect.top)) : 24;

    // Check non-breadboard components first
    for (let i = otherComponents.length - 1; i >= 0; i--) {
      const c = otherComponents[i];
      const def = COMPONENT_CATALOG[c.type];
      if (!def) continue;
      if (
        world.x >= c.x - 10 &&
        world.x <= c.x + def.width + 10 &&
        world.y >= c.y - 10 &&
        world.y <= c.y + def.height + 10
      ) {
        selectComponent(c.id);
        setContextMenu({ kind: "component", id: c.id, x: localX, y: localY });
        return;
      }
    }

    if (selectedWireId) {
      setContextMenu({ kind: "wire", id: selectedWireId, x: localX, y: localY });
      return;
    }

    setContextMenu(null);
  };

  const fitView = useCallback(() => {
    const el = canvasContainerRef.current;
    const comps = useCircuitStore.getState().project.components;
    if (!el || comps.length === 0) {
      setZoom(1);
      setPan({ x: 24, y: 12 });
      return;
    }

    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (cw < 80 || ch < 80) {
      setZoom(1);
      setPan({ x: 24, y: 12 });
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of comps) {
      const def = COMPONENT_CATALOG[c.type];
      const rawW = def?.width ?? 48;
      const rawH = def?.height ?? 48;
      const w = c.rotation === 90 || c.rotation === 270 ? rawH : rawW;
      const h = c.rotation === 90 || c.rotation === 270 ? rawW : rawH;
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x + w > maxX) maxX = c.x + w;
      if (c.y + h > maxY) maxY = c.y + h;
    }

    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(100, maxY - minY);
    const isNarrow = cw < 640;
    const padTop = isNarrow ? 58 : 48;
    const padSide = isNarrow ? 18 : 36;
    const padBottom = isNarrow ? 44 : 28;
    const availW = Math.max(100, cw - padSide * 2);
    const availH = Math.max(100, ch - padTop - padBottom);

    const nextZoom = Math.max(
      0.38,
      Math.min(1.05, Math.min(availW / contentW, availH / contentH))
    );
    const roundedZoom = Number(nextZoom.toFixed(2));
    const offsetX = (cw - contentW * roundedZoom) / 2 - minX * roundedZoom;
    const offsetY =
      padTop + (availH - contentH * roundedZoom) / 2 - minY * roundedZoom;

    setZoom(roundedZoom);
    setPan({ x: Math.round(offsetX), y: Math.round(offsetY) });
  }, []);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const el = canvasContainerRef.current;
      if (el && el.clientWidth > 0 && el.clientWidth < 768) {
        fitView();
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [fitView, project.id]);

  // Keep referentially stable pointer handlers so React.memo hits on ComponentSvg & WireLayer
  const interactionHandlersRef = useRef({
    handleComponentPointerDown,
    handlePinClick,
    handleWirePointerDown,
    handleWireDoubleClick,
    handleWireEndpointPointerDown,
    handleWireWaypointPointerDown,
    handleWireWaypointRemove,
    handleProbePointerDown,
  });
  useEffect(() => {
    interactionHandlersRef.current = {
      handleComponentPointerDown,
      handlePinClick,
      handleWirePointerDown,
      handleWireDoubleClick,
      handleWireEndpointPointerDown,
      handleWireWaypointPointerDown,
      handleWireWaypointRemove,
      handleProbePointerDown,
    };
  });
  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        window.cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  const onComponentPointerDownStable = useCallback(
    (
      compId: string,
      origX: number,
      origY: number,
      e: React.PointerEvent<SVGGElement>
    ) => {
      interactionHandlersRef.current.handleComponentPointerDown(
        compId,
        origX,
        origY,
        e
      );
    },
    []
  );
  const onPinClickStable = useCallback(
    (
      compId: string,
      pinId: string,
      e: React.MouseEvent | React.PointerEvent
    ) => {
      interactionHandlersRef.current.handlePinClick(compId, pinId, e);
    },
    []
  );
  const onWirePointerDownStable = useCallback(
    (wireId: string, e: React.PointerEvent<SVGGElement>) => {
      interactionHandlersRef.current.handleWirePointerDown(wireId, e);
    },
    []
  );
  const onWireDoubleClickStable = useCallback(
    (wireId: string, e: React.MouseEvent<SVGGElement>) => {
      interactionHandlersRef.current.handleWireDoubleClick(wireId, e);
    },
    []
  );
  const onWireEndpointPointerDownStable = useCallback(
    (
      wireId: string,
      end: "from" | "to",
      e: React.PointerEvent<SVGCircleElement>
    ) => {
      interactionHandlersRef.current.handleWireEndpointPointerDown(wireId, end, e);
    },
    []
  );
  const onWireWaypointPointerDownStable = useCallback(
    (
      wireId: string,
      index: number,
      e: React.PointerEvent<SVGCircleElement>
    ) => {
      interactionHandlersRef.current.handleWireWaypointPointerDown(
        wireId,
        index,
        e
      );
    },
    []
  );
  const onWireWaypointRemoveStable = useCallback(
    (
      wireId: string,
      index: number,
      e: React.MouseEvent<SVGCircleElement>
    ) => {
      interactionHandlersRef.current.handleWireWaypointRemove(wireId, index, e);
    },
    []
  );
  const onProbePointerDownStable = useCallback(
    (
      avoId: string,
      pin: "red" | "black",
      e: React.PointerEvent<SVGGElement>
    ) => {
      interactionHandlersRef.current.handleProbePointerDown(avoId, pin, e);
    },
    []
  );

  const pendingOrigin = useMemo(() => {
    if (!pendingWireStart) return null;
    return resolveAnchorCoords(pendingWireStart, project.components);
  }, [pendingWireStart, project.components]);

  const selectedComponent = useMemo(
    () => project.components.find((c) => c.id === selectedComponentId) ?? null,
    [project.components, selectedComponentId]
  );

  const selectedWire = useMemo(
    () => project.wires.find((w) => w.id === selectedWireId) ?? null,
    [project.wires, selectedWireId]
  );

  const selectedDef = selectedComponent
    ? COMPONENT_CATALOG[selectedComponent.type]
    : null;

  const avoIdsOrdered = otherComponents
    .filter((c) => c.type === "avo-probe")
    .map((c) => c.id);

  return (
    <div
      ref={canvasContainerRef}
      className="g-panel-shadow relative flex-1 min-w-0 min-h-0 overflow-hidden select-none rounded-3xl border border-[#DADCE0] dark:border-[#3C4043]"
      style={{
        backgroundColor: isDark ? "#131314" : "#FFFFFF",
        contain: "layout style paint",
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropCatalog}
    >
      {/* Top Canvas Toolbars: Compact Left [TAMPILAN + KABEL + History/Zoom] & Top-Right [Uji + Daya + Reset + Bayangan] */}
      <div className="pointer-events-none absolute top-2 left-2 right-2 sm:top-2.5 sm:left-2.5 sm:right-2.5 z-20 flex flex-wrap items-center justify-between gap-1.5">
        <div
          ref={canvasMenusRef}
          className="pointer-events-auto flex flex-wrap items-center gap-1"
        >
          {/* Category 1: TAMPILAN (compact, no blue active dot) */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenCanvasMenu((m) => (m === "view" ? null : "view"))
              }
              className={`g-btn inline-flex h-7 items-center gap-1 rounded-full border px-2 font-mono text-[10px] font-bold tracking-wider uppercase shadow-sm backdrop-blur-xs ${
                openCanvasMenu === "view"
                  ? "border-[#1A73E8] bg-[#E8F0FE]/90 text-[#174EA6] dark:border-[#8AB4F8] dark:bg-[#1F334D]/90 dark:text-[#D3E3FD]"
                  : "border-[#DADCE0]/80 bg-white/65 text-[#202124] hover:bg-white/85 dark:border-[#3C4043]/75 dark:bg-[#242629]/60 dark:text-[#E8EAED] dark:hover:bg-[#303236]/80"
              }`}
              aria-expanded={openCanvasMenu === "view"}
              aria-haspopup="menu"
              title="Pengaturan Tampilan Papan & Kabel"
              aria-label="Pengaturan Tampilan"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <ChevronDown className="h-3 w-3 opacity-75" />
            </button>

            <AnimatePresence>
              {openCanvasMenu === "view" && (
                <motion.div
                  key="canvas-view-menu"
                  role="menu"
                  variants={POPOVER_MENU}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={POPOVER_SPRING}
                  className="rakit-scroll will-change-transform absolute left-0 top-9 z-30 max-h-[min(360px,calc(100dvh-210px))] w-60 max-w-[calc(100vw-24px)] origin-top-left overflow-y-auto rounded-3xl border border-[#DADCE0] bg-white p-2 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
                >
                <p className="px-2.5 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  BREADBOARD
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={toggleXrayMode}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-[#F9AB00]" />
                    <span>X-Ray Jalur Tembaga</span>
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                      xrayMode
                        ? "bg-[#F9AB00]"
                        : "bg-[#DADCE0] dark:bg-[#5F6368]"
                    }`}
                  >
                    <motion.span
                      initial={false}
                      animate={{ x: xrayMode ? 16 : 0 }}
                      transition={SNAPPY_SPRING}
                      className="h-4 w-4 rounded-full bg-white shadow-xs"
                    />
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={toggleBreadboardLock}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2">
                    {breadboardLocked ? (
                      <Lock className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
                    ) : (
                      <Unlock className="h-4 w-4 text-[#5F6368]" />
                    )}
                    <span>Kunci Posisi Board</span>
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                      breadboardLocked
                        ? "bg-[#1A73E8] dark:bg-[#8AB4F8]"
                        : "bg-[#DADCE0] dark:bg-[#5F6368]"
                    }`}
                  >
                    <motion.span
                      initial={false}
                      animate={{ x: breadboardLocked ? 16 : 0 }}
                      transition={SNAPPY_SPRING}
                      className="h-4 w-4 rounded-full bg-white shadow-xs"
                    />
                  </span>
                </button>

                <div className="my-1.5 border-t border-[#DADCE0] dark:border-[#3C4043]" />

                <p className="px-2.5 pt-0.5 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  KABEL &amp; ARUS
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    tidyWires();
                    playUiClick("snap", soundEnabled);
                    setOpenCanvasMenu(null);
                    setUndoToast({
                      id: Date.now(),
                      message: "Jalur kabel dirapikan (Siku 90°).",
                    });
                  }}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2">
                    <Wand2 className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
                    <span>Rapikan Kabel Otomatis</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={toggleWireRouteMode}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2">
                    <CornerDownRight className="h-4 w-4 text-[#8430CE]" />
                    <span>Gaya Kabel</span>
                  </span>
                  <span className="rounded-full bg-[#F1F3F4] px-2 py-0.5 font-mono text-[10px] font-bold text-[#202124] dark:bg-[#1E1F20] dark:text-[#E8EAED]">
                    {wireRouteMode === "orthogonal" ? "Siku 90°" : "Lengkung"}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={toggleShowCurrentFlow}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8]" />
                    <span>Animasi Aliran Arus</span>
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                      showCurrentFlow
                        ? "bg-[#1A73E8] dark:bg-[#8AB4F8]"
                        : "bg-[#DADCE0] dark:bg-[#5F6368]"
                    }`}
                  >
                    <motion.span
                      initial={false}
                      animate={{ x: showCurrentFlow ? 16 : 0 }}
                      transition={SNAPPY_SPRING}
                      className="h-4 w-4 rounded-full bg-white shadow-xs"
                    />
                  </span>
                </button>

                {showCurrentFlow && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      setCurrentFlowMode(
                        currentFlowMode === "conventional"
                          ? "electron"
                          : "conventional"
                      )
                    }
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
                  >
                    <span className="flex items-center gap-2">
                      <Zap className="h-4 w-4 text-[#F9AB00]" />
                      <span>Arah Arus</span>
                    </span>
                    <span className="rounded-full bg-[#F1F3F4] px-2 py-0.5 font-mono text-[10px] font-bold text-[#202124] dark:bg-[#282A2C] dark:text-[#E3E3E3]">
                      {currentFlowMode === "conventional"
                        ? "+ → - (Konv.)"
                        : "- → + (Elek.)"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={toggleShowWireLabels}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-[#1E8E3E] dark:text-[#81C995]" />
                    <span>Label Kabel</span>
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                      showWireLabels
                        ? "bg-[#1E8E3E] dark:bg-[#34A853]"
                        : "bg-[#DADCE0] dark:bg-[#5F6368]"
                    }`}
                  >
                    <motion.span
                      initial={false}
                      animate={{ x: showWireLabels ? 16 : 0 }}
                      transition={SNAPPY_SPRING}
                      className="h-4 w-4 rounded-full bg-white shadow-xs"
                    />
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={toggleCanvasLock}
                  className="g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <span className="flex items-center gap-2">
                    {canvasLocked ? (
                      <Lock className="h-4 w-4 text-[#D93025] dark:text-[#F28B82]" />
                    ) : (
                      <Unlock className="h-4 w-4 text-[#5F6368]" />
                    )}
                    <span>Kunci Pan/Zoom</span>
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                      canvasLocked
                        ? "bg-[#D93025] dark:bg-[#F28B82]"
                        : "bg-[#DADCE0] dark:bg-[#5F6368]"
                    }`}
                  >
                    <motion.span
                      initial={false}
                      animate={{ x: canvasLocked ? 16 : 0 }}
                      transition={SNAPPY_SPRING}
                      className="h-4 w-4 rounded-full bg-white shadow-xs"
                    />
                  </span>
                </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Category 2: KABEL (Icon-only wire color selector beside TAMPILAN) */}
          <div className="relative">
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              onClick={() =>
                setOpenCanvasMenu((m) => (m === "wire" ? null : "wire"))
              }
              className={`g-btn inline-flex h-7 items-center gap-1 rounded-full border px-2 font-mono text-[10px] font-bold tracking-wider uppercase shadow-sm backdrop-blur-xs ${
                openCanvasMenu === "wire"
                  ? "border-[#1A73E8] bg-[#E8F0FE]/90 text-[#174EA6] dark:border-[#8AB4F8] dark:bg-[#1F334D]/90 dark:text-[#D3E3FD]"
                  : "border-[#DADCE0]/80 bg-white/65 text-[#202124] hover:bg-white/85 dark:border-[#3C4043]/75 dark:bg-[#242629]/60 dark:text-[#E8EAED] dark:hover:bg-[#303236]/80"
              }`}
              aria-expanded={openCanvasMenu === "wire"}
              aria-haspopup="menu"
              aria-label="Pilih Warna Kabel Jumper"
              title="Pilih Warna Kabel Jumper"
            >
              <span
                className="h-3 w-3 rounded-full border border-black/20 dark:border-white/30"
                style={{ backgroundColor: selectedWireColor }}
              />
              <ChevronDown className="h-3 w-3 opacity-75" />
            </motion.button>

            <AnimatePresence>
              {openCanvasMenu === "wire" && (
                <motion.div
                  key="canvas-wire-menu"
                  role="menu"
                  variants={POPOVER_MENU}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={POPOVER_SPRING}
                  className="rakit-scroll will-change-transform absolute left-0 top-9 z-30 max-h-[min(360px,calc(100dvh-210px))] w-56 max-w-[calc(100vw-24px)] origin-top-left overflow-y-auto rounded-3xl border border-[#DADCE0] bg-white p-1.5 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
                >
                {/* Live Wire Style & Color Preview */}
                <div className="mb-1.5 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-2 dark:border-[#3C4043] dark:bg-[#1E1F20]">
                  <div className="flex items-center justify-between gap-1 font-mono text-[9px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                    <span className="truncate">
                      {WIRE_COLOR_PALETTE.find(
                        (c) =>
                          c.hex.toLowerCase() ===
                          selectedWireColor.toLowerCase()
                      )?.label ?? "Kabel"}
                    </span>
                    <span className="shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]">
                      {wireRouteMode === "orthogonal" ? "Siku 90°" : "Lengkung"}
                    </span>
                  </div>
                  <svg viewBox="0 0 160 32" className="mt-1 h-7 w-full">
                    <circle cx="16" cy="22" r="3.5" fill="#5F6368" />
                    <circle cx="144" cy="22" r="3.5" fill="#5F6368" />
                    <path
                      d={
                        wireRouteMode === "orthogonal"
                          ? "M 16 22 L 16 8 L 144 8 L 144 22"
                          : "M 16 22 Q 80 2 144 22"
                      }
                      fill="none"
                      stroke={selectedWireColor}
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {showCurrentFlow && (
                      <motion.path
                        d={
                          wireRouteMode === "orthogonal"
                            ? "M 16 22 L 16 8 L 144 8 L 144 22"
                            : "M 16 22 Q 80 2 144 22"
                        }
                        fill="none"
                        stroke="#FFFFFF"
                        strokeOpacity="0.85"
                        strokeWidth="1.8"
                        strokeDasharray="4 6"
                        strokeLinecap="round"
                        initial={{ strokeDashoffset: 24 }}
                        animate={{ strokeDashoffset: 0 }}
                        transition={WIRE_FLOW_TRANSITION}
                      />
                    )}
                  </svg>
                </div>

                <p className="px-2.5 pt-1 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                  WARNA KABEL
                </p>
                {WIRE_COLOR_PALETTE.map((c) => {
                  const isActive = selectedWireColor === c.hex;
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSelectedWireColor(c.hex);
                        setOpenCanvasMenu(null);
                      }}
                      className={`g-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium ${
                        isActive
                          ? "bg-[#E8F0FE] font-semibold text-[#174EA6] dark:bg-[#1F334D] dark:text-[#D3E3FD]"
                          : "text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/20 dark:border-white/30"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.label}</span>
                      </span>
                      {isActive && (
                        <span className="font-mono text-[10px] font-bold">✓</span>
                      )}
                    </button>
                  );
                })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {/* Compact 1-click Tidy Wires button beside cable selector */}
          <motion.button
            type="button"
            whileTap={ICON_TAP}
            onClick={() => {
              tidyWires();
              playUiClick("snap", soundEnabled);
              setOpenCanvasMenu(null);
              setUndoToast({
                id: Date.now(),
                message: "Jalur kabel dirapikan (Siku 90°).",
              });
            }}
            className="g-btn inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#DADCE0]/80 bg-white/65 text-[#5F6368] shadow-sm backdrop-blur-xs hover:bg-white/85 hover:text-[#1A73E8] dark:border-[#3C4043]/75 dark:bg-[#242629]/60 dark:text-[#E3E3E3] dark:hover:bg-[#303236]/80 dark:hover:text-[#8AB4F8]"
            title="Rapikan Jalur Kabel Otomatis (Siku 90°)"
            aria-label="Rapikan Jalur Kabel Otomatis"
          >
            <Wand2 className="h-3.5 w-3.5" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={ICON_TAP}
            onClick={() => {
              playUiClick("snap", soundEnabled);
              setOpenCanvasMenu(null);
              addNote();
            }}
            className="g-btn inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#DADCE0]/80 bg-white/65 text-[#5F6368] shadow-sm backdrop-blur-xs hover:bg-white/85 hover:text-[#1A73E8] dark:border-[#3C4043]/75 dark:bg-[#242629]/60 dark:text-[#E3E3E3] dark:hover:bg-[#303236]/80 dark:hover:text-[#8AB4F8]"
            title="Tambah Catatan / Sticky Note di Kanvas"
            aria-label="Tambah Catatan di Kanvas"
          >
            <StickyNote className="h-3.5 w-3.5" />
          </motion.button>

          {/* Compact Translucent History, Selection & Zoom Pill beside cable selector */}
          <div className="flex h-7 items-center gap-0.5 rounded-full border border-[#DADCE0]/80 bg-white/65 px-1 py-0.5 shadow-sm backdrop-blur-xs dark:border-[#3C4043]/75 dark:bg-[#242629]/60">
            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={undo}
              disabled={!canUndo}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
              title="Urungkan (Ctrl+Z)"
              aria-label="Urungkan"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={redo}
              disabled={!canRedo}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
              title="Ulangi (Ctrl+Shift+Z)"
              aria-label="Ulangi"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </motion.button>
            {selectedComponent && (
              <motion.button
                type="button"
                whileTap={ICON_TAP}
                onClick={duplicateSelected}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
                title="Duplikat komponen (Ctrl+D)"
                aria-label="Duplikat komponen"
              >
                <Copy className="h-3.5 w-3.5" />
              </motion.button>
            )}
            {selectedComponent && !isBreadboardType(selectedComponent.type) && (
              <motion.button
                type="button"
                whileTap={ICON_TAP}
                onClick={() => rotateComponent(selectedComponent.id, 1)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
                title="Putar komponen 90° (R / Shift+R)"
                aria-label="Putar komponen 90 derajat"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </motion.button>
            )}
            {(selectedComponent || selectedWireId || selectedNoteId || selectedComponentIds.length > 0) && (
              <motion.button
                type="button"
                whileTap={ICON_TAP}
                onClick={handleRemoveSelectedWithToast}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#D93025] hover:bg-[#FCE8E6] dark:text-[#F28B82] dark:hover:bg-[#4D1A17]"
                title="Hapus pilihan (Del)"
                aria-label="Hapus komponen atau kabel terpilih"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </motion.button>
            )}
            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={() => applyZoomCentered(zoom - 0.15)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
              title="Perkecil"
              aria-label="Perkecil kanvas"
            >
              <Minus className="h-3.5 w-3.5" />
            </motion.button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (openCanvasMenu === "zoom") {
                    setOpenCanvasMenu(null);
                  } else {
                    setZoomInput(String(Math.round(zoom * 100)));
                    setOpenCanvasMenu("zoom");
                  }
                }}
                className={`inline-flex h-6 min-w-[38px] items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-bold transition-colors ${
                  openCanvasMenu === "zoom"
                    ? "bg-[#E8F0FE] text-[#174EA6] dark:bg-[#1F334D] dark:text-[#D3E3FD]"
                    : "text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
                }`}
                title="Klik untuk atur zoom kustom (25%–300%)"
                aria-label="Atur persentase zoom kanvas"
                aria-expanded={openCanvasMenu === "zoom"}
              >
                {Math.round(zoom * 100)}%
              </button>

              <AnimatePresence>
                {openCanvasMenu === "zoom" && (
                  <motion.div
                    key="canvas-zoom-menu"
                    role="dialog"
                    aria-label="Atur Zoom Kanvas"
                    variants={POPOVER_MENU}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={POPOVER_SPRING}
                    className="will-change-transform absolute left-1/2 top-8 z-30 w-56 -translate-x-1/2 origin-top rounded-2xl border border-[#DADCE0] bg-white p-3 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
                  >
                    <p className="mb-1.5 font-mono text-[10px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                      Zoom Kanvas (25%–300%)
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = Number(zoomInput);
                        if (Number.isFinite(parsed)) {
                          const clamped = Math.max(25, Math.min(300, Math.round(parsed)));
                          applyZoomCentered(clamped / 100);
                          setZoomInput(String(clamped));
                        }
                        setOpenCanvasMenu(null);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <div className="relative flex-1">
                        <input
                          type="number"
                          min={25}
                          max={300}
                          step={5}
                          value={zoomInput}
                          onChange={(e) => setZoomInput(e.target.value)}
                          aria-label="Persentase zoom kustom"
                          className="select-text w-full rounded-xl border border-[#DADCE0] bg-[#F8F9FA] py-1 pr-6 pl-2.5 font-mono text-xs font-bold text-[#202124] placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] dark:focus:border-[#8AB4F8] dark:focus:bg-[#1E1F20]"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 font-mono text-[11px] font-bold text-[#5F6368] dark:text-[#9AA0A6]">
                          %
                        </span>
                      </div>
                      <button
                        type="submit"
                        className="g-btn inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#1A73E8] text-white hover:bg-[#1557B0] dark:bg-[#8AB4F8] dark:text-[#131314]"
                        title="Terapkan zoom"
                        aria-label="Terapkan zoom"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </form>

                    <input
                      type="range"
                      min={25}
                      max={300}
                      step={1}
                      value={Math.round(zoom * 100)}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        setZoomInput(String(pct));
                        applyZoomCentered(pct / 100);
                      }}
                      aria-label="Slider zoom kanvas"
                      className="mt-2.5 h-1.5 w-full cursor-pointer accent-[#1A73E8]"
                    />

                    <div className="mt-2.5 grid grid-cols-3 gap-1">
                      {[50, 75, 100, 125, 150, 200].map((presetPct) => {
                        const isCurr = Math.round(zoom * 100) === presetPct;
                        return (
                          <button
                            key={presetPct}
                            type="button"
                            onClick={() => {
                              applyZoomCentered(presetPct / 100);
                              setZoomInput(String(presetPct));
                              setOpenCanvasMenu(null);
                            }}
                            className={`g-btn rounded-lg py-1 font-mono text-[10px] font-bold transition-colors ${
                              isCurr
                                ? "bg-[#E8F0FE] text-[#174EA6] dark:bg-[#1F334D] dark:text-[#D3E3FD]"
                                : "bg-[#F8F9FA] text-[#5F6368] hover:bg-[#F1F3F4] dark:bg-[#1E1F20] dark:text-[#E3E3E3] dark:hover:bg-[#35373B]"
                            }`}
                          >
                            {presetPct}%
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        fitView();
                        setOpenCanvasMenu(null);
                      }}
                      className="g-btn mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] py-1 font-mono text-[10px] font-bold text-[#202124] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                    >
                      <Scan className="h-3 w-3" />
                      <span>Pas Layar</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={() => applyZoomCentered(zoom + 0.15)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
              title="Perbesar"
              aria-label="Perbesar kanvas"
            >
              <Plus className="h-3.5 w-3.5" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={fitView}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
              title="Reset posisi kanvas"
              aria-label="Reset posisi kanvas"
            >
              <Scan className="h-3.5 w-3.5" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={ICON_TAP}
              onClick={toggleZenMode}
              className={`g-btn hidden sm:inline-flex h-6 w-6 items-center justify-center rounded-full ${
                zenMode
                  ? "bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                  : "text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]"
              }`}
              title={zenMode ? "Keluar Mode Fokus (Zen)" : "Mode Fokus (Perluas Kanvas)"}
              aria-label={zenMode ? "Keluar Mode Fokus" : "Aktifkan Mode Fokus"}
            >
              {zenMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </motion.button>
          </div>
        </div>

        {/* Top-Right Compact Monochrome Translucent [Uji | Daya | Reset | Bayangan] Pill */}
        <div
          ref={resetPopoverRef}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex h-7 items-center gap-0.5 rounded-full border border-[#DADCE0]/80 bg-white/65 px-1 py-0.5 shadow-sm backdrop-blur-xs dark:border-[#3C4043]/75 dark:bg-[#242629]/60"
        >
          {appMode === "quest" && (
            <motion.button
              type="button"
              whileHover={TACTILE_HOVER}
              whileTap={ICON_TAP}
              transition={SNAPPY_SPRING}
              disabled={testingQuest}
              onClick={async () => {
                setResetConfirmOpen(false);
                setTestingQuest(true);
                setTestBtnFeedback(null);
                if (testFeedbackTimerRef.current) {
                  clearTimeout(testFeedbackTimerRef.current);
                }
                try {
                  await runTestbench();
                  const passed = Boolean(
                    useQuestStore.getState().validationResult?.passed
                  );
                  playUiClick(passed ? "snap" : "delete", soundEnabled);
                  setTestBtnFeedback(passed ? "passed" : "failed");
                  testFeedbackTimerRef.current = setTimeout(() => {
                    setTestBtnFeedback(null);
                  }, 1800);
                } finally {
                  setTestingQuest(false);
                }
              }}
              className="g-btn inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#E8EAED]/80 hover:text-[#202124] disabled:opacity-50 dark:text-[#E3E3E3] dark:hover:bg-white/15 dark:hover:text-white"
              title={testingQuest ? "Sedang Menguji..." : "Uji Rangkaian"}
              aria-label="Uji Rangkaian"
            >
              {testingQuest ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : testBtnFeedback === "passed" ? (
                <Check className="h-3.5 w-3.5" />
              ) : testBtnFeedback === "failed" ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
            </motion.button>
          )}

          <motion.button
            type="button"
            whileHover={TACTILE_HOVER}
            whileTap={ICON_TAP}
            transition={SNAPPY_SPRING}
            onClick={() => {
              setResetConfirmOpen(false);
              playUiClick("toggle", soundEnabled);
              if (!masterPowerOn) {
                setPowerPulseKey((k) => k + 1);
              }
              setMasterPowerOn(!masterPowerOn);
            }}
            className={`g-btn relative inline-flex h-6 w-6 items-center justify-center rounded-full ${
              masterPowerOn
                ? "bg-[#202124] text-white hover:bg-[#3C4043] dark:bg-[#E8EAED] dark:text-[#131314] dark:hover:bg-white"
                : "text-[#5F6368]/65 hover:bg-[#E8EAED]/80 hover:text-[#202124] dark:text-[#9AA0A6]/70 dark:hover:bg-white/15 dark:hover:text-white"
            }`}
            title={`Daya Utama: ${masterPowerOn ? "ON" : "OFF"}`}
            aria-label={masterPowerOn ? "Matikan Daya Utama" : "Nyalakan Daya Utama"}
          >
            {powerPulseKey > 0 && masterPowerOn && (
              <motion.span
                key={`pwr-pulse-${powerPulseKey}`}
                aria-hidden="true"
                initial={{ scale: 0.85, opacity: 0.7 }}
                animate={{ scale: 1.85, opacity: 0 }}
                transition={{ duration: 0.52, ease: "easeOut" }}
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#34A853]"
              />
            )}
            <Power className="h-3.5 w-3.5" />
          </motion.button>

          {/* Icon-Only Reset Papan beside Daya (popover opens downward) */}
          <div className="relative">
            <motion.button
              type="button"
              whileHover={TACTILE_HOVER}
              whileTap={ICON_TAP}
              transition={SNAPPY_SPRING}
              onClick={() => setResetConfirmOpen((o) => !o)}
              className={`g-btn inline-flex h-6 w-6 items-center justify-center rounded-full ${
                resetConfirmOpen
                  ? "bg-[#202124]/15 text-[#202124] dark:bg-white/20 dark:text-white"
                  : "text-[#5F6368] hover:bg-[#E8EAED]/80 hover:text-[#202124] dark:text-[#E3E3E3] dark:hover:bg-white/15 dark:hover:text-white"
              }`}
              title="Reset Papan Rangkaian"
              aria-label="Reset Papan Rangkaian"
              aria-expanded={resetConfirmOpen}
              aria-haspopup="menu"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </motion.button>

            <AnimatePresence>
              {resetConfirmOpen && (
                <motion.div
                  role="menu"
                  variants={POPOVER_MENU}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={POPOVER_SPRING}
                  className="will-change-transform absolute right-0 top-9 z-40 w-56 origin-top-right rounded-2xl border border-[#DADCE0] bg-white p-2.5 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
                >
                  <p className="font-mono text-[10px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                    RESET PAPAN
                  </p>
                  <p className="mt-1 text-xs text-[#202124] dark:text-[#E8EAED]">
                    {appMode === "quest"
                      ? "Kembalikan papan misi ke kondisi awal?"
                      : "Pilih aksi reset papan Lab Bebas:"}
                  </p>

                  {appMode === "quest" ? (
                    <div className="mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          resetActiveQuest();
                          setResetConfirmOpen(false);
                        }}
                        className="g-btn flex-1 rounded-xl bg-[#D93025] px-2.5 py-1.5 font-mono text-[10px] font-bold text-white uppercase hover:bg-[#B31412]"
                      >
                        Ya, Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetConfirmOpen(false)}
                        className="g-btn rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#5F6368] uppercase dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#9AA0A6]"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          clearAllWires();
                          setResetConfirmOpen(false);
                        }}
                        className="g-btn flex w-full items-center justify-center rounded-xl border border-[#FDE293] bg-[#FEF7E0] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#B06000] uppercase hover:bg-[#FDE293] dark:border-[#F9AB00]/50 dark:bg-[#3D2E05] dark:text-[#FDD663]"
                      >
                        Hapus Semua Kabel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearWorkspace();
                          setResetConfirmOpen(false);
                        }}
                        className="g-btn flex w-full items-center justify-center rounded-xl bg-[#D93025] px-2.5 py-1.5 font-mono text-[10px] font-bold text-white uppercase hover:bg-[#B31412]"
                      >
                        Kosongkan Papan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resetToStarter();
                          setResetConfirmOpen(false);
                        }}
                        className="g-btn flex w-full items-center justify-center rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#202124] uppercase hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E8EAED]"
                      >
                        Reset ke Starter LED
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Icon-Only Bayangan (when unlocked) beside Reset */}
          {placementGuideUnlocked && (
            <motion.button
              type="button"
              whileHover={TACTILE_HOVER}
              whileTap={ICON_TAP}
              transition={SNAPPY_SPRING}
              onClick={() => {
                setResetConfirmOpen(false);
                toggleGhostOverlay();
              }}
              className={`g-btn inline-flex h-6 w-6 items-center justify-center rounded-full ${
                ghostOverlayVisible
                  ? "bg-[#202124]/15 text-[#202124] dark:bg-white/20 dark:text-white"
                  : "text-[#5F6368]/75 hover:bg-[#E8EAED]/80 hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:bg-white/15 dark:hover:text-white"
              }`}
              title={`Bayangan Penempatan (${ghostOverlayVisible ? "ON" : "OFF"})`}
              aria-label="Toggle Bayangan Penempatan"
            >
              {ghostOverlayVisible ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
            </motion.button>
          )}
        </div>
      </div>

      {/* Tap-to-Connect Instruction Banner */}
      <AnimatePresence>
        {pendingWireStart && (
          <motion.div
            key="pending-wire-banner"
            variants={FLOATING_TOAST_BOTTOM}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={TOAST_SPRING}
            className="absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#1A73E8]/30 bg-white/92 px-3 py-1 font-mono text-[10.5px] font-semibold text-[#174EA6] shadow-md backdrop-blur-md dark:border-[#8AB4F8]/35 dark:bg-[#202124]/92 dark:text-[#AECBFA]"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1A73E8] dark:bg-[#8AB4F8]" />
            <span className="truncate">
              Pilih tujuan · Klik ruang kosong = belok
              {pendingWireWaypoints.length > 0
                ? ` (${pendingWireWaypoints.length} · Backspace hapus)`
                : ""}{" "}
              · Esc/Klik kanan = batal
            </span>
            <button
              type="button"
              onClick={cancelPendingWire}
              className="rounded-full p-0.5 text-[#5F6368] hover:bg-black/5 hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:bg-white/10 dark:hover:text-white"
              title="Batal sambung kabel (Esc / Klik kanan)"
              aria-label="Batal sambung kabel"
            >
              <X className="h-3 w-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Breadboard 1-Hole=1-Leg & Same-Strip Educational Feedback Pill */}
      <AnimatePresence>
        {wireFeedbackNotice && (
          <motion.div
            key={`wire-feedback-${wireFeedbackNotice.id}`}
            data-wire-feedback-notice={wireFeedbackNotice.tone}
            variants={FLOATING_TOAST_TOP}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={TOAST_SPRING}
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute top-12 sm:top-13 left-1/2 z-20 flex max-w-[min(92%,540px)] -translate-x-1/2 items-center gap-2 rounded-2xl border px-3 py-1.5 text-[11px] font-medium shadow-md backdrop-blur-md ${
              wireFeedbackNotice.tone === "warning"
                ? "border-[#34A853]/45 bg-[#E6F4EA]/95 text-[#137333] dark:border-[#81C995]/45 dark:bg-[#133622]/95 dark:text-[#C4EED0]"
                : "border-[#AECBFA] bg-[#E8F0FE]/95 text-[#174EA6] dark:border-[#8AB4F8]/45 dark:bg-[#1F334D]/95 dark:text-[#D2E3FC]"
            }`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                wireFeedbackNotice.tone === "warning"
                  ? "bg-[#34A853]"
                  : "bg-[#1A73E8] dark:bg-[#8AB4F8]"
              }`}
            />
            <span className="leading-snug">{wireFeedbackNotice.message}</span>
            <button
              type="button"
              onClick={dismissWireFeedbackNotice}
              className="shrink-0 rounded-full p-0.5 opacity-70 hover:opacity-100"
              aria-label="Tutup info kabel"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Multi-Select Action Pill (Shift+Click / Shift+Drag) */}
      <AnimatePresence>
        {selectedComponentIds.length > 1 && (
          <motion.div
            key="multi-select-bar"
            variants={FLOATING_TOAST_TOP}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={TOAST_SPRING}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-12 sm:top-13 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-full border border-[#DADCE0] bg-white/90 px-3 py-1 font-mono text-[11px] font-bold text-[#202124] shadow-md backdrop-blur-xs dark:border-[#3C4043] dark:bg-[#242629]/90 dark:text-[#E8EAED]"
          >
            <span className="h-2 w-2 rounded-full bg-[#1A73E8] dark:bg-[#8AB4F8]" />
            <span>{selectedComponentIds.length} komponen terpilih</span>
            <button
              type="button"
              onClick={handleRemoveSelectedWithToast}
              className="g-btn inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-[10px] font-bold text-[#D93025] hover:bg-[#FAD2CF] dark:bg-[#4D1A17] dark:text-[#F28B82]"
            >
              <Trash2 className="h-3 w-3" />
              <span>Hapus Semua</span>
            </button>
            <button
              type="button"
              onClick={() => selectComponent(null)}
              className="g-btn rounded-full px-2 py-0.5 text-[10px] text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
            >
              Batal
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Unified SVG Canvas */}
      <svg
        id="rakit-circuit-svg"
        ref={svgRef}
        className="h-full w-full select-none touch-none"
        style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
        onWheel={handleWheel}
        onContextMenu={handleCanvasContextMenu}
      >
        <defs>
          <pattern
            id="rakit-dot-grid"
            width={16 * zoom}
            height={16 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (16 * zoom)}
            y={pan.y % (16 * zoom)}
          >
            <circle
              cx={1.5}
              cy={1.5}
              r={1.1}
              fill={isDark ? "#2E3033" : "#D2D7DF"}
            />
          </pattern>
          {/* Shared Push Button 3D gradients to keep per-instance SVG DOM lean */}
          <linearGradient id="rakit-pb-up" x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#f8fafc" offset="0" />
            <stop stopColor="#94a3b8" offset="0.48" />
            <stop stopColor="#334155" offset="1" />
          </linearGradient>
          <linearGradient id="rakit-pb-dn" x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#090d16" offset="0" />
            <stop stopColor="#1e293b" offset="0.4" />
            <stop stopColor="#475569" offset="0.75" />
            <stop stopColor="#cbd5e1" offset="1" />
          </linearGradient>
          <radialGradient id="rakit-pb-cap-up" cx="35%" cy="32%" r="72%">
            <stop stopColor="#FCA5A5" offset="0" />
            <stop stopColor="#EF4444" offset="0.35" />
            <stop stopColor="#DC2626" offset="0.78" />
            <stop stopColor="#991B1B" offset="1" />
          </radialGradient>
          <radialGradient id="rakit-pb-cap-dn" cx="58%" cy="58%" r="75%">
            <stop stopColor="#B91C1C" offset="0" />
            <stop stopColor="#991B1B" offset="0.6" />
            <stop stopColor="#7F1D1D" offset="1" />
          </radialGradient>
        </defs>

        {/* Dot-grid background */}
        <rect
          width="100%"
          height="100%"
          fill={isDark ? "#131314" : "#FFFFFF"}
        />
        <rect width="100%" height="100%" fill="url(#rakit-dot-grid)" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Layer 1: Breadboards (1 combined <path> per board!) */}
          {breadboards.map((bb) => {
            const checkRail = (
              row: "tp" | "tm" | "bp" | "bm",
              col: number,
              isPositive: boolean
            ): boolean => {
              if (!simulation.activeSupplyOn) return false;
              const netKey = getHoleNetKey(
                bb.type,
                row,
                col,
                Boolean(bb.props.splitPowerRail)
              );
              const nodeId = simulation.stripToNode[`${bb.id}:${netKey}`];
              if (nodeId === undefined) return false;
              const v = simulation.nodeVoltages[nodeId];
              if (isPositive) {
                return typeof v === "number" && Math.abs(v) > 0.25;
              }
              return (
                nodeId === "0" ||
                (typeof v === "number" && Math.abs(v) > 0.25)
              );
            };
            const colR = bb.type === "breadboard-830" ? 35 : 2;
            const poweredRails: PoweredRailsState = {
              tpL: checkRail("tp", 2, true),
              tpR: checkRail("tp", colR, true),
              tmL: checkRail("tm", 2, false),
              tmR: checkRail("tm", colR, false),
              bpL: checkRail("bp", 2, true),
              bpR: checkRail("bp", colR, true),
              bmL: checkRail("bm", 2, false),
              bmR: checkRail("bm", colR, false),
            };
            return (
              <BreadboardSvg
                key={bb.id}
                component={bb}
                xrayMode={xrayMode}
                locked={breadboardLocked}
                isSelected={selectedComponentId === bb.id}
                poweredRails={poweredRails}
                onPointerDown={(e) =>
                  handleComponentPointerDown(bb.id, bb.x, bb.y, e)
                }
              />
            );
          })}

          {/* Layer 1.5: Hover 5-hole / rail connected strip highlight (1 combined <path>!) */}
          {hoveredInspector?.stripHighlightPath && (
            <path
              d={hoveredInspector.stripHighlightPath}
              fill="#FACC15"
              fillOpacity={0.32}
              stroke="#D97706"
              strokeWidth={1.6}
              pointerEvents="none"
            />
          )}

          {/* Layer 1.6: Suggested empty peer holes in same breadboard strip when clicked hole is occupied */}
          {wireFeedbackNotice?.breadboardId &&
            (wireFeedbackNotice.suggestedHoleIds?.length ?? 0) > 0 &&
            (() => {
              const bb = breadboards.find(
                (b) => b.id === wireFeedbackNotice.breadboardId
              );
              if (!bb) return null;
              const occPos = wireFeedbackNotice.occupiedHoleId
                ? getHoleWorldCoords(bb, wireFeedbackNotice.occupiedHoleId)
                : null;
              return (
                <g pointerEvents="none" data-suggested-peer-holes="true">
                  {occPos && (
                    <circle
                      cx={occPos.x}
                      cy={occPos.y}
                      r={6.5}
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth={1.8}
                      strokeDasharray="2.5 2"
                    />
                  )}
                  {(wireFeedbackNotice.suggestedHoleIds ?? []).map((hid) => {
                    const pos = getHoleWorldCoords(bb, hid);
                    if (!pos) return null;
                    return (
                      <g key={`sug-${hid}`}>
                        <motion.circle
                          cx={pos.x}
                          cy={pos.y}
                          r={6.8}
                          fill="#10B981"
                          fillOpacity={0.22}
                          stroke="#10B981"
                          strokeWidth={2}
                          initial={{ scale: 0.8, opacity: 0.65 }}
                          animate={{ scale: [0.92, 1.15, 0.92], opacity: [0.75, 1, 0.75] }}
                          transition={{ duration: 1.3, repeat: Infinity, ease: "easeInOut" }}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })()}

          {/* Layer 1.8: Snap-In Expanding Green Ripples */}
          {snapFx &&
            snapFx.holes.map((h, i) => (
              <motion.circle
                key={`${snapFx.token}-${i}`}
                cx={h.x}
                cy={h.y}
                fill="none"
                stroke="#34A853"
                strokeWidth={2}
                initial={{ r: 3, opacity: 0.9 }}
                animate={{ r: 16, opacity: 0 }}
                transition={{ duration: 0.46, ease: "easeOut" }}
                pointerEvents="none"
              />
            ))}

          {/* Layer 2: Non-breadboard Components */}
          {otherComponents.map((comp) => (
            <ComponentSvg
              key={comp.id}
              component={comp}
              simulation={simulation}
              masterPowerOn={masterPowerOn}
              avometerMode={avometerMode}
              avoIndex={
                avoIdsOrdered.length > 1 && comp.type === "avo-probe"
                  ? avoIdsOrdered.indexOf(comp.id) + 1
                  : undefined
              }
              isSelected={
                selectedComponentId === comp.id ||
                selectedComponentIds.includes(comp.id)
              }
              visualRotationDeg={visualRotationAngles[comp.id]}
              snapPulseToken={
                snapFx?.compId === comp.id ? snapFx.token : undefined
              }
              colorblindMode={colorblindMode}
              pendingWireStart={pendingWireStart}
              onSelectAndDragStart={onComponentPointerDownStable}
              onPinClick={onPinClickStable}
              onPinHover={setPinTooltip}
            />
          ))}

          {/* Active breadboard hole snapping highlights while dragging a component */}
          {dragHoleHighlights.length > 0 && (() => {
            const byRow = new Map<number, PinHoleMatch[]>();
            let minY = Infinity;
            let maxY = -Infinity;
            for (const m of dragHoleHighlights) {
              const ry = Math.round(m.worldY);
              if (ry < minY) minY = ry;
              if (ry > maxY) maxY = ry;
              const arr = byRow.get(ry) ?? [];
              arr.push(m);
              byRow.set(ry, arr);
            }
            const midY = (minY + maxY) / 2;
            const hasMultipleRows = byRow.size > 1;
            return (
              <g pointerEvents="none">
                {dragHoleHighlights.map((m) => (
                  <circle
                    key={`${m.pinId}-${m.holeId}`}
                    cx={m.worldX}
                    cy={m.worldY}
                    r={6.5}
                    fill="#10B981"
                    fillOpacity={0.28}
                    stroke="#10B981"
                    strokeWidth={1.8}
                  />
                ))}
                {Array.from(byRow.entries()).map(([rowY, pinsInRow]) => {
                  const sorted = [...pinsInRow].sort((a, b) => a.worldX - b.worldX);
                  const placeBelow = hasMultipleRows && rowY > midY;
                  const labelY = placeBelow ? rowY + 23 : rowY - 19;

                  if (sorted.length > 4) {
                    const first = sorted[0].holeId.toUpperCase();
                    const last = sorted[sorted.length - 1].holeId.toUpperCase();
                    const labelText = `${first}–${last}`;
                    const cx =
                      (sorted[0].worldX + sorted[sorted.length - 1].worldX) / 2;
                    const pillW = Math.max(54, labelText.length * 6.5 + 14);
                    return (
                      <g key={`row-pill-${rowY}`}>
                        <rect
                          x={cx - pillW / 2}
                          y={labelY - 10}
                          width={pillW}
                          height={15}
                          rx={7.5}
                          fill="#0F172A"
                          fillOpacity={0.92}
                          stroke="#10B981"
                          strokeWidth={1.1}
                        />
                        <text
                          x={cx}
                          y={labelY + 0.5}
                          textAnchor="middle"
                          fontSize={8.5}
                          fontFamily="monospace"
                          fontWeight="bold"
                          fill="#A7F3D0"
                        >
                          {labelText}
                        </text>
                      </g>
                    );
                  }

                  return sorted.map((m) => {
                    const text = m.holeId.toUpperCase();
                    const pillW = Math.max(22, text.length * 5.8 + 8);
                    return (
                      <g key={`lbl-${m.pinId}-${m.holeId}`}>
                        <rect
                          x={m.worldX - pillW / 2}
                          y={labelY - 9}
                          width={pillW}
                          height={13}
                          rx={4.5}
                          fill="#0F172A"
                          fillOpacity={0.88}
                          stroke="#10B981"
                          strokeWidth={0.9}
                        />
                        <text
                          x={m.worldX}
                          y={labelY + 0.5}
                          textAnchor="middle"
                          fontSize={7.8}
                          fontFamily="monospace"
                          fontWeight="bold"
                          fill="#A7F3D0"
                        >
                          {text}
                        </text>
                      </g>
                    );
                  });
                })}
              </g>
            );
          })()}

          {/* Layer 3: Wires with 2-Layer Halo & Optional Flow Animation */}
          <WireLayer
            wires={project.wires}
            components={project.components}
            simulation={simulation}
            showCurrentFlow={showCurrentFlow}
            showWireLabels={showWireLabels}
            currentFlowMode={currentFlowMode}
            wireRouteMode={wireRouteMode}
            selectedWireId={selectedWireId}
            animateWireId={lastAddedWireId}
            isDark={isDark}
            colorblindMode={colorblindMode}
            activeProbeDrag={activeProbeDrag}
            draggingWireEndpoint={
              activeWireEndpointDrag
                ? {
                    wireId: activeWireEndpointDrag.wireId,
                    end: activeWireEndpointDrag.end,
                  }
                : null
            }
            onWirePointerDown={onWirePointerDownStable}
            onWireDoubleClick={onWireDoubleClickStable}
            onWireEndpointPointerDown={onWireEndpointPointerDownStable}
            onWireWaypointPointerDown={onWireWaypointPointerDownStable}
            onWireWaypointRemove={onWireWaypointRemoveStable}
            onProbePointerDown={onProbePointerDownStable}
          />

          {/* Layer 3.2: Pure SVG Sticky Notes (safe for PNG export, no foreignObject taint) */}
          {(project.notes ?? []).map((note) => {
            const pal = NOTE_PALETTE[note.color] ?? NOTE_PALETTE.yellow;
            const lines = wrapNoteLines(note.text);
            const rawTitle = note.title?.trim() || "CATATAN";
            const displayTitle =
              rawTitle.length > 22 ? `${rawTitle.slice(0, 21)}…` : rawTitle;
            const cardW = 168;
            const cardH = Math.max(66, 34 + lines.length * 14);
            const isNoteSel = selectedNoteId === note.id;

            return (
              <g
                key={note.id}
                data-note-id={note.id}
                transform={`translate(${note.x}, ${note.y})`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (registerTouchPointer(e)) return;
                  const world = clientToWorld(e.clientX, e.clientY);
                  safeSetPointerCapture(svgRef.current, e.pointerId);
                  dragRef.current = {
                    mode: "note",
                    noteId: note.id,
                    startWorldX: world.x,
                    startWorldY: world.y,
                    origX: note.x,
                    origY: note.y,
                    movedFar: false,
                  };
                }}
                className="cursor-grab active:cursor-grabbing"
              >
                <rect
                  x={2}
                  y={3}
                  width={cardW}
                  height={cardH}
                  rx={10}
                  fill="#0F172A"
                  opacity={0.12}
                />
                <rect
                  x={0}
                  y={0}
                  width={cardW}
                  height={cardH}
                  rx={10}
                  fill={pal.fill}
                  stroke={isNoteSel ? "#1A73E8" : pal.border}
                  strokeWidth={isNoteSel ? 2.4 : 1.4}
                />
                <path
                  d={`M0 10 Q0 0 10 0 L${cardW - 10} 0 Q${cardW} 0 ${cardW} 10 L${cardW} 20 L0 20 Z`}
                  fill={pal.header}
                  opacity={0.3}
                />
                <text
                  x={10}
                  y={13.5}
                  fontSize={8.5}
                  fontFamily="monospace"
                  fontWeight="bold"
                  fill={pal.text}
                  letterSpacing="0.04em"
                >
                  {displayTitle}
                </text>
                <text
                  x={10}
                  y={33}
                  fontSize={10.5}
                  fontWeight="600"
                  fill={pal.text}
                >
                  {lines.map((line, li) => (
                    <tspan key={li} x={10} dy={li === 0 ? 0 : 14}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}

          {/* Marquee Box-Select Rectangle (Shift + Drag on empty canvas) */}
          {marqueeRect && (
            <rect
              x={marqueeRect.x}
              y={marqueeRect.y}
              width={marqueeRect.width}
              height={marqueeRect.height}
              rx={4 / zoom}
              fill="#4285F4"
              fillOpacity={0.14}
              stroke="#1A73E8"
              strokeWidth={1.5 / zoom}
              strokeDasharray={`${5 / zoom} ${3 / zoom}`}
              pointerEvents="none"
            />
          )}

          {/* Smart Alignment Guides during free component / board drag */}
          {alignmentGuides.length > 0 && (
            <g pointerEvents="none">
              {alignmentGuides.map((g, idx) =>
                g.orientation === "vertical" ? (
                  <g key={`v-guide-${idx}`}>
                    <line
                      x1={g.pos}
                      y1={g.from}
                      x2={g.pos}
                      y2={g.to}
                      stroke={isDark ? "#8AB4F8" : "#1A73E8"}
                      strokeWidth={1.25 / zoom}
                      strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                      strokeOpacity={0.9}
                    />
                    <circle
                      cx={g.pos}
                      cy={g.from}
                      r={2.5 / zoom}
                      fill={isDark ? "#8AB4F8" : "#1A73E8"}
                    />
                    <circle
                      cx={g.pos}
                      cy={g.to}
                      r={2.5 / zoom}
                      fill={isDark ? "#8AB4F8" : "#1A73E8"}
                    />
                  </g>
                ) : (
                  <g key={`h-guide-${idx}`}>
                    <line
                      x1={g.from}
                      y1={g.pos}
                      x2={g.to}
                      y2={g.pos}
                      stroke={isDark ? "#8AB4F8" : "#1A73E8"}
                      strokeWidth={1.25 / zoom}
                      strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                      strokeOpacity={0.9}
                    />
                    <circle
                      cx={g.from}
                      cy={g.pos}
                      r={2.5 / zoom}
                      fill={isDark ? "#8AB4F8" : "#1A73E8"}
                    />
                    <circle
                      cx={g.to}
                      cy={g.pos}
                      r={2.5 / zoom}
                      fill={isDark ? "#8AB4F8" : "#1A73E8"}
                    />
                  </g>
                )
              )}
            </g>
          )}

          {/* Layer 3.5: Guided 3-strike Ghost Placement Silhouette (read-only) */}
          <PlacementGhostLayer />

          {/* Live floating tooltip pill when turning a potentiometer directly on canvas */}
          {activePotBadge && (
            <g transform={`translate(${activePotBadge.x}, ${activePotBadge.y})`} pointerEvents="none">
              <rect
                x={-48}
                y={-12}
                width={96}
                height={18}
                rx={9}
                fill="#1A73E8"
                stroke="#FFFFFF"
                strokeWidth={1.2}
              />
              <text
                x={0}
                y={0.5}
                textAnchor="middle"
                fontSize={9}
                fontFamily="monospace"
                fontWeight="bold"
                fill="#FFFFFF"
              >
                {activePotBadge.pct}% · {formatOhms(activePotBadge.ohms)}
              </text>
            </g>
          )}

          {/* Snap target indicator + Live Hole Coordinate Pill when wiring + Alt Live Probe ring */}
          {hoveredSnap && (
            <g pointerEvents="none">
              <circle
                cx={hoveredSnap.x}
                cy={hoveredSnap.y}
                r={altHeld ? 10.5 : 8}
                fill="none"
                stroke={altHeld ? "#06B6D4" : "#2563EB"}
                strokeWidth={altHeld ? 2.2 : 2}
                strokeDasharray={altHeld ? "3 2" : undefined}
              />
              <circle cx={hoveredSnap.x} cy={hoveredSnap.y} r={3} fill={altHeld ? "#22D3EE" : "#FACC15"} />
              {(pendingOrigin ||
                activeWireDragOrigin ||
                activeWireEndpointDrag ||
                activeProbeDrag) && (
                <g transform={`translate(${hoveredSnap.x}, ${hoveredSnap.y - 20})`}>
                  <rect
                    x={-Math.max(30, hoveredSnap.label.length * 3.2)}
                    y={-10}
                    width={Math.max(60, hoveredSnap.label.length * 6.4)}
                    height={16}
                    rx={8}
                    fill="#1A73E8"
                  />
                  <text
                    x={0}
                    y={1}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontWeight="bold"
                    fontFamily="monospace"
                    fill="#FFFFFF"
                  >
                    {hoveredSnap.label}
                  </text>
                </g>
              )}
            </g>
          )}

          {/* Live wire preview during Tap-to-Connect (with manual waypoints), drag-to-wire, OR wire endpoint move */}
          {(pendingOrigin || activeWireDragOrigin || activeWireEndpointDrag) &&
            pointerWorld &&
            (() => {
              const targetPt = hoveredSnap
                ? { x: hoveredSnap.x, y: hoveredSnap.y }
                : pointerWorld;
              const previewPoints = activeWireEndpointDrag
                ? [activeWireEndpointDrag.fixedPos, targetPt]
                : pendingOrigin
                  ? [pendingOrigin, ...pendingWireWaypoints, targetPt]
                  : [activeWireDragOrigin!, targetPt];
              return (
                <g pointerEvents="none">
                  <path
                    d={buildWirePreviewPath(previewPoints, wireRouteMode)}
                    fill="none"
                    stroke={
                      activeWireEndpointDrag
                        ? activeWireEndpointDrag.color
                        : selectedWireColor
                    }
                    strokeWidth={3}
                    strokeDasharray="6 4"
                    strokeLinejoin="round"
                  />
                  {pendingOrigin &&
                    pendingWireWaypoints.map((wp, idx) => (
                      <circle
                        key={`pwp-${idx}`}
                        cx={wp.x}
                        cy={wp.y}
                        r={3.6}
                        fill="#FFFFFF"
                        stroke={selectedWireColor}
                        strokeWidth={1.8}
                      />
                    ))}
                </g>
              );
            })()}

          {/* Unified Instant Node Voltage & IC Pin 1-14 Tooltip inside SVG world */}
          {(pinTooltip || hoveredInspector) && (() => {
            const anchorX = pinTooltip?.x ?? hoveredInspector!.x;
            const anchorY = pinTooltip?.y ?? hoveredInspector!.y;
            const hasPinDetails = Boolean(pinTooltip);
            const nodeSummary = hoveredInspector
              ? `${hoveredInspector.voltageText}${
                  hoveredInspector.logicText
                    ? ` · ${hoveredInspector.logicText}`
                    : hoveredInspector.connectedStripCount > 1
                      ? ` · ${hoveredInspector.connectedStripCount} jalur`
                      : ""
                }`
              : null;

            const line1 = pinTooltip
              ? pinTooltip.title
              : `${hoveredInspector!.label}${
                  hoveredInspector!.nodeId !== undefined
                    ? ` · Node #${hoveredInspector!.nodeId}`
                    : ""
                }`;
            const line2 = pinTooltip ? pinTooltip.detail : nodeSummary!;
            const line3 =
              pinTooltip && hoveredInspector
                ? `${
                    hoveredInspector.nodeId !== undefined
                      ? `Node #${hoveredInspector.nodeId} · `
                      : ""
                  }${nodeSummary}`
                : null;

            const logicPill = hoveredInspector?.logicLevel;
            const logicStyle =
              logicPill === "HIGH"
                ? { bg: "#133622", border: "#34A853", text: "#81C995" }
                : logicPill === "LOW"
                  ? { bg: "#1E293B", border: "#64748B", text: "#CBD5E1" }
                  : logicPill === "TRANSISI"
                    ? { bg: "#3D2E05", border: "#FBBC04", text: "#FDD663" }
                    : null;

            const maxChars = Math.max(
              line1.length + (altHeld ? 12 : 0),
              line2.length + (logicStyle && !hasPinDetails ? 10 : 0),
              line3 ? line3.length + (logicStyle ? 12 : 2) : 0
            );
            const boxWidth = Math.max(194, Math.min(315, Math.round(maxChars * 5.8 + 30)));
            const boxHeight = hasPinDetails ? (line3 ? 48 : 34) : 38;

            return (
              <g
                transform={`translate(${anchorX + 12}, ${anchorY - (boxHeight + 6)})`}
                pointerEvents="none"
              >
                <rect
                  x={0}
                  y={0}
                  width={boxWidth}
                  height={boxHeight}
                  rx={6}
                  fill="#0F172A"
                  stroke={altHeld ? "#06B6D4" : "#334155"}
                  strokeWidth={altHeld ? 1.3 : 1}
                  opacity={0.96}
                />
                <text x={9} y={13} fontSize={9.5} fontWeight="bold" fill="#93C5FD">
                  {line1}
                </text>
                {altHeld && (
                  <g transform={`translate(${boxWidth - 62}, 4)`}>
                    <rect
                      x={0}
                      y={0}
                      width={54}
                      height={12}
                      rx={4}
                      fill="#083344"
                      stroke="#06B6D4"
                      strokeWidth={0.8}
                    />
                    <text
                      x={27}
                      y={8.5}
                      textAnchor="middle"
                      fontSize={7}
                      fontWeight="bold"
                      fontFamily="monospace"
                      fill="#67E8F9"
                    >
                      LIVE PROBE
                    </text>
                  </g>
                )}
                {hasPinDetails ? (
                  <>
                    <text x={9} y={26} fontSize={8.5} fill="#E2E8F0">
                      {line2}
                    </text>
                    {line3 && hoveredInspector && (
                      <>
                        <circle
                          cx={13}
                          cy={37.5}
                          r={3}
                          fill={hoveredInspector.badgeColor}
                        />
                        <text
                          x={20}
                          y={40.5}
                          fontSize={8.5}
                          fontWeight="bold"
                          fill="#F8FAFC"
                        >
                          {line3}
                        </text>
                      </>
                    )}
                  </>
                ) : (
                  hoveredInspector && (
                    <>
                      <circle
                        cx={13}
                        cy={26}
                        r={3}
                        fill={hoveredInspector.badgeColor}
                      />
                      <text
                        x={20}
                        y={29}
                        fontSize={9}
                        fontWeight="bold"
                        fill="#F8FAFC"
                      >
                        {line2}
                      </text>
                      {logicStyle && logicPill && (
                        <g transform={`translate(${boxWidth - 54}, 19.5)`}>
                          <rect
                            x={0}
                            y={0}
                            width={46}
                            height={13}
                            rx={6.5}
                            fill={logicStyle.bg}
                            stroke={logicStyle.border}
                            strokeWidth={0.8}
                          />
                          <text
                            x={23}
                            y={9}
                            textAnchor="middle"
                            fontSize={7.2}
                            fontWeight="bold"
                            fontFamily="monospace"
                            fill={logicStyle.text}
                          >
                            {logicPill}
                          </text>
                        </g>
                      )}
                    </>
                  )
                )}
              </g>
            );
          })()}
        </g>
      </svg>

      {/* Bottom-Right Selected Component Inspector Card (never shown while dragging) */}
      <AnimatePresence>
        {!isDraggingComponent && selectedComponent && selectedDef && (() => {
          const isMcuSelected =
            selectedComponent.type === "arduino-uno" ||
            selectedComponent.type === "esp32-devkit";
          const isMcuExpanded =
            !isMcuSelected || mcuInspectorOpenForId === selectedComponent.id;

          if (isMcuSelected && !isMcuExpanded) {
            const mcuBoard =
              selectedComponent.type === "arduino-uno"
                ? "arduino-uno"
                : "esp32-devkit";
            return (
              <motion.div
                key={`mcu-bar-${selectedComponent.id}`}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={GENTLE_SPRING}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute right-14 bottom-2 z-20 flex items-center gap-1.5 rounded-2xl border border-[#DADCE0] bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-sm sm:right-16 sm:bottom-3 dark:border-[#3C4043] dark:bg-[#242629]/95"
              >
                <span className="max-w-28 truncate font-mono text-[11px] font-bold text-[#202124] uppercase dark:text-[#E8EAED]">
                  {selectedComponent.label || selectedDef.shortName}
                </span>
                <button
                  type="button"
                  data-mcu-open-panel="true"
                  onClick={() => setMcuInspectorOpenForId(selectedComponent.id)}
                  className="g-btn inline-flex items-center gap-1 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 font-mono text-[11px] font-bold text-[#202124] hover:border-[#AECBFA] hover:bg-[#E8F0FE] hover:text-[#174EA6] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:border-[#8AB4F8]/50 dark:hover:bg-[#1F334D] dark:hover:text-[#8AB4F8]"
                  title="Buka panel kontrol pin & USB mikrokontroler"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Panel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playUiClick("toggle", soundEnabled);
                    useCircuitStore
                      .getState()
                      .openCodeEditorForMcu(selectedComponent.id, mcuBoard);
                  }}
                  className="g-btn inline-flex items-center gap-1 rounded-xl border border-[#AECBFA] bg-[#E8F0FE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#174EA6] hover:bg-[#D2E3FC] dark:border-[#8AB4F8]/40 dark:bg-[#1F334D] dark:text-[#8AB4F8] dark:hover:bg-[#274060]"
                  title="Buka Code Editor (.ino)"
                >
                  <Code2 className="h-3 w-3" />
                  Kode
                </button>
                <button
                  type="button"
                  onClick={() => selectComponent(null)}
                  className="g-btn rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
                  aria-label="Tutup pilihan mikrokontroler"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          }

          const hasAttachedWires = project.wires.some(
            (w) =>
              (w.from.kind === "pin" && w.from.componentId === selectedComponent.id) ||
              (w.to.kind === "pin" && w.to.componentId === selectedComponent.id)
          );
          return (
          <motion.div
            key={`inspector-${selectedComponent.id}`}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={GENTLE_SPRING}
            onPointerDown={(e) => e.stopPropagation()}
            className="rakit-scroll absolute right-14 bottom-2 left-2 z-20 max-h-[min(56%,calc(100%-56px))] w-auto overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-3 shadow-xl sm:right-16 sm:bottom-3 sm:left-auto sm:max-h-[calc(100%-64px)] sm:w-72 sm:rounded-3xl sm:p-4 dark:border-[#3C4043] dark:bg-[#242629]"
          >
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-mono text-xs font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
              {selectedDef.name}
            </p>
            <button
              type="button"
              onClick={() =>
                isMcuSelected ? setMcuInspectorOpenForId(null) : selectComponent(null)
              }
              className="g-btn rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
              aria-label="Tutup panel properti"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!isBreadboardType(selectedComponent.type) && (
            <div className="mt-2">
              <input
                type="text"
                maxLength={22}
                placeholder="Label kustom (mis. R1, LED1)..."
                value={selectedComponent.label ?? ""}
                onChange={(e) => {
                  const firstKeystroke =
                    compLabelCheckpointRef.current !== selectedComponent.id;
                  if (firstKeystroke) {
                    pushHistoryCheckpoint();
                    compLabelCheckpointRef.current = selectedComponent.id;
                  }
                  updateComponentLabel(
                    selectedComponent.id,
                    e.target.value,
                    true
                  );
                }}
                onBlur={() => {
                  compLabelCheckpointRef.current = null;
                }}
                className="select-text w-full rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-3 py-1 text-xs text-[#202124] placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] dark:focus:border-[#8AB4F8]"
              />
            </div>
          )}

          {/* Resistor Editor */}
          {selectedComponent.type === "resistor" && (() => {
            const ohmsVal = selectedComponent.props.resistance ?? 220;
            const colorBands = getResistorColorBandDetails(ohmsVal);
            const estLedMa = ((5 - 2) / Math.max(1, ohmsVal)) * 1000;
            const rState = simulation.resistorStates[selectedComponent.id];
            const currentMa = rState?.currentMa ?? 0;
            const powerWatts = rState?.powerWatts ?? 0;
            const isOverheated = Boolean(rState?.isOverheated);
            return (
              <div className="mt-2.5 space-y-2 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                    Nilai (Ω):
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={10000000}
                      value={ohmsVal}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 1) {
                          updateComponentProps(selectedComponent.id, {
                            resistance: v,
                          });
                        }
                      }}
                      className="w-24 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 text-right font-mono text-xs text-[#202124] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:focus:border-[#8AB4F8]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateComponentProps(selectedComponent.id, {
                          resistance: 220,
                        })
                      }
                      title="Reset ke nilai default (220 Ω)"
                      className="g-btn inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] hover:text-[#1A73E8] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#9AA0A6]"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* 4-Band EIA Resistor Color Preview */}
                <div className="flex items-center justify-between gap-1 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1.5 dark:border-[#3C4043] dark:bg-[#1E1F20]">
                  <div className="flex items-center gap-1">
                    {colorBands.map((b, i) => (
                      <span
                        key={i}
                        className="h-3.5 w-2 rounded-xs border border-black/20 dark:border-white/25"
                        style={{ backgroundColor: b.hex }}
                        title={b.name}
                      />
                    ))}
                  </div>
                  <span
                    className={`truncate font-mono text-[10px] ${
                      colorblindMode !== "off"
                        ? "font-bold text-[#202124] dark:text-[#E8EAED]"
                        : "font-semibold text-[#5F6368] dark:text-[#9AA0A6]"
                    }`}
                  >
                    {colorBands.map((b) => b.name).join(" · ")}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {RESISTOR_PRESETS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() =>
                        updateComponentProps(selectedComponent.id, {
                          resistance: r,
                        })
                      }
                      className={`g-btn rounded-full px-2.5 py-1 text-[11px] font-medium ${
                        ohmsVal === r
                          ? "bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]"
                          : "bg-[#F1F3F4] text-[#202124] hover:bg-[#E8EAED] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:bg-[#3C4043]"
                      }`}
                    >
                      {formatOhms(r)}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] leading-snug text-[#5F6368] dark:text-[#9AA0A6]">
                  Rekomendasi LED 5V: 220–330 Ω · Est. I ≈{" "}
                  <strong className="font-mono text-[#202124] dark:text-[#E8EAED]">
                    {estLedMa >= 100
                      ? `${estLedMa.toFixed(0)} mA`
                      : `${estLedMa.toFixed(1)} mA`}
                  </strong>
                </p>
                <div
                  className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-medium ${
                    isOverheated
                      ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800"
                      : "bg-slate-50 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
                  }`}
                >
                  <span>Arus &amp; Daya:</span>
                  <span className="font-mono font-bold">
                    {currentMa.toFixed(1)} mA ·{" "}
                    {powerWatts >= 0.1
                      ? `${powerWatts.toFixed(2)} W`
                      : `${(powerWatts * 1000).toFixed(0)} mW`}
                    {isOverheated ? " (>0.25W!)" : ""}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Potentiometer Editor */}
          {selectedComponent.type === "potentiometer" && (() => {
            const safeWiper = Number.isFinite(selectedComponent.props.wiper)
              ? Math.max(0.01, Math.min(0.99, selectedComponent.props.wiper as number))
              : 0.5;
            return (
            <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">Posisi Wiper</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {Math.round(safeWiper * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateComponentProps(selectedComponent.id, {
                        wiper: 0.5,
                        resistance: 10000,
                      })
                    }
                    title="Reset ke default (50%, 10 kΩ)"
                    className="g-btn inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] hover:text-[#1A73E8] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#9AA0A6]"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.99}
                step={0.01}
                value={safeWiper}
                onPointerDown={() => pushHistoryCheckpoint()}
                onChange={(e) =>
                  updateComponentProps(
                    selectedComponent.id,
                    {
                      wiper: Number(e.target.value),
                    },
                    true
                  )
                }
                className="w-full accent-blue-600"
              />
              <div className="flex gap-1">
                {[1000, 10000, 100000].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      updateComponentProps(selectedComponent.id, {
                        resistance: r,
                      })
                    }
                    className={`g-btn flex-1 rounded-full py-1 text-[11px] font-medium ${
                      selectedComponent.props.resistance === r
                        ? "bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]"
                        : "bg-[#F1F3F4] text-[#202124] hover:bg-[#E8EAED] dark:bg-[#2E3033] dark:text-[#E8EAED]"
                    }`}
                  >
                    {formatOhms(r)}
                  </button>
                ))}
              </div>
            </div>
            );
          })()}

          {/* DC Supply Editor */}
          {selectedComponent.type === "dc-supply" && (() => {
            const sState = simulation.supplyStates[selectedComponent.id];
            const currentMa = sState?.currentMa ?? 0;
            const powerMw = sState?.powerMw ?? 0;
            const isOverloaded = Boolean(sState?.isOverloaded);
            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300">Tegangan Output</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {(selectedComponent.props.voltage ?? 5).toFixed(1)} V
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateComponentProps(selectedComponent.id, {
                          voltage: 5,
                        })
                      }
                      title="Reset ke default (5.0 V)"
                      className="g-btn inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] hover:text-[#1A73E8] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#9AA0A6]"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div
                  className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-medium ${
                    isOverloaded
                      ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800"
                      : "bg-slate-50 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
                  }`}
                >
                  <span>Arus &amp; Daya Keluar:</span>
                  <span className="font-mono font-bold">
                    {Math.abs(currentMa) >= 1000
                      ? `${(currentMa / 1000).toFixed(2)} A`
                      : `${currentMa.toFixed(1)} mA`}{" "}
                    ·{" "}
                    {powerMw >= 1000
                      ? `${(powerMw / 1000).toFixed(2)} W`
                      : `${powerMw.toFixed(0)} mW`}
                  </span>
                </div>
                <input
                  type="range"
                  min={3.3}
                  max={12}
                  step={0.1}
                  value={selectedComponent.props.voltage ?? 5}
                  onPointerDown={() => pushHistoryCheckpoint()}
                  onChange={(e) =>
                    updateComponentProps(
                      selectedComponent.id,
                      {
                        voltage: Number(e.target.value),
                      },
                      true
                    )
                  }
                  className="w-full accent-blue-600"
                />
                <div className="flex gap-1">
                  {VOLTAGE_PRESETS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        updateComponentProps(selectedComponent.id, {
                          voltage: v,
                        })
                      }
                      className={`g-btn flex-1 rounded-full py-1 text-[11px] font-medium ${
                        Math.abs((selectedComponent.props.voltage ?? 5) - v) < 0.05
                          ? "bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]"
                          : "bg-[#F1F3F4] text-[#202124] hover:bg-[#E8EAED] dark:bg-[#2E3033] dark:text-[#E8EAED]"
                      }`}
                    >
                      {v}V
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* LED Color & Current Readout */}
          {selectedComponent.type === "led" && (
            <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">Arus LED:</span>
                <span
                  className={`font-mono font-bold ${
                    simulation.ledStates[selectedComponent.id]?.isBurned
                      ? "text-rose-600"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {(simulation.ledStates[selectedComponent.id]?.currentMa ?? 0).toFixed(1)} mA
                </span>
              </div>
              <div className="flex gap-1.5">
                  {
                    (
                      [
                        {
                          id: "merah" as LedColor,
                          label: "Merah",
                          code: "M",
                          activeClass:
                            "bg-[#EA4335] text-white ring-2 ring-[#EA4335]/35 shadow-[0_2px_0_#A50E0E]",
                        },
                        {
                          id: "kuning" as LedColor,
                          label: "Kuning",
                          code: "K",
                          activeClass:
                            "bg-[#FBBC04] text-[#202124] ring-2 ring-[#FBBC04]/45 shadow-[0_2px_0_#B06000]",
                        },
                        {
                          id: "hijau" as LedColor,
                          label: "Hijau",
                          code: "H",
                          activeClass:
                            "bg-[#34A853] text-white ring-2 ring-[#34A853]/35 shadow-[0_2px_0_#137333]",
                        },
                      ] as const
                    ).map((c) => {
                  const isPicked =
                    (selectedComponent.props.ledColor ?? "merah") === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        updateComponentProps(selectedComponent.id, {
                          ledColor: c.id,
                        })
                      }
                      className={`g-btn flex-1 rounded-xl py-1.5 text-[11px] font-semibold capitalize ${
                        isPicked
                          ? c.activeClass
                          : "bg-[#F1F3F4] text-[#202124] hover:bg-[#E8EAED] dark:bg-[#2E3033] dark:text-[#E8EAED]"
                      }`}
                    >
                      {colorblindMode !== "off" ? `[${c.code}] ${c.label}` : c.label}
                    </button>
                  );
                })}
                </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[10px] text-[#5F6368] dark:text-[#9AA0A6]">
                  Aman 5V: R 220–330 Ω
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playUiClick("toggle", soundEnabled);
                    flipComponent180(selectedComponent.id);
                  }}
                  className="g-btn inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 text-[10px] font-bold text-[#202124] hover:border-[#AECBFA] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED]"
                >
                  <RotateCw className="h-3 w-3" />
                  Balik 180°
                </button>
              </div>
            </div>
          )}

          {/* Diode 180° Flip Helper */}
          {selectedComponent.type === "diode-1n4007" && (
            <div className="mt-2.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
              <button
                type="button"
                onClick={() => {
                  playUiClick("toggle", soundEnabled);
                  flipComponent180(selectedComponent.id);
                }}
                className="g-btn inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-[#F8F9FA] py-1.5 text-xs font-semibold text-[#202124] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Balik Polaritas 180°
              </button>
            </div>
          )}

          {/* Breadboard Lock & 830 Split Rail Option */}
          {isBreadboardType(selectedComponent.type) && (
            <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
                <span>Kunci posisi breadboard</span>
                <input
                  type="checkbox"
                  checked={breadboardLocked}
                  onChange={toggleBreadboardLock}
                  className="h-4 w-4 accent-blue-600"
                />
              </label>
              {selectedComponent.type === "breadboard-830" && (
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
                  <span>Simulasi celah rel daya kolom 30</span>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedComponent.props.splitPowerRail)}
                    onChange={(e) =>
                      updateComponentProps(selectedComponent.id, {
                        splitPowerRail: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>
              )}
            </div>
          )}

          {/* Slide Switch ON/OFF Toggle */}
          {selectedComponent.type === "slide-switch" && (
            <div className="mt-2.5 space-y-1.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
              <button
                type="button"
                onClick={() => toggleSwitch(selectedComponent.id)}
                className={`w-full rounded-full py-2 text-xs font-semibold text-white transition ${
                  selectedComponent.props.isClosed
                    ? "bg-[#1E8E3E] hover:bg-[#137333]"
                    : "bg-[#5F6368] hover:bg-[#3C4043]"
                }`}
              >
                {selectedComponent.props.isClosed
                  ? "Saklar ON — Klik untuk Matikan"
                  : "Saklar OFF — Klik untuk Nyalakan"}
              </button>
            </div>
          )}

          {/* Push Button Latch Toggle */}
          {selectedComponent.type === "push-button" && (
            <div className="mt-2.5 space-y-1.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5F6368] dark:text-[#9AA0A6]">Status</span>
                <span
                  className={`font-semibold ${
                    selectedComponent.props.isClosed
                      ? "text-[#B06000] dark:text-[#FDD663]"
                      : selectedComponent.props.isPressed
                        ? "text-[#1E8E3E] dark:text-[#81C995]"
                        : "text-[#5F6368] dark:text-[#9AA0A6]"
                  }`}
                >
                  {selectedComponent.props.isClosed
                    ? "Terkunci (LOCK)"
                    : selectedComponent.props.isPressed
                      ? "Ditekan (ON)"
                      : "Lepas (OFF)"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => togglePushButtonLatch(selectedComponent.id)}
                className={`w-full rounded-full py-2 text-xs font-semibold text-white transition ${
                  selectedComponent.props.isClosed
                    ? "bg-[#F9AB00] text-[#202124] hover:bg-[#EA8600]"
                    : "bg-[#1E8E3E] hover:bg-[#137333]"
                }`}
              >
                {selectedComponent.props.isClosed
                  ? "Lepas Kunci"
                  : "Kunci Tertekan"}
              </button>
            </div>
          )}

          {/* Microcontroller (Arduino Uno R3 & ESP32) Controls */}
          {(selectedComponent.type === "arduino-uno" ||
            selectedComponent.type === "esp32-devkit") && (() => {
            const isArduino = selectedComponent.type === "arduino-uno";
            const mState = simulation.mcuStates?.[selectedComponent.id];
            const enabled = selectedComponent.props.enabled !== false;
            const outputs = selectedComponent.props.gpioOutputs ?? {};
            const duty = selectedComponent.props.pwmDuty ?? 0.5;
            const digitalPins = isArduino
              ? [
                  { id: "d13", label: "D13" },
                  { id: "d12", label: "D12" },
                  { id: "d11", label: "D11" },
                  { id: "d10", label: "D10" },
                  { id: "d8", label: "D8" },
                  { id: "d7", label: "D7" },
                  { id: "d6", label: "D6" },
                  { id: "d5", label: "D5" },
                  { id: "d3", label: "D3" },
                ]
              : [
                  { id: "gpio2", label: "D2" },
                  { id: "gpio4", label: "D4" },
                  { id: "gpio5", label: "D5" },
                  { id: "gpio19", label: "D19" },
                  { id: "gpio21", label: "D21" },
                  { id: "gpio22", label: "D22" },
                  { id: "gpio23", label: "D23" },
                  { id: "gpio13", label: "D13" },
                  { id: "gpio14", label: "D14" },
                  { id: "gpio25", label: "D25" },
                  { id: "gpio26", label: "D26" },
                  { id: "gpio27", label: "D27" },
                ];

            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    playUiClick("toggle", soundEnabled);
                    useCircuitStore
                      .getState()
                      .openCodeEditorForMcu(
                        selectedComponent.id,
                        isArduino ? "arduino-uno" : "esp32-devkit"
                      );
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#AECBFA] bg-[#E8F0FE] py-1.5 text-xs font-bold text-[#174EA6] transition hover:bg-[#D2E3FC] dark:border-[#8AB4F8]/40 dark:bg-[#1F334D] dark:text-[#8AB4F8] dark:hover:bg-[#274060]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Buka Code Editor (.ino)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playUiClick("toggle", soundEnabled);
                    updateComponentProps(selectedComponent.id, {
                      enabled: !enabled,
                    });
                  }}
                  className={`w-full rounded-full py-1.5 text-xs font-semibold text-white transition ${
                    enabled
                      ? "bg-[#1E8E3E] hover:bg-[#137333]"
                      : "bg-[#5F6368] hover:bg-[#3C4043]"
                  }`}
                >
                  {enabled ? "Daya USB: ON — Klik Matikan" : "Daya USB: OFF — Klik Nyalakan"}
                </button>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#5F6368] dark:text-[#9AA0A6]">
                      PWM {isArduino ? "D9~" : "D18~"} ({Math.round(duty * 180)}° Servo)
                    </span>
                    <span className="font-mono font-bold text-[#1A73E8] dark:text-[#8AB4F8]">
                      {Math.round(duty * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={duty}
                    onPointerDown={() => pushHistoryCheckpoint()}
                    onChange={(e) =>
                      updateComponentProps(
                        selectedComponent.id,
                        { pwmDuty: Number(e.target.value) },
                        true
                      )
                    }
                    className="w-full accent-blue-600"
                  />
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                    Output Digital GPIO (Klik Toggle)
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {digitalPins.map((p) => {
                      const high = outputs[p.id] ?? (p.id === "d13" || p.id === "gpio2");
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            playUiClick("toggle", soundEnabled);
                            updateComponentProps(selectedComponent.id, {
                              gpioOutputs: { ...outputs, [p.id]: !high },
                            });
                          }}
                          className={`g-btn rounded-lg border px-1.5 py-1 font-mono text-[10px] font-bold ${
                            high
                              ? "border-[#34A853] bg-[#E6F4EA] text-[#137333] dark:border-[#34A853]/60 dark:bg-[#133622] dark:text-[#81C995]"
                              : "border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#9AA0A6]"
                          }`}
                        >
                          {p.label}:{high ? "1" : "0"}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {mState && (
                  <div className="rounded-xl bg-[#F8FAFD] px-2 py-1.5 font-mono text-[10px] text-[#5F6368] dark:bg-[#181A1D] dark:text-[#9AA0A6]">
                    ADC:{" "}
                    {Object.entries(mState.analogVoltages)
                      .map(([k, v]) => `${k.toUpperCase()}=${v.toFixed(1)}V`)
                      .join(" · ")}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Servo SG90 Inspector */}
          {selectedComponent.type === "servo-sg90" && (() => {
            const st = simulation.servoStates?.[selectedComponent.id];
            const angle = st?.powered
              ? st.angle
              : (selectedComponent.props.servoAngleOverride ?? 90);
            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5F6368] dark:text-[#9AA0A6]">Sudut Servo:</span>
                  <span className="font-mono font-bold text-[#1A73E8] dark:text-[#8AB4F8]">
                    {st?.powered ? `${st.angle}° (SIG ${st.signalVoltage.toFixed(1)}V)` : `Offline · Test ${angle}°`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={180}
                  step={5}
                  value={selectedComponent.props.servoAngleOverride ?? 90}
                  onPointerDown={() => pushHistoryCheckpoint()}
                  onChange={(e) =>
                    updateComponentProps(
                      selectedComponent.id,
                      { servoAngleOverride: Number(e.target.value) },
                      true
                    )
                  }
                  className="w-full accent-blue-600"
                />
              </div>
            );
          })()}

          {/* LDR Light Level Inspector */}
          {selectedComponent.type === "ldr" && (() => {
            const level = selectedComponent.props.lightLevel ?? 0.5;
            const ohms = getLdrResistance(level);
            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5F6368] dark:text-[#9AA0A6]">Intensitas Cahaya:</span>
                  <span className="font-mono font-bold text-[#B06000] dark:text-[#FDD663]">
                    {Math.round(level * 100)}% · {formatOhms(ohms)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={level}
                  onPointerDown={() => pushHistoryCheckpoint()}
                  onChange={(e) =>
                    updateComponentProps(
                      selectedComponent.id,
                      { lightLevel: Number(e.target.value) },
                      true
                    )
                  }
                  className="w-full accent-amber-500"
                />
                <div className="flex gap-1">
                  {[
                    { label: "Gelap", val: 0.05 },
                    { label: "Redup", val: 0.5 },
                    { label: "Terang", val: 0.95 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        updateComponentProps(selectedComponent.id, { lightLevel: p.val })
                      }
                      className="g-btn flex-1 rounded-full bg-[#F1F3F4] py-1 text-[11px] font-medium text-[#202124] hover:bg-[#E8EAED] dark:bg-[#2E3033] dark:text-[#E8EAED]"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Electrolytic Capacitor Inspector */}
          {selectedComponent.type === "capacitor" && (() => {
            const capSt = simulation.capacitorStates?.[selectedComponent.id];
            const uf = selectedComponent.props.capacitanceUf ?? 100;
            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5F6368] dark:text-[#9AA0A6]">Tegangan Muatan:</span>
                  <span className={`font-mono font-bold ${capSt?.isReversed ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {capSt?.isReversed ? "POLARITAS TERBALIK!" : `${(capSt?.voltage ?? 0).toFixed(2)} V`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[10, 100, 470, 1000].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        updateComponentProps(selectedComponent.id, { capacitanceUf: v })
                      }
                      className={`g-btn rounded-full py-1 text-[10px] font-bold ${
                        uf === v
                          ? "bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]"
                          : "bg-[#F1F3F4] text-[#202124] dark:bg-[#2E3033] dark:text-[#E8EAED]"
                      }`}
                    >
                      {v}µF
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* DC Motor Inspector */}
          {selectedComponent.type === "dc-motor" && (() => {
            const mSt = simulation.motorStates?.[selectedComponent.id];
            const dir = mSt?.direction ?? 0;
            return (
              <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-[#5F6368] dark:text-[#9AA0A6]">Arah Putar:</span>
                  <span className="font-mono font-bold text-[#1A73E8] dark:text-[#8AB4F8]">
                    {dir === 1 ? "Searah Jam (CW)" : dir === -1 ? "Berlawanan (CCW)" : "Berhenti"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#5F6368] dark:text-[#9AA0A6]">Tegangan / Arus:</span>
                  <span className="font-mono font-semibold text-[#202124] dark:text-[#E8EAED]">
                    {(mSt?.voltage ?? 0).toFixed(2)} V · {(mSt?.currentMa ?? 0).toFixed(0)} mA
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Ultrasonic HC-SR04 Inspector */}
          {selectedComponent.type === "ultrasonic-hcsr04" && (() => {
            const distCm = selectedComponent.props.distanceCm ?? 50;
            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5F6368] dark:text-[#9AA0A6]">Jarak Target:</span>
                  <span className="font-mono font-bold text-[#1A73E8] dark:text-[#8AB4F8]">
                    {distCm} cm · ECHO {((distCm / 400) * 5).toFixed(2)}V
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={400}
                  step={2}
                  value={distCm}
                  onPointerDown={() => pushHistoryCheckpoint()}
                  onChange={(e) =>
                    updateComponentProps(
                      selectedComponent.id,
                      { distanceCm: Number(e.target.value) },
                      true
                    )
                  }
                  className="w-full accent-blue-600"
                />
              </div>
            );
          })()}

          {/* RGB LED Inspector */}
          {selectedComponent.type === "rgb-led" && (() => {
            const st = simulation.rgbLedStates?.[selectedComponent.id];
            return (
              <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-2.5 font-mono text-[11px] dark:border-slate-700">
                <span className="text-[#EA4335] font-bold">R:{(st?.rMa ?? 0).toFixed(1)}mA</span>
                <span className="text-[#34A853] font-bold">G:{(st?.gMa ?? 0).toFixed(1)}mA</span>
                <span className="text-[#4285F4] font-bold">B:{(st?.bMa ?? 0).toFixed(1)}mA</span>
              </div>
            );
          })()}

          {/* Multimeter Mode & Probe Controls */}
          {selectedComponent.type === "avo-probe" && (() => {
            const selAvo =
              simulation.avometerStates?.[selectedComponent.id] ??
              simulation.avometer;
            const selAvoMode = selectedComponent.props.avometerMode ?? selAvo.mode;
            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <div className="flex items-center justify-between rounded-xl bg-[#C3D3BC] px-2.5 py-1.5 font-mono text-xs font-bold text-[#0F172A] dark:bg-[#132A22] dark:text-[#A7F3D0]">
                  <span>{selAvo.mode}</span>
                  <span>
                    {selAvo.displayValue} {selAvo.unit}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(["VDC", "mADC", "OHM"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAvometerMode(m, selectedComponent.id)}
                      className={`rounded-xl py-1.5 text-[11px] font-semibold transition ${
                        selAvoMode === m
                          ? "bg-amber-400 text-zinc-950"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {m === "VDC" ? "V DC" : m === "mADC" ? "mA DC" : "Ω"}
                    </button>
                  ))}
                </div>
                <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      <span className="font-semibold text-red-600">+</span>:{" "}
                      {selAvo.redTargetLabel}
                    </span>
                    {selAvo.redTargetLabel !== "Belum terhubung" && (
                      <button
                        type="button"
                        onClick={() =>
                          setAvoProbeTarget(selectedComponent.id, "red", null)
                        }
                        className="shrink-0 rounded-lg bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Parkir
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      <span className="font-semibold">COM</span>:{" "}
                      {selAvo.blackTargetLabel}
                    </span>
                    {selAvo.blackTargetLabel !== "Belum terhubung" && (
                      <button
                        type="button"
                        onClick={() =>
                          setAvoProbeTarget(selectedComponent.id, "black", null)
                        }
                        className="shrink-0 rounded-lg bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Parkir
                      </button>
                    )}
                  </div>
                </div>
                {(selAvo.redTargetLabel !== "Belum terhubung" ||
                  selAvo.blackTargetLabel !== "Belum terhubung") && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        playUiClick("toggle", soundEnabled);
                        swapAvoProbes(selectedComponent.id);
                      }}
                      className="g-btn inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#AECBFA] bg-[#E8F0FE] py-1.5 text-[11px] font-semibold text-[#174EA6] hover:bg-[#D2E3FC] dark:border-[#8AB4F8]/40 dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      Tukar +/-
                    </button>
                    <button
                      type="button"
                      onClick={() => parkAllAvoProbes(selectedComponent.id)}
                      className="g-btn flex-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] py-1.5 text-[11px] font-semibold text-[#202124] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED]"
                    >
                      Parkir Probe
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Quick Duplicate, Rotate, Disconnect & Delete actions for touch & mouse */}
          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
            <button
              type="button"
              onClick={duplicateSelected}
              className="g-btn inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] py-1.5 text-xs font-semibold text-[#202124] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:bg-[#3C4043]"
              title="Duplikat (Ctrl+D)"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplikat
            </button>
            {!isBreadboardType(selectedComponent.type) && (
              <button
                type="button"
                onClick={() => rotateComponent(selectedComponent.id, 1)}
                className="g-btn inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] py-1.5 text-xs font-semibold text-[#202124] hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:bg-[#3C4043]"
                title="Putar 90° (R / Shift+R)"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Putar
              </button>
            )}
            {hasAttachedWires && (
              <button
                type="button"
                onClick={() => {
                  disconnectComponentWires(selectedComponent.id);
                  showUndoToast("Kabel komponen dilepas.");
                }}
                className="g-btn inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#FDE293] bg-[#FEF7E0] py-1.5 text-xs font-semibold text-[#B06000] hover:bg-[#FEEFC3] dark:border-[#F9AB00]/40 dark:bg-[#3D2E05] dark:text-[#FDD663]"
                title="Lepas semua kabel yang terhubung ke komponen ini"
              >
                <Unplug className="h-3.5 w-3.5" />
                Lepas Kabel
              </button>
            )}
            <button
              type="button"
              onClick={handleRemoveSelectedWithToast}
              className="g-btn inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#F6AEA9] bg-[#FCE8E6] py-1.5 text-xs font-semibold text-[#A50E0E] hover:bg-[#FAD2CF] dark:border-[#D93025]/50 dark:bg-[#4D1A17] dark:text-[#FAD2CF]"
              title="Hapus (Del)"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        </motion.div>
        );
      })()}
      </AnimatePresence>

      {/* Right-Click Quick Context Menu */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            key="canvas-context-menu"
            ref={contextMenuRef}
            variants={POPOVER_MENU}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={POPOVER_SPRING}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="will-change-transform absolute z-40 w-48 origin-top-left rounded-3xl border border-[#DADCE0] bg-white p-1.5 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
            role="menu"
          >
          {contextMenu.kind === "component" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  rotateComponent(contextMenu.id, 1);
                  setContextMenu(null);
                }}
                className="g-btn flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
              >
                <RotateCw className="h-3.5 w-3.5 text-[#1A73E8] dark:text-[#8AB4F8]" />
                <span>Putar 90° (R)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  selectComponent(contextMenu.id);
                  duplicateSelected();
                  setContextMenu(null);
                }}
                className="g-btn flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#202124] hover:bg-[#F1F3F4] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
              >
                <Copy className="h-3.5 w-3.5 text-[#5F6368] dark:text-[#9AA0A6]" />
                <span>Duplikat (Ctrl+D)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  disconnectComponentWires(contextMenu.id);
                  setContextMenu(null);
                  showUndoToast("Kabel komponen dilepas.");
                }}
                className="g-btn flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#B06000] hover:bg-[#FEF7E0] dark:text-[#FDD663] dark:hover:bg-[#3D2E05]"
              >
                <Unplug className="h-3.5 w-3.5" />
                <span>Lepas Semua Kabel</span>
              </button>
              <div className="my-1 border-t border-[#DADCE0] dark:border-[#3C4043]" />
              <button
                type="button"
                onClick={() => {
                  removeComponent(contextMenu.id);
                  setContextMenu(null);
                  showUndoToast("Komponen dihapus.");
                }}
                className="g-btn flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#D93025] hover:bg-[#FCE8E6] dark:text-[#F28B82] dark:hover:bg-[#4D1A17]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus (Del)</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                {WIRE_COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      updateWire(contextMenu.id, { color: c.hex });
                      setContextMenu(null);
                    }}
                    className="g-btn h-5 w-5 rounded-full border border-black/20 dark:border-white/30"
                    style={{ backgroundColor: c.hex }}
                    title={c.label}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  removeWire(contextMenu.id);
                  setContextMenu(null);
                  showUndoToast("Kabel dihapus.");
                }}
                className="g-btn flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#D93025] hover:bg-[#FCE8E6] dark:text-[#F28B82] dark:hover:bg-[#4D1A17]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus Kabel</span>
              </button>
            </>
          )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Undo Toast Snackbar after Delete / Disconnect */}
      <AnimatePresence>
        {undoToast && (
          <motion.div
            key={undoToast.id}
            variants={FLOATING_TOAST_BOTTOM}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={TOAST_SPRING}
            className="absolute bottom-3 left-1/2 z-30 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2.5 whitespace-nowrap rounded-full bg-[#202124] px-4 py-1.5 text-xs text-white shadow-lg dark:bg-[#E8EAED] dark:text-[#131314]"
          >
            <span className="font-medium">{undoToast.message}</span>
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              onClick={() => {
                undo();
                setUndoToast(null);
              }}
              className="g-btn rounded-full bg-[#8AB4F8]/25 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#8AB4F8] uppercase hover:bg-[#8AB4F8]/35 dark:bg-[#1A73E8]/15 dark:text-[#1A73E8]"
            >
              Urungkan
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* First-Time 3-Step Micro Onboarding Pill */}
      <AnimatePresence>
        {mounted && !onboardingDismissed && !selectedComponent && !selectedWire && (
          <motion.div
            key="micro-onboarding-pill"
            variants={FLOATING_TOAST_BOTTOM}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={GENTLE_SPRING}
            className="absolute bottom-3 left-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-2.5 rounded-full border border-[#AECBFA] bg-white/95 px-3.5 py-1.5 text-xs shadow-md backdrop-blur-md dark:border-[#8AB4F8]/40 dark:bg-[#242629]/95"
          >
            <span className="font-mono text-[11px] font-semibold text-[#1A73E8] dark:text-[#8AB4F8]">
              1. Pilih Komponen → 2. Tarik Kabel → 3. Klik Uji
            </span>
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              onClick={() => {
                setOnboardingDismissed(true);
                try {
                  window.localStorage.setItem("rakitin_onboarded_v1", "1");
                } catch {
                  // ignore storage quota
                }
              }}
              className="g-btn rounded-full bg-[#E8F0FE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#174EA6] uppercase hover:bg-[#D2E3FC] dark:bg-[#1F334D] dark:text-[#8AB4F8]"
            >
              Mengerti
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Sticky Note Editor Overlay (outside SVG for clean PNG export) */}
      <AnimatePresence>
        {(() => {
          const activeNote = selectedNoteId
            ? (project.notes ?? []).find((n) => n.id === selectedNoteId)
            : undefined;
          if (!activeNote || isDraggingNote) return null;
          return (
            <motion.div
              key={`note-editor-${activeNote.id}`}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={SNAPPY_SPRING}
              onPointerDown={(e) => e.stopPropagation()}
              className="g-panel-shadow absolute bottom-3 left-3 z-30 w-[calc(100%-24px)] max-w-xs rounded-2xl border border-[#DADCE0] bg-white/95 p-3 backdrop-blur-md dark:border-[#3C4043] dark:bg-[#242629]/95"
              aria-label="Editor Catatan Kanvas"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
                  <StickyNote className="h-3.5 w-3.5 text-[#F9AB00]" />
                  <span>Edit Catatan</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {(Object.keys(NOTE_PALETTE) as NoteColor[]).map((colorKey) => {
                    const p = NOTE_PALETTE[colorKey];
                    const isColorActive = activeNote.color === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => updateNote(activeNote.id, { color: colorKey })}
                        title={p.label}
                        aria-label={`Warna catatan ${p.label}`}
                        className={`h-4 w-4 rounded-full border transition-transform ${
                          isColorActive
                            ? "scale-125 border-[#202124] ring-2 ring-[#1A73E8]/40 dark:border-white"
                            : "border-black/20 hover:scale-110 dark:border-white/30"
                        }`}
                        style={{ backgroundColor: p.dot }}
                      />
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      removeNote(activeNote.id);
                      playUiClick("delete", soundEnabled);
                      showUndoToast("Catatan dihapus.");
                    }}
                    title="Hapus Catatan"
                    aria-label="Hapus Catatan"
                    className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#D93025] hover:bg-[#FCE8E6] dark:text-[#F28B82] dark:hover:bg-[#4D1A17]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectNote(null)}
                    title="Selesai"
                    aria-label="Tutup Editor Catatan"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#303236]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mb-2 space-y-1">
                <label
                  htmlFor="note-title-input"
                  className="block font-mono text-[10px] font-bold tracking-wider text-[#5F6368] uppercase dark:text-[#9AA0A6]"
                >
                  Judul Catatan
                </label>
                <input
                  id="note-title-input"
                  type="text"
                  maxLength={48}
                  value={activeNote.title ?? ""}
                  placeholder="Contoh: Tahap 1, Pembagi Tegangan..."
                  onFocus={() => {
                    noteTitleCheckpointRef.current = activeNote.title ?? "";
                    pushHistoryCheckpoint();
                  }}
                  onChange={(e) => {
                    updateNote(activeNote.id, { title: e.target.value }, true);
                  }}
                  onBlur={() => {
                    noteTitleCheckpointRef.current = null;
                  }}
                  className="select-text w-full rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1.5 text-xs font-semibold text-[#202124] placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#3C4043] dark:bg-[#181A1D] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] dark:focus:border-[#8AB4F8] dark:focus:bg-[#181A1D]"
                />
              </div>

              <textarea
                rows={3}
                maxLength={180}
                value={activeNote.text}
                placeholder="Tulis catatan rangkaian (mis. Tahap 1: Pembagi Tegangan)..."
                onFocus={() => {
                  noteTextCheckpointRef.current = activeNote.text;
                  pushHistoryCheckpoint();
                }}
                onChange={(e) => {
                  updateNote(activeNote.id, { text: e.target.value }, true);
                }}
                onBlur={() => {
                  noteTextCheckpointRef.current = null;
                }}
                className="w-full resize-none rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-2 text-xs text-[#202124] placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#3C4043] dark:bg-[#181A1D] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] dark:focus:border-[#8AB4F8] dark:focus:bg-[#181A1D]"
              />
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Bottom-Right Selected Wire Inspector Card */}
      <AnimatePresence>
        {!selectedComponent && selectedWire && (() => {
          const flow = simulation.wireFlows[selectedWire.id];
          const currentMa = flow ? Math.abs(flow.currentAmps) * 1000 : 0;
          const fromText = describeWireAnchor(selectedWire.from, project.components);
          const toText = describeWireAnchor(selectedWire.to, project.components);
          const activeColorEntry = WIRE_COLOR_PALETTE.find(
            (c) => c.hex.toLowerCase() === selectedWire.color.toLowerCase()
          );

          return (
            <motion.div
              key={`wire-inspector-${selectedWire.id}`}
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={GENTLE_SPRING}
              onPointerDown={(e) => e.stopPropagation()}
              className="rakit-scroll absolute right-14 bottom-2 left-2 z-20 max-h-[min(56%,calc(100%-56px))] w-auto overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-3 shadow-xl sm:right-16 sm:bottom-3 sm:left-auto sm:max-h-[calc(100%-64px)] sm:w-72 sm:rounded-3xl sm:p-4 dark:border-[#3C4043] dark:bg-[#242629]"
            >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/20 dark:border-white/25"
                    style={{ backgroundColor: selectedWire.color }}
                  />
                  <p className="font-mono text-xs font-bold tracking-wider text-[#202124] uppercase dark:text-[#E8EAED]">
                    Kabel Jumper Terpilih
                  </p>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                  {fromText} ↔ {toText}
                </p>
                <p className="mt-0.5 text-[10px] text-[#5F6368]/85 dark:text-[#9AA0A6]/85">
                  Seret ujung kabel untuk memanjangkan atau memindah titiknya.
                </p>
                {currentMa > 0.005 && (
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#B06000] dark:text-[#FDD663]">
                    Arus mengalir: {currentMa.toFixed(2)} mA
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => selectWire(null)}
                className="g-btn rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
                aria-label="Tutup pilihan kabel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Wire Label Input */}
            <div className="mt-2.5 space-y-1.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="wire-label-input"
                  className="text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]"
                >
                  Label Kabel:
                </label>
                {selectedWire.label && (
                  <button
                    type="button"
                    onClick={() => {
                      wireLabelCheckpointRef.current = null;
                      updateWire(selectedWire.id, { label: "" });
                    }}
                    className="text-[11px] font-medium text-[#1A73E8] hover:underline dark:text-[#8AB4F8]"
                  >
                    Hapus label
                  </button>
                )}
              </div>
              <input
                id="wire-label-input"
                type="text"
                maxLength={24}
                placeholder="Contoh: +5V, CLK, SDA..."
                value={selectedWire.label ?? ""}
                onChange={(e) => {
                  const firstKeystroke =
                    wireLabelCheckpointRef.current !== selectedWire.id;
                  if (firstKeystroke) {
                    pushHistoryCheckpoint();
                    wireLabelCheckpointRef.current = selectedWire.id;
                  }
                  updateWire(
                    selectedWire.id,
                    { label: e.target.value },
                    true
                  );
                }}
                onBlur={() => {
                  wireLabelCheckpointRef.current = null;
                }}
                className="select-text w-full rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-3 py-1.5 text-xs text-[#202124] placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] dark:focus:border-[#8AB4F8]"
              />
            </div>

            {/* Wire Color Editor */}
            <div className="mt-2.5 space-y-1.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                  Warna Isolasi:
                </span>
                <span className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                  {activeColorEntry?.label ?? selectedWire.color}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {WIRE_COLOR_PALETTE.map((c) => {
                  const isCurrent =
                    selectedWire.color.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => updateWire(selectedWire.id, { color: c.hex })}
                      className={`g-btn inline-flex h-7 w-7 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold ${
                        isCurrent
                          ? "scale-110 border-[#202124] ring-2 ring-[#1A73E8]/50 dark:border-white"
                          : "border-white/90 hover:scale-105 dark:border-white/30"
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={`Ubah warna kabel ke ${c.label}`}
                      aria-label={`Ubah warna kabel ke ${c.label}`}
                    >
                      {colorblindMode !== "off" && (
                        <span className="rounded-full bg-black/55 px-1 text-[9px] text-white">
                          {c.label.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Wire Route Mode Override */}
            <div className="mt-2.5 space-y-1.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
              <span className="block text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                Gaya Rute Kabel:
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { key: undefined, label: "Ikuti Kanvas" },
                    { key: "curved", label: "Lengkung" },
                    { key: "orthogonal", label: "Siku 90°" },
                  ] as const
                ).map((opt) => {
                  const isActive = selectedWire.routeMode === opt.key;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() =>
                        updateWire(selectedWire.id, { routeMode: opt.key })
                      }
                      className={`g-btn rounded-full py-1.5 text-[11px] font-semibold ${
                        isActive
                          ? "bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#131314]"
                          : "bg-[#F1F3F4] text-[#202124] hover:bg-[#E8EAED] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:hover:bg-[#3C4043]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                </div>
            </div>

            {/* Delete Action */}
            <div className="mt-2.5 border-t border-[#DADCE0] pt-2.5 dark:border-[#3C4043]">
              <button
                type="button"
                onClick={handleRemoveSelectedWithToast}
                className="g-btn inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#F6AEA9] bg-[#FCE8E6] py-1.5 text-xs font-semibold text-[#A50E0E] hover:bg-[#FAD2CF] dark:border-[#D93025]/50 dark:bg-[#4D1A17] dark:text-[#FAD2CF]"
                title="Hapus kabel terpilih (Del)"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Kabel
              </button>
            </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
