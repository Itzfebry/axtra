"use client";

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  Folder,
  History,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LoadingState } from "@/components/ui/LoadingState";
import { Markdown, MathText } from "@/components/Markdown";
import { Modal } from "@/components/ui/Modal";
import { StudyAnalytics } from "@/components/StudyAnalytics";
import { TryoutPanel } from "@/components/TryoutPanel";
import {
  createStudyTopic,
  deleteStudyQuizHistory,
  deleteStudyTopic,
  explainStudyQuestion,
  generateStudyMaterial,
  generateStudyPlan,
  generateStudyQuiz,
  gradeStudyQuiz,
  importStudyMaterial,
  linkStudyGoal,
  listDueStudyTopics,
  listStudyTopics,
  scheduleStudyReview,
  updateStudyTopic,
  type StudyGradeResult,
  type StudyQuizLevel,
  type StudyStatus,
  type StudyTopic,
} from "@/lib/api";
import { useDelayedFlag } from "@/lib/useDelayedFlag";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-[14px] text-foreground outline-none placeholder:text-muted focus:border-foreground/40";

const chipClass =
  "inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-[12px] text-muted transition-colors duration-150 hover:text-foreground disabled:opacity-40";

const primaryButton =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-opacity duration-150 hover:opacity-90 disabled:opacity-50";

function statusLabel(status: StudyStatus): string {
  if (status === "done") return "Selesai";
  if (status === "archived") return "Diarsipkan";
  return "Aktif";
}

type OutlineItem = { level: number; text: string };

