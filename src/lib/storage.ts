import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { sanitizeCircuitElements, sanitizeMcuCodes } from "@/lib/shareCircuit";
import type { CircuitProject, LearningProgress } from "@/types/circuit";

interface RakitInDBSchema extends DBSchema {
  projects: {
    key: string;
    value: CircuitProject;
    indexes: { "by-updated": number };
  };
  progress: {
    key: string;
    value: LearningProgress;
  };
  meta: {
    key: string;
    value: { key: string; value: string };
  };
}

const DB_NAME = "rakit-in-db";
const DB_VERSION = 1;
const DEFAULT_PROGRESS_ID = "default-student-progress";

let dbPromise: Promise<IDBPDatabase<RakitInDBSchema>> | null = null;
let persistRequested = false;

export async function ensurePersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  if (!persistRequested) {
    persistRequested = true;
    try {
      const persisted = await navigator.storage?.persist?.();
      return Boolean(persisted);
    } catch {
      return false;
    }
  }
  try {
    return Boolean(await navigator.storage?.persisted?.());
  } catch {
    return false;
  }
}

function getDB(): Promise<IDBPDatabase<RakitInDBSchema>> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable on server"));
  }
  if (!dbPromise) {
    dbPromise = openDB<RakitInDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("projects")) {
          const store = db.createObjectStore("projects", { keyPath: "id" });
          store.createIndex("by-updated", "updatedAt");
        }
        if (!db.objectStoreNames.contains("progress")) {
          db.createObjectStore("progress", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveProject(project: CircuitProject): Promise<void> {
  if (typeof window === "undefined") return;
  await ensurePersistentStorage();
  const db = await getDB();
  await db.put("projects", { ...project, updatedAt: Date.now() });
  await db.put("meta", { key: "activeProjectId", value: project.id });
}

export async function loadProject(id: string): Promise<CircuitProject | undefined> {
  if (typeof window === "undefined") return undefined;
  const db = await getDB();
  return db.get("projects", id);
}

export async function getActiveOrLatestProject(): Promise<CircuitProject | undefined> {
  if (typeof window === "undefined") return undefined;
  const db = await getDB();
  const activeMeta = await db.get("meta", "activeProjectId");
  if (activeMeta?.value) {
    const active = await db.get("projects", activeMeta.value);
    if (active) return active;
  }
  const all = await db.getAllFromIndex("projects", "by-updated");
  return all.length > 0 ? all[all.length - 1] : undefined;
}

export async function saveFreeLabProjectId(id: string): Promise<void> {
  if (typeof window === "undefined") return;
  const db = await getDB();
  await db.put("meta", { key: "freeLabProjectId", value: id });
}

export async function getFreeLabProjectId(): Promise<string | undefined> {
  if (typeof window === "undefined") return undefined;
  const db = await getDB();
  const entry = await db.get("meta", "freeLabProjectId");
  return entry?.value;
}

export async function markQuestCompleted(
  questId: string,
  scorePercent: number
): Promise<LearningProgress> {
  const existing = await loadProgress();
  const completed = existing.completedExperiments.includes(questId)
    ? existing.completedExperiments
    : [...existing.completedExperiments, questId];
  const prevScores = existing.questScores ?? {};
  const bestScore = Math.max(prevScores[questId] ?? 0, scorePercent);
  return saveProgress({
    completedExperiments: completed,
    questScores: {
      ...prevScores,
      [questId]: bestScore,
    },
  });
}

export async function resetCampaignProgress(): Promise<LearningProgress> {
  return saveProgress({
    completedExperiments: [],
    questScores: {},
  });
}

export async function listProjects(): Promise<CircuitProject[]> {
  if (typeof window === "undefined") return [];
  const db = await getDB();
  const all = await db.getAllFromIndex("projects", "by-updated");
  return all.reverse();
}

export async function deleteProject(id: string): Promise<void> {
  if (typeof window === "undefined") return;
  const db = await getDB();
  await db.delete("projects", id);
}

export async function saveProgress(
  partial: Partial<Omit<LearningProgress, "id">>
): Promise<LearningProgress> {
  const existing = await loadProgress();
  const updated: LearningProgress = {
    ...existing,
    ...partial,
    id: DEFAULT_PROGRESS_ID,
    lastActivityAt: Date.now(),
  };
  if (typeof window !== "undefined") {
    const db = await getDB();
    await db.put("progress", updated);
  }
  return updated;
}

export async function loadProgress(): Promise<LearningProgress> {
  const fallback: LearningProgress = {
    id: DEFAULT_PROGRESS_ID,
    completedExperiments: [],
    totalSimulationsRun: 0,
    safetyWarningsResolved: 0,
    lastActivityAt: Date.now(),
  };
  if (typeof window === "undefined") return fallback;
  try {
    const db = await getDB();
    const stored = await db.get("progress", DEFAULT_PROGRESS_ID);
    return stored ?? fallback;
  } catch {
    return fallback;
  }
}

export interface ExportedProjectPayload {
  schema: "rakit-in-v1";
  exportedAt: string;
  project: CircuitProject;
}

export function exportProjectToJson(project: CircuitProject): string {
  const payload: ExportedProjectPayload = {
    schema: "rakit-in-v1",
    exportedAt: new Date().toISOString(),
    project,
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadProjectJson(project: CircuitProject): void {
  const json = exportProjectToJson(project);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const safeName =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, "-")
      .replace(/^-+|-+$/g, "") || "rangkaian-rakitin";
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}.rakitin.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface ParsedImportedProjectResult {
  project: CircuitProject;
  skippedComponents: number;
  skippedWires: number;
}

export function parseImportedProjectJson(rawText: string): ParsedImportedProjectResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("File JSON tidak valid atau rusak.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Format proyek Rakit.in tidak dikenali.");
  }

  const candidate =
    "project" in parsed && (parsed as ExportedProjectPayload).project
      ? (parsed as ExportedProjectPayload).project
      : (parsed as CircuitProject);

  if (
    !candidate ||
    typeof candidate !== "object" ||
    !Array.isArray(candidate.components) ||
    !Array.isArray(candidate.wires)
  ) {
    throw new Error(
      "File tidak memiliki data komponen atau kabel Rakit.in yang valid."
    );
  }

  const { components, wires, skippedComponents, skippedWires } =
    sanitizeCircuitElements(candidate.components, candidate.wires);

  if (candidate.components.length > 0 && components.length === 0) {
    throw new Error(
      "Semua komponen pada file JSON rusak atau tidak dikenali."
    );
  }

  const validNotes = Array.isArray(candidate.notes)
    ? candidate.notes.filter(
        (n) =>
          n &&
          typeof n === "object" &&
          typeof n.id === "string" &&
          typeof n.x === "number" &&
          Number.isFinite(n.x) &&
          typeof n.y === "number" &&
          Number.isFinite(n.y) &&
          typeof n.text === "string"
      )
    : undefined;

  const mcuCodes = sanitizeMcuCodes(candidate.mcuCodes);

  return {
    project: {
      id:
        typeof candidate.id === "string" && candidate.id.trim()
          ? candidate.id
          : `proj-${Date.now()}`,
      name:
        typeof candidate.name === "string" && candidate.name.trim()
          ? candidate.name
          : "Proyek Impor",
      description:
        typeof candidate.description === "string" ? candidate.description : "",
      components,
      wires,
      ...(validNotes && validNotes.length > 0 ? { notes: validNotes } : {}),
      ...(mcuCodes ? { mcuCodes } : {}),
      updatedAt: Date.now(),
      version: 1,
    },
    skippedComponents,
    skippedWires,
  };
}

export interface ExportedProgressPayload {
  schema: "rakit-in-progress-v1";
  exportedAt: string;
  progress: LearningProgress;
  questCircuits?: CircuitProject[];
}

export function exportProgressToJson(
  progress: LearningProgress,
  questCircuits: CircuitProject[] = []
): string {
  const payload: ExportedProgressPayload = {
    schema: "rakit-in-progress-v1",
    exportedAt: new Date().toISOString(),
    progress: {
      ...progress,
      id: DEFAULT_PROGRESS_ID,
      questScores: { ...(progress.questScores ?? {}) },
    },
    questCircuits: questCircuits.filter((c) => c.id.startsWith("quest-")),
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadProgressJson(
  progress: LearningProgress,
  questCircuits: CircuitProject[] = []
): void {
  const json = exportProgressToJson(progress, questCircuits);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `progres-misi-rakitin-${dateStamp}.rakitin-progress.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function sanitizeLearningProgress(raw: Record<string, unknown>): LearningProgress {
  const rawCompleted = Array.isArray(raw.completedExperiments)
    ? raw.completedExperiments
    : [];
  const completedExperiments = Array.from(
    new Set(
      rawCompleted.filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0
      )
    )
  );

  const questScores: Record<string, number> = {};
  if (raw.questScores && typeof raw.questScores === "object") {
    for (const [k, v] of Object.entries(
      raw.questScores as Record<string, unknown>
    )) {
      if (typeof k === "string" && k.trim() && typeof v === "number" && Number.isFinite(v)) {
        questScores[k] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
  }

  const totalSimulationsRun =
    typeof raw.totalSimulationsRun === "number" &&
    Number.isFinite(raw.totalSimulationsRun) &&
    raw.totalSimulationsRun >= 0
      ? Math.floor(raw.totalSimulationsRun)
      : 0;

  const safetyWarningsResolved =
    typeof raw.safetyWarningsResolved === "number" &&
    Number.isFinite(raw.safetyWarningsResolved) &&
    raw.safetyWarningsResolved >= 0
      ? Math.floor(raw.safetyWarningsResolved)
      : 0;

  const lastActivityAt =
    typeof raw.lastActivityAt === "number" && Number.isFinite(raw.lastActivityAt)
      ? raw.lastActivityAt
      : Date.now();

  return {
    id: DEFAULT_PROGRESS_ID,
    completedExperiments,
    questScores,
    totalSimulationsRun,
    safetyWarningsResolved,
    lastActivityAt,
  };
}

export function parseImportedProgressJson(rawText: string): {
  progress: LearningProgress;
  questCircuits: CircuitProject[];
  exportedAt?: string;
  skippedCircuits: number;
  skippedComponents: number;
  skippedWires: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("File backup JSON tidak valid atau rusak.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Format backup progres Rakit.in tidak dikenali.");
  }

  const obj = parsed as Record<string, unknown>;

  if (
    obj.schema === "rakit-in-v1" ||
    (!("progress" in obj) &&
      !("completedExperiments" in obj) &&
      Array.isArray(obj.components) &&
      Array.isArray(obj.wires))
  ) {
    throw new Error(
      "File ini adalah proyek rangkaian, bukan backup progres misi. Gunakan fitur Impor JSON proyek."
    );
  }

  const rawProgress =
    obj.progress && typeof obj.progress === "object"
      ? (obj.progress as Record<string, unknown>)
      : obj;

  if (!Array.isArray(rawProgress.completedExperiments)) {
    throw new Error(
      "File tidak memiliki data progres misi (completedExperiments) yang valid."
    );
  }

  const progress = sanitizeLearningProgress(rawProgress);

  const rawCircuits = Array.isArray(obj.questCircuits) ? obj.questCircuits : [];
  const questCircuits: CircuitProject[] = [];
  let skippedCircuits = 0;
  let skippedComponents = 0;
  let skippedWires = 0;
  for (const item of rawCircuits) {
    if (!item || typeof item !== "object") {
      skippedCircuits += 1;
      continue;
    }
    const c = item as Record<string, unknown>;
    if (
      typeof c.id === "string" &&
      c.id.startsWith("quest-") &&
      Array.isArray(c.components) &&
      Array.isArray(c.wires)
    ) {
      const sanitized = sanitizeCircuitElements(c.components, c.wires);
      if (c.components.length > 0 && sanitized.components.length === 0) {
        skippedCircuits += 1;
        continue;
      }
      skippedComponents += sanitized.skippedComponents;
      skippedWires += sanitized.skippedWires;
      const mcuCodes = sanitizeMcuCodes(c.mcuCodes);
      questCircuits.push({
        id: c.id,
        name:
          typeof c.name === "string" && c.name.trim() ? c.name : c.id,
        description: typeof c.description === "string" ? c.description : "",
        components: sanitized.components,
        wires: sanitized.wires,
        ...(mcuCodes ? { mcuCodes } : {}),
        updatedAt: Date.now(),
        version: 1,
      });
    } else {
      skippedCircuits += 1;
    }
  }

  return {
    progress,
    questCircuits,
    exportedAt:
      typeof obj.exportedAt === "string" ? obj.exportedAt : undefined,
    skippedCircuits,
    skippedComponents,
    skippedWires,
  };
}

export function mergeLearningProgress(
  current: LearningProgress,
  incoming: LearningProgress,
  mode: "merge" | "replace"
): LearningProgress {
  const normalizedIncoming = sanitizeLearningProgress(
    incoming as unknown as Record<string, unknown>
  );

  if (mode === "replace") {
    return {
      ...normalizedIncoming,
      id: DEFAULT_PROGRESS_ID,
      lastActivityAt: Date.now(),
    };
  }

  const completedExperiments = Array.from(
    new Set([
      ...current.completedExperiments,
      ...normalizedIncoming.completedExperiments,
    ])
  );

  const questScores: Record<string, number> = {
    ...(current.questScores ?? {}),
  };
  for (const [qid, score] of Object.entries(
    normalizedIncoming.questScores ?? {}
  )) {
    questScores[qid] = Math.max(questScores[qid] ?? 0, score);
  }

  return {
    id: DEFAULT_PROGRESS_ID,
    completedExperiments,
    questScores,
    totalSimulationsRun: Math.max(
      current.totalSimulationsRun ?? 0,
      normalizedIncoming.totalSimulationsRun ?? 0
    ),
    safetyWarningsResolved: Math.max(
      current.safetyWarningsResolved ?? 0,
      normalizedIncoming.safetyWarningsResolved ?? 0
    ),
    lastActivityAt: Date.now(),
  };
}

export async function listQuestCircuits(): Promise<CircuitProject[]> {
  if (typeof window === "undefined") return [];
  const all = await listProjects();
  return all.filter((p) => p.id.startsWith("quest-"));
}

export async function restoreProgressBackup(
  parsed: {
    progress: LearningProgress;
    questCircuits: CircuitProject[];
  },
  mode: "merge" | "replace"
): Promise<{ progress: LearningProgress; restoredCircuitCount: number }> {
  const existing = await loadProgress();
  const merged = mergeLearningProgress(existing, parsed.progress, mode);
  const saved = await saveProgress(merged);

  let restoredCircuitCount = 0;
  if (typeof window !== "undefined" && parsed.questCircuits.length > 0) {
    const db = await getDB();
    for (const circuit of parsed.questCircuits) {
      if (!circuit.id.startsWith("quest-")) continue;
      await db.put("projects", {
        ...circuit,
        updatedAt: Date.now(),
      });
      restoredCircuitCount += 1;
    }
  }

  return { progress: saved, restoredCircuitCount };
}
