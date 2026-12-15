import type { LedColor, PlacedComponent } from "@/types/circuit";

export const STANDARD_RESISTOR_VALUES = [
  47, 100, 150, 220, 330, 470, 560, 680, 1000, 1500, 2200, 3300, 4700, 10000,
] as const;

export function snapToStandardResistor(minOhms: number): number {
  const safeMin = Number.isFinite(minOhms) ? Math.max(0, minOhms) : 220;
  for (const val of STANDARD_RESISTOR_VALUES) {
    if (val >= safeMin) return val;
  }
  return Math.ceil(safeMin / 1000) * 1000;
}

export function getActiveSupplyVoltage(components: PlacedComponent[]): number {
  let maxV = 0;
  for (const c of components) {
    if (c.props.enabled === false) continue;
    if (c.type === "dc-supply") {
      maxV = Math.max(maxV, c.props.voltage ?? 5);
    } else if (c.type === "battery-9v") {
      maxV = Math.max(maxV, 9);
    } else if (c.type === "battery-aa") {
      maxV = Math.max(maxV, 1.5);
    } else if (c.type === "arduino-uno") {
      maxV = Math.max(maxV, 5);
    } else if (c.type === "esp32-devkit") {
      maxV = Math.max(maxV, 3.3);
    }
  }
  return maxV > 0 ? maxV : 5;
}

export function getLedForwardVoltage(color?: LedColor): number {
  switch (color) {
    case "merah":
      return 2.0;
    case "kuning":
      return 2.1;
    case "hijau":
      return 2.2;
    default:
      return 2.0;
  }
}

export function computeSafeLedResistance(
  supplyVoltage: number,
  ledColor?: LedColor
): number {
  const vf = getLedForwardVoltage(ledColor);
  if (supplyVoltage <= vf + 0.25) return 100;
  const vDrop = supplyVoltage - vf;
  // Target ~15mA safe current (<25mA max) and <= 0.18W safe thermal margin (<0.25W max)
  const rCurr = vDrop / 0.015;
  const rPwr = (vDrop * vDrop) / 0.18;
  return snapToStandardResistor(Math.max(rCurr, rPwr));
}

export function computeSafeThermalResistance(
  supplyVoltage: number,
  currentResistance: number,
  powerWatts: number
): number {
  const vr =
    powerWatts > 0 && currentResistance > 0
      ? Math.sqrt(powerWatts * currentResistance)
      : supplyVoltage;
  const minR = (vr * vr) / 0.16;
  return snapToStandardResistor(Math.max(minR, currentResistance * 1.5));
}
