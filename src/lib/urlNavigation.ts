import { getQuestById } from "@/data/quests";
import type { AppMode } from "@/types/quest";

export interface ParsedUrlRoute {
  appMode: AppMode;
  questId: string | null;
  /** True when the URL query contained invalid/non-canonical mode or id params and should be normalized via replaceState */
  needsCanonicalize: boolean;
}

/**
 * Parses Rakit.in navigation state from `window.location.search`.
 * Supported canonical URLs:
 * - Catalog: `/`
 * - Free Lab: `/?mode=sandbox`
 * - Active Quest: `/?mode=quest&id=<questId>`
 */
export function parseAppRouteFromSearch(search: string): ParsedUrlRoute {
  const params = new URLSearchParams(search);
  const rawMode = params.get("mode")?.trim().toLowerCase() ?? "";
  const rawId = params.get("id")?.trim() ?? "";

  if (!rawMode) {
    return {
      appMode: "campaign",
      questId: null,
      needsCanonicalize: params.has("mode") || params.has("id"),
    };
  }

  if (rawMode === "sandbox") {
    return {
      appMode: "free-lab",
      questId: null,
      needsCanonicalize: params.has("id") || params.get("mode") !== "sandbox",
    };
  }

  if (rawMode === "quest") {
    if (rawId && getQuestById(rawId)) {
      return {
        appMode: "quest",
        questId: rawId,
        needsCanonicalize:
          params.get("mode") !== "quest" || params.get("id") !== rawId,
      };
    }
    return {
      appMode: "campaign",
      questId: null,
      needsCanonicalize: true,
    };
  }

  return {
    appMode: "campaign",
    questId: null,
    needsCanonicalize: true,
  };
}

/**
 * Builds the canonical relative URL (pathname + query string) for a given app mode & questId.
 * Preserves unrelated query parameters if present.
 */
export function buildAppRouteUrl(
  appMode: AppMode,
  questId: string | null,
  pathname = "/",
  existingSearch = ""
): string {
  const params = new URLSearchParams(existingSearch);
  params.delete("mode");
  params.delete("id");

  if (appMode === "free-lab") {
    params.set("mode", "sandbox");
  } else if (appMode === "quest" && questId && getQuestById(questId)) {
    params.set("mode", "quest");
    params.set("id", questId);
  }

  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
