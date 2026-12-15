import type { Transition, Variants } from "motion/react";

/**
 * Shared Motion physics & variants for Rakit.in.
 * Each transition is tuned for its specific UI role:
 * - SNAPPY_SPRING: shared-element tab pills (layoutId), rotary dial needle, switch knobs
 * - GENTLE_SPRING: modals, drawers, inspector sheets, progress meters
 * - POPOVER_SPRING: anchored dropdown menus and right-click context menus
 * - TOAST_SPRING: floating snackbars, top notices, and tap-to-connect banners
 */

export const SNAPPY_SPRING: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 26,
  mass: 0.75,
};

export const GENTLE_SPRING: Transition = {
  type: "spring",
  stiffness: 220,
  damping: 24,
  mass: 0.9,
};

export const SMOOTH_SPRING: Transition = {
  type: "spring",
  stiffness: 200,
  damping: 24,
  mass: 0.9,
};

export const PLAYFUL_SPRING: Transition = {
  type: "spring",
  stiffness: 290,
  damping: 20,
  mass: 0.78,
};

export const POPOVER_SPRING: Transition = {
  duration: 0.2,
  ease: [0.16, 1, 0.3, 1],
};

export const TOAST_SPRING: Transition = {
  type: "spring",
  stiffness: 400,
  damping: 30,
};

export const ACCORDION_TRANSITION: Transition = {
  duration: 0.36,
  ease: [0.16, 1, 0.3, 1],
};

export const PANEL_SLIDE_TRANSITION: Transition = {
  duration: 0.36,
  ease: [0.16, 1, 0.3, 1],
};

export const FAST_FADE: Transition = {
  duration: 0.26,
  ease: [0.16, 1, 0.3, 1],
};

export const WIRE_FLOW_TRANSITION: Transition = {
  duration: 0.9,
  ease: "linear",
  repeat: Infinity,
};

export const TACTILE_HOVER = { y: -2, scale: 1.02 };
export const TACTILE_TAP = { scale: 0.95, y: 1 };
export const ICON_TAP = { scale: 0.92 };
export const CARD_HOVER = { y: -8, scale: 1.02 };
export const CARD_TAP = { scale: 0.975, y: -1 };

export const MODAL_BACKDROP: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

export const MODAL_CARD: Variants = {
  initial: { opacity: 0, y: 14, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 10, scale: 0.97 },
};

export const POPOVER_MENU: Variants = {
  initial: { opacity: 0, y: -4, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -3, scale: 0.98 },
};

export const FLOATING_TOAST_BOTTOM: Variants = {
  initial: { opacity: 0, y: 14, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 12, scale: 0.96 },
};

export const FLOATING_TOAST_TOP: Variants = {
  initial: { opacity: 0, y: -12, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -10, scale: 0.96 },
};

export const ACCORDION_BODY: Variants = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
};
