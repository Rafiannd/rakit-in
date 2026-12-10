"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useIsClient } from "@/lib/useIsClient";
import {
  Activity,
  Copy,
  CornerDownRight,
  Eye,
  Lock,
  Minus,
  Plus,
  Redo2,
  RotateCw,
  Scan,
  Trash2,
  Undo2,
  Unlock,
  X,
  Zap,
} from "lucide-react";
import { BreadboardSvg } from "@/components/canvas/BreadboardSvg";
import { ComponentSvg } from "@/components/canvas/ComponentSvg";
import {
  buildWireCurvePath,
  describeWireAnchor,
  resolveAnchorCoords,
  WireLayer,
} from "@/components/canvas/WireLayer";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  buildBreadboardStripHighlightPath,
  getPinWorldCoords,
  getStripKeyForHole,
  isBreadboardType,
  snapToGrid,
  snapWorldToBreadboardHole,
} from "@/lib/breadboardMath";
import {
  getComponentBreadboardPinMatches,
  getComponentsSeatedOnBreadboard,
  isBreadboardMountableType,
  type PinHoleMatch,
} from "@/lib/breadboardSeating";
import { formatOhms } from "@/lib/resistorColors";
import { useCircuitStore, WIRE_COLOR_PALETTE } from "@/store/useCircuitStore";
import type { AvometerMode, LedColor, WireAnchor } from "@/types/circuit";

