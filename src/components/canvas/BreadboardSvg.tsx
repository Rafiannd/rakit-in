"use client";

import React, { useMemo } from "react";
import {
  BB_400_WIDTH,
  BB_830_WIDTH,
  BB_HEIGHT,
  BB_LEFT_OFFSET,
  buildBreadboardHolesPath,
  buildBreadboardXRayPath,
  getBreadboardCols,
  GRID_PITCH,
  ROW_KEY_TO_INDEX,
} from "@/lib/breadboardMath";
import type { PlacedComponent } from "@/types/circuit";

export interface PoweredRailsState {
  tpL: boolean;
  tpR: boolean;
  tmL: boolean;
  tmR: boolean;
  bpL: boolean;
  bpR: boolean;
  bmL: boolean;
  bmR: boolean;
}

interface BreadboardSvgProps {
  component: PlacedComponent;
  xrayMode: boolean;
  locked?: boolean;
  isSelected: boolean;
  poweredRails?: PoweredRailsState;
  onPointerDown: (e: React.PointerEvent<SVGGElement>) => void;
}

const HOLE_PATH_400 = buildBreadboardHolesPath("breadboard-400");
const HOLE_PATH_830 = buildBreadboardHolesPath("breadboard-830");

export const BreadboardSvg = React.memo(function BreadboardSvg({
  component,
  xrayMode,
  locked = false,
  isSelected,
  poweredRails,
  onPointerDown,
}: BreadboardSvgProps) {
  const is830 = component.type === "breadboard-830";
  const width = is830 ? BB_830_WIDTH : BB_400_WIDTH;
  const cols = getBreadboardCols(component.type);
  const splitRail = is830 && Boolean(component.props.splitPowerRail);

  const holesPath = is830 ? HOLE_PATH_830 : HOLE_PATH_400;

  const xrayPath = useMemo(() => {
    if (!xrayMode) return "";
    return buildBreadboardXRayPath(component.type, splitRail);
  }, [xrayMode, component.type, splitRail]);

  const colMarkers = useMemo(() => {
    const list: number[] = [];
    for (let c = 1; c <= cols; c++) {
      if (c === 1 || c % 5 === 0) list.push(c);
    }
    return list;
  }, [cols]);

  const colStartX = BB_LEFT_OFFSET;
  const colEndX = BB_LEFT_OFFSET + (cols - 1) * GRID_PITCH;
  const midSplitLeftEnd = BB_LEFT_OFFSET + 29 * GRID_PITCH; // col 30
  const midSplitRightStart = BB_LEFT_OFFSET + 33 * GRID_PITCH; // col 34

  const yTopPlusLine = ROW_KEY_TO_INDEX.tp * GRID_PITCH - 8;
  const yTopMinusLine = ROW_KEY_TO_INDEX.tm * GRID_PITCH + 8;
  const yBotPlusLine = ROW_KEY_TO_INDEX.bp * GRID_PITCH - 8;
  const yBotMinusLine = ROW_KEY_TO_INDEX.bm * GRID_PITCH + 8;

  return (
    <g
      transform={`translate(${component.x}, ${component.y})`}
      onPointerDown={onPointerDown}
      className={locked ? "cursor-default" : "cursor-grab active:cursor-grabbing"}
    >
      {/* Subtle drop-bevel & molded breadboard plastic casing (never color-inverted) */}
      <rect
        x={0}
        y={3}
        width={width}
        height={BB_HEIGHT}
        rx={12}
        fill="#CBD5E1"
        opacity={0.55}
      />
      <rect
        x={0}
        y={0}
        width={width}
        height={BB_HEIGHT}
        rx={12}
        fill="#F5F3EB"
        stroke={isSelected ? "#2563EB" : "#D6D3C9"}
        strokeWidth={isSelected ? 3 : 1.5}
      />
      <rect
        x={4}
        y={4}
        width={width - 8}
        height={BB_HEIGHT - 8}
        rx={9}
        fill="#FAF9F5"
        stroke="#E7E5DC"
        strokeWidth={1}
      />

      {/* Molded interlocking tabs on top & bottom edges */}
      <path
        d={`M${width * 0.25} 0h18v-3h-18Z M${width * 0.72} 0h18v-3h-18Z M${width * 0.25} ${BB_HEIGHT}h18v3h-18Z M${width * 0.72} ${BB_HEIGHT}h18v3h-18Z`}
        fill="#E7E5DC"
      />

      {/* Power rail divider grooves */}
      <line x1={10} y1={48} x2={width - 10} y2={48} stroke="#E2E0D5" strokeWidth={2} />
      <line x1={10} y1={256} x2={width - 10} y2={256} stroke="#E2E0D5" strokeWidth={2} />

      {/* Recessed Center DIP trough */}
      <rect
        x={12}
        y={143}
        width={width - 24}
        height={18}
        rx={4}
        fill="#E5E3DA"
        stroke="#D4D1C7"
        strokeWidth={1}
      />
      <line x1={14} y1={145} x2={width - 14} y2={145} stroke="#CBC8BD" strokeWidth={1.5} />

      {/* Subtle side grip indicator bars (for dragging breadboard when unlocked) */}
      {!locked && (
        <g stroke="#CBD5E1" strokeWidth={1.5} strokeLinecap="round" pointerEvents="none">
          <line x1={8} y1={144} x2={8} y2={160} />
          <line x1={width - 8} y1={144} x2={width - 8} y2={160} />
        </g>
      )}

      {/* 4 Power rail lines (with energized soft glow when carrying live power or GND) */}
      {splitRail ? (
        <>
          {poweredRails?.tpL && (
            <line
              x1={colStartX}
              y1={yTopPlusLine}
              x2={midSplitLeftEnd}
              y2={yTopPlusLine}
              stroke="#EF4444"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="tpL"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yTopPlusLine}
            x2={midSplitLeftEnd}
            y2={yTopPlusLine}
            stroke={poweredRails?.tpL ? "#EF4444" : "#DC2626"}
            strokeWidth={poweredRails?.tpL ? 3 : 2}
            strokeLinecap="round"
          />

          {poweredRails?.tpR && (
            <line
              x1={midSplitRightStart}
              y1={yTopPlusLine}
              x2={colEndX - 16}
              y2={yTopPlusLine}
              stroke="#EF4444"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="tpR"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={midSplitRightStart}
            y1={yTopPlusLine}
            x2={colEndX - 16}
            y2={yTopPlusLine}
            stroke={poweredRails?.tpR ? "#EF4444" : "#DC2626"}
            strokeWidth={poweredRails?.tpR ? 3 : 2}
            strokeLinecap="round"
          />

          {poweredRails?.tmL && (
            <line
              x1={colStartX}
              y1={yTopMinusLine}
              x2={midSplitLeftEnd}
              y2={yTopMinusLine}
              stroke="#3B82F6"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="tmL"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yTopMinusLine}
            x2={midSplitLeftEnd}
            y2={yTopMinusLine}
            stroke={poweredRails?.tmL ? "#3B82F6" : "#2563EB"}
            strokeWidth={poweredRails?.tmL ? 3 : 2}
            strokeLinecap="round"
          />

          {poweredRails?.tmR && (
            <line
              x1={midSplitRightStart}
              y1={yTopMinusLine}
              x2={colEndX - 16}
              y2={yTopMinusLine}
              stroke="#3B82F6"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="tmR"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={midSplitRightStart}
            y1={yTopMinusLine}
            x2={colEndX - 16}
            y2={yTopMinusLine}
            stroke={poweredRails?.tmR ? "#3B82F6" : "#2563EB"}
            strokeWidth={poweredRails?.tmR ? 3 : 2}
            strokeLinecap="round"
          />

          {poweredRails?.bpL && (
            <line
              x1={colStartX}
              y1={yBotPlusLine}
              x2={midSplitLeftEnd}
              y2={yBotPlusLine}
              stroke="#EF4444"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="bpL"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yBotPlusLine}
            x2={midSplitLeftEnd}
            y2={yBotPlusLine}
            stroke={poweredRails?.bpL ? "#EF4444" : "#DC2626"}
            strokeWidth={poweredRails?.bpL ? 3 : 2}
            strokeLinecap="round"
          />

          {poweredRails?.bpR && (
            <line
              x1={midSplitRightStart}
              y1={yBotPlusLine}
              x2={colEndX - 16}
              y2={yBotPlusLine}
              stroke="#EF4444"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="bpR"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={midSplitRightStart}
            y1={yBotPlusLine}
            x2={colEndX - 16}
            y2={yBotPlusLine}
            stroke={poweredRails?.bpR ? "#EF4444" : "#DC2626"}
            strokeWidth={poweredRails?.bpR ? 3 : 2}
            strokeLinecap="round"
          />

          {poweredRails?.bmL && (
            <line
              x1={colStartX}
              y1={yBotMinusLine}
              x2={midSplitLeftEnd}
              y2={yBotMinusLine}
              stroke="#3B82F6"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="bmL"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yBotMinusLine}
            x2={midSplitLeftEnd}
            y2={yBotMinusLine}
            stroke={poweredRails?.bmL ? "#3B82F6" : "#2563EB"}
            strokeWidth={poweredRails?.bmL ? 3 : 2}
            strokeLinecap="round"
          />

          {poweredRails?.bmR && (
            <line
              x1={midSplitRightStart}
              y1={yBotMinusLine}
              x2={colEndX - 16}
              y2={yBotMinusLine}
              stroke="#3B82F6"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="bmR"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={midSplitRightStart}
            y1={yBotMinusLine}
            x2={colEndX - 16}
            y2={yBotMinusLine}
            stroke={poweredRails?.bmR ? "#3B82F6" : "#2563EB"}
            strokeWidth={poweredRails?.bmR ? 3 : 2}
            strokeLinecap="round"
          />

          <text
            x={(midSplitLeftEnd + midSplitRightStart) / 2}
            y={26}
            textAnchor="middle"
            fontSize={8}
            fontWeight="bold"
            fill="#DC2626"
          >
            GAP
          </text>
          <text
            x={(midSplitLeftEnd + midSplitRightStart) / 2}
            y={282}
            textAnchor="middle"
            fontSize={8}
            fontWeight="bold"
            fill="#DC2626"
          >
            GAP
          </text>
        </>
      ) : (
        <>
          {(poweredRails?.tpL || poweredRails?.tpR) && (
            <line
              x1={colStartX}
              y1={yTopPlusLine}
              x2={colEndX}
              y2={yTopPlusLine}
              stroke="#EF4444"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="tp"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yTopPlusLine}
            x2={colEndX}
            y2={yTopPlusLine}
            stroke={poweredRails?.tpL || poweredRails?.tpR ? "#EF4444" : "#DC2626"}
            strokeWidth={poweredRails?.tpL || poweredRails?.tpR ? 3 : 2}
            strokeLinecap="round"
          />

          {(poweredRails?.tmL || poweredRails?.tmR) && (
            <line
              x1={colStartX}
              y1={yTopMinusLine}
              x2={colEndX}
              y2={yTopMinusLine}
              stroke="#3B82F6"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="tm"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yTopMinusLine}
            x2={colEndX}
            y2={yTopMinusLine}
            stroke={poweredRails?.tmL || poweredRails?.tmR ? "#3B82F6" : "#2563EB"}
            strokeWidth={poweredRails?.tmL || poweredRails?.tmR ? 3 : 2}
            strokeLinecap="round"
          />

          {(poweredRails?.bpL || poweredRails?.bpR) && (
            <line
              x1={colStartX}
              y1={yBotPlusLine}
              x2={colEndX}
              y2={yBotPlusLine}
              stroke="#EF4444"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="bp"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yBotPlusLine}
            x2={colEndX}
            y2={yBotPlusLine}
            stroke={poweredRails?.bpL || poweredRails?.bpR ? "#EF4444" : "#DC2626"}
            strokeWidth={poweredRails?.bpL || poweredRails?.bpR ? 3 : 2}
            strokeLinecap="round"
          />

          {(poweredRails?.bmL || poweredRails?.bmR) && (
            <line
              x1={colStartX}
              y1={yBotMinusLine}
              x2={colEndX}
              y2={yBotMinusLine}
              stroke="#3B82F6"
              strokeWidth={7}
              strokeLinecap="round"
              opacity={0.32}
              data-rail-glow="bm"
              pointerEvents="none"
            >
              <animate attributeName="opacity" values="0.22;0.44;0.22" dur="2.1s" repeatCount="indefinite" />
            </line>
          )}
          <line
            x1={colStartX}
            y1={yBotMinusLine}
            x2={colEndX}
            y2={yBotMinusLine}
            stroke={poweredRails?.bmL || poweredRails?.bmR ? "#3B82F6" : "#2563EB"}
            strokeWidth={poweredRails?.bmL || poweredRails?.bmR ? 3 : 2}
            strokeLinecap="round"
          />
        </>
      )}

      {/* Power +/- labels */}
      <text x={14} y={20} fontSize={10} fontWeight="bold" fill="#DC2626">+</text>
      <text x={15} y={36} fontSize={11} fontWeight="bold" fill="#2563EB">-</text>
      <text x={14} y={276} fontSize={10} fontWeight="bold" fill="#DC2626">+</text>
      <text x={15} y={292} fontSize={11} fontWeight="bold" fill="#2563EB">-</text>

      {/* X-Ray internal copper strips (1 single <path> element) */}
      {xrayMode && (
        <path
          d={xrayPath}
          stroke="#F59E0B"
          strokeWidth={6}
          strokeLinecap="round"
          opacity={0.48}
          fill="none"
          pointerEvents="none"
        />
      )}

      {/* All 400 or 830 sockets combined into ONE <path> element */}
      <path d={holesPath} fill="#1E293B" pointerEvents="none" />

      {/* Sparse column markers (every 5 columns) to keep DOM tiny */}
      {colMarkers.map((col) => (
        <text
          key={col}
          x={BB_LEFT_OFFSET + (col - 1) * GRID_PITCH}
          y={58}
          textAnchor="middle"
          fontSize={8}
          fontFamily="monospace"
          fill="#64748B"
          pointerEvents="none"
        >
          {col}
        </text>
      ))}

      {/* Row labels */}
      <text x={14} y={67} fontSize={8} fontFamily="monospace" fill="#64748B" pointerEvents="none">a</text>
      <text x={14} y={131} fontSize={8} fontFamily="monospace" fill="#64748B" pointerEvents="none">e</text>
      <text x={14} y={179} fontSize={8} fontFamily="monospace" fill="#64748B" pointerEvents="none">f</text>
      <text x={14} y={243} fontSize={8} fontFamily="monospace" fill="#64748B" pointerEvents="none">j</text>
    </g>
  );
});
