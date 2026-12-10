"use client";

import React from "react";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { getHoleWorldCoords, getPinWorldCoords } from "@/lib/breadboardMath";
import type {
  CurrentFlowMode,
  PlacedComponent,
  SimulationResult,
  Wire,
  WireAnchor,
  WireRouteMode,
} from "@/types/circuit";

interface WireLayerProps {
  wires: Wire[];
  components: PlacedComponent[];
  simulation: SimulationResult;
  showCurrentFlow: boolean;
  currentFlowMode: CurrentFlowMode;
  wireRouteMode: WireRouteMode;
  selectedWireId: string | null;
  isDark: boolean;
  activeProbeDrag?: {
    avoId: string;
    pin: "red" | "black";
    x: number;
    y: number;
  } | null;
  onWirePointerDown: (id: string, e: React.PointerEvent<SVGGElement>) => void;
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

function buildRoundedOrthoPath(
  pts: { x: number; y: number }[],
  maxRadius = 7
): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  const segments: string[] = [`M ${pts[0].x} ${pts[0].y}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const vx1 = curr.x - prev.x;
    const vy1 = curr.y - prev.y;
    const len1 = Math.hypot(vx1, vy1);
    const vx2 = next.x - curr.x;
    const vy2 = next.y - curr.y;
    const len2 = Math.hypot(vx2, vy2);
    const r = Math.min(maxRadius, len1 / 2, len2 / 2);

    if (r < 1 || len1 === 0 || len2 === 0) {
      segments.push(`L ${curr.x} ${curr.y}`);
    } else {
      const inX = curr.x - (vx1 / len1) * r;
      const inY = curr.y - (vy1 / len1) * r;
      const outX = curr.x + (vx2 / len2) * r;
      const outY = curr.y + (vy2 / len2) * r;
      segments.push(
        `L ${inX.toFixed(2)} ${inY.toFixed(2)} Q ${curr.x} ${curr.y} ${outX.toFixed(2)} ${outY.toFixed(2)}`
      );
    }
  }
  const last = pts[pts.length - 1];
  segments.push(`L ${last.x} ${last.y}`);
  return segments.join(" ");
}

export function buildWireGeometry(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  routeMode: WireRouteMode = "curved",
  bowDown = false,
  bowSlot: 0 | 1 = 0
): { d: string; labelPos: { x: number; y: number } } {
  if (routeMode === "orthogonal") {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (!bowDown && (absDx < 2 || absDy < 2)) {
      return {
        d: `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`,
        labelPos: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
      };
    }

    if (bowDown && absDx >= 2) {
      const channelOffset = bowSlot === 0 ? 28 : 14;
      const yDrop = Math.max(p1.y, p2.y) + channelOffset;
      const pts = [p1, { x: p1.x, y: yDrop }, { x: p2.x, y: yDrop }, p2];
      return {
        d: buildRoundedOrthoPath(pts),
        labelPos: { x: (p1.x + p2.x) / 2, y: yDrop },
      };
    }

    if (absDx < 2 || absDy < 2) {
      return {
        d: `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`,
        labelPos: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
      };
    }

    if (absDx >= absDy) {
      const yMid = p1.y + dy / 2;
      const pts = [p1, { x: p1.x, y: yMid }, { x: p2.x, y: yMid }, p2];
      return {
        d: buildRoundedOrthoPath(pts),
        labelPos: { x: (p1.x + p2.x) / 2, y: yMid },
      };
    }

    const xMid = p1.x + dx / 2;
    const pts = [p1, { x: xMid, y: p1.y }, { x: xMid, y: p2.y }, p2];
    return {
      d: buildRoundedOrthoPath(pts),
      labelPos: { x: xMid, y: (p1.y + p2.y) / 2 },
    };
  }

  const dx = Math.abs(p2.x - p1.x);
  const dy = Math.abs(p2.y - p1.y);
  const arch = Math.min(48, Math.max(16, (dx + dy) * 0.16));
  const cx1 = p1.x + (p2.x - p1.x) * 0.25;
  const cx2 = p1.x + (p2.x - p1.x) * 0.75;
  const yCtrl = bowDown
    ? Math.max(p1.y, p2.y) + arch
    : Math.min(p1.y, p2.y) - arch;

  return {
    d: `M ${p1.x} ${p1.y} C ${cx1} ${yCtrl}, ${cx2} ${yCtrl}, ${p2.x} ${p2.y}`,
    labelPos: {
      x: 0.125 * p1.x + 0.375 * cx1 + 0.375 * cx2 + 0.125 * p2.x,
      y: 0.125 * p1.y + 0.75 * yCtrl + 0.125 * p2.y,
    },
  };
}

export function buildWireCurvePath(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  bowDown = false,
  routeMode: WireRouteMode = "curved"
): string {
  return buildWireGeometry(p1, p2, routeMode, bowDown).d;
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

export const WireLayer = React.memo(function WireLayer({
  wires,
  components,
  simulation,
  showCurrentFlow,
  currentFlowMode,
  wireRouteMode,
  selectedWireId,
  isDark,
  activeProbeDrag,
  onWirePointerDown,
  onProbePointerDown,
}: WireLayerProps) {
  const avoComp = components.find((c) => c.type === "avo-probe");

  const isAvoProbeWire = (w: Wire): boolean => {
    if (!avoComp) return false;
    const matchesAvoPin = (a: WireAnchor) =>
      a.kind === "pin" &&
      a.componentId === avoComp.id &&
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
    const { d: pathD, labelPos } = buildWireGeometry(
      p1,
      p2,
      effectiveRouteMode,
      bowDown,
      bowSlot
    );
    const isSelected = selectedWireId === wire.id;
    const flow = simulation.wireFlows[wire.id];
    const hasFlow = showCurrentFlow && flow && flow.direction !== 0;
    const labelText = wire.label?.trim() ?? "";

    // 2-layer SVG Wire Halo: ensures black GND wires stay visible on Dark Mode (#141C2F)
    const darkColor = isDarkWireColor(wire.color);
    const haloStroke = isSelected
      ? "#FACC15"
      : isDark
        ? darkColor
          ? "#E2E8F0"
          : "#0F172A"
        : "#FFFFFF";

    let flowClass = "";
    if (hasFlow) {
      const forward =
        currentFlowMode === "conventional"
          ? flow.direction === 1
          : flow.direction === -1;
      flowClass = forward
        ? "rakit-wire-flow-forward"
        : "rakit-wire-flow-reverse";
    }

    return [
      {
        wire,
        p1,
        p2,
        pathD,
        labelPos,
        isSelected,
        hasFlow,
        labelText,
        darkColor,
        haloStroke,
        flowClass,
      },
    ];
  });

  return (
    <g>
      {/* Pass 1: Wire Halos, Insulation Cores, Flow Animations & Caps */}
      {renderedWires.map((item) => (
        <g
          key={item.wire.id}
          className="cursor-pointer"
          onPointerDown={(e) => onWirePointerDown(item.wire.id, e)}
        >
          {/* Layer 1: Contrasting SVG Halo */}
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
          {/* Layer 2: Core colored insulation */}
          <path
            d={item.pathD}
            fill="none"
            stroke={item.wire.color}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Optional Layer 3: Animated moving current dots (0 extra circle nodes) */}
          {item.hasFlow && (
            <path
              d={item.pathD}
              fill="none"
              stroke={currentFlowMode === "conventional" ? "#FEF08A" : "#38BDF8"}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="3 9"
              className={item.flowClass}
              pointerEvents="none"
            />
          )}
          {/* Endpoint terminal caps */}
          <circle
            cx={item.p1.x}
            cy={item.p1.y}
            r={3.6}
            fill={item.wire.color}
            stroke={item.haloStroke}
            strokeWidth={1.2}
            pointerEvents="none"
          />
          <circle
            cx={item.p2.x}
            cy={item.p2.y}
            r={3.6}
            fill={item.wire.color}
            stroke={item.haloStroke}
            strokeWidth={1.2}
            pointerEvents="none"
          />
          {/* Wide invisible touch/click target */}
          <path
            d={item.pathD}
            fill="none"
            stroke="transparent"
            strokeWidth={18}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ))}

      {/* Pass 2: Wire Labels rendered above all wire strokes so cables never cross text */}
      {renderedWires.map((item) => {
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

      {/* Pass 3: Physical Draggable Multimeter Probe Pens + Flexible Leads */}
      {avoComp &&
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
            <g key={`avo-probe-${probePin}`}>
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
        })}
    </g>
  );
});
