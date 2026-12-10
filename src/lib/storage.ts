import { openDB, type DBSchema, type IDBPDatabase } from "idb";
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

export function parseImportedProjectJson(rawText: string): CircuitProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("File JSON tidak valid atau rusak.");
  }

  if (!parsed || typeof parsed !== "object") {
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

  return {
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
    components: candidate.components,
    wires: candidate.wires,
    updatedAt: Date.now(),
    version: 1,
  };
}
