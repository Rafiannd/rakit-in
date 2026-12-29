"use client";

/*
 * SVG visual artwork for LED, Resistor, Push Button, Slide Switch, Buzzer,
 * and Potentiometer is adapted from Wokwi Elements (MIT License,
 * Copyright (c) 2020 Uri Shaked — https://github.com/wokwi/wokwi-elements).
 */

import React from "react";
import { motion } from "motion/react";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { getLdrResistance } from "@/engine/mnaSolver";
import { getPinWorldCoords } from "@/lib/breadboardMath";
import { GENTLE_SPRING, SNAPPY_SPRING } from "@/lib/motion";
import { formatOhms, getResistorColorBands } from "@/lib/resistorColors";
import type { ColorblindMode } from "@/store/useQuestStore";
import type {
  AvometerMode,
  PlacedComponent,
  SimulationResult,
  WireAnchor,
} from "@/types/circuit";

interface ComponentSvgProps {
  component: PlacedComponent;
  simulation: SimulationResult;
  masterPowerOn: boolean;
  avometerMode?: AvometerMode;
  avoIndex?: number;
  isSelected: boolean;
  visualRotationDeg?: number;
  snapPulseToken?: number;
  colorblindMode?: ColorblindMode;
  pendingWireStart: WireAnchor | null;
  onSelectAndDragStart: (
    compId: string,
    origX: number,
    origY: number,
    e: React.PointerEvent<SVGGElement>
  ) => void;
  onPinClick: (
    compId: string,
    pinId: string,
    e: React.MouseEvent | React.PointerEvent
  ) => void;
  onPinHover: (
    info: { title: string; detail: string; x: number; y: number } | null
  ) => void;
}

const WOKWI_LED_COLORS: Record<
  string,
  { body: string; light: string }
> = {
  merah: { body: "#dc2626", light: "#ff8080" },
  kuning: { body: "#eab308", light: "#ffff80" },
  hijau: { body: "#16a34a", light: "#80ff80" },
};

const IC_GULL_PINS_PATH = [16, 32, 48, 64, 80, 96, 112]
  .map(
    (px) =>
      `M${px - 2.5} 13h5v11h-5Z M${px - 2.5} 56h5v11h-5Z`
  )
  .join(" ");

