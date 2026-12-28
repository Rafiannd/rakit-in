"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FolderOpen,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { CHAPTERS, QUESTS, getQuestById } from "@/data/quests";
import { createStarterProject } from "@/data/starterCircuit";
import {
  GENTLE_SPRING,
  ICON_TAP,
  MODAL_BACKDROP,
  MODAL_CARD,
  POPOVER_SPRING,
  SNAPPY_SPRING,
  TACTILE_HOVER,
  TACTILE_TAP,
} from "@/lib/motion";
import {
  deleteProject,
  downloadProgressJson,
  listProjects,
  listQuestCircuits,
  parseImportedProgressJson,
  restoreProgressBackup,
  saveFreeLabProjectId,
  saveProject,
} from "@/lib/storage";
import { useCircuitStore } from "@/store/useCircuitStore";
import type { CircuitProject } from "@/types/circuit";

interface ProjectManagerModalProps {
  open: boolean;
  initialTab?: "projects" | "progress";
  onClose: () => void;
}

export function ProjectManagerModal({
  open,
  initialTab = "projects",
  onClose,
}: ProjectManagerModalProps) {
  const [projects, setProjects] = useState<CircuitProject[]>([]);
  const [tabOverride, setTabOverride] = useState<"projects" | "progress" | null>(
    null
  );
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [progressNotice, setProgressNotice] = useState<{
    kind: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const progressFileInputRef = useRef<HTMLInputElement | null>(null);

  const currentProject = useCircuitStore((s) => s.project);
  const progress = useCircuitStore((s) => s.progress);
  const loadProjectData = useCircuitStore((s) => s.loadProjectData);
  const setProjectName = useCircuitStore((s) => s.setProjectName);

  const activeTab = tabOverride ?? initialTab;
  const renameValue = renameDraft ?? currentProject.name;

  const handleClose = () => {
    setTabOverride(null);
    setProgressNotice(null);
    onClose();
  };

  const refreshList = async () => {
    const all = await listProjects();
    setProjects(all.filter((p) => !p.id.startsWith("quest-")));
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    listProjects()
      .then((all) => {
        if (active) {
          setProjects(all.filter((p) => !p.id.startsWith("quest-")));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameValue.trim()) return;
    setProjectName(renameValue.trim());
    setRenameDraft(null);
    setTimeout(() => void refreshList(), 450);
  };

  const handleCreateNew = async (blank: boolean) => {
    const base = createStarterProject();
    const id = `lab-${Date.now().toString(36)}`;
    const created: CircuitProject = {
      ...base,
      id,
      name: newName.trim() || (blank ? "Rangkaian Kosong Baru" : "Proyek Lab Baru"),
      components: blank
        ? base.components.filter((c) => c.type === "breadboard-400" || c.type === "dc-supply")
        : base.components,
      wires: blank ? [] : base.wires,
      updatedAt: Date.now(),
    };
    await saveProject(created);
    await saveFreeLabProjectId(created.id);
    loadProjectData(created);
    setNewName("");
    await refreshList();
    handleClose();
  };

  const handleOpenProject = async (proj: CircuitProject) => {
    loadProjectData(proj);
    await saveFreeLabProjectId(proj.id);
    handleClose();
  };

  const handleDeleteProject = async (id: string) => {
    if (id === currentProject.id) return;
    await deleteProject(id);
    await refreshList();
  };

  const handleDuplicateProject = async (proj: CircuitProject) => {
    const id = `lab-${Date.now().toString(36)}`;
    const duplicated: CircuitProject = {
      ...proj,
      id,
      name: `${proj.name} (Salinan)`,
      components: proj.components.map((c) => ({ ...c, props: { ...c.props } })),
      wires: proj.wires.map((w) => ({
        ...w,
        from: { ...w.from },
        to: { ...w.to },
      })),
      updatedAt: Date.now(),
    };
    await saveProject(duplicated);
    await saveFreeLabProjectId(duplicated.id);
    loadProjectData(duplicated);
    await refreshList();
    handleClose();
  };

  const handleDownloadProgress = async () => {
    try {
      const questCircuits = await listQuestCircuits();
      downloadProgressJson(progress, questCircuits);
      const completedCount = progress.completedExperiments.length;
      setProgressNotice({
        kind: "success",
        text: `Backup progres (${completedCount} misi & ${questCircuits.length} rangkaian misi) berhasil diunduh.`,
      });
    } catch {
      setProgressNotice({
        kind: "error",
        text: "Gagal membuat file backup progres misi.",
      });
    }
  };

  const handleImportProgressFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedProgressJson(text);
      const result = await restoreProgressBackup(parsed, restoreMode);
      useCircuitStore.setState({ progress: result.progress });
      const totalDone = result.progress.completedExperiments.length;
      const circuitMsg =
        result.restoredCircuitCount > 0
          ? ` serta ${result.restoredCircuitCount} rangkaian misi`
          : "";
      const skippedParts: string[] = [];
      if (parsed.skippedCircuits > 0) {
        skippedParts.push(`${parsed.skippedCircuits} rangkaian`);
      }
      if (parsed.skippedComponents > 0) {
        skippedParts.push(`${parsed.skippedComponents} komponen`);
      }
      if (parsed.skippedWires > 0) {
        skippedParts.push(`${parsed.skippedWires} kabel`);
      }
      const skipSuffix =
        skippedParts.length > 0
          ? ` Peringatan: ${skippedParts.join(", ")} rusak dilewati.`
          : "";
      setProgressNotice({
        kind: skippedParts.length > 0 ? "warning" : "success",
        text: `Berhasil memulihkan ${totalDone} misi selesai${circuitMsg} (mode ${restoreMode === "merge" ? "Gabungkan" : "Timpa"}).${skipSuffix}`,
      });
    } catch (err) {
      setProgressNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal memulihkan file backup progres.",
      });
    }
  };

  const completedSet = new Set(progress.completedExperiments);
  const completedCount = QUESTS.filter((q) => completedSet.has(q.id)).length;
  const progressPct = Math.round((completedCount / QUESTS.length) * 100);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="project-manager-backdrop"
          variants={MODAL_BACKDROP}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={POPOVER_SPRING}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202124]/50 p-3 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Manajer Proyek Lab Bebas & Backup Progres Misi"
        >
          <motion.div
            variants={MODAL_CARD}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={GENTLE_SPRING}
            className="relative flex max-h-[calc(100dvh-24px)] sm:max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#DADCE0] bg-white p-5 sm:p-6 shadow-2xl dark:border-[#3C4043] dark:bg-[#242629]"
          >
        <div className="-mx-5 sm:-mx-6 -mt-5 sm:-mt-6 mb-4 flex h-1 w-[calc(100%+2.5rem)] sm:w-[calc(100%+3rem)] shrink-0">
          <div className="flex-1 bg-[#4285F4]" />
          <div className="flex-1 bg-[#EA4335]" />
          <div className="flex-1 bg-[#FBBC04]" />
          <div className="flex-1 bg-[#34A853]" />
        </div>

        <motion.button
          type="button"
          whileTap={ICON_TAP}
          onClick={handleClose}
          className="g-btn absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:text-[#9AA0A6] dark:hover:bg-[#35373B]"
          aria-label="Tutup manajer proyek"
        >
          <X className="h-5 w-5" />
        </motion.button>

        <div className="flex items-center gap-2.5 pr-10">
          {activeTab === "progress" ? (
            <Award className="h-5 w-5 text-[#1E8E3E] dark:text-[#81C995]" />
          ) : (
            <FolderOpen className="h-5 w-5 text-[#1A73E8] dark:text-[#8AB4F8]" />
          )}
          <h3 className="font-display text-base sm:text-lg tracking-tight text-[#202124] uppercase dark:text-[#E8EAED]">
            {activeTab === "progress"
              ? "BACKUP & RESTORE MISI"
              : "PROYEK LAB BEBAS"}
          </h3>
        </div>

        {/* 2-Tab Pill Switcher */}
        <div
          className="mt-3 flex items-center gap-1 rounded-full border border-[#DADCE0] bg-[#F1F3F4] p-1 dark:border-[#3C4043] dark:bg-[#1E1F20]"
          role="tablist"
          aria-label="Pilih Tab Manajer"
        >
          <motion.button
            type="button"
            role="tab"
            aria-selected={activeTab === "projects"}
            whileTap={TACTILE_TAP}
            onClick={() => setTabOverride("projects")}
            className={`g-btn relative flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider uppercase ${
              activeTab === "projects"
                ? "text-[#1A73E8] dark:text-[#8AB4F8]"
                : "text-[#5F6368] hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED]"
            }`}
          >
            {activeTab === "projects" && (
              <motion.span
                layoutId="project-manager-tab-pill"
                transition={SNAPPY_SPRING}
                className="absolute inset-0 rounded-full bg-white shadow-xs dark:bg-[#282A2C]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5" />
              <span>PROYEK LAB</span>
            </span>
          </motion.button>
          <motion.button
            type="button"
            role="tab"
            aria-selected={activeTab === "progress"}
            whileTap={TACTILE_TAP}
            onClick={() => setTabOverride("progress")}
            className={`g-btn relative flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider uppercase ${
              activeTab === "progress"
                ? "text-[#1E8E3E] dark:text-[#81C995]"
                : "text-[#5F6368] hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED]"
            }`}
          >
            {activeTab === "progress" && (
              <motion.span
                layoutId="project-manager-tab-pill"
                transition={SNAPPY_SPRING}
                className="absolute inset-0 rounded-full bg-white shadow-xs dark:bg-[#282A2C]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5" />
              <span>PROGRES MISI</span>
            </span>
          </motion.button>
        </div>

        {activeTab === "projects" ? (
          <>
            {/* Rename current project */}
            <form onSubmit={handleRename} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameDraft(e.target.value)}
                placeholder="Nama proyek saat ini..."
                className="min-h-[42px] min-w-0 flex-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-4 text-sm text-[#202124] placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#3C4043] dark:bg-[#2E3033] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6] dark:focus:border-[#8AB4F8]"
              />
              <button
                type="submit"
                className="g-btn inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-[#1A73E8] px-4 font-mono text-xs font-bold tracking-wider text-white uppercase hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314]"
              >
                <Pencil className="h-3.5 w-3.5" />
                SIMPAN
              </button>
            </form>

            {/* Create new project */}
            <div className="mt-4 rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-4 dark:border-[#3C4043] dark:bg-[#2E3033]">
              <p className="font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                PROYEK BARU
              </p>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama proyek baru..."
                className="mt-2 min-h-[40px] w-full rounded-full border border-[#DADCE0] bg-white px-4 text-sm text-[#202124] placeholder:text-[#5F6368] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#1E1F20] dark:text-[#E8EAED] dark:placeholder:text-[#9AA0A6]"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCreateNew(true)}
                  className="g-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 font-mono text-xs font-bold text-white uppercase hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314]"
                >
                  <Plus className="h-4 w-4" />
                  KOSONG
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateNew(false)}
                  className="g-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-4 font-mono text-xs font-bold text-[#202124] uppercase hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#242629] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
                >
                  <Plus className="h-4 w-4" />
                  STARTER LED
                </button>
              </div>
            </div>

            {/* Saved projects list */}
            <div className="rakit-scroll mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
              <p className="font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                TERSIMPAN ({projects.length})
              </p>

              {projects.length === 0 ? (
                <p className="py-4 text-center text-sm text-[#5F6368] dark:text-[#9AA0A6]">
                  Belum ada proyek tersimpan lainnya.
                </p>
              ) : (
                projects.map((proj) => {
                  const isCurrent = proj.id === currentProject.id;
                  return (
                    <div
                      key={proj.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                        isCurrent
                          ? "border-[#81C995] bg-[#E6F4EA] dark:border-[#34A853]/50 dark:bg-[#133622]"
                          : "border-[#DADCE0] bg-[#F8F9FA] dark:border-[#3C4043] dark:bg-[#2E3033]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenProject(proj)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-semibold text-[#202124] dark:text-[#E8EAED]">
                          {proj.name}
                        </p>
                        <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                          {proj.components.length} komponen • {proj.wires.length} kabel
                        </p>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDuplicateProject(proj)}
                          className="g-btn inline-flex h-8 w-8 items-center justify-center rounded-full text-[#1A73E8] hover:bg-[#E8F0FE] dark:text-[#8AB4F8] dark:hover:bg-[#1F334D]"
                          title="Duplikat proyek"
                          aria-label={`Duplikat ${proj.name}`}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-bold text-[#137333] uppercase dark:bg-[#1E1F20] dark:text-[#81C995]">
                            <Check className="h-3 w-3" />
                            Aktif
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleDeleteProject(proj.id)}
                            className="g-btn inline-flex h-8 w-8 items-center justify-center rounded-full text-[#D93025] hover:bg-[#FCE8E6] dark:text-[#F28B82] dark:hover:bg-[#4D1A17]"
                            title="Hapus proyek"
                            aria-label={`Hapus ${proj.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className="rakit-scroll mt-4 flex-1 space-y-3.5 overflow-y-auto pr-1">
            {/* Overall Progress Card */}
            <div className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-4 dark:border-[#3C4043] dark:bg-[#2E3033]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#202124] uppercase dark:text-[#E8EAED]">
                  {completedCount} / {QUESTS.length} Misi Selesai
                </span>
                <span className="rounded-full bg-[#E6F4EA] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#137333] dark:bg-[#133622] dark:text-[#81C995]">
                  {progressPct}%
                </span>
              </div>

              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E8EAED] dark:bg-[#1E1F20]">
                <motion.div
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={GENTLE_SPRING}
                  className="h-full rounded-full bg-[#34A853]"
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {CHAPTERS.map((chap, idx) => {
                  const chapQuests = QUESTS.filter(
                    (q) => q.chapterId === chap.id
                  );
                  const chapDone = chapQuests.filter((q) =>
                    completedSet.has(q.id)
                  ).length;
                  return (
                    <span
                      key={chap.id}
                      className="rounded-full border border-[#DADCE0] bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#5F6368] dark:border-[#3C4043] dark:bg-[#242629] dark:text-[#9AA0A6]"
                    >
                      Bab {idx + 1}: {chapDone}/{chapQuests.length}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Completed Quest List */}
            <div className="rounded-2xl border border-[#DADCE0] bg-white p-3.5 dark:border-[#3C4043] dark:bg-[#1E1F20]">
              <p className="font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                PENCAPAIAN MISI
              </p>
              {completedCount === 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                  Belum ada misi selesai. Selesaikan misi atau impor file backup
                  dari perangkat lain.
                </p>
              ) : (
                <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto pr-1">
                  {progress.completedExperiments.map((qid) => {
                    const q = getQuestById(qid);
                    const score = progress.questScores?.[qid];
                    return (
                      <div
                        key={qid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#DADCE0]/70 bg-[#F8F9FA] px-2.5 py-1.5 text-xs dark:border-[#3C4043] dark:bg-[#282A2C]"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 font-medium text-[#202124] dark:text-[#E8EAED]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#1E8E3E] dark:text-[#81C995]" />
                          <span className="truncate">{q?.title ?? qid}</span>
                        </span>
                        {typeof score === "number" && (
                          <span className="shrink-0 rounded-full bg-[#E6F4EA] px-2 py-0.5 font-mono text-[10px] font-bold text-[#137333] dark:bg-[#133622] dark:text-[#81C995]">
                            {score}%
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Backup Card */}
            <div className="rounded-2xl border border-[#AECBFA] bg-[#F8FAFD] p-4 dark:border-[#4285F4]/40 dark:bg-[#1B2230]">
              <p className="font-mono text-[10px] font-bold tracking-widest text-[#1A73E8] uppercase dark:text-[#8AB4F8]">
                BACKUP PROGRES
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                Simpan progres misi, skor terbaik, dan rangkaian misi tersimpan
                ke file <code>.rakitin-progress.json</code>.
              </p>
              <motion.button
                type="button"
                whileHover={TACTILE_HOVER}
                whileTap={TACTILE_TAP}
                transition={SNAPPY_SPRING}
                onClick={() => void handleDownloadProgress()}
                className="g-btn mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-4 font-mono text-xs font-bold text-white uppercase hover:bg-[#1765CC] dark:bg-[#8AB4F8] dark:text-[#131314]"
              >
                <Download className="h-4 w-4" />
                <span>Unduh Backup Progres (.json)</span>
              </motion.button>
            </div>

            {/* Restore Card */}
            <div className="rounded-2xl border border-[#DADCE0] bg-[#F8F9FA] p-4 dark:border-[#3C4043] dark:bg-[#2E3033]">
              <p className="font-mono text-[10px] font-bold tracking-widest text-[#5F6368] uppercase dark:text-[#9AA0A6]">
                RESTORE / IMPOR PROGRES
              </p>
              <div
                className="mt-2 flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white p-1 dark:border-[#3C4043] dark:bg-[#1E1F20]"
                role="radiogroup"
                aria-label="Mode Pemulihan Progres"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={restoreMode === "merge"}
                  onClick={() => setRestoreMode("merge")}
                  className={`g-btn flex-1 rounded-full px-3 py-1.5 font-mono text-[10px] font-bold uppercase ${
                    restoreMode === "merge"
                      ? "bg-[#1E8E3E] text-white dark:bg-[#34A853] dark:text-[#131314]"
                      : "text-[#5F6368] dark:text-[#9AA0A6]"
                  }`}
                >
                  Gabungkan (Aman)
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={restoreMode === "replace"}
                  onClick={() => setRestoreMode("replace")}
                  className={`g-btn flex-1 rounded-full px-3 py-1.5 font-mono text-[10px] font-bold uppercase ${
                    restoreMode === "replace"
                      ? "bg-[#D93025] text-white dark:bg-[#F28B82] dark:text-[#131314]"
                      : "text-[#5F6368] dark:text-[#9AA0A6]"
                  }`}
                >
                  Timpa Semua
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                {restoreMode === "merge"
                  ? "Menggabungkan misi selesai & mengambil skor tertinggi tanpa menghapus progres saat ini."
                  : "Mengganti seluruh progres misi saat ini dengan isi file backup."}
              </p>

              <input
                ref={progressFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportProgressFile(e)}
                className="hidden"
              />
              <motion.button
                type="button"
                whileHover={TACTILE_HOVER}
                whileTap={TACTILE_TAP}
                transition={SNAPPY_SPRING}
                onClick={() => progressFileInputRef.current?.click()}
                className="g-btn mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[#DADCE0] bg-white px-4 font-mono text-xs font-bold text-[#202124] uppercase hover:bg-[#F1F3F4] dark:border-[#3C4043] dark:bg-[#242629] dark:text-[#E8EAED] dark:hover:bg-[#35373B]"
              >
                <Upload className="h-4 w-4" />
                <span>Impor File Backup (.json)</span>
              </motion.button>
            </div>

            <AnimatePresence>
              {progressNotice && (
                <motion.div
                  key="progress-notice-banner"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={GENTLE_SPRING}
                  className={`rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                    progressNotice.kind === "success"
                      ? "border-[#81C995] bg-[#E6F4EA] text-[#137333] dark:border-[#34A853]/50 dark:bg-[#133622] dark:text-[#81C995]"
                      : progressNotice.kind === "warning"
                        ? "border-[#FDD663] bg-[#FEF7E0] text-[#B06000] dark:border-[#FBBC04]/50 dark:bg-[#3A2E14] dark:text-[#FDD663]"
                        : "border-[#F6AEA9] bg-[#FCE8E6] text-[#A50E0E] dark:border-[#D93025]/50 dark:bg-[#4D1A17] dark:text-[#FAD2CF]"
                  }`}
                >
                  {progressNotice.text}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
