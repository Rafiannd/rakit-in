"use client";

import React from "react";
import { motion } from "motion/react";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { getHoleWorldCoords, getPinWorldCoords } from "@/lib/breadboardMath";
import { SNAPPY_SPRING, WIRE_FLOW_TRANSITION } from "@/lib/motion";
import {
  buildWireCurvePath,
  buildWireGeometry,
  buildWirePreviewPath,
  findNearestWaypointInsertIndex,
  getComponentObstacleRects,
} from "@/lib/wireRouter";

export {
  buildWireCurvePath,
  buildWireGeometry,
  buildWirePreviewPath,
  findNearestWaypointInsertIndex,
};
import type { ColorblindMode } from "@/store/useQuestStore";
import type {
  CurrentFlowMode,
  PlacedComponent,
  SimulationResult,
  Wire,
  WireAnchor,
  WireRouteMode,
  WireWaypoint,
} from "@/types/circuit";

interface WireLayerProps {
  wires: Wire[];
  components: PlacedComponent[];
  simulation: SimulationResult;
  showCurrentFlow: boolean;
  showWireLabels?: boolean;
  currentFlowMode: CurrentFlowMode;
  wireRouteMode: WireRouteMode;
  selectedWireId: string | null;
  animateWireId?: string | null;
  isDark: boolean;
  colorblindMode?: ColorblindMode;
  activeProbeDrag?: {
    avoId: string;
    pin: "red" | "black";
    x: number;
    y: number;
  } | null;
  draggingWireEndpoint?: {
    wireId: string;
    end: "from" | "to";
  } | null;
  onWirePointerDown: (id: string, e: React.PointerEvent<SVGGElement>) => void;
  onWireDoubleClick?: (id: string, e: React.MouseEvent<SVGGElement>) => void;
  onWireEndpointPointerDown?: (
    id: string,
    end: "from" | "to",
    e: React.PointerEvent<SVGCircleElement>
  ) => void;
  onWireWaypointPointerDown?: (
    id: string,
    index: number,
    e: React.PointerEvent<SVGCircleElement>
  ) => void;
  onWireWaypointRemove?: (
    id: string,
    index: number,
    e: React.MouseEvent<SVGCircleElement>
  ) => void;
  onProbePointerDown?: (
    avoId: string,
    pin: "red" | "black",
    e: React.PointerEvent<SVGGElement>
  ) => void;
}

export function resolveAnchorCoords(
  anchor: WireAnchor,
  components: PlacedComponent[]
): { x: number; y: number } | null {
  if (anchor.kind === "pin") {
    const comp = components.find((c) => c.id === anchor.componentId);
    if (!comp) return null;
    const def = COMPONENT_CATALOG[comp.type];
    const pin = def?.pins.find((p) => p.id === anchor.pinId);
    if (!def || !pin) return null;
    return getPinWorldCoords(comp, def, pin);
  }
  const bb = components.find((c) => c.id === anchor.breadboardId);
  if (!bb) return null;
  return getHoleWorldCoords(bb, anchor.holeId);
}

export function describeWireAnchor(
  anchor: WireAnchor,
  components: PlacedComponent[]
): string {
  if (anchor.kind === "hole") {
    return `Lubang ${anchor.holeId.toUpperCase()}`;
  }
  const comp = components.find((c) => c.id === anchor.componentId);
  if (!comp) return anchor.pinId;
  const def = COMPONENT_CATALOG[comp.type];
  const pin = def?.pins.find((p) => p.id === anchor.pinId);
  const compName = comp.label?.trim() || def?.shortName || comp.type;
  return `${compName} (${pin?.label ?? anchor.pinId})`;
}

