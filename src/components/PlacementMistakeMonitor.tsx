"use client";

import { useEffect, useRef } from "react";
import { analyzePlacementMistakes } from "@/engine/placementAnalyzer";
import { useCircuitStore } from "@/store/useCircuitStore";
import { useQuestStore } from "@/store/useQuestStore";

/**
 * Background analyzer that tracks breadboard placement mistakes silently
 * and unlocks the 3-strike placement guide & green ghost overlay without
 * displaying an intrusive floating popup on single mistakes.
 */
export function PlacementMistakeMonitor() {
  const project = useCircuitStore((s) => s.project);
  const simulation = useCircuitStore((s) => s.simulation);

  const appMode = useQuestStore((s) => s.appMode);
  const recordPlacementSnapshot = useQuestStore(
    (s) => s.recordPlacementSnapshot
  );

  const initializedProjectRef = useRef<string | null>(null);
  const baselineKeysRef = useRef<Set<string>>(new Set());
  const prevKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (appMode === "campaign") {
      initializedProjectRef.current = null;
      return;
    }

    // First evaluation for a newly opened Quest or Lab Bebas project:
    // record baseline mistakes (e.g., Quest 1.3 intentional starter bug) without counting them as user mistakes.
    if (initializedProjectRef.current !== project.id) {
      initializedProjectRef.current = project.id;
      const initialMistakes = analyzePlacementMistakes(project, simulation);
      const keys = new Set(initialMistakes.map((m) => m.eventKey));
      baselineKeysRef.current = keys;
      prevKeysRef.current = keys;
      recordPlacementSnapshot(initialMistakes, false);
      return;
    }

    // Debounce 550ms so dragging a component smoothly across the canvas only counts once dropped
    const timer = setTimeout(() => {
      const mistakes = analyzePlacementMistakes(project, simulation);
      const currKeys = new Set(mistakes.map((m) => m.eventKey));
      const hasNewMistake = mistakes.some(
        (m) =>
          !prevKeysRef.current.has(m.eventKey) &&
          !baselineKeysRef.current.has(m.eventKey)
      );
      prevKeysRef.current = currKeys;
      recordPlacementSnapshot(mistakes, hasNewMistake);
    }, 550);

    return () => clearTimeout(timer);
  }, [appMode, project, simulation, recordPlacementSnapshot]);

  return null;
}