const RESISTOR_PRESETS = [100, 220, 330, 470, 1000, 4700, 10000];
const VOLTAGE_PRESETS = [3.3, 5, 9, 12];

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
  const showCurrentFlow = useCircuitStore((s) => s.showCurrentFlow);
  const currentFlowMode = useCircuitStore((s) => s.currentFlowMode);
  const wireRouteMode = useCircuitStore((s) => s.wireRouteMode);
  const selectedComponentId = useCircuitStore((s) => s.selectedComponentId);
  const selectedWireId = useCircuitStore((s) => s.selectedWireId);
  const pendingWireStart = useCircuitStore((s) => s.pendingWireStart);
  const selectedWireColor = useCircuitStore((s) => s.selectedWireColor);
  const canUndo = useCircuitStore((s) => s.canUndo);
  const canRedo = useCircuitStore((s) => s.canRedo);

  const selectComponent = useCircuitStore((s) => s.selectComponent);
  const selectWire = useCircuitStore((s) => s.selectWire);
  const moveComponentsBatch = useCircuitStore((s) => s.moveComponentsBatch);
  const rotateComponent = useCircuitStore((s) => s.rotateComponent);
  const duplicateSelected = useCircuitStore((s) => s.duplicateSelected);
  const pushHistoryCheckpoint = useCircuitStore((s) => s.pushHistoryCheckpoint);
  const undo = useCircuitStore((s) => s.undo);
  const redo = useCircuitStore((s) => s.redo);
  const updateComponentProps = useCircuitStore((s) => s.updateComponentProps);
  const toggleSwitch = useCircuitStore((s) => s.toggleSwitch);
  const setPushButtonPressed = useCircuitStore((s) => s.setPushButtonPressed);
  const togglePushButtonLatch = useCircuitStore((s) => s.togglePushButtonLatch);
  const removeSelected = useCircuitStore((s) => s.removeSelected);
  const startOrFinishTapWire = useCircuitStore((s) => s.startOrFinishTapWire);
  const addWire = useCircuitStore((s) => s.addWire);
  const setAvoProbeTarget = useCircuitStore((s) => s.setAvoProbeTarget);
  const updateWire = useCircuitStore((s) => s.updateWire);
  const setAvometerMode = useCircuitStore((s) => s.setAvometerMode);
  const cancelPendingWire = useCircuitStore((s) => s.cancelPendingWire);
  const setSelectedWireColor = useCircuitStore((s) => s.setSelectedWireColor);
  const toggleXrayMode = useCircuitStore((s) => s.toggleXrayMode);
  const toggleBreadboardLock = useCircuitStore((s) => s.toggleBreadboardLock);
  const toggleShowCurrentFlow = useCircuitStore((s) => s.toggleShowCurrentFlow);
  const setCurrentFlowMode = useCircuitStore((s) => s.setCurrentFlowMode);
  const toggleWireRouteMode = useCircuitStore((s) => s.toggleWireRouteMode);
  const addComponent = useCircuitStore((s) => s.addComponent);
  const wireLabelCheckpointRef = useRef<string | null>(null);

  // Pan & Zoom state
  const [pan, setPan] = useState({ x: 24, y: 12 });
  const [zoom, setZoom] = useState(1);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Pointer interaction states
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(
    null
  );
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
  const [activeProbeDrag, setActiveProbeDrag] = useState<{
    avoId: string;
    pin: "red" | "black";
    x: number;
    y: number;
  } | null>(null);

  const dragRef = useRef<
    | {
        mode: "pan";
        startClientX: number;
        startClientY: number;
        startPanX: number;
        startPanY: number;
      }
    | {
        mode: "component";
        componentId: string;
        startWorldX: number;
        startWorldY: number;
        origX: number;
        origY: number;
        movedFar: boolean;
        actuator: "slide-handle" | "push-cap" | "supply-power" | "avo-dial" | null;
        avoDialMode?: AvometerMode | "next";
        shiftKey: boolean;
        isBreadboard: boolean;
        attachedOrigs: { id: string; origX: number; origY: number }[];
      }
    | {
        mode: "wire-drag";
        startAnchor: WireAnchor;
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
    const isWiring = Boolean(pendingWireStart || activeWireDragOrigin);
    if (pointerWorld) {
      const dist = Math.hypot(
        pointerWorld.x - hoveredSnap.x,
        pointerWorld.y - hoveredSnap.y
      );
      if (dist > (isWiring ? 34 : 18)) return null;
    }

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
      } else if (v > 0.0005) {
        voltageText = `+${v.toFixed(2)} V`;
        badgeColor = v > 0.5 ? "#22C55E" : "#FACC15";
      } else if (v < -0.0005) {
        voltageText = `${v.toFixed(2)} V`;
        badgeColor = "#F43F5E";
      } else {
        voltageText = "0.00 V";
        badgeColor = "#FACC15";
      }
    }

    return {
      x: hoveredSnap.x,
      y: hoveredSnap.y,
      label,
      nodeId,
      voltageText,
      logicText,
      badgeColor,
      stripHighlightPath,
      connectedStripCount: stripKeys.length,
    };
  }, [
    hoveredSnap,
    pendingWireStart,
    activeWireDragOrigin,
    pointerWorld,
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

  // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Shift+Z / Ctrl+Y (Redo), Ctrl+D (Duplicate), R / Shift+R (Rotate), Del, Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        targetEl?.isContentEditable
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
        cancelPendingWire();
        selectComponent(null);
        selectWire(null);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        removeSelected();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cancelPendingWire,
    duplicateSelected,
    redo,
    removeSelected,
    rotateComponent,
    selectComponent,
    selectWire,
    selectedComponentId,
    undo,
  ]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);
    const snap = findBestAnchorNear(world.x, world.y);

    if (snap) {
      // Allow starting Tap-to-Connect or dragging a wire straight from any breadboard hole!
      e.currentTarget.setPointerCapture(e.pointerId);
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

    if (pendingWireStart) {
      cancelPendingWire();
    }
    selectComponent(null);
    selectWire(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: "pan",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);
    setPointerWorld(world);

    const drag = dragRef.current;
    if (drag) {
      if (drag.mode === "pan") {
        setPan({
          x: drag.startPanX + (e.clientX - drag.startClientX),
          y: drag.startPanY + (e.clientY - drag.startClientY),
        });
        return;
      }

      if (drag.mode === "component") {
        const dx = world.x - drag.startWorldX;
        const dy = world.y - drag.startWorldY;
        const dist = Math.hypot(dx, dy);

        if (!drag.movedFar && dist <= 5) {
          return;
        }

        if (!drag.movedFar) {
          drag.movedFar = true;
          if (drag.actuator === "push-cap") {
            setPushButtonPressed(drag.componentId, false);
          }
          // Capture a single Undo checkpoint before applying the drag frames
          pushHistoryCheckpoint();
        }

        const snappedX = snapToGrid(drag.origX + dx);
        const snappedY = snapToGrid(drag.origY + dy);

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
        } else {
          moveComponentsBatch(
            [{ id: drag.componentId, x: snappedX, y: snappedY }],
            true
          );
          const draggedComp = otherComponents.find(
            (c) => c.id === drag.componentId
          );
          if (draggedComp && isBreadboardMountableType(draggedComp.type)) {
            const matches = getComponentBreadboardPinMatches(
              { ...draggedComp, x: snappedX, y: snappedY },
              breadboards,
              10
            );
            setDragHoleHighlights(matches);
          } else {
            setDragHoleHighlights([]);
          }
        }
        return;
      }

      if (drag.mode === "wire-drag") {
        if (Math.hypot(world.x - drag.startWorldX, world.y - drag.startWorldY) > 12) {
          drag.movedFar = true;
        }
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

    const snap = findBestAnchorNear(world.x, world.y);
    setHoveredSnap(snap);
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragHoleHighlights([]);
    setActiveWireDragOrigin(null);
    setActiveProbeDrag(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (drag?.mode === "probe-drag") {
      const world = clientToWorld(e.clientX, e.clientY);
      const endSnap = findBestAnchorNear(
        world.x,
        world.y,
        undefined,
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
          toggleSwitch(drag.componentId);
        } else if (drag.actuator === "push-cap") {
          if (drag.shiftKey) {
            togglePushButtonLatch(drag.componentId);
          } else {
            setPushButtonPressed(drag.componentId, false);
          }
        } else if (drag.actuator === "supply-power") {
          const target = project.components.find(
            (c) => c.id === drag.componentId
          );
          if (target) {
            updateComponentProps(drag.componentId, {
              enabled: target.props.enabled === false,
            });
          }
        } else if (drag.actuator === "avo-dial") {
          if (
            drag.avoDialMode === "VDC" ||
            drag.avoDialMode === "mADC" ||
            drag.avoDialMode === "OHM"
          ) {
            setAvometerMode(drag.avoDialMode);
          } else {
            const nextMode: AvometerMode =
              avometerMode === "VDC"
                ? "mADC"
                : avometerMode === "mADC"
                  ? "OHM"
                  : "VDC";
            setAvometerMode(nextMode);
          }
        }
      }
      return;
    }

    if (drag?.mode === "wire-drag") {
      const world = clientToWorld(e.clientX, e.clientY);
      const endSnap = findBestAnchorNear(world.x, world.y);
      if (drag.movedFar && endSnap) {
        addWire(drag.startAnchor, endSnap.anchor);
        cancelPendingWire();
      } else {
        // Short tap -> Tap-to-Connect!
        startOrFinishTapWire(drag.startAnchor);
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
    const world = clientToWorld(e.clientX, e.clientY);

    if (pendingWireStart) {
      const snap = findBestAnchorNear(world.x, world.y);
      if (snap) {
        startOrFinishTapWire(snap.anchor);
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
      actuatorAttr === "avo-dial"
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
    const isBb = Boolean(comp && isBreadboardType(comp.type));

    // A1: Clicking/dragging on any breadboard hole always starts/connects a wire instead of moving the breadboard
    if (isBb && comp) {
      const holeSnap = snapWorldToBreadboardHole(
        world.x,
        world.y,
        [comp],
        breadboardLocked ? 14 : 8.5
      );
      if (holeSnap) {
        const holeAnchor: WireAnchor = {
          kind: "hole",
          breadboardId: holeSnap.breadboard.id,
          holeId: holeSnap.hole.holeId,
        };
        svgRef.current?.setPointerCapture(e.pointerId);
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

    // A3: Pin touch target around component ports/leads (keep 7.5px on compact switch/button bodies)
    if (!actuator && comp && !isBb) {
      const def = COMPONENT_CATALOG[comp.type];
      const pinHitRadius =
        comp.type === "slide-switch" || comp.type === "push-button"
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

    selectComponent(compId);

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

    if (!isBb && comp && isBreadboardMountableType(comp.type)) {
      setDragHoleHighlights(
        getComponentBreadboardPinMatches(comp, breadboards, 10)
      );
    } else {
      setDragHoleHighlights([]);
    }

    svgRef.current?.setPointerCapture(e.pointerId);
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
    };
    setHoveredSnap(null);
    setPinTooltip(null);
  };

  const handleProbePointerDown = (
    avoId: string,
    pin: "red" | "black",
    e: React.PointerEvent<SVGGElement>
  ) => {
    const world = clientToWorld(e.clientX, e.clientY);
    if (pendingWireStart) {
      startOrFinishTapWire({ kind: "pin", componentId: avoId, pinId: pin });
      return;
    }
    selectComponent(avoId);
    svgRef.current?.setPointerCapture(e.pointerId);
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
    const world = clientToWorld(e.clientX, e.clientY);
    const anchor: WireAnchor = { kind: "pin", componentId: compId, pinId };
    const anchorPos = resolveAnchorCoords(anchor, project.components) ?? world;
    svgRef.current?.setPointerCapture((e as React.PointerEvent).pointerId);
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

  const handleWirePointerDown = (
    wireId: string,
    e: React.PointerEvent<SVGGElement>
  ) => {
    e.stopPropagation();
    const world = clientToWorld(e.clientX, e.clientY);

    // A3: Always prioritize pin/hole anchors over selecting an existing wire at its endpoint
    const anchorSnap = findBestAnchorNear(world.x, world.y, 11);
    if (anchorSnap) {
      if (pendingWireStart) {
        startOrFinishTapWire(anchorSnap.anchor);
      } else {
        svgRef.current?.setPointerCapture(e.pointerId);
        dragRef.current = {
          mode: "wire-drag",
          startAnchor: anchorSnap.anchor,
          startWorldX: anchorSnap.x,
          startWorldY: anchorSnap.y,
          movedFar: false,
        };
        setActiveWireDragOrigin({ x: anchorSnap.x, y: anchorSnap.y });
        setPointerWorld({ x: anchorSnap.x, y: anchorSnap.y });
      }
      return;
    }

    selectWire(wireId);
  };

  const handleDropCatalog = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const type = e.dataTransfer.getData("application/x-rakitin-component");
    if (!type || !(type in COMPONENT_CATALOG)) return;
    const world = clientToWorld(e.clientX, e.clientY);
    const def = COMPONENT_CATALOG[type as keyof typeof COMPONENT_CATALOG];
    addComponent(def.type, world.x - def.width / 2, world.y - def.height / 2);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom((z) => Math.max(0.45, Math.min(2.2, Number((z * factor).toFixed(2)))));
  };

  const fitView = () => {
    setZoom(1);
    setPan({ x: 24, y: 12 });
  };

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

  return (
    <div
      className="relative flex-1 min-w-0 min-h-0 overflow-hidden select-none"
      style={{
        backgroundColor: isDark ? "#141C2F" : "#F1F5F9",
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropCatalog}
    >
      {/* Top-Left Canvas Controls (touch buttons >= 44x44px) */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white/95 p-1 shadow-sm backdrop-blur dark:border-[#334155] dark:bg-[#1E293B]/95">
          <button
            type="button"
            onClick={toggleXrayMode}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              xrayMode
                ? "bg-amber-500 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
            title="Mode X-Ray Breadboard (lihat jalur tembaga internal)"
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">X-Ray Board</span>
          </button>

          <button
            type="button"
            onClick={toggleBreadboardLock}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              breadboardLocked
                ? "bg-slate-800 text-amber-300 shadow-xs dark:bg-amber-600 dark:text-white"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
            title="Kunci posisi breadboard agar tidak bergeser saat merangkai kabel"
          >
            {breadboardLocked ? (
              <Lock className="h-4 w-4" />
            ) : (
              <Unlock className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {breadboardLocked ? "Board Terkunci" : "Kunci Board"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleWireRouteMode}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              wireRouteMode === "orthogonal"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
            title="Ganti gaya rute kabel kanvas: Lengkung atau Siku (Orthogonal 90°)"
          >
            <CornerDownRight className="h-4 w-4" />
            <span className="hidden sm:inline">
              {wireRouteMode === "orthogonal" ? "Kabel Siku" : "Kabel Lengkung"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleShowCurrentFlow}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              showCurrentFlow
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
            title="Tampilkan animasi aliran arus pada kabel aktif"
          >
            <Activity className="h-4 w-4" />
            <span className="hidden sm:inline">Aliran Arus</span>
          </button>

          {showCurrentFlow && (
            <button
              type="button"
              onClick={() =>
                setCurrentFlowMode(
                  currentFlowMode === "conventional"
                    ? "electron"
                    : "conventional"
                )
              }
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              title="Ubah arah tampilan arus: Konvensional (+ → -) atau Elektron (- → +)"
            >
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              <span>
                {currentFlowMode === "conventional"
                  ? "+ → - (Konv.)"
                  : "- → + (Elektron)"}
              </span>
            </button>
          )}

          {/* Wire Color Swatches */}
          <div className="hidden md:flex items-center gap-1 border-l border-slate-200 pl-2 dark:border-slate-700">
            {WIRE_COLOR_PALETTE.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => setSelectedWireColor(c.hex)}
                className={`h-7 w-7 rounded-full border-2 transition ${
                  selectedWireColor === c.hex
                    ? "scale-110 border-blue-500 ring-2 ring-blue-300"
                    : "border-white/80 dark:border-slate-600"
                }`}
                style={{ backgroundColor: c.hex }}
                title={`Warna kabel: ${c.label}`}
                aria-label={`Pilih warna kabel ${c.label}`}
              />
            ))}
          </div>
        </div>

        {/* Zoom, History & Selection Quick Actions */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white/95 p-1 shadow-sm backdrop-blur dark:border-[#334155] dark:bg-[#1E293B]/95">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Urungkan (Ctrl+Z)"
            aria-label="Urungkan"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Ulangi (Ctrl+Shift+Z)"
            aria-label="Ulangi"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          {selectedComponent && (
            <button
              type="button"
              onClick={duplicateSelected}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              title="Duplikat komponen (Ctrl+D)"
              aria-label="Duplikat komponen"
            >
              <Copy className="h-4 w-4" />
            </button>
          )}
          {selectedComponent && !isBreadboardType(selectedComponent.type) && (
            <button
              type="button"
              onClick={() => rotateComponent(selectedComponent.id, 1)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              title="Putar komponen 90° (R / Shift+R)"
              aria-label="Putar komponen 90 derajat"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          )}
          {(selectedComponent || selectedWireId) && (
            <button
              type="button"
              onClick={removeSelected}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
              title="Hapus pilihan (Del)"
              aria-label="Hapus komponen atau kabel terpilih"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Perkecil"
            aria-label="Perkecil kanvas"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[42px] text-center font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Perbesar"
            aria-label="Perbesar kanvas"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={fitView}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Reset posisi kanvas"
            aria-label="Reset posisi kanvas"
          >
            <Scan className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tap-to-Connect Instruction Banner */}
      {pendingWireStart && (
        <div className="absolute top-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-blue-300 bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
          <span>Ketuk pin atau lubang breadboard tujuan untuk menyambung kabel</span>
          <button
            type="button"
            onClick={cancelPendingWire}
            className="rounded-full bg-white/20 p-1 hover:bg-white/30"
            aria-label="Batal sambung kabel"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Unified SVG Canvas */}
      <svg
        ref={svgRef}
        className="h-full w-full touch-none"
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
        onWheel={handleWheel}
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
              fill={isDark ? "#334155" : "#CBD5E1"}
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
          fill={isDark ? "#141C2F" : "#F1F5F9"}
        />
        <rect width="100%" height="100%" fill="url(#rakit-dot-grid)" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Layer 1: Breadboards (1 combined <path> per board!) */}
          {breadboards.map((bb) => (
            <BreadboardSvg
              key={bb.id}
              component={bb}
              xrayMode={xrayMode}
              locked={breadboardLocked}
              isSelected={selectedComponentId === bb.id}
              onPointerDown={(e) =>
                handleComponentPointerDown(bb.id, bb.x, bb.y, e)
              }
            />
          ))}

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

          {/* Layer 2: Non-breadboard Components */}
          {otherComponents.map((comp) => (
            <ComponentSvg
              key={comp.id}
              component={comp}
              simulation={simulation}
              masterPowerOn={masterPowerOn}
              avometerMode={avometerMode}
              isSelected={selectedComponentId === comp.id}
              pendingWireStart={pendingWireStart}
              onSelectAndDragStart={(e) =>
                handleComponentPointerDown(comp.id, comp.x, comp.y, e)
              }
              onPinClick={(e, pinId) => handlePinClick(comp.id, pinId, e)}
              onPinHover={setPinTooltip}
            />
          ))}

          {/* Active breadboard hole snapping highlights while dragging a component */}
          {dragHoleHighlights.length > 0 && (
            <g pointerEvents="none">
              {dragHoleHighlights.map((m) => (
                <g key={`${m.pinId}-${m.holeId}`}>
                  <circle
                    cx={m.worldX}
                    cy={m.worldY}
                    r={6.5}
                    fill="#10B981"
                    fillOpacity={0.28}
                    stroke="#10B981"
                    strokeWidth={1.8}
                  />
                  <text
                    x={m.worldX}
                    y={m.worldY - 10}
                    textAnchor="middle"
                    fontSize={8}
                    fontWeight="bold"
                    fill="#047857"
                  >
                    {m.holeId.toUpperCase()}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Layer 3: Wires with 2-Layer Halo & Optional Flow Animation */}
          <WireLayer
            wires={project.wires}
            components={project.components}
            simulation={simulation}
            showCurrentFlow={showCurrentFlow}
            currentFlowMode={currentFlowMode}
            wireRouteMode={wireRouteMode}
            selectedWireId={selectedWireId}
            isDark={isDark}
            activeProbeDrag={activeProbeDrag}
            onWirePointerDown={handleWirePointerDown}
            onProbePointerDown={handleProbePointerDown}
          />

          {/* Snap target indicator */}
          {hoveredSnap && (
            <g pointerEvents="none">
              <circle
                cx={hoveredSnap.x}
                cy={hoveredSnap.y}
                r={8}
                fill="none"
                stroke="#2563EB"
                strokeWidth={2}
              />
              <circle cx={hoveredSnap.x} cy={hoveredSnap.y} r={3} fill="#FACC15" />
            </g>
          )}

          {/* Live wire preview during Tap-to-Connect OR drag-to-wire */}
          {(pendingOrigin || activeWireDragOrigin) && pointerWorld && (
            <path
              d={buildWireCurvePath(
                (pendingOrigin ?? activeWireDragOrigin)!,
                hoveredSnap ? { x: hoveredSnap.x, y: hoveredSnap.y } : pointerWorld,
                false,
                wireRouteMode
              )}
              fill="none"
              stroke={selectedWireColor}
              strokeWidth={3}
              strokeDasharray="6 4"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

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

            const maxChars = Math.max(
              line1.length,
              line2.length,
              line3 ? line3.length + 2 : 0
            );
            const boxWidth = Math.max(178, Math.min(285, Math.round(maxChars * 5.8 + 26)));
            const boxHeight = hasPinDetails ? (line3 ? 48 : 34) : 36;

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
                  stroke="#334155"
                  strokeWidth={1}
                  opacity={0.96}
                />
                <text x={9} y={13} fontSize={9.5} fontWeight="bold" fill="#93C5FD">
                  {line1}
                </text>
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
                        cy={25}
                        r={3}
                        fill={hoveredInspector.badgeColor}
                      />
                      <text
                        x={20}
                        y={28}
                        fontSize={9}
                        fontWeight="bold"
                        fill="#F8FAFC"
                      >
                        {line2}
                      </text>
                    </>
                  )
                )}
              </g>
            );
          })()}
        </g>
      </svg>

      {/* Bottom-Right Selected Component Inspector Card */}
      {selectedComponent && selectedDef && (
        <div className="absolute right-3 bottom-3 z-20 w-72 max-w-[calc(100%-24px)] rounded-xl border border-[#E2E8F0] bg-white/95 p-3 shadow-lg backdrop-blur dark:border-[#334155] dark:bg-[#1E293B]/95">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {selectedDef.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedDef.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => selectComponent(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Tutup panel properti"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Resistor Editor */}
          {selectedComponent.type === "resistor" && (() => {
            const rState = simulation.resistorStates[selectedComponent.id];
            const currentMa = rState?.currentMa ?? 0;
            const powerWatts = rState?.powerWatts ?? 0;
            const isOverheated = Boolean(rState?.isOverheated);
            return (
              <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Nilai (Ω):
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000000}
                    value={selectedComponent.props.resistance ?? 220}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 1) {
                        updateComponentProps(selectedComponent.id, {
                          resistance: v,
                        });
                      }
                    }}
                    className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-right font-mono text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                  />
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
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                        selectedComponent.props.resistance === r
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {formatOhms(r)}
                    </button>
                  ))}
                </div>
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
          {selectedComponent.type === "potentiometer" && (
            <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">Posisi Wiper</span>
                <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                  {Math.round((selectedComponent.props.wiper ?? 0.5) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.99}
                step={0.01}
                value={selectedComponent.props.wiper ?? 0.5}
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
                    className={`flex-1 rounded-md py-1 text-[11px] font-medium ${
                      selectedComponent.props.resistance === r
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {formatOhms(r)}
                  </button>
                ))}
              </div>
            </div>
          )}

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
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {(selectedComponent.props.voltage ?? 5).toFixed(1)} V
                  </span>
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
                      className={`flex-1 rounded-md py-1 text-[11px] font-medium ${
                        Math.abs((selectedComponent.props.voltage ?? 5) - v) < 0.05
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
                {(["merah", "kuning", "hijau"] as LedColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      updateComponentProps(selectedComponent.id, {
                        ledColor: c,
                      })
                    }
                    className={`flex-1 rounded-md py-1.5 text-[11px] font-semibold capitalize ${
                      (selectedComponent.props.ledColor ?? "merah") === c
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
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
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Tip: Klik/seret di lubang untuk kabel; seret tepi luar atau kanal tengah untuk memindah breadboard.
              </p>
            </div>
          )}

          {/* Slide Switch ON/OFF Toggle */}
          {selectedComponent.type === "slide-switch" && (
            <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <button
                type="button"
                onClick={() => toggleSwitch(selectedComponent.id)}
                className={`w-full rounded-lg py-2 text-xs font-semibold text-white transition ${
                  selectedComponent.props.isClosed
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-slate-600 hover:bg-slate-700"
                }`}
              >
                {selectedComponent.props.isClosed
                  ? "Saklar ON — Klik untuk Matikan"
                  : "Saklar OFF — Klik untuk Nyalakan"}
              </button>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Tip: Klik tuas atas untuk ON/OFF, klik bodi untuk memilih, atau seret untuk memindahkan.
              </p>
            </div>
          )}

          {/* Push Button Latch Toggle */}
          {selectedComponent.type === "push-button" && (
            <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">Status Tombol</span>
                <span
                  className={`font-semibold ${
                    selectedComponent.props.isClosed
                      ? "text-amber-600 dark:text-amber-400"
                      : selectedComponent.props.isPressed
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-500 dark:text-slate-400"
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
                className={`w-full rounded-lg py-2 text-xs font-semibold text-white transition ${
                  selectedComponent.props.isClosed
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {selectedComponent.props.isClosed
                  ? "Lepas Kunci Tombol (Shift+Klik)"
                  : "Kunci Tombol Tertekan (Shift+Klik)"}
              </button>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Tip: Tahan klik pada topi tombol untuk menekan sesaat, atau Shift+Klik untuk mengunci (LOCK).
              </p>
            </div>
          )}

          {/* Multimeter Mode & Probe Controls */}
          {selectedComponent.type === "avo-probe" && (
            <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between rounded-lg bg-[#C3D3BC] px-2.5 py-1.5 font-mono text-xs font-bold text-[#0F172A] dark:bg-[#132A22] dark:text-[#A7F3D0]">
                <span>{simulation.avometer.mode}</span>
                <span>
                  {simulation.avometer.displayValue} {simulation.avometer.unit}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(["VDC", "mADC", "OHM"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAvometerMode(m)}
                    className={`rounded-md py-1.5 text-[11px] font-semibold transition ${
                      avometerMode === m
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
                    {simulation.avometer.redTargetLabel}
                  </span>
                  {simulation.avometer.redTargetLabel !== "Belum terhubung" && (
                    <button
                      type="button"
                      onClick={() =>
                        setAvoProbeTarget(selectedComponent.id, "red", null)
                      }
                      className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Parkir
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="font-semibold">COM</span>:{" "}
                    {simulation.avometer.blackTargetLabel}
                  </span>
                  {simulation.avometer.blackTargetLabel !== "Belum terhubung" && (
                    <button
                      type="button"
                      onClick={() =>
                        setAvoProbeTarget(selectedComponent.id, "black", null)
                      }
                      className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Parkir
                    </button>
                  )}
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Tip: Seret gagang probe Merah &amp; Hitam ke lubang breadboard/kaki komponen, atau klik dial putar V/mA/Ω.
              </p>
            </div>
          )}

          {/* Quick Duplicate, Rotate & Delete actions for touch & mouse */}
          <div className="mt-2.5 flex gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700">
            <button
              type="button"
              onClick={duplicateSelected}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Duplikat (Ctrl+D)"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplikat
            </button>
            {!isBreadboardType(selectedComponent.type) && (
              <button
                type="button"
                onClick={() => rotateComponent(selectedComponent.id, 1)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Putar 90° (R / Shift+R)"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Putar
              </button>
            )}
            <button
              type="button"
              onClick={removeSelected}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
              title="Hapus (Del)"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        </div>
      )}

      {/* Bottom-Right Selected Wire Inspector Card */}
      {!selectedComponent && selectedWire && (() => {
        const flow = simulation.wireFlows[selectedWire.id];
        const currentMa = flow ? Math.abs(flow.currentAmps) * 1000 : 0;
        const fromText = describeWireAnchor(selectedWire.from, project.components);
        const toText = describeWireAnchor(selectedWire.to, project.components);
        const activeColorEntry = WIRE_COLOR_PALETTE.find(
          (c) => c.hex.toLowerCase() === selectedWire.color.toLowerCase()
        );

        return (
          <div className="absolute right-3 bottom-3 z-20 w-72 max-w-[calc(100%-24px)] rounded-xl border border-[#E2E8F0] bg-white/95 p-3 shadow-lg backdrop-blur dark:border-[#334155] dark:bg-[#1E293B]/95">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300 dark:border-slate-500"
                    style={{ backgroundColor: selectedWire.color }}
                  />
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Kabel Jumper Terpilih
                  </p>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {fromText} ↔ {toText}
                </p>
                {currentMa > 0.005 && (
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    Arus mengalir: {currentMa.toFixed(2)} mA
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => selectWire(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup pilihan kabel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Wire Label Input */}
            <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="wire-label-input"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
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
                    className="text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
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
                className="select-text w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Wire Color Editor */}
            <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Warna Isolasi:
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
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
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        isCurrent
                          ? "scale-110 border-blue-500 ring-2 ring-blue-300"
                          : "border-white/80 hover:scale-105 dark:border-slate-600"
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={`Ubah warna kabel ke ${c.label}`}
                      aria-label={`Ubah warna kabel ke ${c.label}`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Wire Route Mode Override */}
            <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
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
                      className={`rounded-md py-1.5 text-[11px] font-semibold transition ${
                        isActive
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Delete Action */}
            <div className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-700">
              <button
                type="button"
                onClick={removeSelected}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
                title="Hapus kabel terpilih (Del)"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Kabel
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