function getWireBowConfig(
  wire: Wire,
  components: PlacedComponent[],
  fallbackIndex: number
): { bowDown: boolean; bowSlot: 0 | 1 } {
  const inspectAnchor = (a: WireAnchor) => {
    if (a.kind !== "pin") return { hit: false, inner: false };
    const comp = components.find((c) => c.id === a.componentId);
    const hit = comp?.type === "dc-supply" || comp?.type === "avo-probe";
    const inner = a.pinId === "neg" || a.pinId === "black";
    return { hit, inner };
  };
  const f = inspectAnchor(wire.from);
  const t = inspectAnchor(wire.to);
  if (f.hit || t.hit) {
    return {
      bowDown: true,
      bowSlot: f.inner || t.inner ? 1 : 0,
    };
  }
  return {
    bowDown: false,
    bowSlot: (fallbackIndex % 2) as 0 | 1,
  };
}

function isDarkWireColor(hex: string): boolean {
  const c = hex.toLowerCase();
  return c === "#111827" || c === "#1e293b" || c === "#000000" || c === "#0f172a";
}

function getWireColorPattern(hex: string): {
  code: string;
  dash: string | undefined;
} {
  const c = hex.toLowerCase();
  if (c === "#ef4444" || c === "#ea4335" || c === "#dc2626" || c === "#d93025") {
    return { code: "M", dash: undefined };
  }
  if (c === "#22c55e" || c === "#34a853" || c === "#16a34a" || c === "#1e8e3e") {
    return { code: "H", dash: "2 4" };
  }
  if (c === "#2563eb" || c === "#1a73e8" || c === "#4285f4" || c === "#3b82f6") {
    return { code: "B", dash: "7 4" };
  }
  if (c === "#f59e0b" || c === "#eab308" || c === "#fbbc04" || c === "#f9ab00") {
    return { code: "K", dash: "8 3 2 3" };
  }
  if (isDarkWireColor(c)) {
    return { code: "HT", dash: "3 3" };
  }
  return { code: "U", dash: "5 5" };
}