function buildOutline(markdown: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  let inFence = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      items.push({
        level: match[1].length,
        text: match[2].replace(/[*_`]/g, "").trim(),
      });
    }
  }
  return items;
}

const QUIZ_LEVEL_OPTIONS: { value: StudyQuizLevel; label: string }[] = [
  { value: "campuran", label: "Campuran" },
  { value: "mudah", label: "Mudah" },
  { value: "sedang", label: "Sedang" },
  { value: "sulit", label: "Sulit" },
];

const SEKSI_OPTIONS = ["TWK", "TIU", "TKP"];

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function todayIndex(topic: StudyTopic): number {
  if (!topic.created_at) return 1;
  const start = new Date(topic.created_at);
  const now = new Date();
  const diff = Math.floor(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) /
      86400000,
  );
  return Math.max(1, diff + 1);
}

export function StudyStudio() {
  const [topics, setTopics] = useState<StudyTopic[]>([]);
  const [due, setDue] = useState<StudyTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const showLoading = useDelayedFlag(loading);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [exam, setExam] = useState("CPNS");
  const [seksi, setSeksi] = useState("");
  const [goal, setGoal] = useState("");
  const [targetDate, setTargetDate] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openTab, setOpenTab] = useState<"materi" | "kuis" | "rencana">("materi");
  const [focus, setFocus] = useState("");
  const [notes, setNotes] = useState("");
  const [answers, setAnswers] = useState<number[]>([]);
  const [grade, setGrade] = useState<StudyGradeResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, dueList] = await Promise.all([
        listStudyTopics(),
        listDueStudyTopics(),
      ]);
      setTopics(list);
      setDue(dueList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat topik belajar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = topics.find((topic) => topic.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) return;
    setNotes(selected.notes);
    setAnswers([]);
    setGrade(null);
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function replaceTopic(updated: StudyTopic) {
    setTopics((prev) =>
      prev.map((topic) => (topic.id === updated.id ? updated : topic)),
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const created = await createStudyTopic({
        title: title.trim(),
        exam: exam.trim(),
        seksi: seksi.trim(),
        subject: seksi.trim(),
        goal: goal.trim(),
        target_date: targetDate || null,
      });
      setTopics((prev) => [created, ...prev]);
      setTitle("");
      setExam("CPNS");
      setSeksi("");
      setGoal("");
      setTargetDate("");
      setShowForm(false);
      setSelectedId(created.id);
      setOpenTab("materi");
      setNotice("Topik dibuat. Impor materi atau buat materi untuk mulai.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat topik.");
    }
  }

  async function run(
    key: string,
    action: () => Promise<StudyTopic>,
    message: string,
  ) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      replaceTopic(await action());
      setNotice(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aksi gagal.");
    } finally {
      setBusy(null);
    }
  }

  async function submitQuiz(topic: StudyTopic) {
    setBusy("grade");
    setError(null);
    setNotice(null);
    try {
      const result = await gradeStudyQuiz(topic.id, answers);
      setGrade(result);
      const [refreshed, dueList] = await Promise.all([
        listStudyTopics(),
        listDueStudyTopics(),
      ]);
      setTopics(refreshed);
      setDue(dueList);
      setNotice(`Skor kuis: ${result.score}% (${result.correct}/${result.total}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menilai kuis.");
    } finally {
      setBusy(null);
    }
  }

  async function explain(topic: StudyTopic, index: number) {
    if (topic.quiz[index]?.detail) return;
    setBusy("explain");
    setError(null);
    setNotice(null);
    try {
      const { explanation } = await explainStudyQuestion(topic.id, index);
      replaceTopic({
        ...topic,
        quiz: topic.quiz.map((question, qIndex) =>
          qIndex === index ? { ...question, detail: explanation } : question,
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat penjelasan.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(topic: StudyTopic) {
    const ok = window.confirm(
      `Hapus topik "${topic.title}" beserta materi, kuis, dan rencananya?\n\nTindakan ini tidak dapat dibatalkan.`,
    );
    if (!ok) return;
    setError(null);
    setNotice(null);
    try {
      await deleteStudyTopic(topic.id);
      setTopics((prev) => prev.filter((item) => item.id !== topic.id));
      if (selectedId === topic.id) setSelectedId(null);
      setNotice("Topik dihapus.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus topik.");
    }
  }

  const active = topics.filter((topic) => topic.status === "active");
  const other = topics.filter((topic) => topic.status !== "active");

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-16 md:px-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight font-brand">
              Belajar
            </h1>
            <p className="mt-1 text-[14px] text-muted">
              Impor materi, susun ringkasan, kuis, rencana harian, review, dan
              target. Cocok untuk CPNS atau topik lain.
            </p>
          </div>
          {!selected && (
            <button
              type="button"
              onClick={() => setShowForm((value) => !value)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-opacity duration-150 hover:opacity-90"
            >
              {showForm ? <X size={15} aria-hidden /> : <Plus size={15} aria-hidden />}
              {showForm ? "Tutup" : "Tambah"}
            </button>
          )}
        </div>

        {showForm && !selected && (
          <form
            onSubmit={submit}
            className="mt-4 space-y-3 rounded-lg border border-border bg-surface p-3"
          >
            <div>
              <label htmlFor="study-title" className="block text-[12px] text-muted">
                Topik
              </label>
              <input
                id="study-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Contoh: CPNS - TWK Pancasila"
                className={`mt-1 ${inputClass}`}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="study-exam" className="block text-[12px] text-muted">
                  Ujian (opsional)
                </label>
                <input
                  id="study-exam"
                  value={exam}
                  onChange={(event) => setExam(event.target.value)}
                  placeholder="CPNS"
                  className={`mt-1 ${inputClass}`}
                />
              </div>
              <div>
                <label htmlFor="study-seksi" className="block text-[12px] text-muted">
                  Seksi
                </label>
                <select
                  id="study-seksi"
                  value={seksi}
                  onChange={(event) => setSeksi(event.target.value)}
                  className={`mt-1 ${inputClass}`}
                >
                  <option value="">Tanpa seksi</option>
                  {SEKSI_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="study-target" className="block text-[12px] text-muted">
                Tanggal target (opsional)
              </label>
              <input
                id="study-target"
                type="date"
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </div>
            <div>
              <label htmlFor="study-goal" className="block text-[12px] text-muted">
                Target belajar (opsional)
              </label>
              <textarea
                id="study-goal"
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
                rows={2}
                placeholder="Contoh: lulus SKD, paham dasar, siap ujian"
                className={`mt-1 ${inputClass}`}
              />
            </div>
            <button type="submit" className={primaryButton}>
              Simpan topik
            </button>
          </form>
        )}

        {notice && (
          <p className="mt-3 rounded-lg border border-border px-3 py-2 text-[12px] text-muted">
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-danger/40 px-3 py-2 text-[12px] text-danger"
          >
            {error}
          </p>
        )}

        {selected ? (
          <TopicDetail
            topic={selected}
            defaultTab={openTab}
            notes={notes}
            focus={focus}
            busy={busy}
            answers={answers}
            grade={grade}
            onNotes={setNotes}
            onFocus={setFocus}
            onAnswer={(index, option) =>
              setAnswers((prev) => {
                const next = [...prev];
                next[index] = option;
                return next;
              })
            }
            onBack={() => {
              setSelectedId(null);
              setNotice(null);
              setGrade(null);
            }}
            onSaveNotes={() =>
              void run(
                "notes",
                () => updateStudyTopic(selected.id, { notes }),
                "Catatan disimpan.",
              )
            }
            onEditInfo={(patch) =>
              void run(
                "edit",
                () => updateStudyTopic(selected.id, patch),
                "Info topik diperbarui.",
              )
            }
            onProgress={(progress) =>
              void run(
                "progress",
                () => updateStudyTopic(selected.id, { progress }),
                "Progres diperbarui.",
              )
            }
            onStatus={(status) =>
              void run(
                "status",
                () => updateStudyTopic(selected.id, { status }),
                status === "done" ? "Ditandai selesai." : "Status diperbarui.",
              )
            }
            onTarget={(value) =>
              void run(
                "target",
                () =>
                  updateStudyTopic(selected.id, { target_date: value || null }),
                "Tanggal target disimpan.",
              )
            }
            onImport={(file) =>
              void run(
                "import",
                () => importStudyMaterial(selected.id, file),
                "Materi sumber diimpor.",
              )
            }
            onGenerate={() =>
              void run(
                "generate",
                () => generateStudyMaterial(selected.id, focus.trim()),
                "Materi belajar dibuat.",
              )
            }
            onQuiz={(count, level) =>
              void run(
                "quiz",
                () => generateStudyQuiz(selected.id, count, level),
                "Kuis dibuat. Jawab lalu periksa.",
              )
            }
            onSubmitQuiz={() => void submitQuiz(selected)}
            onExplain={(index) => void explain(selected, index)}
            onDeleteHistory={(index) =>
              void run(
                "history-delete",
                () => deleteStudyQuizHistory(selected.id, index),
                "Riwayat dihapus.",
              )
            }
            onPlan={() =>
              void run(
                "plan",
                () => generateStudyPlan(selected.id),
                "Rencana harian dibuat.",
              )
            }
            onReview={(days) =>
              void run(
                "review",
                () => scheduleStudyReview(selected.id, days),
                `Review dijadwalkan ${days} hari lagi.`,
              )
            }
            onGoal={() =>
              void run(
                "goal",
                () => linkStudyGoal(selected.id),
                "Topik dijadikan target (muncul di Target & laporan harian).",
              )
            }
            onDelete={() => void remove(selected)}
          />
        ) : (
          <>
            <TryoutPanel />

            {due.length > 0 && (
              <section className="mt-4 rounded-lg border border-primary/40 bg-primary/5 p-3">
                <h2 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-primary">
                  <CalendarCheck size={14} aria-hidden /> Hari ini ·{" "}
                  {due.length} jatuh tempo
                </h2>
                <ul className="mt-2 space-y-1.5">
                  {due.map((topic) => {
                    const wrong = topic.wrong_questions.length;
                    return (
                      <li key={topic.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(topic.id);
                            setOpenTab("kuis");
                            setNotice(null);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-muted"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-medium">
                              {topic.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-muted">
                              {[
                                topic.subject,
                                wrong > 0 ? `${wrong} soal salah` : "review",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className="shrink-0 text-[12px] font-medium text-primary">
                            Mulai review
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <StudyAnalytics topics={topics} />

            <div className="mt-4 flex items-center gap-2">
              <h2 className="text-[13px] font-medium uppercase tracking-wide text-muted">
                Aktif
              </h2>
              <button
                type="button"
                onClick={() => void load()}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] text-muted transition-colors duration-150 hover:text-foreground"
              >
                <RefreshCw size={12} aria-hidden /> Muat ulang
              </button>
            </div>

            {showLoading && (
              <LoadingState label="Memuat topik..." variant="cards" rows={2} />
            )}

            {!loading && topics.length === 0 && (
              <div className="mt-2 rounded-lg border border-border px-4 py-6 text-center text-[14px] text-muted">
                Belum ada topik. Tambah topik seperti “CPNS - TWK” untuk mulai.
              </div>
            )}

            {active.length > 0 && (
              <TopicList
                topics={active}
                onOpen={(topic) => {
                  setSelectedId(topic.id);
                  setOpenTab("materi");
                  setNotice(null);
                }}
              />
            )}

            {other.length > 0 && (
              <>
                <h2 className="mt-6 text-[13px] font-medium uppercase tracking-wide text-muted">
                  Selesai / arsip
                </h2>
                <TopicList
                  topics={other}
                  onOpen={(topic) => {
                    setSelectedId(topic.id);
                    setOpenTab("materi");
                    setNotice(null);
                  }}
                />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function TopicList({
  topics,
  onOpen,
}: {
  topics: StudyTopic[];
  onOpen: (topic: StudyTopic) => void;
}) {
  // Folder = structured Seksi (fallback: legacy subject); blanks go last.
  const folders = useMemo(() => {
    const map = new Map<string, StudyTopic[]>();
    for (const topic of topics) {
      const name = (topic.seksi || topic.subject).trim() || "Tanpa seksi";
      const bucket = map.get(name);
      if (bucket) bucket.push(topic);
      else map.set(name, [topic]);
    }
    return [...map.entries()].sort(([a], [b]) =>
      a === "Tanpa seksi"
        ? 1
        : b === "Tanpa seksi"
          ? -1
          : a.localeCompare(b, "id"),
    );
  }, [topics]);

  return (
    <div className="mt-2 space-y-3">
      {folders.map(([name, items]) => {
        const avg = Math.round(
          items.reduce((sum, topic) => sum + topic.progress, 0) / items.length,
        );
        return (
        <details key={name} open className="group rounded-lg border border-border">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted [&::-webkit-details-marker]:hidden">
            <Folder size={15} className="shrink-0 text-muted" aria-hidden />
            <span className="truncate">{name}</span>
            <span className="shrink-0 rounded-full bg-surface-muted px-1.5 text-[11px] text-muted">
              {items.length} · {avg}%
            </span>
            <ChevronDown
              size={15}
              className="ml-auto shrink-0 text-muted transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="grid gap-3 p-3 pt-1 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => onOpen(topic)}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3 text-left transition-colors duration-150 hover:bg-surface-muted"
              >
                <span className="flex items-start gap-2">
                  <BookOpen size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">
                      {topic.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-muted">
                      {statusLabel(topic.status)}
                    </span>
                  </span>
                </span>
                {topic.goal && (
                  <span className="line-clamp-2 text-[12px] text-muted">
                    {topic.goal}
                  </span>
                )}
                <span className="mt-auto flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                    <span
                      className="block h-full bg-primary"
                      style={{ width: `${topic.progress}%` }}
                    />
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">
                    {topic.progress}%
                  </span>
                </span>
              </button>
            ))}
          </div>
        </details>
        );
      })}
    </div>
  );
}

function TopicDetail({
  topic,
  defaultTab,
  notes,
  focus,
  busy,
  answers,
  grade,
  onNotes,
  onFocus,
  onAnswer,
  onBack,
  onSaveNotes,
  onEditInfo,
  onProgress,
  onStatus,
  onTarget,
  onImport,
  onGenerate,
  onQuiz,
  onSubmitQuiz,
  onExplain,
  onDeleteHistory,
  onPlan,
  onReview,
  onGoal,
  onDelete,
}: {
  topic: StudyTopic;
  defaultTab: "materi" | "kuis" | "rencana";
  notes: string;
  focus: string;
  busy: string | null;
  answers: number[];
  grade: StudyGradeResult | null;
  onNotes: (value: string) => void;
  onFocus: (value: string) => void;
  onAnswer: (index: number, option: number) => void;
  onBack: () => void;
  onSaveNotes: () => void;
  onEditInfo: (patch: {
    title: string;
    seksi: string;
    exam: string;
    goal: string;
  }) => void;
  onProgress: (progress: number) => void;
  onStatus: (status: StudyStatus) => void;
  onTarget: (value: string) => void;
  onImport: (file: File) => void;
  onGenerate: () => void;
  onQuiz: (count: number, level: StudyQuizLevel) => void;
  onSubmitQuiz: () => void;
  onExplain: (index: number) => void;
  onDeleteHistory: (index: number) => void;
  onPlan: () => void;
  onReview: (days: number) => void;
  onGoal: () => void;
  onDelete: () => void;
}) {
  const currentDay = todayIndex(topic);
  const [tab, setTab] = useState<"materi" | "kuis" | "rencana">(defaultTab);
  const [quizCount, setQuizCount] = useState(5);
  const [quizLevel, setQuizLevel] = useState<StudyQuizLevel>("campuran");
  const [current, setCurrent] = useState(0);
  const [shortOpen, setShortOpen] = useState<Set<number>>(new Set());
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [focusWrong, setFocusWrong] = useState(false);
  const materialRef = useRef<HTMLDivElement>(null);
  const outline = useMemo(
    () => buildOutline(topic.material),
    [topic.material],
  );

  function scrollToHeading(index: number) {
    const headings = materialRef.current?.querySelectorAll("h1, h2, h3");
    headings?.[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(topic.title);
  const [editExam, setEditExam] = useState(topic.exam);
  const [editSeksi, setEditSeksi] = useState(topic.seksi);
  const [editGoal, setEditGoal] = useState(topic.goal);

  useEffect(() => {
    setEditTitle(topic.title);
    setEditExam(topic.exam);
    setEditSeksi(topic.seksi);
    setEditGoal(topic.goal);
    setEditOpen(false);
    setTab(defaultTab);
    setFocusWrong(false);
    setCurrent(0);
    setShortOpen(new Set());
  }, [topic.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setCurrent((value) =>
      Math.min(value, Math.max(0, topic.quiz.length - 1)),
    );
  }, [topic.quiz.length]);

  function saveInfo() {
    const nextTitle = editTitle.trim();
    if (!nextTitle) return;
    onEditInfo({
      title: nextTitle,
      seksi: editSeksi.trim(),
      exam: editExam.trim(),
      goal: editGoal.trim(),
    });
    setEditOpen(false);
  }

  const total = topic.quiz.length;
  const answeredCount = answers.filter(
    (value, index) => index < total && value !== undefined,
  ).length;
  const wrongIndices = useMemo(
    () =>
      [...new Set(topic.wrong_questions.map((item) => item.index))]
        .filter((index) => index >= 0 && index < total)
        .sort((a, b) => a - b),
    [topic.wrong_questions, total],
  );
  const visibleIndices =
    focusWrong && wrongIndices.length > 0
      ? wrongIndices
      : topic.quiz.map((_, index) => index);
  const navPos = visibleIndices.indexOf(current);
  const prevIndex = navPos > 0 ? visibleIndices[navPos - 1] : null;
  const nextIndex =
    navPos >= 0 && navPos < visibleIndices.length - 1
      ? visibleIndices[navPos + 1]
      : null;
  const activeQuestion = topic.quiz[current];
  const activeResult = grade?.results[current];

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex h-8 items-center gap-1 text-[12px] text-muted transition-colors duration-150 hover:text-foreground"
      >
        <ArrowLeft size={13} aria-hidden /> Semua topik
      </button>

      <div className="mt-2 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[18px] font-semibold">{topic.title}</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              {[topic.exam, topic.seksi || topic.subject, statusLabel(topic.status)]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {topic.goal && (
              <p className="mt-2 text-[13px] text-muted">Target: {topic.goal}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditOpen((value) => !value)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-[12px] text-muted transition-colors duration-150 hover:text-foreground"
            >
              <Pencil size={12} aria-hidden /> Ubah
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-[12px] text-muted transition-colors duration-150 hover:text-danger"
            >
              <Trash2 size={12} aria-hidden /> Hapus
            </button>
          </div>
        </div>

        {editOpen && (
          <div className="mt-3 space-y-2 rounded-lg border border-border bg-surface-muted p-3">
            <div>
              <label htmlFor="study-edit-title" className="block text-[12px] text-muted">
                Judul
              </label>
              <input
                id="study-edit-title"
                value={editTitle}
                onChange={(event) => setEditTitle(event.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="study-edit-exam" className="block text-[12px] text-muted">
                  Ujian
                </label>
                <input
                  id="study-edit-exam"
                  value={editExam}
                  onChange={(event) => setEditExam(event.target.value)}
                  className={`mt-1 ${inputClass}`}
                />
              </div>
              <div>
                <label htmlFor="study-edit-seksi" className="block text-[12px] text-muted">
                  Seksi
                </label>
                <select
                  id="study-edit-seksi"
                  value={editSeksi}
                  onChange={(event) => setEditSeksi(event.target.value)}
                  className={`mt-1 ${inputClass}`}
                >
                  <option value="">Tanpa seksi</option>
                  {SEKSI_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="study-edit-goal" className="block text-[12px] text-muted">
                Target belajar
              </label>
              <textarea
                id="study-edit-goal"
                value={editGoal}
                onChange={(event) => setEditGoal(event.target.value)}
                rows={1}
                className={`mt-1 ${inputClass}`}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy === "edit" || !editTitle.trim()}
                onClick={saveInfo}
                className={primaryButton}
              >
                {busy === "edit" ? "Menyimpan..." : "Simpan perubahan"}
              </button>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className={chipClass}
              >
                Batal
              </button>
            </div>
          </div>
        )}

        <div className="mt-4">
          <div className="flex items-center justify-between text-[12px] text-muted">
            <span>Progres</span>
            <span>{topic.progress}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full bg-primary"
              style={{ width: `${topic.progress}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {[0, 25, 50, 75, 100].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onProgress(value)}
                aria-pressed={topic.progress === value}
                className={`inline-flex h-7 items-center rounded-lg border px-2 text-[11px] ${
                  topic.progress === value
                    ? "border-foreground/40 bg-surface-muted text-foreground"
                    : "border-border text-muted hover:text-foreground"
                }`}
              >
                {value}%
              </button>
            ))}
            {topic.status === "active" ? (
              <button
                type="button"
                onClick={() => onStatus("done")}
                className={`${chipClass} gap-1`}
              >
                <Check size={12} aria-hidden /> Tandai selesai
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStatus("active")}
                className={chipClass}
              >
                Aktifkan lagi
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="study-target-date" className="block text-[12px] text-muted">
              Tanggal target ujian/selesai
            </label>
            <input
              id="study-target-date"
              type="date"
              value={topic.target_date ?? ""}
              onChange={(event) => onTarget(event.target.value)}
              className={`mt-1 ${inputClass}`}
            />
          </div>
          <div>
            <span className="block text-[12px] text-muted">Target (Goal)</span>
            <button
              type="button"
              disabled={Boolean(topic.goal_id) || busy === "goal"}
              onClick={onGoal}
              className={`mt-1 ${chipClass} gap-1 ${topic.goal_id ? "text-foreground" : ""}`}
            >
              <Target size={12} aria-hidden />
              {topic.goal_id ? "Tersambung ke Target" : "Jadikan Target"}
            </button>
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Bagian belajar"
        className="mt-4 flex items-center gap-1 rounded-lg border border-border bg-surface p-1"
      >
        {(
          [
            { key: "materi", label: "Materi" },
            { key: "kuis", label: "Kuis" },
            { key: "rencana", label: "Rencana" },
          ] as const
        ).map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex-1 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
              tab === key
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:text-foreground"
            }`}
          >
            {label}
            {key === "kuis" && topic.quiz.length > 0 && (
              <span className="ml-1.5 text-[11px] opacity-70">
                {topic.quiz.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "materi" && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Controls */}
          <div className="space-y-3">
            <section className="rounded-lg border border-border bg-surface">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-[13px] font-medium uppercase tracking-wide text-muted [&::-webkit-details-marker]:hidden">
                  <Upload size={13} aria-hidden /> Materi sumber
                  <ChevronDown
                    size={14}
                    className="ml-auto transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <div className="px-4 pb-4">
                  <p className="text-[12px] text-muted">
                    {topic.source_filename
                      ? `${topic.source_filename} · ${topic.source_chars.toLocaleString("id-ID")} karakter`
                      : "Impor PDF/TXT/MD agar materi dan soal mengikuti sumber aslinya."}
                  </p>
                  <label
                    className={`mt-2 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-[12px] text-muted transition-colors duration-150 hover:text-foreground ${
                      busy === "import" ? "opacity-50" : ""
                    }`}
                  >
                    <Upload size={12} aria-hidden />
                    {busy === "import" ? "Mengimpor..." : "Pilih file"}
                    <input
                      type="file"
                      accept=".pdf,.txt,.md,.markdown,.csv,.json"
                      className="sr-only"
                      disabled={busy === "import"}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) onImport(file);
                        event.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </details>
            </section>

            <section className="rounded-lg border border-border bg-surface p-4">
              <h3 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
                <Sparkles size={13} aria-hidden /> Buat materi
              </h3>
              <label htmlFor="study-focus" className="mt-2 block text-[12px] text-muted">
                Fokus materi (opsional)
              </label>
              <input
                id="study-focus"
                value={focus}
                onChange={(event) => onFocus(event.target.value)}
                placeholder="Contoh: fokus soal deret angka"
                className={`mt-1 ${inputClass}`}
              />
              <button
                type="button"
                disabled={busy === "generate"}
                onClick={onGenerate}
                className={`mt-2 w-full ${primaryButton}`}
              >
                <Sparkles size={14} aria-hidden />
                {busy === "generate"
                  ? "Menyusun..."
                  : topic.material
                    ? "Buat ulang materi"
                    : "Buat materi"}
              </button>
              {busy === "generate" && (
                <div className="mt-3" role="status">
                  <p className="text-[12px] text-muted">Menyusun materi belajar...</p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                    <div className="animate-nav-progress h-full w-1/3 rounded-full bg-foreground/60" />
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-lg border border-border bg-surface">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-[13px] font-medium uppercase tracking-wide text-muted [&::-webkit-details-marker]:hidden">
                  <Pencil size={13} aria-hidden /> Catatan pribadi
                  <ChevronDown
                    size={14}
                    className="ml-auto transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <div className="px-4 pb-4">
                  <textarea
                    id="study-notes"
                    value={notes}
                    onChange={(event) => onNotes(event.target.value)}
                    rows={3}
                    placeholder="Rangkuman atau hal yang ingin diingat"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    disabled={busy === "notes"}
                    onClick={onSaveNotes}
                    className={`mt-2 w-full ${chipClass}`}
                  >
                    Simpan catatan
                  </button>
                </div>
              </details>
            </section>

            {outline.length > 0 && (
              <section className="rounded-lg border border-border bg-surface p-4">
                <h3 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
                  <ListChecks size={13} aria-hidden /> Daftar isi
                </h3>
                <ul className="mt-2 max-h-[50vh] overflow-y-auto">
                  {outline.map((item, index) => (
                    <li
                      key={`${item.text}-${index}`}
                      style={{ paddingLeft: `${(item.level - 1) * 12}px` }}
                    >
                      <button
                        type="button"
                        onClick={() => scrollToHeading(index)}
                        className="block w-full truncate rounded px-2 py-1 text-left text-[12px] text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-foreground"
                      >
                        {item.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Reading pane */}
          <section className="rounded-lg border border-border bg-surface p-4">
            <h3 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
              <Sparkles size={13} aria-hidden /> Materi belajar
            </h3>
            {topic.material ? (
              <div ref={materialRef} className="mt-3">
                <Markdown content={topic.material} />
              </div>
            ) : (
              busy !== "generate" && (
                <p className="mt-3 text-[13px] text-muted">
                  Belum ada materi. Impor sumber atau klik “Buat materi”.
                </p>
              )
            )}
          </section>
        </div>
      )}

      {tab === "kuis" && (
        <>
          <section className="mt-4 rounded-lg border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
                <ListChecks size={13} aria-hidden /> Kuis
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {topic.quiz.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setShortOpen((prev) => {
                          const next = new Set(prev);
                          if (next.has(current)) next.delete(current);
                          else next.add(current);
                          return next;
                        })
                      }
                      className={chipClass}
                    >
                      <BookOpen size={12} aria-hidden />
                      {shortOpen.has(current) ? "Sembunyikan" : "Jelaskan"}
                    </button>
                    <button
                      type="button"
                      disabled={
                        busy === "explain" ||
                        Boolean(topic.quiz[current]?.detail)
                      }
                      onClick={() => onExplain(current)}
                      className={chipClass}
                    >
                      <Sparkles size={12} aria-hidden />
                      {busy === "explain"
                        ? "Menjelaskan..."
                        : topic.quiz[current]?.detail
                          ? "Penjelasan lengkap siap"
                          : "Penjelasan Lengkap"}
                    </button>
                    {wrongIndices.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !focusWrong;
                          setFocusWrong(next);
                          if (next) setCurrent(wrongIndices[0]);
                        }}
                        aria-pressed={focusWrong}
                        className={`${chipClass} gap-1 ${
                          focusWrong ? "border-foreground/40 text-foreground" : ""
                        }`}
                      >
                        <RefreshCw size={12} aria-hidden />
                        {focusWrong
                          ? "Semua soal"
                          : `Ulangi ${wrongIndices.length} salah`}
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  disabled={busy === "quiz"}
                  onClick={() => onQuiz(quizCount, quizLevel)}
                  className={primaryButton}
                >
                  <Sparkles size={14} aria-hidden />
                  {busy === "quiz"
                    ? "Menyusun..."
                    : topic.quiz.length
                      ? "Buat ulang kuis"
                      : "Buat kuis"}
                </button>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-[12px] text-muted">Jumlah soal</span>
                <div className="flex items-center gap-1.5">
                  {[5, 10, 15].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setQuizCount(value)}
                      aria-pressed={quizCount === value}
                      className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[12px] ${
                        quizCount === value
                          ? "border-foreground/40 bg-surface-muted text-foreground"
                          : "border-border text-muted hover:text-foreground"
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-[12px] text-muted">Tingkat</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUIZ_LEVEL_OPTIONS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setQuizLevel(value)}
                      aria-pressed={quizLevel === value}
                      className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[12px] ${
                        quizLevel === value
                          ? "border-foreground/40 bg-surface-muted text-foreground"
                          : "border-border text-muted hover:text-foreground"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {quizLevel === "campuran" && (
                <p className="text-[12px] text-muted">
                  Campuran: 30% mudah · 50% sedang · 20% sulit.
                </p>
              )}
            </div>

            {busy === "quiz" && (
              <div className="mt-3" role="status" aria-live="polite">
                <div className="flex items-center justify-between text-[12px] text-muted">
                  <span>Menyusun soal...</span>
                  <span>Mohon tunggu</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <div className="animate-nav-progress h-full w-1/3 rounded-full bg-foreground/60" />
                </div>
              </div>
            )}

            {topic.quiz.length === 0 ? (
              <p className="mt-2 text-[13px] text-muted">
                Belum ada kuis. Kuis dibuat dari topik/materi; buat materi atau impor
                sumber dulu agar soal lebih akurat.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
                <aside className="rounded-lg border border-border bg-surface p-3 lg:sticky lg:top-4 lg:self-start">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[12px] font-medium uppercase tracking-wide text-muted">
                      Bank soal
                    </h4>
                    <span className="text-[11px] text-muted">
                      {answeredCount}/{total}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-6 gap-1.5 lg:grid-cols-5">
                    {visibleIndices.map((index) => {
                      const result = grade?.results[index];
                      const answered = answers[index] !== undefined;
                      let tone =
                        "border-border text-muted hover:text-foreground";
                      if (result) {
                        tone = result.correct
                          ? "border-success/60 bg-success/10 text-success"
                          : "border-danger/60 bg-danger/10 text-danger";
                      } else if (answered) {
                        tone = "border-primary/50 bg-primary/10 text-foreground";
                      } else if (index === current) {
                        tone = "border-foreground/40 text-foreground";
                      }
                      return (
                        <button
                          key={index}
                          type="button"
                          onClick={() => setCurrent(index)}
                          aria-label={`Soal ${index + 1}`}
                          aria-current={index === current}
                          className={`inline-flex h-8 items-center justify-center rounded-md border text-[12px] ${tone} ${
                            index === current ? "ring-1 ring-foreground/40" : ""
                          }`}
                        >
                          {index + 1}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 space-y-1 text-[11px] text-muted">
                    <p className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded border border-primary/50 bg-primary/10" />
                      Terjawab
                    </p>
                    <p className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded border border-border" />
                      Belum dijawab
                    </p>
                    {grade && (
                      <>
                        <p className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded border border-success/60 bg-success/10" />
                          Benar
                        </p>
                        <p className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded border border-danger/60 bg-danger/10" />
                          Salah
                        </p>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busy === "grade" || answeredCount === 0}
                    onClick={() => {
                      if (answeredCount < total) setConfirmSubmit(true);
                      else onSubmitQuiz();
                    }}
                    className={`mt-3 w-full ${primaryButton}`}
                  >
                    <Check size={14} aria-hidden />
                    {busy === "grade" ? "Menilai..." : "Periksa jawaban"}
                  </button>
                  {grade && (
                    <p className="mt-2 text-center text-[12px] text-muted">
                      Skor {grade.score}% ({grade.correct}/{grade.total})
                    </p>
                  )}
                </aside>

                <section className="rounded-lg border border-border bg-surface p-4">
                  <div className="flex items-center justify-between text-[12px] text-muted">
                    <span>
                      Soal {current + 1} dari {total}
                    </span>
                    {activeResult && (
                      <span
                        className={
                          activeResult.correct ? "text-success" : "text-danger"
                        }
                      >
                        {activeResult.correct ? "Benar" : "Salah"}
                      </span>
                    )}
                  </div>

                  <p className="mt-3 text-[15px] font-medium leading-relaxed">
                    <MathText content={activeQuestion.question} />
                  </p>

                  <div className="mt-3 space-y-1.5">
                    {activeQuestion.options.map((option, oIndex) => {
                      const picked = answers[current] === oIndex;
                      const correctOption =
                        activeResult && activeResult.answer === oIndex;
                      const wrongPick =
                        activeResult && picked && !activeResult.correct;
                      const letter = String.fromCharCode(65 + oIndex);
                      return (
                        <label
                          key={oIndex}
                          className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-[14px] ${
                            correctOption
                              ? "border-success/50 text-foreground"
                              : wrongPick
                                ? "border-danger/50 text-danger"
                                : picked
                                  ? "border-foreground/40 bg-surface-muted text-foreground"
                                  : "border-border text-muted"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${topic.id}-${current}`}
                            checked={picked}
                            onChange={() => onAnswer(current, oIndex)}
                            className="mt-1 h-3.5 w-3.5 shrink-0 accent-foreground"
                          />
                          <span className="min-w-0">
                            <span className="mr-1.5 font-medium text-muted">
                              {letter}.
                            </span>
                            <MathText content={option} />
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {shortOpen.has(current) && activeQuestion.explanation && (
                    <div className="mt-3 rounded-lg border border-border bg-surface-muted px-3 py-2 text-[13px] text-muted">
                      <MathText content={activeQuestion.explanation} />
                    </div>
                  )}

                  {activeQuestion.detail && (
                    <div className="mt-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-[13px]">
                      <Markdown content={activeQuestion.detail} />
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={prevIndex === null}
                      onClick={() => {
                        if (prevIndex !== null) setCurrent(prevIndex);
                      }}
                      className={chipClass}
                    >
                      <ArrowLeft size={12} aria-hidden /> Sebelumnya
                    </button>
                    <button
                      type="button"
                      disabled={nextIndex === null}
                      onClick={() => {
                        if (nextIndex !== null) setCurrent(nextIndex);
                      }}
                      className={chipClass}
                    >
                      Berikutnya <ArrowRight size={12} aria-hidden />
                    </button>
                  </div>
                </section>
              </div>
            )}
          </section>

          {/* Quiz history */}
          <section className="mt-4 rounded-lg border border-border bg-surface p-4">
            <h3 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
              <History size={13} aria-hidden /> Riwayat kuis
            </h3>
            {topic.quiz_history.length === 0 ? (
              <p className="mt-2 text-[13px] text-muted">
                Belum ada riwayat. Kerjakan kuis lalu periksa jawaban.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {[...topic.quiz_history].reverse().map((attempt, index) => {
                  const realIndex = topic.quiz_history.length - 1 - index;
                  const levelLabel =
                    QUIZ_LEVEL_OPTIONS.find(
                      (option) => option.value === attempt.level,
                    )?.label ?? attempt.level;
                  return (
                    <li
                      key={realIndex}
                      className="flex items-center justify-between gap-3 py-2 text-[13px]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-muted">
                          {attempt.at
                            ? new Date(attempt.at).toLocaleString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "—"}
                        </span>
                        <span className="mt-0.5 block truncate text-[12px] text-muted">
                          {attempt.count > 0 ? `${attempt.count} soal` : "—"}
                          {levelLabel ? ` · ${levelLabel}` : ""}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-muted">
                          {attempt.correct}/{attempt.total}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[12px] ${
                            attempt.score >= 70
                              ? "border-success/50 text-success"
                              : "border-border text-muted"
                          }`}
                        >
                          {attempt.score}%
                        </span>
                        <button
                          type="button"
                          disabled={busy === "history-delete"}
                          onClick={() => onDeleteHistory(realIndex)}
                          aria-label="Hapus riwayat"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border text-muted transition-colors duration-150 hover:text-danger disabled:opacity-40"
                        >
                          <Trash2 size={12} aria-hidden />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <Modal
            open={confirmSubmit}
            tone="error"
            title="Masih ada soal belum dijawab"
            message={`${total - answeredCount} dari ${total} soal belum dijawab. Yakin ingin mengumpulkan sekarang?`}
            confirmLabel="Ya, kumpulkan"
            cancelLabel="Periksa lagi"
            busy={busy === "grade"}
            onClose={() => setConfirmSubmit(false)}
            onConfirm={() => {
              setConfirmSubmit(false);
              onSubmitQuiz();
            }}
          />
        </>
      )}

      {tab === "rencana" && (
        <>
          {/* Plan */}
          <section className="mt-4 rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
                <CalendarCheck size={13} aria-hidden /> Rencana harian
              </h3>
              <button
                type="button"
                disabled={busy === "plan"}
                onClick={onPlan}
                className={chipClass}
              >
                {busy === "plan"
                  ? "Menyusun..."
                  : topic.plan.length
                    ? "Buat ulang rencana"
                    : "Buat rencana"}
              </button>
            </div>
            {topic.plan.length === 0 ? (
              <p className="mt-2 text-[13px] text-muted">
                Belum ada rencana. Isi tanggal target agar rencana menyesuaikan waktu.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {topic.plan.map((item) => {
                  const isToday = item.day === currentDay;
                  return (
                    <li
                      key={item.day}
                      className={`rounded-lg border px-3 py-2 ${
                        isToday
                          ? "border-primary/40 bg-primary/5"
                          : "border-border"
                      }`}
                    >
                      <p className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                        <span className="rounded border border-border px-1.5 py-0.5">
                          Hari {item.day}
                        </span>
                        {isToday && <span className="text-primary">Hari ini</span>}
                      </p>
                      {item.focus && (
                        <p className="mt-1 text-[13px]">
                          <MathText content={item.focus} />
                        </p>
                      )}
                      {item.tasks.length > 0 && (
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12px] text-muted">
                          {item.tasks.map((task, index) => (
                            <li key={index}>
                              <MathText content={task} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Review */}
          <section className="mt-4 rounded-lg border border-border bg-surface p-4">
            <h3 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
              <RefreshCw size={13} aria-hidden /> Review terjadwal
            </h3>
            <p className="mt-1 text-[12px] text-muted">
              {topic.next_review_at
                ? `Review berikutnya: ${formatDate(topic.next_review_at)} (masuk Jadwal + Telegram/PWA).`
                : "Jadwalkan pengulangan agar materi tidak lupa."}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[1, 3, 7, 14].map((days) => (
                <button
                  key={days}
                  type="button"
                  disabled={busy === "review"}
                  onClick={() => onReview(days)}
                  className={chipClass}
                >
                  +{days} hari
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}