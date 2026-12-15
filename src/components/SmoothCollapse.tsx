"use client";

import React, { useState } from "react";

interface SmoothCollapseProps {
  open: boolean;
  /** Disable transition duration while user is dragging resize handles */
  instant?: boolean;
  /** Override height transition duration in milliseconds (default 260) */
  durationMs?: number;
  /** Delay before height collapses when closing (useful for staggered children) */
  closeDelayMs?: number;
  /** Disable inner wrapper fade/translate when children handle their own motion */
  skipInnerFade?: boolean;
  /** Switch outer overflow to visible once expanded (needed for anchored popovers) */
  allowOverflowWhenOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}

const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Stutter-free GPU accordion/collapse using native CSS Grid row interpolation (`0fr` <-> `1fr`)
 * plus composited opacity and transform. Children stay mounted so opening never incurs a
 * React mount spike or synchronous scrollHeight measurement reflow.
 */
export function SmoothCollapse({
  open,
  instant = false,
  durationMs = 260,
  closeDelayMs = 0,
  skipInnerFade = false,
  allowOverflowWhenOpen = false,
  className = "",
  children,
}: SmoothCollapseProps) {
  const [settledOpen, setSettledOpen] = useState(open);

  const duration = instant ? "0ms" : `${durationMs}ms`;
  const rowDelay = !instant && !open && closeDelayMs > 0 ? `${closeDelayMs}ms` : "0ms";
  const allowVisible = allowOverflowWhenOpen && open && settledOpen;

  return (
    <div
      inert={!open || undefined}
      aria-hidden={!open}
      onTransitionStart={(e) => {
        if (
          allowOverflowWhenOpen &&
          e.target === e.currentTarget &&
          e.propertyName === "grid-template-rows"
        ) {
          setSettledOpen(false);
        }
      }}
      onTransitionEnd={(e) => {
        if (
          allowOverflowWhenOpen &&
          e.target === e.currentTarget &&
          e.propertyName === "grid-template-rows"
        ) {
          setSettledOpen(open);
        }
      }}
      style={{
        display: "grid",
        gridTemplateRows: open ? "1fr" : "0fr",
        transition: `grid-template-rows ${duration} ${EASING} ${rowDelay}`,
        willChange: open ? "auto" : "grid-template-rows",
      }}
      className={className}
    >
      <div
        style={
          skipInnerFade
            ? {
                minHeight: 0,
                overflow: allowVisible ? "visible" : "hidden",
              }
            : {
                minHeight: 0,
                overflow: allowVisible ? "visible" : "hidden",
                opacity: open ? 1 : 0,
                transform: open
                  ? "translate3d(0, 0, 0)"
                  : "translate3d(0, -5px, 0)",
                transition: `opacity ${instant ? "0ms" : "210ms"} ease-out, transform ${duration} ${EASING}`,
                willChange: "opacity, transform",
              }
        }
      >
        {children}
      </div>
    </div>
  );
}
