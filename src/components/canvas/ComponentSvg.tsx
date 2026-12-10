"use client";

/*
 * SVG visual artwork for LED, Resistor, Push Button, Slide Switch, Buzzer,
 * and Potentiometer is adapted from Wokwi Elements (MIT License,
 * Copyright (c) 2020 Uri Shaked — https://github.com/wokwi/wokwi-elements).
 */

import React from "react";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { formatOhms, getResistorColorBands } from "@/lib/resistorColors";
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
  isSelected: boolean;
  pendingWireStart: WireAnchor | null;
  onSelectAndDragStart: (e: React.PointerEvent<SVGGElement>) => void;
  onPinClick: (e: React.MouseEvent | React.PointerEvent, pinId: string) => void;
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
  isSelected,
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

  let rotTransform = "";
  if (rotation === 90) {
    rotTransform = `translate(${height}, 0) rotate(90)`;
  } else if (rotation === 180) {
    rotTransform = `translate(${width}, ${height}) rotate(180)`;
  } else if (rotation === 270) {
    rotTransform = `translate(0, ${width}) rotate(270)`;
  }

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
            <text
              x={48}
              y={32}
              textAnchor="middle"
              fontSize={isOverheated ? 8.5 : 9}
              fontWeight="bold"
              fill={isOverheated ? "#EA580C" : "#475569"}
              className={isOverheated ? undefined : "dark:fill-slate-300"}
            >
              {isOverheated && rState
                ? `${formatOhms(ohms)} • ${rState.powerWatts.toFixed(2)}W`
                : formatOhms(ohms)}
            </text>
          </g>
        );
      }

      case "potentiometer": {
        const wiper = component.props.wiper ?? 0.5;
        const totalR = component.props.resistance ?? 10_000;
        const knobDeg = -135 + wiper * 270;
        return (
          <g>
            {/* Leads down to (16,48), (32,48), (48,48) */}
            <path d="M16 40v8 M32 40v8 M48 40v8" stroke="#94a3b8" strokeWidth={2.5} />
            {/* Wokwi potentiometer scaled cleanly above pins */}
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
              <ellipse cx={9.95} cy={8.06} rx={6.6} ry={6.58} fill="#c3c2c3" />
              <g transform={`rotate(${knobDeg} 9.95 8.06)`}>
                <rect x={9.65} y={1.9} width={0.65} height={3.5} rx={0.2} fill="#1e293b" />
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
            {/* Wokwi Slide Switch: body selects/drags, top handle toggles ON/OFF */}
            <g transform="translate(6.6, -2) scale(5.9)">
              <defs>
                <radialGradient
                  id={`sw-bg-${uid}`}
                  cx="4.25"
                  cy="3.8"
                  r="4.5"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#808080" offset="0" />
                  <stop stopColor="#b5b5b5" offset="1" />
                </radialGradient>
              </defs>
              {/* Metal pins */}
              <g fill="#9ca3af">
                <rect x={1.34} y={4.5} width={0.5} height={1.45} rx={0.2} />
                <rect x={6.75} y={4.5} width={0.5} height={1.45} rx={0.2} />
              </g>
              {/* Metallic switch housing (drag/select target) */}
              <rect
                x={0}
                y={2.06}
                width={8.5}
                height={2.9}
                rx={0.25}
                fill={`url(#sw-bg-${uid})`}
                stroke={isSelected ? "#2563EB" : "none"}
                strokeWidth={isSelected ? 0.35 : 0}
              />
              <rect x={0.05} y={4.35} width={1.4} height={0.6} fill="#1e293b" />
              <rect x={7.05} y={4.35} width={1.4} height={0.6} fill="#1e293b" />
              <rect x={2.6} y={4.35} width={3.3} height={0.6} fill="#1e293b" />

              {/* Actuator handle + hit zone (short click toggles ON/OFF; drag >5px moves) */}
              <g data-actuator="slide-handle" className="cursor-pointer">
                <rect x={2.2} y={-0.3} width={4.6} height={2.5} fill="transparent" />
                <path
                  transform={`translate(${isClosed ? 2.0 : 0}, 0)`}
                  d="m2.74 0.128 0.145-0.128 0.177 0.0725 0.174-0.0725 0.151 0.0725 0.154-0.0725 0.151 0.0725 0.128-0.0725 0.134 0.0725 0.123-0.0725 0.145 0.128 2e-5 2h-1.48z"
                  fill={isClosed ? "#16A34A" : "#334155"}
                />
              </g>
            </g>
            <text
              x={32}
              y={44}
              textAnchor="middle"
              fontSize={8}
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
                stroke={isSelected ? "#2563EB" : isBurned ? "#EA580C" : isLit ? palette.body : "none"}
                strokeWidth={isSelected || isBurned ? 0.9 : isLit ? 0.45 : 0}
              />
              {/* Specular highlights */}
              <path
                d="m10.388 3.7541 1.4364-0.2736c-0.84168-1.1318-2.0822-1.9577-3.5417-2.2385l0.25416 1.0807c0.76388 0.27072 1.4068 0.78048 1.8511 1.4314z"
                fill="#ffffff"
                opacity={isLit ? 0.75 : 0.45}
              />
              {/* Radial Glow + inner bright emitter core when safely lit */}
              {isLit && glowOpacity > 0 && (
                <>
                  <ellipse
                    cx={7.3}
                    cy={10.5}
                    rx={15.5}
                    ry={14.5}
                    fill={`url(#led-glow-${uid})`}
                    opacity={glowOpacity}
                    pointerEvents="none"
                  />
                  <ellipse
                    cx={7.1}
                    cy={11.5}
                    rx={3.4}
                    ry={4.5}
                    fill="#ffffff"
                    opacity={0.35 + visualLevel * 0.45}
                    pointerEvents="none"
                  />
                </>
              )}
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
            <circle cx={16} cy={50} r={2.5} fill="#94A3B8" />
            <text x={66} y={39} textAnchor="middle" fontSize={10} fontFamily="monospace" fontWeight="bold" fill="#F8FAFC">
              {gateLabel}
            </text>
            <text x={66} y={50} textAnchor="middle" fontSize={7.5} fill={powered ? "#4ADE80" : "#FBBF24"}>
              {powered ? "VCC OK" : "Cek Pin 14/7"}
            </text>
          </g>
        );
      }

      case "avo-probe": {
        const avo = simulation.avometer;
        const activeMode = avo?.mode ?? avometerMode;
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

      default:
        return null;
    }
  };

  return (
    <g
      transform={`translate(${component.x}, ${component.y})`}
      onPointerDown={onSelectAndDragStart}
      className="cursor-grab active:cursor-grabbing"
    >
      <g transform={rotTransform}>
        {renderBody()}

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
                onPinClick(e, pin.id);
              }}
              onPointerEnter={() => {
                if (component.type.startsWith("ic-74ls") || pin.description) {
                  const vStr =
                    icState?.pinVoltages[pin.id] !== undefined
                      ? ` • ${icState.pinVoltages[pin.id].toFixed(2)}V (${logicBit === 1 ? "HIGH" : logicBit === 0 ? "LOW" : "Hi-Z"})`
                      : "";
                  onPinHover({
                    title: `${def.shortName} — ${pin.label}`,
                    detail: `${pin.description ?? pin.id}${vStr}`,
                    x: component.x + pin.x,
                    y: component.y + pin.y,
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
    </g>
  );
});
