"use client";

import React, { useMemo } from "react";
import { buildWireGeometry } from "@/components/canvas/WireLayer";
import {
  resolveQuestBlueprintGhostWires,
  resolveQuestBlueprintGhosts,
  type ResolvedGhostWire,
} from "@/data/questGhostBlueprints";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";
import type { WireRouteMode } from "@/types/circuit";
import type { PlacementGhostTarget } from "@/types/quest";

function computeGhostWireGeom(w: ResolvedGhostWire, routeMode: WireRouteMode) {
  if (Math.abs(w.toX - w.fromX) < 2) {
    return {
      d: `M ${w.fromX} ${w.fromY} L ${w.toX} ${w.toY}`,
      labelPos: { x: w.fromX, y: (w.fromY + w.toY) / 2 },
    };
  }
  return buildWireGeometry(
    { x: w.fromX, y: w.fromY },
    { x: w.toX, y: w.toY },
    routeMode,
    w.bowDown,
    w.bowSlot
  );
}

function GhostComponentShape({ ghost }: { ghost: PlacementGhostTarget }) {
  const { componentType, x, y, width, height } = ghost;

  if (componentType === "resistor" || componentType === "diode-1n4007") {
    return (
      <g>
        {/* Outer soft green backdrop so shadow pops clearly against breadboard */}
        <rect
          x={x - 2}
          y={y - 2}
          width={width + 4}
          height={height + 4}
          rx={8}
          fill="#10B981"
          fillOpacity={0.18}
          stroke="#34D399"
          strokeWidth={1.6}
          strokeDasharray="4 3"
        />
        <line
          x1={x + 16}
          y1={y + height / 2}
          x2={x + width - 16}
          y2={y + height / 2}
          stroke="#059669"
          strokeWidth={3}
          strokeDasharray="4 3"
        />
        <rect
          x={x + 26}
          y={y + 6}
          width={width - 52}
          height={height - 12}
          rx={5}
          fill="#10B981"
          fillOpacity={0.38}
          stroke="#059669"
          strokeWidth={2.2}
        />
      </g>
    );
  }

  if (componentType.startsWith("ic-74ls")) {
    return (
      <g>
        <rect
          x={x}
          y={y + 12}
          width={width}
          height={height - 24}
          rx={8}
          fill="#10B981"
          fillOpacity={0.26}
          stroke="#059669"
          strokeWidth={2.5}
          strokeDasharray="6 3"
        />
        <path
          d={`M ${x + 4} ${y + height / 2 - 7} A 7 7 0 0 1 ${x + 4} ${y + height / 2 + 7}`}
          fill="none"
          stroke="#047857"
          strokeWidth={2.2}
        />
        <text
          x={x + width / 2}
          y={y + height / 2 + 4}
          textAnchor="middle"
          fontSize={10.5}
          fontWeight="800"
          fill="#065F46"
          fontFamily="monospace"
        >
          {ghost.componentName}
        </text>
      </g>
    );
  }

  if (componentType === "led") {
    return (
      <g>
        <rect
          x={x - 1}
          y={y - 1}
          width={width + 2}
          height={height + 2}
          rx={10}
          fill="#10B981"
          fillOpacity={0.24}
          stroke="#059669"
          strokeWidth={2.4}
          strokeDasharray="5 3"
        />
        <circle
          cx={x + width / 2}
          cy={y + 22}
          r={13}
          fill="#10B981"
          fillOpacity={0.36}
          stroke="#059669"
          strokeWidth={2}
        />
      </g>
    );
  }

  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={9}
      fill="#10B981"
      fillOpacity={0.26}
      stroke="#059669"
      strokeWidth={2.4}
      strokeDasharray="6 3"
    />
  );
}