export const ComponentSvg = React.memo(function ComponentSvg({
  component,
  simulation,
  masterPowerOn,
  avometerMode = "VDC",
  avoIndex,
  isSelected,
  visualRotationDeg,
  snapPulseToken,
  colorblindMode = "off",
  pendingWireStart,
  onSelectAndDragStart,
  onPinClick,
  onPinHover,
}: ComponentSvgProps) {
  const def = COMPONENT_CATALOG[component.type];
  if (!def) return null;

  const { width, height, rotation } = {
    width: def.width,
    height: def.height,
    rotation: component.rotation,
  };

  const isPortrait = rotation === 90 || rotation === 270;
  const pivotX = isPortrait ? height / 2 : width / 2;
  const pivotY = isPortrait ? width / 2 : height / 2;
  const targetDeg = visualRotationDeg ?? rotation;

  const uid = component.id;

  const renderBody = () => {
    switch (component.type) {
      case "battery-9v": {
        const enabled = component.props.enabled !== false && masterPowerOn;
        return (
          <g>
            <defs>
              <linearGradient id={`b9v-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#1e293b" />
                <stop offset="0.35" stopColor="#334155" />
                <stop offset="1" stopColor="#0f172a" />
              </linearGradient>
            </defs>
            {/* Snap studs */}
            <rect x={10} y={12} width={12} height={11} rx={2.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
            <rect x={58} y={12} width={12} height={11} rx={2.5} fill="#94a3b8" stroke="#475569" strokeWidth={0.8} />
            {/* Battery casing */}
            <rect
              x={6}
              y={22}
              width={68}
              height={84}
              rx={8}
              fill={`url(#b9v-${uid})`}
              stroke={isSelected ? "#2563EB" : "#475569"}
              strokeWidth={isSelected ? 2.5 : 1.5}
            />
            <rect x={6} y={22} width={68} height={26} rx={6} fill="#D97706" />
            <rect x={6} y={42} width={68} height={6} fill="#B45309" />
            <text x={16} y={39} textAnchor="middle" fontSize={11} fontWeight="bold" fill="#FFF">+</text>
            <text x={64} y={39} textAnchor="middle" fontSize={11} fontWeight="bold" fill="#FFF">-</text>
            <text x={40} y={71} textAnchor="middle" fontSize={15} fontWeight="bold" fill="#F8FAFC">9V</text>
            <text x={40} y={89} textAnchor="middle" fontSize={9} fill={enabled ? "#86EFAC" : "#94A3B8"}>
              {enabled ? "AKTIF" : "MATI"}
            </text>
          </g>
        );
      }

      case "battery-aa": {
        const enabled = component.props.enabled !== false && masterPowerOn;
        return (
          <g>
            <defs>
              <linearGradient id={`baa-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#475569" />
                <stop offset="0.35" stopColor="#1e293b" />
                <stop offset="1" stopColor="#0f172a" />
              </linearGradient>
            </defs>
            <line x1={16} y1={32} x2={80} y2={32} stroke="#94A3B8" strokeWidth={3} strokeLinecap="round" />
            <rect
              x={22}
              y={14}
              width={52}
              height={36}
              rx={5}
              fill={`url(#baa-${uid})`}
              stroke={isSelected ? "#2563EB" : "#475569"}
              strokeWidth={isSelected ? 2.5 : 1.5}
            />
            <rect x={57} y={14} width={17} height={36} rx={3} fill="#D97706" />
            <rect x={74} y={23} width={5} height={18} rx={1.5} fill="#CBD5E1" />
            <text x={39} y={36} textAnchor="middle" fontSize={10} fontWeight="bold" fill="#F8FAFC">1.5V</text>
            <text x={65.5} y={36} textAnchor="middle" fontSize={10} fontWeight="bold" fill="#FFF">+</text>
            {!enabled && (
              <text x={48} y={10} textAnchor="middle" fontSize={8} fill="#94A3B8">OFF</text>
            )}
          </g>
        );
      }

      case "dc-supply": {
        const voltage = component.props.voltage ?? 5;
        const localOn = component.props.enabled !== false;
        const active = localOn && masterPowerOn;
        const sState = simulation.supplyStates[component.id];
        const currentMa = active ? (sState?.currentMa ?? 0) : 0;
        const absMa = Math.abs(currentMa);
        const currentText = !active
          ? "0.0 mA"
          : absMa >= 1000
            ? `${(currentMa / 1000).toFixed(2)} A`
            : `${currentMa.toFixed(1)} mA`;
        const isOverloaded = Boolean(active && sState?.isOverloaded);
        return (
          <g>
            <rect
              x={4}
              y={4}
              width={104}
              height={88}
              rx={10}
              fill="#334155"
              stroke={isSelected ? "#2563EB" : isOverloaded ? "#EF4444" : "#475569"}
              strokeWidth={isSelected || isOverloaded ? 2.5 : 1.5}
            />
            <rect
              x={14}
              y={11}
              width={64}
              height={31}
              rx={4}
              fill="#0F172A"
              stroke={isOverloaded ? "#991B1B" : "#1E293B"}
              strokeWidth={1}
            />
            <text
              x={46}
              y={24}
              textAnchor="middle"
              fontSize={12}
              fontFamily="monospace"
              fontWeight="bold"
              fill={active ? "#4ADE80" : "#64748B"}
            >
              {active ? `${voltage.toFixed(1)}V` : "OFF"}
            </text>
            <text
              x={46}
              y={37}
              textAnchor="middle"
              fontSize={8.5}
              fontFamily="monospace"
              fontWeight="bold"
              fill={
                isOverloaded
                  ? "#FB7185"
                  : !active
                    ? "#475569"
                    : absMa >= 0.1
                      ? "#38BDF8"
                      : "#94A3B8"
              }
            >
              {currentText}
            </text>
            <g
              data-actuator="supply-power"
              className="cursor-pointer"
            >
              <circle
                cx={92}
                cy={27}
                r={11}
                fill={active ? "#16A34A" : "#64748B"}
                stroke="#E2E8F0"
                strokeWidth={1.5}
              />
              <text x={92} y={30} textAnchor="middle" fontSize={7} fontWeight="bold" fill="#FFF">
                {active ? "ON" : "OFF"}
              </text>
            </g>
            <text x={56} y={55} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#CBD5E1">
              DC SUPPLY
            </text>
            <circle cx={32} cy={80} r={8} fill="#DC2626" stroke="#FCA5A5" strokeWidth={1.5} />
            <circle cx={80} cy={80} r={8} fill="#0F172A" stroke="#94A3B8" strokeWidth={1.5} />
            <text x={32} y={69} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#FCA5A5">+V</text>
            <text x={80} y={69} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#CBD5E1">GND</text>
          </g>
        );
      }

      case "resistor": {
        const ohms = component.props.resistance ?? 220;
        const bands = getResistorColorBands(ohms);
        const rState = simulation.resistorStates[component.id];
        const isOverheated = Boolean(rState?.isOverheated);
        const isCritical = Boolean(rState && rState.powerWatts >= 0.5);
        const bodyPath =
          "m4.6918 0c-1.0586 0-1.9185 0.67468-1.9185 1.5022 0 0.82756 0.85995 1.4978 1.9185 1.4978 0.4241 0 0.81356-0.11167 1.1312-0.29411h4.0949c0.31802 0.18313 0.71075 0.29411 1.1357 0.29411 1.0586 0 1.9185-0.67015 1.9185-1.4978 0-0.8276-0.85995-1.5022-1.9185-1.5022-0.42499 0-0.81773 0.11098-1.1357 0.29411h-4.0949c-0.31765-0.18244-0.7071-0.29411-1.1312-0.29411z";

        return (
          <g>
            {isOverheated && (
              <>
                <ellipse
                  cx={48}
                  cy={16}
                  rx={28}
                  ry={10}
                  fill={isCritical ? "#EF4444" : "#F97316"}
                  fillOpacity={0.22}
                  pointerEvents="none"
                />
                <path
                  d="M38 6C36 3 40 1 38 -1 M48 5C46 2 50 0 48 -2 M58 6C56 3 60 1 58 -1"
                  stroke={isCritical ? "#EF4444" : "#F97316"}
                  strokeWidth={1.35}
                  strokeLinecap="round"
                  fill="none"
                  pointerEvents="none"
                />
              </>
            )}
            {/* Wokwi axial resistor scaled to pin span 16..80 (width 64) */}
            <g transform="translate(16, 9.83) scale(4.1136)">
              <defs>
                <linearGradient
                  id={`res-grad-${uid}`}
                  x2="0"
                  y1="0"
                  y2="3"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#ffffff" stopOpacity="0.45" offset="0" />
                  <stop stopColor="#323232" stopOpacity="0.35" offset="1" />
                </linearGradient>
                <clipPath id={`res-clip-${uid}`}>
                  <path d={bodyPath} />
                </clipPath>
              </defs>
              <rect y={1.176} width={15.558} height={0.638} fill="#9ca3af" />
              <path
                d={bodyPath}
                fill={
                  isOverheated
                    ? isCritical
                      ? "#9A3412"
                      : "#D97706"
                    : "#d5b597"
                }
                stroke={isSelected ? "#2563EB" : isOverheated ? "#EA580C" : "none"}
                strokeWidth={isSelected || isOverheated ? 0.35 : 0}
              />
              <rect x={4} y={0} width={1} height={3} fill={bands[0]} clipPath={`url(#res-clip-${uid})`} />
              <path d="m6 0.29411v2.4117h0.96v-2.4117z" fill={bands[1]} />
              <path d="m7.8 0.29411v2.4117h0.96v-2.4117z" fill={bands[2]} />
              <rect x={10.69} y={0} width={1} height={3} fill={bands[3]} clipPath={`url(#res-clip-${uid})`} />
              <path d={bodyPath} fill={`url(#res-grad-${uid})`} pointerEvents="none" />
            </g>
            {colorblindMode !== "off" && (
              <rect
                x={20}
                y={22}
                width={56}
                height={13}
                rx={4}
                fill="#0F172A"
                fillOpacity={0.86}
                stroke="#F8FAFC"
                strokeWidth={0.75}
                pointerEvents="none"
              />
            )}
            <text
              x={48}
              y={32}
              textAnchor="middle"
              fontSize={isOverheated ? 8.5 : 9}
              fontWeight="bold"
              fill={
                colorblindMode !== "off"
                  ? "#F8FAFC"
                  : isOverheated
                    ? "#EA580C"
                    : "#475569"
              }
              className={
                colorblindMode !== "off" || isOverheated
                  ? undefined
                  : "dark:fill-slate-300"
              }
            >
              {isOverheated && rState
                ? `${formatOhms(ohms)} • ${rState.powerWatts.toFixed(2)}W`
                : formatOhms(ohms)}
            </text>
          </g>
        );
      }

      case "potentiometer": {
        const wiper = Number.isFinite(component.props.wiper)
          ? Math.max(0.01, Math.min(0.99, component.props.wiper as number))
          : 0.5;
        const totalR = component.props.resistance ?? 10_000;
        const knobDeg = -135 + wiper * 270;
        const describeArc = (startDeg: number, endDeg: number, radius: number) => {
          const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
          const x1 = radius * Math.cos(rad(startDeg));
          const y1 = radius * Math.sin(rad(startDeg));
          const x2 = radius * Math.cos(rad(endDeg));
          const y2 = radius * Math.sin(rad(endDeg));
          const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
          return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
        };
        const trackPath = describeArc(-135, 135, 8.2);
        const activeSweep = wiper > 0.01 ? describeArc(-135, knobDeg, 8.2) : "";

        return (
          <g>
            {/* Leads down to (16,48), (32,48), (48,48) */}
            <path d="M16 40v8 M32 40v8 M48 40v8" stroke="#94a3b8" strokeWidth={2.5} />
            {/* Interactive rotary potentiometer scaled cleanly above pins */}
            <g transform="translate(10, 2) scale(2.2)">
              <rect
                x={0.15}
                y={0.15}
                width={19.5}
                height={19.5}
                ry={1.23}
                fill="#045881"
                stroke={isSelected ? "#FEF08A" : "#034565"}
                strokeWidth={isSelected ? 0.8 : 0.3}
              />
              <rect x={5.4} y={0.7} width={9.1} height={1.9} fill="#ccdae3" />
              <ellipse cx={9.91} cy={8.18} rx={7.27} ry={7.43} fill="#e4e8eb" />
              <g fill="#fff">
                <ellipse cx={1.68} cy={1.81} rx={0.99} ry={0.96} />
                <ellipse cx={1.48} cy={18.37} rx={0.99} ry={0.96} />
                <ellipse cx={17.97} cy={18.47} rx={0.99} ry={0.96} />
                <ellipse cx={18.07} cy={1.91} rx={0.99} ry={0.96} />
              </g>

              {/* Dynamic progress track arc + interactive spring-animated knob */}
              <g
                transform="translate(9.95, 8.06)"
                data-actuator="pot-knob"
                className="cursor-ew-resize"
              >
                <circle cx={0} cy={0} r={8.6} fill="transparent" />
                <path
                  d={trackPath}
                  fill="none"
                  stroke="#0284C7"
                  strokeOpacity={0.28}
                  strokeWidth={1.05}
                  strokeLinecap="round"
                />
                {activeSweep && (
                  <path
                    d={activeSweep}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={1.2}
                    strokeLinecap="round"
                  />
                )}
                <ellipse cx={0} cy={0} rx={6.6} ry={6.58} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.35} />
                <motion.g
                  initial={false}
                  animate={{ rotate: knobDeg }}
                  transition={SNAPPY_SPRING}
                  style={{ transformOrigin: "0px 0px" }}
                >
                  <circle cx={0} cy={0} r={4.8} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={0.35} />
                  <circle cx={0} cy={-3.6} r={0.55} fill="#0f172a" />
                  <rect x={-0.65} y={-5.6} width={1.3} height={4.4} rx={0.45} fill="#1A73E8" />
                </motion.g>
              </g>
            </g>
            <text x={32} y={59} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#64748B">
              {formatOhms(totalR)} ({Math.round(wiper * 100)}%)
            </text>
          </g>
        );
      }

      case "push-button": {
        const isPressed = Boolean(component.props.isPressed);
        const isLatched = Boolean(component.props.isClosed);
        const active = isPressed || isLatched;
        const capCx = isPressed ? 6.14 : isLatched ? 6.08 : 5.66;
        const capCy = isPressed ? 6.24 : isLatched ? 6.16 : 5.56;
        const capRadius = isPressed ? 2.68 : isLatched ? 2.74 : 3.1;
        return (
          <g>
            {/* Pins extending cleanly to (16,16), (48,16), (16,64), (48,64) */}
            <path
              d="M14.2 16h3.6v10h-3.6Z M46.2 16h3.6v10h-3.6Z M14.2 54h3.6v10h-3.6Z M46.2 54h3.6v10h-3.6Z"
              fill="#b3b3b3"
              stroke="#64748b"
              strokeWidth={0.6}
            />
            {/* Wokwi 4-pin tactile switch housing centered at (32, 40) */}
            <g transform="translate(10, 18) scale(3.6667)">
              <rect
                x={0}
                y={0}
                width={12}
                height={12}
                rx={0.5}
                fill="#464646"
                stroke={isSelected ? "#3B82F6" : "#1E293B"}
                strokeWidth={isSelected ? 0.55 : 0.18}
              />
              <rect x={0.75} y={0.75} width={10.5} height={10.5} rx={0.25} fill="#eaeaea" />
              <g fill="#1b1b1b">
                <circle cx={1.77} cy={1.79} r={0.37} />
                <circle cx={10.16} cy={1.79} r={0.37} />
                <circle cx={10.16} cy={10.2} r={0.37} />
                <circle cx={1.77} cy={10.2} r={0.37} />
              </g>
              {/* Discreet amber micro-dot when latched via Shift+Klik */}
              {isLatched && (
                <circle cx={6} cy={1.42} r={0.42} fill="#F59E0B" />
              )}
              {/* Interactive cap with pure 3D drop-shadow / recessed cavity lighting */}
              <g
                data-actuator="push-cap"
                className="cursor-pointer"
              >
                <circle
                  cx={6}
                  cy={6}
                  r={3.88}
                  fill={active ? "url(#rakit-pb-dn)" : "url(#rakit-pb-up)"}
                  stroke={active ? "#0F172A" : "#475569"}
                  strokeWidth={active ? 0.25 : 0.18}
                />
                {!active && (
                  <circle
                    cx={6.48}
                    cy={6.52}
                    r={3.08}
                    fill="#0F172A"
                    fillOpacity={0.45}
                  />
                )}
                <circle
                  cx={capCx}
                  cy={capCy}
                  r={capRadius}
                  fill={active ? "url(#rakit-pb-cap-dn)" : "url(#rakit-pb-cap-up)"}
                  stroke={active ? "#450A0A" : "#FCA5A5"}
                  strokeOpacity={active ? 0.85 : 0.75}
                  strokeWidth={active ? 0.28 : 0.18}
                />
              </g>
            </g>
          </g>
        );
      }

      case "slide-switch": {
        const isClosed = Boolean(component.props.isClosed);
        return (
          <g>
            {/* Top-Down SPST Slide Switch: body & knob directly toggle ON/OFF on click in workspace */}
            {/* Metallic solder terminal pads aligned directly beneath p1 (16, 32) & p2 (48, 32) */}
            <rect x={11} y={28} width={10} height={11} rx={2.5} fill="#94A3B8" stroke="#64748B" strokeWidth={0.9} />
            <rect x={43} y={28} width={10} height={11} rx={2.5} fill="#94A3B8" stroke="#64748B" strokeWidth={0.9} />

            <g data-actuator="slide-handle" className="cursor-pointer">
              {/* Top-down outer switch housing */}
              <rect
                x={6}
                y={4}
                width={52}
                height={34}
                rx={7}
                fill="#475569"
                stroke={isSelected ? "#2563EB" : "#1E293B"}
                strokeWidth={isSelected ? 2.2 : 1.3}
              />
              {/* Inner brushed top bezel */}
              <rect
                x={9}
                y={7}
                width={46}
                height={28}
                rx={5}
                fill="#CBD5E1"
                stroke="#94A3B8"
                strokeWidth={0.8}
              />
              {/* Screw rivets at corners for clear top-down look */}
              <circle cx={12.5} cy={10.5} r={1.2} fill="#64748B" />
              <circle cx={51.5} cy={10.5} r={1.2} fill="#64748B" />
              <circle cx={12.5} cy={31.5} r={1.2} fill="#64748B" />
              <circle cx={51.5} cy={31.5} r={1.2} fill="#64748B" />

              {/* Recessed top-down slider track */}
              <rect
                x={14}
                y={13}
                width={36}
                height={16}
                rx={8}
                fill={isClosed ? "#15803D" : "#334155"}
                stroke="#0F172A"
                strokeWidth={1.1}
                style={{ transition: "fill 180ms ease" }}
              />
              {/* Subtle O / I engravings inside track */}
              <text
                x={21}
                y={23.8}
                textAnchor="middle"
                fontSize={7.5}
                fontFamily="monospace"
                fontWeight="bold"
                fill="#E2E8F0"
                fillOpacity={0.75}
              >
                O
              </text>
              <text
                x={43}
                y={23.8}
                textAnchor="middle"
                fontSize={7.5}
                fontFamily="monospace"
                fontWeight="bold"
                fill="#DCFCE7"
                fillOpacity={0.85}
              >
                I
              </text>

              {/* Smoothly sliding top-down tactile knob */}
              <motion.g
                initial={false}
                animate={{ x: isClosed ? 18 : 0 }}
                transition={SNAPPY_SPRING}
              >
                <rect
                  x={16}
                  y={15}
                  width={14}
                  height={12}
                  rx={6}
                  fill="#F8FAFC"
                  stroke="#0F172A"
                  strokeWidth={1.1}
                />
                {/* Top-down grip ridges */}
                <line x1={20.5} y1={18} x2={20.5} y2={24} stroke="#94A3B8" strokeWidth={1.1} strokeLinecap="round" />
                <line x1={23} y1={18} x2={23} y2={24} stroke="#94A3B8" strokeWidth={1.1} strokeLinecap="round" />
                <line x1={25.5} y1={18} x2={25.5} y2={24} stroke="#94A3B8" strokeWidth={1.1} strokeLinecap="round" />
                <circle
                  cx={23}
                  cy={21}
                  r={1.8}
                  fill={isClosed ? "#22C55E" : "#64748B"}
                  style={{ transition: "fill 180ms ease" }}
                />
              </motion.g>
            </g>

            <text
              x={32}
              y={46}
              textAnchor="middle"
              fontSize={7.5}
              fontFamily="monospace"
              fontWeight="bold"
              fill={isClosed ? "#16A34A" : "#64748B"}
            >
              {isClosed ? "ON" : "OFF"}
            </text>
          </g>
        );
      }

      case "led": {
        const colorKey = component.props.ledColor ?? "merah";
        const palette = WOKWI_LED_COLORS[colorKey] ?? WOKWI_LED_COLORS.merah;
        const ledState = simulation.ledStates[component.id];
        const currentMa = ledState?.currentMa ?? 0;
        const isBurned = ledState?.isBurned ?? false;
        const isLit = !isBurned && currentMa > 0.2;
        const visualLevel = isLit
          ? Math.min(1, Math.max(0.58, Math.pow(currentMa / 12, 0.42)))
          : 0;
        const glowOpacity = isLit ? 0.52 + visualLevel * 0.45 : 0;

        return (
          <g>
            {/* Wokwi LED mirrored so bent Anode (+) lands on (16,48) and Cathode (-) on (32,48) */}
            <g transform="translate(38.8, -1.9) scale(-1.9, 1.65)">
              <defs>
                <radialGradient id={`led-glow-${uid}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
                  <stop offset="32%" stopColor={palette.light} stopOpacity="0.95" />
                  <stop offset="68%" stopColor={palette.body} stopOpacity="0.45" />
                  <stop offset="100%" stopColor={palette.light} stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Cathode straight leg (x=3.58 -> world 32) */}
              <rect x={2.51} y={20.38} width={2.15} height={9.87} fill="#8c8c8c" />
              {/* Anode bent leg (x=12.0 -> world 16) */}
              <path
                d="m12.977 30.269c0-1.1736-0.86844-2.5132-1.8916-3.4024-0.41616-0.3672-1.1995-1.0015-1.1995-1.4249v-5.4706h-2.1614v5.7802c0 1.0584 0.94752 1.8785 1.9462 2.7482 0.44424 0.37584 1.3486 1.2496 1.3486 1.7694"
                fill="#8c8c8c"
              />
              {/* Translucent epoxy dome */}
              <path
                d="m14.173 13.001v-5.9126c0-3.9132-3.168-7.0884-7.0855-7.0884-3.9125 0-7.0877 3.1694-7.0877 7.0884v13.649c1.4738 1.651 4.0968 2.7526 7.0877 2.7526 4.6195 0 8.3686-2.6179 8.3686-5.8594v-1.5235c-7.4e-4 -1.1426-0.47444-2.2039-1.283-3.1061z"
                fill="#e6e6e6"
                opacity={isLit ? 0.65 : 0.45}
              />
              <path
                d="m14.173 13.001v3.1054c0 2.7389-3.1658 4.9651-7.0855 4.9651-3.9125 2e-5 -7.0877-2.219-7.0877-4.9651v4.6296c1.4738 1.6517 4.0968 2.7526 7.0877 2.7526 4.6195 0 8.3686-2.6179 8.3686-5.8586l-4e-5 -1.5235c-7e-4 -1.1419-0.4744-2.2032-1.283-3.1054z"
                fill="#d1d1d1"
                opacity={0.85}
              />
              {/* Internal anvil & post */}
              <polygon
                points="2.2032 16.107 3.1961 16.107 3.1961 13.095 6.0156 13.095 10.012 8.8049 3.407 8.8049 2.2032 9.648"
                fill="#666666"
              />
              <polygon
                points="11.215 9.0338 7.4117 13.095 11.06 13.095 11.06 16.107 11.974 16.107 11.974 8.5241 10.778 8.5241"
                fill="#666666"
              />
              {/* Colored dome tint (muted when OFF, bright lit when ON, charred if burned) */}
              <path
                d="m14.173 13.001v-5.9126c0-3.9132-3.168-7.0884-7.0855-7.0884-3.9125 0-7.0877 3.1694-7.0877 7.0884v13.649c1.4738 1.651 4.0968 2.7526 7.0877 2.7526 4.6195 0 8.3686-2.6179 8.3686-5.8594v-1.5235c-7.4e-4 -1.1426-0.47444-2.2039-1.283-3.1061z"
                fill={isBurned ? "#1C1917" : isLit ? palette.light : palette.body}
                opacity={isBurned ? 0.92 : isLit ? 0.78 : 0.45}
                style={{ transition: "opacity 220ms ease-out, fill 220ms ease-out" }}
                stroke={isSelected ? "#2563EB" : isBurned ? "#EA580C" : isLit ? palette.body : "none"}
                strokeWidth={isSelected || isBurned ? 0.9 : isLit ? 0.45 : 0}
              />
              {/* Specular highlights */}
              <path
                d="m10.388 3.7541 1.4364-0.2736c-0.84168-1.1318-2.0822-1.9577-3.5417-2.2385l0.25416 1.0807c0.76388 0.27072 1.4068 0.78048 1.8511 1.4314z"
                fill="#ffffff"
                opacity={isLit ? 0.75 : 0.45}
                style={{ transition: "opacity 220ms ease-out" }}
              />
              {/* Always-mounted Radial Glow + inner bright emitter core for warm fade-in/out */}
              <ellipse
                cx={7.3}
                cy={10.5}
                rx={15.5}
                ry={14.5}
                fill={`url(#led-glow-${uid})`}
                opacity={isLit ? glowOpacity : 0}
                style={{ transition: "opacity 220ms ease-out" }}
                pointerEvents="none"
              />
              <ellipse
                cx={7.1}
                cy={11.5}
                rx={3.4}
                ry={4.5}
                fill="#ffffff"
                opacity={isLit ? 0.35 + visualLevel * 0.45 : 0}
                style={{ transition: "opacity 220ms ease-out" }}
                pointerEvents="none"
              />
            </g>

            {/* Burnt / Gosong overlay (> 25 mA) */}
            {isBurned && (
              <g pointerEvents="none">
                <path
                  d="M19 15L23 20L21 24M28 14L25 19"
                  stroke="#FB923C"
                  strokeWidth={1.6}
                  strokeLinecap="round"
                />
                <path
                  d="M18 4C16 1 21 -1 19 -3M28 3C26 0 31 -2 29 -4"
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  fill="none"
                />
                <rect x={2} y={-15} width={44} height={13} rx={4} fill="#DC2626" />
                <text x={24} y={-6} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#FFF">
                  GOSONG!
                </text>
              </g>
            )}
            {/* Non-color accessibility pill on LED */}
            {colorblindMode !== "off" && (
              <g pointerEvents="none">
                <rect
                  x={isLit ? 6 : 12}
                  y={-15}
                  width={isLit ? 36 : 24}
                  height={13}
                  rx={4}
                  fill={isLit ? "#0F172A" : "#334155"}
                  stroke="#F8FAFC"
                  strokeWidth={0.8}
                />
                <text
                  x={24}
                  y={-6}
                  textAnchor="middle"
                  fontSize={7.5}
                  fontWeight="bold"
                  fill="#F8FAFC"
                >
                  {`${colorKey === "hijau" ? "H" : colorKey === "kuning" ? "K" : "M"}${isLit ? "·ON" : ""}`}
                </text>
              </g>
            )}
            <text x={11} y={42} fontSize={7.5} fontWeight="bold" fill="#DC2626">+</text>
            <text x={35} y={42} fontSize={7.5} fontWeight="bold" fill="#64748B">-</text>
          </g>
        );
      }

      case "buzzer": {
        const active = simulation.buzzerStates[component.id]?.active ?? false;
        return (
          <g>
            {/* Wokwi acoustic buzzer scaled cleanly with leads to (16,48) & (48,48) */}
            <path d="M16 36v12" stroke="#EF4444" strokeWidth={2.5} strokeLinecap="round" />
            <path d="M48 36v12" stroke="#1E293B" strokeWidth={2.5} strokeLinecap="round" />
            {active && (
              <circle
                cx={32}
                cy={21}
                r={22}
                fill="none"
                stroke="#F59E0B"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            )}
            <g transform="translate(15, 4) scale(2.0)">
              <ellipse
                cx={8.5}
                cy={8.5}
                rx={8.15}
                ry={8.15}
                fill="#1a1a1a"
                stroke={isSelected ? "#2563EB" : "#000000"}
                strokeWidth={isSelected ? 1.1 : 0.7}
              />
              <circle cx={8.5} cy={8.5} r={6.35} fill="none" stroke="#333333" strokeWidth={0.35} />
              <circle cx={8.5} cy={8.5} r={4.35} fill="none" stroke="#333333" strokeWidth={0.35} />
              <circle cx={8.5} cy={8.5} r={1.37} fill="#cccccc" stroke="#000000" strokeWidth={0.25} />
            </g>
            {active && (
              <path
                d="M52 2c-5 0-6 1-6 1v4.09c-.15-.05-.33-.09-.5-.09-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5v-3.97c.73-.23 1.99-.44 4-.5v2.06c-.15-.05-.33-.09-.5-.09-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5v-5.5z"
                fill="#2563EB"
              />
            )}
            <text x={21} y={17} fontSize={8} fontWeight="bold" fill="#F8FAFC">+</text>
            <text
              x={32}
              y={59}
              textAnchor="middle"
              fontSize={7.5}
              fontWeight="bold"
              fill={active ? "#D97706" : "#64748B"}
            >
              {active ? "BEEP!" : "BUZZER"}
            </text>
          </g>
        );
      }

      case "diode-1n4007": {
        return (
          <g>
            <defs>
              <linearGradient id={`dio-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#475569" />
                <stop offset="0.3" stopColor="#1e293b" />
                <stop offset="1" stopColor="#0f172a" />
              </linearGradient>
            </defs>
            <line x1={16} y1={16} x2={80} y2={16} stroke="#94A3B8" strokeWidth={3} />
            <rect
              x={28}
              y={7}
              width={40}
              height={18}
              rx={3}
              fill={`url(#dio-${uid})`}
              stroke={isSelected ? "#2563EB" : "#475569"}
              strokeWidth={isSelected ? 2 : 1.2}
            />
            <rect x={60} y={7.5} width={5.5} height={17} fill="#E2E8F0" />
            <text x={48} y={32} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#64748B">
              1N4007
            </text>
          </g>
        );
      }

      case "transistor-2n2222": {
        const conducting =
          simulation.transistorStates[component.id]?.conducting ?? false;
        return (
          <g>
            <path d="M16 32v16 M32 32v16 M48 32v16" stroke="#94A3B8" strokeWidth={2.5} />
            <path
              d="M14 34V18A18 14 0 0 1 50 18V34Z"
              fill="#1E293B"
              stroke={isSelected ? "#2563EB" : conducting ? "#22C55E" : "#475569"}
              strokeWidth={isSelected ? 2.5 : 1.5}
            />
            <text x={32} y={22} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#F8FAFC">
              2N2222
            </text>
            <text x={32} y={30} textAnchor="middle" fontSize={7} fill="#94A3B8">
              E · B · C
            </text>
          </g>
        );
      }

      case "ic-74ls08":
      case "ic-74ls32":
      case "ic-74ls04":
      case "ic-74ls86": {
        const icState = simulation.icStates[component.id];
        const powered = icState?.powered ?? false;
        const gateLabel =
          component.type === "ic-74ls08"
            ? "74LS08 AND"
            : component.type === "ic-74ls32"
              ? "74LS32 OR"
              : component.type === "ic-74ls04"
                ? "74LS04 NOT"
                : "74LS86 XOR";

        return (
          <g>
            {/* All 14 gull-wing DIP pins in ONE <path> to keep DOM < 400 */}
            <path d={IC_GULL_PINS_PATH} fill="#CBD5E1" stroke="#64748B" strokeWidth={0.6} />
            {/* DIP-14 black epoxy body (never inverted) */}
            <rect
              x={8}
              y={22}
              width={112}
              height={36}
              rx={4}
              fill="#1E293B"
              stroke={isSelected ? "#2563EB" : "#334155"}
              strokeWidth={isSelected ? 2.5 : 1.5}
            />
            {/* Left U-notch */}
            <path d="M8 34A6 6 0 0 1 8 46Z" fill="#0F172A" stroke="#475569" strokeWidth={0.8} />
            {/* Pin 1 dot indicator at bottom-left */}
            <circle cx={12} cy={49.5} r={1.6} fill="#94A3B8" />
            {/* Top row pin numbers: 14 (VCC) .. 8 */}
            {[14, 13, 12, 11, 10, 9, 8].map((pinNum, idx) => (
              <text
                key={`t-${pinNum}`}
                x={16 + idx * 16}
                y={29}
                textAnchor="middle"
                fontSize={5.5}
                fontFamily="monospace"
                fontWeight={pinNum === 14 ? "bold" : "normal"}
                fill={pinNum === 14 ? "#FCA5A5" : "#94A3B8"}
              >
                {pinNum}
              </text>
            ))}
            {/* Bottom row pin numbers: 1 .. 7 (GND) */}
            {[1, 2, 3, 4, 5, 6, 7].map((pinNum, idx) => (
              <text
                key={`b-${pinNum}`}
                x={16 + idx * 16}
                y={55}
                textAnchor="middle"
                fontSize={5.5}
                fontFamily="monospace"
                fontWeight={pinNum === 7 ? "bold" : "normal"}
                fill={pinNum === 7 ? "#7DD3FC" : "#94A3B8"}
              >
                {pinNum}
              </text>
            ))}
            <text x={66} y={39.5} textAnchor="middle" fontSize={9} fontFamily="monospace" fontWeight="bold" fill="#F8FAFC">
              {gateLabel}
            </text>
            <text x={66} y={47.5} textAnchor="middle" fontSize={6.8} fill={powered ? "#4ADE80" : "#FBBF24"}>
              {powered ? "VCC OK" : "Cek Pin 14/7"}
            </text>
          </g>
        );
      }

      case "avo-probe": {
        const avo =
          simulation.avometerStates?.[component.id] ?? simulation.avometer;
        const activeMode = component.props.avometerMode ?? avo?.mode ?? avometerMode;
        const dialDeg =
          activeMode === "VDC" ? -42 : activeMode === "mADC" ? 0 : 42;
        const lcdFill =
          avo.status === "overload"
            ? "#FCA5A5"
            : avo.status === "power-on-warning"
              ? "#FDE68A"
              : "#C3D3BC";
        const lcdText =
          avo.status === "overload"
            ? "OVER!"
            : avo.status === "power-on-warning"
              ? "DAYA!"
              : avo.displayValue;
        const modeShort =
          activeMode === "VDC" ? "V DC" : activeMode === "mADC" ? "mA" : "Ω";

        return (
          <g>
            {/* Outer yellow rubber multimeter holster */}
            <rect
              x={6}
              y={4}
              width={100}
              height={152}
              rx={12}
              fill="#F59E0B"
              stroke={isSelected ? "#2563EB" : "#B45309"}
              strokeWidth={isSelected ? 2.5 : 1.4}
            />
            {avoIndex !== undefined && (
              <g>
                <rect
                  x={35}
                  y={-5}
                  width={42}
                  height={15}
                  rx={7.5}
                  fill="#1A73E8"
                  stroke="#FFFFFF"
                  strokeWidth={1.2}
                />
                <text
                  x={56}
                  y={5}
                  textAnchor="middle"
                  fontSize={8}
                  fontFamily="monospace"
                  fontWeight="bold"
                  fill="#FFFFFF"
                >
                  AVO {avoIndex}
                </text>
              </g>
            )}
            {/* Inner dark charcoal bezel */}
            <rect
              x={13}
              y={11}
              width={86}
              height={138}
              rx={8}
              fill="#3F3F46"
              stroke="#27272A"
              strokeWidth={1}
            />
            {/* Recessed monochrome digital LCD */}
            <rect
              x={20}
              y={17}
              width={72}
              height={28}
              rx={4}
              fill={lcdFill}
              stroke="#18181B"
              strokeWidth={1.2}
            />
            <text
              x={24}
              y={26}
              fontSize={6.5}
              fontWeight="bold"
              fill="#334155"
            >
              {modeShort}
            </text>
            <text
              x={88}
              y={39}
              textAnchor="end"
              fontSize={lcdText.length > 5 ? 11.5 : 14}
              fontFamily="monospace"
              fontWeight="bold"
              fill="#0F172A"
            >
              {lcdText}
            </text>

            {/* 4 mini colored key pills below LCD */}
            <rect x={21} y={49} width={14} height={5.5} rx={1.5} fill="#F59E0B" />
            <path
              d="M39 49h14a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1-1.5 1.5H39a1.5 1.5 0 0 1-1.5-1.5V50.5A1.5 1.5 0 0 1 39 49Zm19 0h14a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1-1.5 1.5H58a1.5 1.5 0 0 1-1.5-1.5V50.5A1.5 1.5 0 0 1 58 49Z"
              fill="#27272A"
            />
            <rect x={77} y={49} width={14} height={5.5} rx={1.5} fill="#DC2626" />

            {/* Interactive Rotary Selector Dial (V / mA / Ω) */}
            <g data-actuator="avo-dial" data-avo-mode="VDC" className="cursor-pointer">
              <circle cx={31} cy={71} r={10} fill="transparent" />
              <text
                x={30}
                y={73}
                textAnchor="middle"
                fontSize={8}
                fontWeight="bold"
                fill={activeMode === "VDC" ? "#FACC15" : "#CBD5E1"}
              >
                V
              </text>
            </g>
            <g data-actuator="avo-dial" data-avo-mode="mADC" className="cursor-pointer">
              <circle cx={56} cy={63} r={9} fill="transparent" />
              <text
                x={56}
                y={65}
                textAnchor="middle"
                fontSize={7.5}
                fontWeight="bold"
                fill={activeMode === "mADC" ? "#FACC15" : "#CBD5E1"}
              >
                mA
              </text>
            </g>
            <g data-actuator="avo-dial" data-avo-mode="OHM" className="cursor-pointer">
              <circle cx={81} cy={71} r={10} fill="transparent" />
              <text
                x={82}
                y={73}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight="bold"
                fill={activeMode === "OHM" ? "#FACC15" : "#CBD5E1"}
              >
                Ω
              </text>
            </g>

            {/* Center rotary knob (click cycles mode; drag moves multimeter) */}
            <g data-actuator="avo-dial" data-avo-mode="next" className="cursor-pointer">
              <circle cx={56} cy={90} r={19} fill="#27272A" stroke="#18181B" strokeWidth={1.2} />
              <circle cx={56} cy={90} r={15} fill="#52525B" stroke="#71717A" strokeWidth={0.8} />
              <g transform={`translate(56, 90) rotate(${dialDeg})`}>
                <rect x={-2.5} y={-13} width={5} height={26} rx={2} fill="#27272A" />
                <rect x={-1.5} y={-12} width={3} height={6} rx={1} fill="#FACC15" />
              </g>
            </g>

            {/* Decorative left 10A/mA jacks + active COM & + jacks */}
            <path
              d="M28 131a5 5 0 1 0 .01 0ZM46 131a5 5 0 1 0 .01 0Z"
              fill="#09090B"
              stroke="#52525B"
              strokeWidth={1.2}
            />
            <text x={64} y={125} textAnchor="middle" fontSize={7} fontWeight="bold" fill="#CBD5E1">
              COM
            </text>
            <text x={84} y={125} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#FCA5A5">
              +
            </text>
            <circle cx={64} cy={138} r={6.5} fill="#0F172A" stroke="#94A3B8" strokeWidth={1.3} />
            <circle cx={84} cy={138} r={6.5} fill="#DC2626" stroke="#FCA5A5" strokeWidth={1.3} />
          </g>
        );
      }

      case "oscilloscope": {
        const reading = simulation.oscilloscopeStates?.[component.id];
        const ch1V = reading?.ch1Voltage ?? null;
        const ch2V = reading?.ch2Voltage ?? null;
        const ch1Y = ch1V !== null ? 58 - Math.min(34, Math.max(0, (ch1V / 5.5) * 30)) : 52;
        const ch2Y = ch2V !== null ? 62 - Math.min(34, Math.max(0, (ch2V / 5.5) * 30)) : 60;

        return (
          <g>
            {/* Outer compact dark instrument enclosure */}
            <rect
              x={2}
              y={2}
              width={124}
              height={108}
              rx={10}
              fill="#1E2229"
              stroke={isSelected ? "#2563EB" : "#3C4043"}
              strokeWidth={isSelected ? 2.5 : 1.4}
            />
            <text
              x={11}
              y={13.5}
              fontSize={6.5}
              fontFamily="monospace"
              fontWeight="bold"
              fill="#9AA0A6"
              letterSpacing="0.06em"
            >
              MINI SCOPE 2CH
            </text>
            <circle
              cx={113}
              cy={11}
              r={2.5}
              fill={ch1V !== null || ch2V !== null ? "#34A853" : "#5F6368"}
            />

            {/* Recessed dark phosphor grid screen */}
            <rect
              x={10}
              y={18}
              width={108}
              height={52}
              rx={5}
              fill="#0B1318"
              stroke="#28323B"
              strokeWidth={1}
            />
            <line x1={12} y1={35} x2={116} y2={35} stroke="#1D2B36" strokeWidth={0.7} strokeDasharray="2 2" />
            <line x1={12} y1={52} x2={116} y2={52} stroke="#1D2B36" strokeWidth={0.7} strokeDasharray="2 2" />
            <line x1={46} y1={20} x2={46} y2={68} stroke="#1D2B36" strokeWidth={0.7} strokeDasharray="2 2" />
            <line x1={82} y1={20} x2={82} y2={68} stroke="#1D2B36" strokeWidth={0.7} strokeDasharray="2 2" />

            {/* Stylized live CH1 & CH2 traces */}
            <path
              d={
                ch1V !== null
                  ? `M13 ${ch1Y} L34 ${ch1Y} L36 ${Math.max(24, ch1Y - 6)} L58 ${Math.max(24, ch1Y - 6)} L60 ${ch1Y} L115 ${ch1Y}`
                  : "M13 44 L115 44"
              }
              fill="none"
              stroke="#F59E0B"
              strokeWidth={1.7}
              strokeOpacity={ch1V !== null ? 0.95 : 0.35}
              strokeLinecap="round"
            />
            <path
              d={
                ch2V !== null
                  ? `M13 ${ch2Y} L46 ${ch2Y} L48 ${Math.max(26, ch2Y - 5)} L78 ${Math.max(26, ch2Y - 5)} L80 ${ch2Y} L115 ${ch2Y}`
                  : "M13 54 L115 54"
              }
              fill="none"
              stroke="#10B981"
              strokeWidth={1.7}
              strokeOpacity={ch2V !== null ? 0.95 : 0.35}
              strokeLinecap="round"
            />

            {/* Compact live CH1 / CH2 voltage badges */}
            <text x={14} y={81} fontSize={7.2} fontFamily="monospace" fontWeight="bold" fill="#FBBF24">
              {ch1V !== null ? `1:${ch1V.toFixed(1)}V` : "1:--"}
            </text>
            <text x={114} y={81} textAnchor="end" fontSize={7.2} fontFamily="monospace" fontWeight="bold" fill="#34D399">
              {ch2V !== null ? `2:${ch2V.toFixed(1)}V` : "2:--"}
            </text>

            {/* Bottom probe jacks at x=32,y=96 and x=96,y=96 */}
            <circle cx={32} cy={96} r={7} fill="#0F172A" stroke="#F59E0B" strokeWidth={1.6} />
            <circle cx={96} cy={96} r={7} fill="#0F172A" stroke="#10B981" strokeWidth={1.6} />
          </g>
        );
      }

      case "arduino-uno": {
        const powered = masterPowerOn && component.props.enabled !== false;
        const d13Mode = component.props.gpioModes?.d13 ?? "OUTPUT";
        const d13Pwm = component.props.pwmOutputs?.d13;
        const d13High =
          powered &&
          d13Mode === "OUTPUT" &&
          (d13Pwm !== undefined
            ? d13Pwm > 0.05
            : (component.props.gpioOutputs?.d13 ?? true));
        const topHeaders = [
          { x: 64, label: "GND" },
          { x: 80, label: "13" },
          { x: 96, label: "12" },
          { x: 112, label: "11" },
          { x: 128, label: "10" },
          { x: 144, label: "9~" },
          { x: 160, label: "8" },
          { x: 176, label: "7" },
          { x: 192, label: "6" },
          { x: 208, label: "5" },
          { x: 224, label: "3" },
        ];
        const botHeaders = [
          { x: 80, label: "3V3" },
          { x: 96, label: "5V" },
          { x: 112, label: "GND" },
          { x: 160, label: "A0" },
          { x: 176, label: "A1" },
          { x: 192, label: "A2" },
          { x: 208, label: "A3" },
        ];
        return (
          <g>
            {/* Arduino Teal PCB Body */}
            <path
              d="M14 6 H224 L236 18 V144 L226 154 H14 C8 154 6 150 6 144 V14 C6 8 10 6 14 6 Z"
              fill="#00878F"
              stroke={isSelected ? "#FEF08A" : "#005E63"}
              strokeWidth={isSelected ? 2.5 : 1.5}
            />
            {/* Silver USB Type-B Connector */}
            <rect x={-2} y={24} width={34} height={42} rx={3} fill="#CBD5E1" stroke="#64748B" strokeWidth={1.2} />
            <rect x={2} y={31} width={22} height={28} rx={2} fill="#94A3B8" />
            {/* DC Barrel Power Jack */}
            <rect x={0} y={102} width={36} height={36} rx={3} fill="#1E293B" stroke="#0F172A" strokeWidth={1.2} />
            <circle cx={12} cy={120} r={7} fill="#0F172A" stroke="#475569" strokeWidth={1.2} />
            {/* ATmega328P DIP Chip */}
            <rect x={102} y={90} width={96} height={28} rx={3} fill="#1E293B" stroke="#334155" strokeWidth={1} />
            <text x={150} y={107} textAnchor="middle" fontSize={7.5} fontFamily="monospace" fontWeight="bold" fill="#94A3B8">
              ATMEGA328P
            </text>
            {/* Voltage Regulator & Crystal */}
            <rect x={54} y={106} width={20} height={18} rx={2} fill="#1E293B" />
            <rect x={54} y={62} width={24} height={10} rx={4} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={0.8} />
            {/* Header strips */}
            <rect x={56} y={9} width={176} height={14} rx={2} fill="#1E293B" />
            <rect x={72} y={137} width={48} height={14} rx={2} fill="#1E293B" />
            <rect x={152} y={137} width={64} height={14} rx={2} fill="#1E293B" />

            {topHeaders.map((h) => (
              <text key={h.x} x={h.x} y={33} textAnchor="middle" fontSize={6.5} fontFamily="monospace" fontWeight="bold" fill="#E0F2FE">
                {h.label}
              </text>
            ))}
            {botHeaders.map((h) => (
              <text key={h.x} x={h.x} y={133} textAnchor="middle" fontSize={6.5} fontFamily="monospace" fontWeight="bold" fill="#E0F2FE">
                {h.label}
              </text>
            ))}

            {/* Board Title + Clickable Power Toggle Pill */}
            <text x={132} y={64} textAnchor="middle" fontSize={10.5} fontFamily="monospace" fontWeight="bold" fill="#FFFFFF" letterSpacing="0.06em">
              ARDUINO UNO R3
            </text>
            <g data-actuator="supply-power" className="cursor-pointer">
              <rect
                x={190}
                y={48}
                width={38}
                height={17}
                rx={8.5}
                fill={powered ? "#16A34A" : "#334155"}
                stroke="#FFFFFF"
                strokeOpacity={0.5}
                strokeWidth={1}
              />
              <text x={209} y={59.5} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#FFFFFF">
                {powered ? "USB ON" : "OFF"}
              </text>
            </g>

            {/* Onboard ON & L (D13) LEDs */}
            <circle cx={196} cy={78} r={3.5} fill={powered ? "#4ADE80" : "#14532D"} />
            <text x={204} y={80.5} fontSize={6.5} fontFamily="monospace" fontWeight="bold" fill="#E0F2FE">ON</text>
            <circle cx={84} cy={46} r={3.5} fill={d13High ? "#FBBF24" : "#451A03"} />
            <text x={92} y={48.5} fontSize={6.5} fontFamily="monospace" fontWeight="bold" fill="#E0F2FE">L</text>
          </g>
        );
      }

      case "esp32-devkit": {
        const powered = masterPowerOn && component.props.enabled !== false;
        const d2Mode = component.props.gpioModes?.gpio2 ?? "OUTPUT";
        const d2Pwm = component.props.pwmOutputs?.gpio2;
        const d2High =
          powered &&
          d2Mode === "OUTPUT" &&
          (d2Pwm !== undefined
            ? d2Pwm > 0.05
            : (component.props.gpioOutputs?.gpio2 ?? true));
        const topPins = [
          { x: 48, label: "3V3" },
          { x: 64, label: "GND" },
          { x: 80, label: "D2" },
          { x: 96, label: "D4" },
          { x: 112, label: "D5" },
          { x: 128, label: "18~" },
          { x: 144, label: "19" },
          { x: 160, label: "21" },
          { x: 176, label: "22" },
          { x: 192, label: "23" },
        ];
        const botPins = [
          { x: 48, label: "5V" },
          { x: 64, label: "GND" },
          { x: 80, label: "13" },
          { x: 96, label: "14" },
          { x: 112, label: "25" },
          { x: 128, label: "26" },
          { x: 144, label: "27" },
          { x: 160, label: "32" },
          { x: 176, label: "33" },
          { x: 192, label: "34" },
        ];
        return (
          <g>
            {/* Dark Matte PCB */}
            <rect
              x={8}
              y={4}
              width={196}
              height={104}
              rx={7}
              fill="#1E2229"
              stroke={isSelected ? "#FEF08A" : "#3C4043"}
              strokeWidth={isSelected ? 2.5 : 1.5}
            />
            {/* Micro-USB Port on right */}
            <rect x={190} y={43} width={16} height={26} rx={2} fill="#CBD5E1" stroke="#64748B" strokeWidth={1} />
            {/* Gold PCB Wi-Fi Antenna Area on left */}
            <path
              d="M14 40 h14 v6 h-8 v6 h8 v6 h-8 v6 h8"
              fill="none"
              stroke="#F59E0B"
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            {/* ESP-WROOM-32 Metal RF Shield */}
            <rect
              x={38}
              y={32}
              width={66}
              height={48}
              rx={3}
              fill="#CBD5E1"
              stroke="#64748B"
              strokeWidth={1.2}
            />
            <text x={71} y={53} textAnchor="middle" fontSize={7} fontFamily="monospace" fontWeight="bold" fill="#1E293B">
              ESP-WROOM-32
            </text>
            <text x={71} y={64} textAnchor="middle" fontSize={6} fontFamily="monospace" fill="#475569">
              Wi-Fi + BLE
            </text>

            {/* EN / BOOT micro buttons */}
            <rect x={116} y={64} width={14} height={11} rx={2} fill="#475569" />
            <rect x={116} y={37} width={14} height={11} rx={2} fill="#475569" />

            {/* Power Toggle Pill */}
            <g data-actuator="supply-power" className="cursor-pointer">
              <rect
                x={140}
                y={47}
                width={40}
                height={17}
                rx={8.5}
                fill={powered ? "#1A73E8" : "#334155"}
                stroke="#FFFFFF"
                strokeOpacity={0.4}
                strokeWidth={1}
              />
              <text x={160} y={58.5} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#FFFFFF">
                {powered ? "3.3V ON" : "OFF"}
              </text>
            </g>

            {/* PWR Red LED & GPIO2 Blue LED */}
            <circle cx={146} cy={38} r={3} fill={powered ? "#EF4444" : "#450A0A"} />
            <circle cx={162} cy={38} r={3} fill={d2High ? "#38BDF8" : "#0C4A6E"} />

            {/* Pin Labels */}
            {topPins.map((p) => (
              <text key={p.x} x={p.x} y={29} textAnchor="middle" fontSize={6} fontFamily="monospace" fontWeight="bold" fill="#E2E8F0">
                {p.label}
              </text>
            ))}
            {botPins.map((p) => (
              <text key={p.x} x={p.x} y={88} textAnchor="middle" fontSize={6} fontFamily="monospace" fontWeight="bold" fill="#E2E8F0">
                {p.label}
              </text>
            ))}
          </g>
        );
      }

      case "servo-sg90": {
        const sState = simulation.servoStates?.[component.id];
        const powered = Boolean(sState?.powered);
        const angle = powered
          ? (sState?.angle ?? 90)
          : Math.max(0, Math.min(180, component.props.servoAngleOverride ?? 90));
        return (
          <g>
            {/* 3-color ribbon wire stubs down to (32,80), (48,80), (64,80) */}
            <line x1={32} y1={66} x2={32} y2={80} stroke="#78350F" strokeWidth={3} strokeLinecap="round" />
            <line x1={48} y1={66} x2={48} y2={80} stroke="#DC2626" strokeWidth={3} strokeLinecap="round" />
            <line x1={64} y1={66} x2={64} y2={80} stroke="#F59E0B" strokeWidth={3} strokeLinecap="round" />

            {/* SG90 Translucent Blue Mounting Ears & Body */}
            <rect x={8} y={32} width={80} height={10} rx={3} fill="#1D4ED8" stroke="#1E3A8A" strokeWidth={1} />
            <rect
              x={18}
              y={18}
              width={60}
              height={49}
              rx={5}
              fill="#2563EB"
              stroke={isSelected ? "#FEF08A" : "#1E40AF"}
              strokeWidth={isSelected ? 2.5 : 1.4}
            />
            <rect x={22} y={47} width={52} height={14} rx={2} fill="#1D4ED8" />
            <text x={48} y={57} textAnchor="middle" fontSize={7.5} fontFamily="monospace" fontWeight="bold" fill="#FFFFFF">
              SG90 · {powered ? `${angle}°` : "OFF"}
            </text>

            {/* Gearbox & Rotating Servo Horn */}
            <circle cx={60} cy={30} r={12} fill="#1E40AF" stroke="#60A5FA" strokeWidth={1} />
            <g transform="translate(60, 30)">
              <motion.g
                initial={false}
                animate={{ rotate: angle - 90 }}
                transition={GENTLE_SPRING}
                style={{ transformOrigin: "0px 0px" }}
              >
                <path
                  d="M-6 2 L-4 -24 A4 4 0 0 1 4 -24 L6 2 A6 6 0 1 1 -6 2 Z"
                  fill="#F8FAFC"
                  stroke="#94A3B8"
                  strokeWidth={1.1}
                />
                <circle cx={0} cy={-18} r={1.6} fill="#64748B" />
                <circle cx={0} cy={-11} r={1.6} fill="#64748B" />
                <circle cx={0} cy={0} r={3.5} fill="#CBD5E1" stroke="#475569" strokeWidth={0.8} />
              </motion.g>
            </g>
          </g>
        );
      }

      case "rgb-led": {
        const st = simulation.rgbLedStates?.[component.id];
        const rBright = st && !st.isBurned ? Math.min(1, st.rMa / 12) : 0;
        const gBright = st && !st.isBurned ? Math.min(1, st.gMa / 12) : 0;
        const bBright = st && !st.isBurned ? Math.min(1, st.bMa / 12) : 0;
        const rVal = Math.round(rBright * 255);
        const gVal = Math.round(gBright * 255);
        const bVal = Math.round(bBright * 255);
        const lit = rVal + gVal + bVal > 12;
        const rgbCss = lit ? `rgb(${rVal}, ${gVal}, ${bVal})` : "#E2E8F0";

        return (
          <g>
            {/* 4 Leads down to (16,48), (32,48), (48,48), (64,48) */}
            <line x1={16} y1={32} x2={16} y2={48} stroke="#EF4444" strokeWidth={2.2} />
            <line x1={32} y1={32} x2={32} y2={48} stroke="#334155" strokeWidth={2.6} />
            <line x1={48} y1={32} x2={48} y2={48} stroke="#22C55E" strokeWidth={2.2} />
            <line x1={64} y1={32} x2={64} y2={48} stroke="#3B82F6" strokeWidth={2.2} />

            {lit && (
              <circle cx={40} cy={20} r={22} fill={rgbCss} opacity={0.32} pointerEvents="none" />
            )}
            {/* Diffused 5mm Dome */}
            <path
              d="M24 30 V19 A16 16 0 0 1 56 19 V30 Z"
              fill={st?.isBurned ? "#1E293B" : rgbCss}
              fillOpacity={lit ? 0.92 : 0.65}
              stroke={isSelected ? "#2563EB" : "#64748B"}
              strokeWidth={isSelected ? 2.2 : 1.2}
            />
            <rect x={21} y={29} width={38} height={5} rx={2} fill="#CBD5E1" stroke="#64748B" strokeWidth={0.8} />
            <text x={40} y={59} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#64748B">
              {st?.isBurned ? "GOSONG" : "RGB LED"}
            </text>
          </g>
        );
      }

      case "ldr": {
        const level = component.props.lightLevel ?? 0.5;
        const ohms = getLdrResistance(level);
        const warmTint = level > 0.65 ? "#FEF08A" : level < 0.35 ? "#94A3B8" : "#FDE68A";
        return (
          <g>
            {/* 2 Pins at (16,32) & (48,32) */}
            <line x1={16} y1={24} x2={16} y2={32} stroke="#94A3B8" strokeWidth={2.4} />
            <line x1={48} y1={24} x2={48} y2={32} stroke="#94A3B8" strokeWidth={2.4} />
            <g data-actuator="ldr-cycle" className="cursor-pointer">
              <ellipse
                cx={32}
                cy={16}
                rx={18}
                ry={11}
                fill={warmTint}
                stroke={isSelected ? "#2563EB" : "#B45309"}
                strokeWidth={isSelected ? 2.2 : 1.4}
              />
              {/* Serpentine Cadmium-Sulfide trace */}
              <path
                d="M19 14 Q23 10 27 14 T35 14 T45 14 M19 18 Q23 22 27 18 T35 18 T45 18"
                fill="none"
                stroke="#B91C1C"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
              {level > 0.6 && (
                <g stroke="#F59E0B" strokeWidth={1.3} strokeLinecap="round">
                  <line x1={22} y1={2} x2={25} y2={5} />
                  <line x1={32} y1={1} x2={32} y2={4} />
                  <line x1={42} y1={2} x2={39} y2={5} />
                </g>
              )}
            </g>
            <text x={32} y={44} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#64748B">
              LDR {formatOhms(ohms)}
            </text>
          </g>
        );
      }

      case "capacitor": {
        const capState = simulation.capacitorStates?.[component.id];
        const uf = component.props.capacitanceUf ?? 100;
        const isRev = Boolean(capState?.isReversed);
        return (
          <g>
            {/* Pins at (16,48) + and (32,48) - */}
            <line x1={16} y1={38} x2={16} y2={48} stroke="#94A3B8" strokeWidth={2.4} />
            <line x1={32} y1={38} x2={32} y2={48} stroke="#94A3B8" strokeWidth={2.4} />
            <rect
              x={10}
              y={8}
              width={28}
              height={32}
              rx={5}
              fill={isRev ? "#991B1B" : "#1E3A8A"}
              stroke={isSelected ? "#FEF08A" : "#0F172A"}
              strokeWidth={isSelected ? 2.2 : 1.2}
            />
            {/* Silver top aluminum vent cap */}
            <ellipse cx={24} cy={9} rx={13} ry={3.5} fill="#CBD5E1" stroke="#64748B" strokeWidth={0.8} />
            {/* White polarity (-) stripe on right */}
            <rect x={30} y={12} width={5} height={27} rx={1} fill="#E2E8F0" opacity={0.9} />
            <text x={32.5} y={24} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#0F172A">-</text>
            <text x={19} y={27} textAnchor="middle" fontSize={7} fontWeight="bold" fill="#FFFFFF">
              {uf}µF
            </text>
            <text x={24} y={60} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill={isRev ? "#EF4444" : "#64748B"}>
              {isRev ? "TERBALIK!" : capState ? `${capState.voltage.toFixed(1)}V` : `${uf} µF`}
            </text>
          </g>
        );
      }

      case "dc-motor": {
        const mState = simulation.motorStates?.[component.id];
        const dir = mState?.direction ?? 0;
        const speed = mState?.speed ?? 0;
        const durSec = speed > 0 ? Math.max(0.28, 1.4 - speed * 1.05) : 0;
        return (
          <g>
            {/* Pins at (24,64) + and (56,64) - */}
            <line x1={24} y1={52} x2={24} y2={64} stroke="#EF4444" strokeWidth={2.6} />
            <line x1={56} y1={52} x2={56} y2={64} stroke="#1E293B" strokeWidth={2.6} />
            {/* Cylindrical Metallic Body */}
            <circle
              cx={40}
              cy={32}
              r={24}
              fill="#CBD5E1"
              stroke={isSelected ? "#2563EB" : "#64748B"}
              strokeWidth={isSelected ? 2.5 : 1.6}
            />
            <circle cx={40} cy={32} r={19} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={1} />
            {/* Animated Spinning Rotor Hub / Propeller */}
            <g transform="translate(40, 32)">
              <g>
                {dir !== 0 && durSec > 0 && (
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from={dir === 1 ? "0 0 0" : "360 0 0"}
                    to={dir === 1 ? "360 0 0" : "0 0 0"}
                    dur={`${durSec.toFixed(2)}s`}
                    repeatCount="indefinite"
                  />
                )}
                <rect x={-14} y={-2.5} width={28} height={5} rx={2.5} fill="#F59E0B" stroke="#B45309" strokeWidth={0.8} />
                <rect x={-2.5} y={-14} width={5} height={28} rx={2.5} fill="#F59E0B" stroke="#B45309" strokeWidth={0.8} />
                <circle cx={0} cy={0} r={4.5} fill="#334155" stroke="#F8FAFC" strokeWidth={1} />
              </g>
            </g>
            <text x={40} y={76} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#64748B">
              {dir === 0 ? "MOTOR DC" : `${dir === 1 ? "CW" : "CCW"} ${Math.abs(mState?.voltage ?? 0).toFixed(1)}V`}
            </text>
          </g>
        );
      }

      case "seven-segment": {
        const segState = simulation.sevenSegStates?.[component.id];
        const s = segState?.segments;
        const segColor = (val: number | undefined) => {
          const b = val ?? 0;
          return b > 0.05 ? "#EF4444" : "#334155";
        };
        const segOpacity = (val: number | undefined) =>
          val && val > 0.05 ? Math.max(0.35, Math.min(1, val)) : 0.55;

        return (
          <g>
            {/* Top pins y=16, Bottom pins y=64 straddling breadboard */}
            <path
              d="M16 16v8 M32 16v8 M48 16v8 M64 16v8 M16 56v8 M32 56v8 M48 56v8 M64 56v8"
              stroke="#94A3B8"
              strokeWidth={2}
            />
            <rect
              x={10}
              y={22}
              width={60}
              height={36}
              rx={5}
              fill="#111827"
              stroke={isSelected ? "#2563EB" : "#374151"}
              strokeWidth={isSelected ? 2.4 : 1.3}
            />
            {/* 7 crisp bars inside (28..52 x 26..54) */}
            <g strokeLinecap="round" strokeWidth={2.8}>
              {/* a (top) */}
              <line x1={33} y1={27} x2={47} y2={27} stroke={segColor(s?.a)} strokeOpacity={segOpacity(s?.a)} />
              {/* b (top-right) */}
              <line x1={48} y1={28.5} x2={48} y2={38.5} stroke={segColor(s?.b)} strokeOpacity={segOpacity(s?.b)} />
              {/* c (bot-right) */}
              <line x1={48} y1={41.5} x2={48} y2={51.5} stroke={segColor(s?.c)} strokeOpacity={segOpacity(s?.c)} />
              {/* d (bottom) */}
              <line x1={33} y1={53} x2={47} y2={53} stroke={segColor(s?.d)} strokeOpacity={segOpacity(s?.d)} />
              {/* e (bot-left) */}
              <line x1={32} y1={41.5} x2={32} y2={51.5} stroke={segColor(s?.e)} strokeOpacity={segOpacity(s?.e)} />
              {/* f (top-left) */}
              <line x1={32} y1={28.5} x2={32} y2={38.5} stroke={segColor(s?.f)} strokeOpacity={segOpacity(s?.f)} />
              {/* g (middle) */}
              <line x1={33} y1={40} x2={47} y2={40} stroke={segColor(s?.g)} strokeOpacity={segOpacity(s?.g)} />
            </g>
            <circle cx={56} cy={53} r={1.8} fill="#334155" />
          </g>
        );
      }

      case "ultrasonic-hcsr04": {
        const distCm = component.props.distanceCm ?? 50;
        return (
          <g>
            {/* 4 Header pins down to (16,48)..(64,48) */}
            <path d="M16 40v8 M32 40v8 M48 40v8 M64 40v8" stroke="#94A3B8" strokeWidth={2.2} />
            <rect
              x={4}
              y={8}
              width={72}
              height={34}
              rx={5}
              fill="#1D4ED8"
              stroke={isSelected ? "#FEF08A" : "#1E40AF"}
              strokeWidth={isSelected ? 2.3 : 1.3}
            />
            {/* Dual Ultrasonic Transducer Cans */}
            <circle cx={21} cy={25} r={11.5} fill="#E2E8F0" stroke="#64748B" strokeWidth={1.3} />
            <circle cx={21} cy={25} r={7.5} fill="#475569" stroke="#94A3B8" strokeWidth={0.8} />
            <circle cx={59} cy={25} r={11.5} fill="#E2E8F0" stroke="#64748B" strokeWidth={1.3} />
            <circle cx={59} cy={25} r={7.5} fill="#475569" stroke="#94A3B8" strokeWidth={0.8} />
            {/* Center Crystal */}
            <rect x={36} y={13} width={8} height={4} rx={2} fill="#CBD5E1" />
            <text x={40} y={59} textAnchor="middle" fontSize={7.5} fontWeight="bold" fill="#64748B">
              {distCm} cm
            </text>
          </g>
        );
      }

      default:
        return null;
    }
  };

  return (
    <g
      transform={`translate(${component.x}, ${component.y})`}
      onPointerDown={(e) => onSelectAndDragStart(component.id, component.x, component.y, e)}
      className="group cursor-grab active:cursor-grabbing"
    >
      <motion.g
        initial={false}
        animate={{ x: pivotX, y: pivotY, rotate: targetDeg }}
        transition={SNAPPY_SPRING}
        style={{ transformOrigin: "0px 0px" }}
      >
        <g transform={`translate(${-width / 2}, ${-height / 2})`}>
        {snapPulseToken ? (
          <motion.g
            key={snapPulseToken}
            initial={{ scale: 1.08 }}
            animate={{ scale: [1.08, 0.96, 1] }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: `${width / 2}px ${height / 2}px` }}
          >
            {renderBody()}
          </motion.g>
        ) : (
          renderBody()
        )}

        {/* Hover Polarity / Pinout Indicators for polarized components & transistors */}
        {(component.type === "led" ||
          component.type === "diode-1n4007" ||
          component.type === "buzzer" ||
          component.type === "transistor-2n2222") && (
          <g className="pointer-events-none opacity-0 transition-opacity duration-150 group-hover:opacity-100">
            {def.pins.map((pin) => {
              const badge =
                pin.id === "a" || pin.id === "pos"
                  ? "+"
                  : pin.id === "k" || pin.id === "neg"
                    ? "−"
                    : pin.id.toUpperCase();
              const bg =
                badge === "+"
                  ? "#D93025"
                  : badge === "−"
                    ? "#202124"
                    : "#1A73E8";
              return (
                <g
                  key={`pol-${pin.id}`}
                  transform={`translate(${pin.x}, ${pin.y + 13})`}
                >
                  <circle cx={0} cy={0} r={6.5} fill={bg} stroke="#FFFFFF" strokeWidth={1} />
                  <text
                    x={0}
                    y={3}
                    textAnchor="middle"
                    fontSize={8}
                    fontWeight="bold"
                    fontFamily="monospace"
                    fill="#FFFFFF"
                  >
                    {badge}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Interactive Pin Hit Targets */}
        {def.pins.map((pin) => {
          const isPending =
            pendingWireStart?.kind === "pin" &&
            pendingWireStart.componentId === component.id &&
            pendingWireStart.pinId === pin.id;

          const icState = simulation.icStates[component.id];
          const logicBit = icState?.pinStates[pin.id];

          return (
            <g
              key={pin.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                onPinClick(component.id, pin.id, e);
              }}
              onPointerEnter={() => {
                if (component.type.startsWith("ic-74ls") || pin.description) {
                  const vStr =
                    icState?.pinVoltages[pin.id] !== undefined
                      ? ` • ${icState.pinVoltages[pin.id].toFixed(2)}V (${logicBit === 1 ? "HIGH" : logicBit === 0 ? "LOW" : "Hi-Z"})`
                      : "";
                  const wp = getPinWorldCoords(component, def, pin);
                  onPinHover({
                    title: `${def.shortName} — ${pin.label}`,
                    detail: `${pin.description ?? pin.id}${vStr}`,
                    x: wp.x,
                    y: wp.y,
                  });
                }
              }}
              onPointerLeave={() => onPinHover(null)}
              className="cursor-crosshair"
            >
              <circle
                cx={pin.x}
                cy={pin.y}
                r={isPending ? 5.5 : 3.6}
                fill={
                  isPending
                    ? "#FACC15"
                    : logicBit === 1
                      ? "#22C55E"
                      : logicBit === 0
                        ? "#64748B"
                        : pin.role === "power"
                          ? "#EF4444"
                          : pin.role === "ground"
                            ? "#1E293B"
                            : "#94A3B8"
                }
                stroke={isPending ? "#2563EB" : "#FFFFFF"}
                strokeWidth={isPending ? 2 : 1}
              />
            </g>
          );
        })}
        </g>
      </motion.g>
    </g>
  );
});