export const WireLayer = React.memo(function WireLayer({
  wires,
  components,
  simulation,
  showCurrentFlow,
  showWireLabels = true,
  currentFlowMode,
  wireRouteMode,
  selectedWireId,
  animateWireId,
  isDark,
  colorblindMode = "off",
  activeProbeDrag,
  draggingWireEndpoint,
  onWirePointerDown,
  onWireDoubleClick,
  onWireEndpointPointerDown,
  onWireWaypointPointerDown,
  onWireWaypointRemove,
  onProbePointerDown,
}: WireLayerProps) {
  const avoComps = components.filter((c) => c.type === "avo-probe");
  const avoIds = new Set(avoComps.map((c) => c.id));

  const isAvoProbeWire = (w: Wire): boolean => {
    if (avoIds.size === 0) return false;
    const matchesAvoPin = (a: WireAnchor) =>
      a.kind === "pin" &&
      avoIds.has(a.componentId) &&
      (a.pinId === "red" || a.pinId === "black");
    return matchesAvoPin(w.from) || matchesAvoPin(w.to);
  };

  const renderedWires = wires.flatMap((wire, idx) => {
    if (isAvoProbeWire(wire)) return [];
    const p1 = resolveAnchorCoords(wire.from, components);
    const p2 = resolveAnchorCoords(wire.to, components);
    if (!p1 || !p2) return [];

    const effectiveRouteMode = wire.routeMode ?? wireRouteMode;
    const { bowDown, bowSlot } = getWireBowConfig(wire, components, idx);
    const excludeIds = new Set<string>();
    if (wire.from.kind === "pin") excludeIds.add(wire.from.componentId);
    if (wire.to.kind === "pin") excludeIds.add(wire.to.componentId);
    const obstacles =
      effectiveRouteMode === "orthogonal"
        ? getComponentObstacleRects(components, excludeIds)
        : [];
    const { d: pathD, labelPos } = buildWireGeometry(
      p1,
      p2,
      effectiveRouteMode,
      bowDown,
      bowSlot,
      obstacles,
      wire.tidyLane ?? 0,
      wire.waypoints
    );
    const isSelected = selectedWireId === wire.id;
    const isNewlyAdded = animateWireId === wire.id;
    const flow = simulation.wireFlows[wire.id];
    const hasFlow = showCurrentFlow && flow && flow.direction !== 0;
    const isColorblind = colorblindMode !== "off";
    const patternMeta = getWireColorPattern(wire.color);
    const labelText = wire.label?.trim() || (isColorblind ? patternMeta.code : "");

    // 2-layer SVG Wire Halo: ensures black GND wires stay visible on Dark Mode (#141C2F)
    const darkColor = isDarkWireColor(wire.color);
    const haloStroke = isSelected
      ? "#FACC15"
      : isDark
        ? darkColor
          ? "#E2E8F0"
          : "#0F172A"
        : "#FFFFFF";

    let isReverseFlow = false;
    if (hasFlow) {
      const forward =
        currentFlowMode === "conventional"
          ? flow.direction === 1
          : flow.direction === -1;
      isReverseFlow = !forward;
    }

    return [
      {
        wire,
        p1,
        p2,
        pathD,
        labelPos,
        isSelected,
        isNewlyAdded,
        hasFlow,
        labelText,
        darkColor,
        haloStroke,
        isReverseFlow,
        patternDash: isColorblind ? patternMeta.dash : undefined,
      },
    ];
  });

  return (
    <g>
      {/* Pass 1: Wire Halos, Insulation Cores, Flow Animations & Caps */}
      {renderedWires.map((item) => {
        const isDraggingThisWire =
          draggingWireEndpoint?.wireId === item.wire.id;
        return (
        <g
          key={item.wire.id}
          className="cursor-pointer"
          opacity={isDraggingThisWire ? 0.24 : 1}
          onPointerDown={(e) => onWirePointerDown(item.wire.id, e)}
          onDoubleClick={
            onWireDoubleClick
              ? (e) => onWireDoubleClick(item.wire.id, e)
              : undefined
          }
        >
          {/* Layer 0: Subtle drop shadow so wire body looks elevated above breadboard holes */}
          <path
            d={item.pathD}
            transform="translate(0, 1.8)"
            fill="none"
            stroke="#0F172A"
            strokeWidth={4.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={isDark ? 0.36 : 0.14}
            pointerEvents="none"
          />
          {/* Layer 1: Contrasting SVG Halo */}
          {item.isNewlyAdded ? (
            <motion.path
              d={item.pathD}
              fill="none"
              stroke={item.haloStroke}
              strokeWidth={item.isSelected ? 8.5 : 7}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              opacity={
                item.isSelected ? 0.95 : item.darkColor && isDark ? 0.85 : 0.9
              }
            />
          ) : (
            <path
              d={item.pathD}
              fill="none"
              stroke={item.haloStroke}
              strokeWidth={item.isSelected ? 8.5 : 7}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={
                item.isSelected ? 0.95 : item.darkColor && isDark ? 0.85 : 0.9
              }
            />
          )}
          {/* Layer 2: Core colored insulation */}
          {item.isNewlyAdded ? (
            <motion.path
              d={item.pathD}
              fill="none"
              stroke={item.wire.color}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            />
          ) : (
            <path
              d={item.pathD}
              fill="none"
              stroke={item.wire.color}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {/* Colorblind non-hue line pattern overlay */}
          {item.patternDash && (
            <path
              d={item.pathD}
              fill="none"
              stroke={item.darkColor ? "#F8FAFC" : "#0F172A"}
              strokeOpacity={0.75}
              strokeWidth={1.6}
              strokeDasharray={item.patternDash}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}
          {/* Optional Layer 3: Animated moving current dots (0 extra circle nodes) */}
          {item.hasFlow && (
            <motion.path
              d={item.pathD}
              fill="none"
              stroke={currentFlowMode === "conventional" ? "#FEF08A" : "#38BDF8"}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="3 9"
              initial={{ strokeDashoffset: item.isReverseFlow ? 0 : 24 }}
              animate={{ strokeDashoffset: item.isReverseFlow ? 24 : 0 }}
              transition={WIRE_FLOW_TRANSITION}
              pointerEvents="none"
            />
          )}
          {/* Endpoint terminal pin ferrules (colored collar + metallic pin core inserted into hole) */}
          {item.isNewlyAdded ? (
            <>
              <motion.circle
                cx={item.p1.x}
                cy={item.p1.y}
                initial={{ r: 6.8, opacity: 0.45 }}
                animate={{ r: 4.1, opacity: 1 }}
                transition={{ ...SNAPPY_SPRING, delay: 0.14 }}
                fill={item.wire.color}
                stroke={item.haloStroke}
                strokeWidth={1.2}
                pointerEvents="none"
              />
              <circle
                cx={item.p1.x}
                cy={item.p1.y}
                r={1.75}
                fill="#F1F5F9"
                stroke="#475569"
                strokeWidth={0.7}
                pointerEvents="none"
              />
              <motion.circle
                cx={item.p2.x}
                cy={item.p2.y}
                initial={{ r: 6.8, opacity: 0.45 }}
                animate={{ r: 4.1, opacity: 1 }}
                transition={{ ...SNAPPY_SPRING, delay: 0.14 }}
                fill={item.wire.color}
                stroke={item.haloStroke}
                strokeWidth={1.2}
                pointerEvents="none"
              />
              <circle
                cx={item.p2.x}
                cy={item.p2.y}
                r={1.75}
                fill="#F1F5F9"
                stroke="#475569"
                strokeWidth={0.7}
                pointerEvents="none"
              />
            </>
          ) : (
            <>
              <circle
                cx={item.p1.x}
                cy={item.p1.y}
                r={item.isSelected ? 5.6 : 4.1}
                fill={item.wire.color}
                stroke={item.isSelected ? "#1A73E8" : item.haloStroke}
                strokeWidth={item.isSelected ? 1.8 : 1.2}
                pointerEvents="none"
              />
              <circle
                cx={item.p1.x}
                cy={item.p1.y}
                r={item.isSelected ? 2.2 : 1.75}
                fill="#F1F5F9"
                stroke="#475569"
                strokeWidth={0.75}
                pointerEvents="none"
              />
              <circle
                cx={item.p2.x}
                cy={item.p2.y}
                r={item.isSelected ? 5.6 : 4.1}
                fill={item.wire.color}
                stroke={item.isSelected ? "#1A73E8" : item.haloStroke}
                strokeWidth={item.isSelected ? 1.8 : 1.2}
                pointerEvents="none"
              />
              <circle
                cx={item.p2.x}
                cy={item.p2.y}
                r={item.isSelected ? 2.2 : 1.75}
                fill="#F1F5F9"
                stroke="#475569"
                strokeWidth={0.75}
                pointerEvents="none"
              />
            </>
          )}
          {/* Wide invisible touch/click target (kept compact at 13px so adjacent empty breadboard holes stay clear) */}
          <path
            d={item.pathD}
            fill="none"
            stroke="transparent"
            strokeWidth={13}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Draggable waypoint handles when wire is selected */}
          {item.isSelected &&
            (item.wire.waypoints ?? []).map((wp, wpIdx) => (
              <g key={`wp-${item.wire.id}-${wpIdx}`}>
                <circle
                  cx={wp.x}
                  cy={wp.y}
                  r={4.6}
                  fill="#FFFFFF"
                  stroke="#1A73E8"
                  strokeWidth={1.8}
                  pointerEvents="none"
                />
                <circle
                  cx={wp.x}
                  cy={wp.y}
                  r={10}
                  fill="transparent"
                  className="cursor-grab active:cursor-grabbing"
                  data-wire-id={item.wire.id}
                  data-wire-waypoint={wpIdx}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onWireWaypointPointerDown?.(item.wire.id, wpIdx, e);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onWireWaypointRemove?.(item.wire.id, wpIdx, e);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onWireWaypointRemove?.(item.wire.id, wpIdx, e);
                  }}
                />
              </g>
            ))}
          {/* Draggable endpoint handles to move/lengthen existing wire without duplicating */}
          <circle
            cx={item.p1.x}
            cy={item.p1.y}
            r={item.isSelected ? 11 : 9}
            fill="transparent"
            className="cursor-grab active:cursor-grabbing"
            data-wire-id={item.wire.id}
            data-wire-endpoint="from"
            onPointerDown={(e) => {
              if (onWireEndpointPointerDown) {
                onWireEndpointPointerDown(item.wire.id, "from", e);
              } else {
                onWirePointerDown(item.wire.id, e);
              }
            }}
          />
          <circle
            cx={item.p2.x}
            cy={item.p2.y}
            r={item.isSelected ? 11 : 9}
            fill="transparent"
            className="cursor-grab active:cursor-grabbing"
            data-wire-id={item.wire.id}
            data-wire-endpoint="to"
            onPointerDown={(e) => {
              if (onWireEndpointPointerDown) {
                onWireEndpointPointerDown(item.wire.id, "to", e);
              } else {
                onWirePointerDown(item.wire.id, e);
              }
            }}
          />
        </g>
        );
      })}

      {/* Pass 2: Wire Labels rendered above all wire strokes so cables never cross text */}
      {showWireLabels &&
        renderedWires.map((item) => {
        if (!item.labelText) return null;
        const pillW = Math.max(
          28,
          Math.min(140, Math.round(item.labelText.length * 5.8 + 12))
        );
        return (
          <g
            key={`${item.wire.id}-label`}
            transform={`translate(${item.labelPos.x}, ${item.labelPos.y})`}
            className="cursor-pointer"
            onPointerDown={(e) => onWirePointerDown(item.wire.id, e)}
          >
            <rect
              x={-pillW / 2}
              y={-8.5}
              width={pillW}
              height={17}
              rx={4.5}
              fill={isDark ? "#0F172A" : "#FFFFFF"}
              fillOpacity={0.96}
              stroke={item.isSelected ? "#FACC15" : item.wire.color}
              strokeWidth={item.isSelected ? 1.5 : 1.2}
            />
            <text
              x={0}
              y={3}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight="bold"
              fill={isDark ? "#F8FAFC" : "#0F172A"}
            >
              {item.labelText}
            </text>
          </g>
        );
      })}

      {/* Pass 3: Physical Draggable Multimeter Probe Pens + Flexible Leads (per Avometer) */}
      {avoComps.flatMap((avoComp) =>
        (["black", "red"] as const).map((probePin) => {
          const isRed = probePin === "red";
          const leadColor = isRed ? "#DC2626" : "#1E293B";
          const accentStroke = isRed ? "#991B1B" : "#0F172A";
          const haloColor = isDark
            ? isRed
              ? "#0F172A"
              : "#E2E8F0"
            : "#FFFFFF";

          const jackPos = resolveAnchorCoords(
            { kind: "pin", componentId: avoComp.id, pinId: probePin },
            components
          );
          if (!jackPos) return null;

          // Find attached wire target if any
          let targetAnchor: WireAnchor | null = null;
          for (const w of wires) {
            if (
              w.from.kind === "pin" &&
              w.from.componentId === avoComp.id &&
              w.from.pinId === probePin
            ) {
              targetAnchor = w.to;
              break;
            }
            if (
              w.to.kind === "pin" &&
              w.to.componentId === avoComp.id &&
              w.to.pinId === probePin
            ) {
              targetAnchor = w.from;
              break;
            }
          }

          const isDraggingThis =
            activeProbeDrag &&
            activeProbeDrag.avoId === avoComp.id &&
            activeProbeDrag.pin === probePin;

          const attachedTip =
            !isDraggingThis && targetAnchor
              ? resolveAnchorCoords(targetAnchor, components)
              : null;

          const isParked = !isDraggingThis && !attachedTip;
          const tipPos = isDraggingThis
            ? { x: activeProbeDrag.x, y: activeProbeDrag.y }
            : attachedTip ?? {
                x: avoComp.x - (isRed ? 38 : 16),
                y: avoComp.y + 18,
              };

          let cordD = "";
          if (isParked) {
            const cordStartX = tipPos.x;
            const cordStartY = tipPos.y + 84;
            const loopY = avoComp.y + (isRed ? 188 : 174);
            cordD = `M ${cordStartX} ${cordStartY} C ${cordStartX} ${loopY}, ${jackPos.x} ${loopY}, ${jackPos.x} ${jackPos.y}`;
          } else {
            const tiltDeg = isRed ? -28 : 26;
            const rad = (tiltDeg * Math.PI) / 180;
            const handleLen = 68;
            const cordEndX = tipPos.x + handleLen * Math.sin(rad);
            const cordEndY = tipPos.y - handleLen * Math.cos(rad);
            const c1x = jackPos.x;
            const c1y = jackPos.y + (isRed ? 48 : 36);
            const c2x = cordEndX + 34 * Math.sin(rad);
            const c2y = cordEndY - 34 * Math.cos(rad);
            cordD = `M ${jackPos.x} ${jackPos.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${cordEndX.toFixed(1)} ${cordEndY.toFixed(1)}`;
          }

          const penTransform = isParked
            ? `translate(${tipPos.x}, ${tipPos.y})`
            : `translate(${tipPos.x}, ${tipPos.y}) rotate(${isRed ? -28 : 26})`;

          // Parked points needle UP (handle +y); active tilts needle DOWN to touch exact (0,0)
          const needlePath = isParked
            ? "M 0 0 L -1.8 14 L 1.8 14 Z"
            : "M 0 0 L -1.8 -13 L 1.8 -13 Z";
          const handlePath = isParked
            ? "M -5.2 21 L 5.2 21 L 5.2 24 L -5.2 24 Z M -3.6 14 L 3.6 14 L 4.2 76 L 2 84 L -2 84 L -4.2 76 Z"
            : "M -5.2 -20 L 5.2 -20 L 5.2 -23 L -5.2 -23 Z M -3.6 -13 L 3.6 -13 L 4.2 -60 L 2 -68 L -2 -68 L -4.2 -60 Z";

          return (
            <g key={`avo-probe-${avoComp.id}-${probePin}`}>
              {/* Flexible probe cord with 2-layer halo */}
              <path
                d={cordD}
                fill="none"
                stroke={haloColor}
                strokeWidth={5.5}
                strokeLinecap="round"
                opacity={isDark && !isRed ? 0.85 : 0.9}
                pointerEvents="none"
              />
              <path
                d={cordD}
                fill="none"
                stroke={leadColor}
                strokeWidth={2.8}
                strokeLinecap="round"
                pointerEvents="none"
              />
              {/* Molded socket plug boot at multimeter jack */}
              <rect
                x={jackPos.x - 2.6}
                y={jackPos.y}
                width={5.2}
                height={9}
                rx={1.5}
                fill={leadColor}
                stroke={accentStroke}
                strokeWidth={0.7}
                pointerEvents="none"
              />
              {/* Draggable physical probe pen */}
              <g
                transform={penTransform}
                data-avo-probe={probePin}
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onProbePointerDown?.(avoComp.id, probePin, e);
                }}
              >
                <rect
                  x={-11}
                  y={isParked ? 0 : -70}
                  width={22}
                  height={isParked ? 86 : 64}
                  rx={4}
                  fill="transparent"
                />
                <path
                  d={needlePath}
                  fill="#E2E8F0"
                  stroke="#475569"
                  strokeWidth={0.7}
                />
                <path
                  d={handlePath}
                  fill={leadColor}
                  stroke={accentStroke}
                  strokeWidth={0.8}
                />
              </g>
            </g>
          );
        })
      )}
    </g>
  );
});