export function PlacementGhostLayer() {
  const components = useCircuitStore((s) => s.project.components);
  const wires = useCircuitStore((s) => s.project.wires);
  const wireRouteMode = useCircuitStore((s) => s.wireRouteMode);
  const appMode = useQuestStore((s) => s.appMode);
  const activeQuestId = useQuestStore((s) => s.activeQuestId);
  const placementGuideUnlocked = useQuestStore(
    (s) => s.placementGuideUnlocked
  );
  const ghostOverlayVisible = useQuestStore((s) => s.ghostOverlayVisible);
  const activeMistakes = useQuestStore((s) => s.activeMistakes);

  const combinedGhosts = useMemo(() => {
    if (!placementGuideUnlocked || !ghostOverlayVisible) return [];

    const result: PlacementGhostTarget[] = [];
    const occupiedBoxes = new Set<string>();

    // 1. Specific misplaced component ghosts (includes curved guide arrow from user's component)
    for (const m of activeMistakes) {
      if (!m.ghostTarget) continue;
      result.push(m.ghostTarget);
      occupiedBoxes.add(
        `${m.ghostTarget.componentType}:${Math.round(m.ghostTarget.x)}:${Math.round(m.ghostTarget.y)}`
      );
    }

    const mistakeGuidedTypes = new Set(
      result.filter((r) => r.mode === "move").map((r) => r.componentType)
    );

    // 2. Quest blueprint green shadows (for missing or unseated quest parts in Quest mode)
    if (appMode === "quest" && activeQuestId) {
      const bpGhosts = resolveQuestBlueprintGhosts(activeQuestId, components);
      for (const bg of bpGhosts) {
        const key = `${bg.componentType}:${Math.round(bg.x)}:${Math.round(bg.y)}`;
        if (!occupiedBoxes.has(key) && !mistakeGuidedTypes.has(bg.componentType)) {
          result.push(bg);
          occupiedBoxes.add(key);
        }
      }
    }

    return result;
  }, [
    placementGuideUnlocked,
    ghostOverlayVisible,
    activeMistakes,
    appMode,
    activeQuestId,
    components,
  ]);

  const unresolvedGhostWires = useMemo(() => {
    if (
      !placementGuideUnlocked ||
      !ghostOverlayVisible ||
      appMode !== "quest" ||
      !activeQuestId
    ) {
      return [];
    }
    return resolveQuestBlueprintGhostWires(
      activeQuestId,
      components,
      wires
    ).filter((w) => !w.connected);
  }, [
    placementGuideUnlocked,
    ghostOverlayVisible,
    appMode,
    activeQuestId,
    components,
    wires,
  ]);

  const ghostWireRenderItems = useMemo(
    () =>
      unresolvedGhostWires.map((w) => ({
        wire: w,
        ...computeGhostWireGeom(w, wireRouteMode),
      })),
    [unresolvedGhostWires, wireRouteMode]
  );

  if (combinedGhosts.length === 0 && ghostWireRenderItems.length === 0) {
    return null;
  }

  return (
    <g pointerEvents="none" aria-hidden="true">
      {/* Pass A: Unresolved Ghost Wire Silhouettes & Endpoint Rings */}
      {ghostWireRenderItems.map(({ wire: w, d }) => (
        <g key={`ghost-wire-${w.id}`}>
          <path
            d={d}
            fill="none"
            stroke="#10B981"
            strokeWidth={7}
            strokeOpacity={0.26}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={d}
            fill="none"
            stroke="#059669"
            strokeWidth={3}
            strokeDasharray={w.isProbe ? "3 4" : "7 5"}
            strokeOpacity={0.92}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={w.fromX}
            cy={w.fromY}
            r={5.5}
            fill="#10B981"
            fillOpacity={0.35}
            stroke="#059669"
            strokeWidth={1.5}
          />
          <circle cx={w.fromX} cy={w.fromY} r={2.3} fill="#047857" />
          <circle
            cx={w.toX}
            cy={w.toY}
            r={5.5}
            fill="#10B981"
            fillOpacity={0.35}
            stroke="#059669"
            strokeWidth={1.5}
          />
          <circle cx={w.toX} cy={w.toY} r={2.3} fill="#047857" />
        </g>
      ))}

      {/* Pass B: Ghost Component Silhouettes & Pin Rings */}
      {combinedGhosts.map((ghost, idx) => {
        const targetCx = ghost.x + ghost.width / 2;
        const targetCy = ghost.y + ghost.height / 2;
        const dx = targetCx - ghost.fromCenterX;
        const dy = targetCy - ghost.fromCenterY;
        const dist = Math.hypot(dx, dy);
        const midX = (ghost.fromCenterX + targetCx) / 2;
        const midY =
          Math.min(ghost.fromCenterY, targetCy) - Math.min(48, dist * 0.22);

        const isIc = ghost.componentType.startsWith("ic-74ls");
        const pillWidth = Math.max(128, ghost.hintLabel.length * 6.5 + 20);

        return (
          <g key={`ghost-${ghost.componentId}-${ghost.mode}-${idx}`}>
            {/* Curved dashed arrow from misplaced component to correct green shadow */}
            {ghost.mode === "move" && dist > 20 && (
              <g>
                <path
                  d={`M ${ghost.fromCenterX} ${ghost.fromCenterY} Q ${midX} ${midY} ${targetCx} ${targetCy}`}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  strokeOpacity={0.9}
                />
                <circle
                  cx={ghost.fromCenterX}
                  cy={ghost.fromCenterY}
                  r={4.5}
                  fill="#F59E0B"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Translucent Green Ghost Component Silhouette */}
            <GhostComponentShape ghost={ghost} />

            {/* Target Pin Rings directly on Breadboard Holes */}
            {ghost.pins.map((pin) => {
              const showIcCornerOnly =
                isIc &&
                pin.pinId !== "p1" &&
                pin.pinId !== "p7" &&
                pin.pinId !== "p8" &&
                pin.pinId !== "p14";
              const isTopRow = pin.worldY < targetCy;
              const holeLabel = pin.holeId ? pin.holeId.toUpperCase() : "";
              const pinLabelText =
                ghost.componentType === "led"
                  ? `${pin.pinId === "a" ? "A+" : "K-"}${holeLabel ? ` ${holeLabel}` : ""}`
                  : isIc
                    ? `${pin.pinId.replace("p", "#")}${holeLabel ? ` ${holeLabel}` : ""}`
                    : holeLabel;

              return (
                <g key={`${ghost.componentId}-pin-${pin.pinId}-${idx}`}>
                  <circle
                    cx={pin.worldX}
                    cy={pin.worldY}
                    r={6.5}
                    fill="#10B981"
                    fillOpacity={0.45}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                  <circle cx={pin.worldX} cy={pin.worldY} r={3} fill="#047857" />

                  {!showIcCornerOnly && pinLabelText && (
                    <text
                      x={pin.worldX}
                      y={isTopRow ? pin.worldY - 9 : pin.worldY + 15}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight="800"
                      fontFamily="monospace"
                      fill="#065F46"
                    >
                      {pinLabelText}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Top Green Callout Pill */}
            <g transform={`translate(${targetCx - pillWidth / 2}, ${ghost.y - 26})`}>
              <rect
                width={pillWidth}
                height={20}
                rx={10}
                fill="#065F46"
                stroke="#34D399"
                strokeWidth={1.2}
              />
              <text
                x={pillWidth / 2}
                y={13.5}
                textAnchor="middle"
                fontSize={10}
                fontWeight="800"
                fill="#FFFFFF"
              >
                {ghost.hintLabel}
              </text>
            </g>
          </g>
        );
      })}

      {/* Pass C: Ghost Wire Pill Badges above all strokes */}
      {ghostWireRenderItems.map(({ wire: w, labelPos }) => {
        const pillW = Math.max(66, Math.round(w.label.length * 5.2 + 22));
        return (
          <g
            key={`ghost-wire-label-${w.id}`}
            transform={`translate(${labelPos.x - pillW / 2}, ${labelPos.y - 7.5})`}
          >
            <rect
              width={pillW}
              height={15}
              rx={7.5}
              fill="#065F46"
              fillOpacity={0.93}
              stroke="#34D399"
              strokeWidth={1}
            />
            <circle
              cx={9}
              cy={7.5}
              r={2.8}
              fill={w.color}
              stroke="#FFFFFF"
              strokeWidth={0.8}
            />
            <text
              x={15}
              y={10.2}
              fontSize={8}
              fontWeight="800"
              fontFamily="monospace"
              fill="#FFFFFF"
            >
              {w.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}
