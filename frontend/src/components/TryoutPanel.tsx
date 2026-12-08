"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { MathText } from "@/components/Markdown";
import {
  generateTryoutBank,
  getTryoutBank,
  listTryoutAttempts,
  startTryout,
  submitTryout,
  type TryoutAttempt,
  type TryoutBank,
  type TryoutSection,
} from "@/lib/api";

const SECTIONS: { key: TryoutSection; label: string; hint: string }[] = [
  { key: "twk", label: "TWK", hint: "Pancasila · UUD · NKRI" },
  { key: "tiu", label: "TIU", hint: "Verbal · numerik · figural" },
  { key: "tkp", label: "TKP", hint: "Pelayanan · integritas · sosial" },
];

const SECTION_LABEL: Record<string, string> = {
  twk: "TWK",
  tiu: "TIU",
  tkp: "TKP",
};

const chipClass =
  "inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-[12px] text-muted transition-colors duration-150 hover:text-foreground disabled:opacity-40";
const primaryButton =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-opacity duration-150 hover:opacity-90 disabled:opacity-50";

function formatClock(total: number): string {
  const clamped = Math.max(0, total);
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function TryoutPanel() {
  const [bank, setBank] = useState<TryoutBank | null>(null);
  const [history, setHistory] = useState<TryoutAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [attempt, setAttempt] = useState<TryoutAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [current, setCurrent] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const submittedRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextBank, attempts] = await Promise.all([
        getTryoutBank(),
        listTryoutAttempts(),
      ]);
      setBank(nextBank);
      setHistory(attempts);
      const active = attempts.find((item) => item.status === "active");
      if (active) {
        setAttempt(active);
        setAnswers(
          Object.fromEntries(active.answers.map((value, index) => [index, value])),
        );
        setSecondsLeft(active.seconds_left);
        setCurrent(0);
        submittedRef.current = false;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat tryout.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Tick the countdown while an attempt is running.
  useEffect(() => {
    if (!attempt || attempt.status !== "active") return;
    const timer = setInterval(
      () => setSecondsLeft((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [attempt?.id, attempt?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useCallback(
    async (auto = false) => {
      if (!attempt) return;
      submittedRef.current = true;
      setBusy("submit");
      setError(null);
      try {
        const payload = attempt.questions.map((_, index) => answers[index] ?? -1);
        const done = await submitTryout(attempt.id, payload);
        setAttempt(done);
        setHistory((prev) => [done, ...prev.filter((item) => item.id !== done.id)]);
        setNotice(
          auto
            ? "Waktu habis — tryout dikumpulkan otomatis."
            : "Tryout dikumpulkan. Lihat hasil di bawah.",
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal mengumpulkan tryout.");
      } finally {
        setBusy(null);
      }
    },
    [attempt, answers],
  );

  // Auto-submit once the clock hits zero.
  useEffect(() => {
    if (attempt?.status === "active" && secondsLeft === 0 && !submittedRef.current) {
      void submit(true);
    }
  }, [secondsLeft, attempt?.status, submit]);

  async function generate(section: TryoutSection) {
    setBusy(`gen-${section}`);
    setError(null);
    setNotice(null);
    try {
      const result = await generateTryoutBank(section, 10);
      setNotice(
        `+${result.added} soal ${SECTION_LABEL[section]} (total ${result.total}).`,
      );
      setBank(await getTryoutBank());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat soal.");
    } finally {
      setBusy(null);
    }
  }

  async function start() {
    setBusy("start");
    setError(null);
    setNotice(null);
    try {
      const started = await startTryout();
      submittedRef.current = false;
      setAttempt(started);
      setAnswers({});
      setCurrent(0);
      setSecondsLeft(started.seconds_left);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memulai tryout.");
    } finally {
      setBusy(null);
    }
  }

  const missing = bank
    ? SECTIONS.filter(
        ({ key }) => (bank.counts[key] ?? 0) < (bank.required[key] ?? 0),
      )
    : [];
  const ready = bank !== null && missing.length === 0;

  if (attempt?.status === "active") {
    return (
      <section className="mt-4 rounded-lg border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wide text-muted">
            <Clock size={14} aria-hidden /> Tryout SKD
            <span className="ml-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-normal normal-case text-foreground">
              {SECTION_LABEL[attempt.questions[current]?.section] ?? ""}
            </span>
          </h2>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[13px] tabular-nums ${
                secondsLeft < 300
                  ? "border-danger/50 text-danger"
                  : "border-border text-foreground"
              }`}
            >
              <Clock size={13} aria-hidden /> {formatClock(secondsLeft)}
            </span>
            <button
              type="button"
              disabled={busy === "submit"}
              onClick={() => void submit(false)}
              className={primaryButton}
            >
              <Check size={14} aria-hidden />
              {busy === "submit" ? "Mengumpulkan..." : "Kumpulkan"}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-2 text-[12px] text-danger">
            {error}
          </p>
        )}

        <div className="mt-3 grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-lg border border-border p-2">
            <p className="px-1 text-[11px] text-muted">
              Terjawab {Object.keys(answers).length}/{attempt.total_questions}
            </p>
            <div className="mt-1.5 grid grid-cols-10 gap-1">
              {attempt.questions.map((_, index) => {
                const answered = answers[index] !== undefined;
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setCurrent(index)}
                    aria-label={`Soal ${index + 1}`}
                    aria-current={index === current}
                    className={`inline-flex h-6 items-center justify-center rounded border text-[10px] ${
                      index === current
                        ? "border-foreground/50 bg-surface-muted text-foreground ring-1 ring-foreground/30"
                        : answered
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border text-muted hover:text-foreground"
                    }`}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="rounded-lg border border-border p-3">
            <p className="text-[11px] text-muted">
              Soal {current + 1} dari {attempt.total_questions}
            </p>
            <p className="mt-2 text-[15px] font-medium leading-relaxed">
              <MathText content={attempt.questions[current].question} />
            </p>
            <div className="mt-3 space-y-1.5">
              {attempt.questions[current].options.map((option, index) => {
                const picked = answers[current] === index;
                const letter = String.fromCharCode(65 + index);
                return (
                  <label
                    key={index}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-[14px] ${
                      picked
                        ? "border-foreground/40 bg-surface-muted text-foreground"
                        : "border-border text-muted"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`tryout-${attempt.id}-${current}`}
                      checked={picked}
                      onChange={() =>
                        setAnswers((prev) => ({ ...prev, [current]: index }))
                      }
                      className="mt-1 h-3.5 w-3.5 shrink-0 accent-foreground"
                    />
                    <span className="min-w-0">
                      <span className="mr-1.5 font-medium text-muted">{letter}.</span>
                      <MathText content={option} />
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={current === 0}
                onClick={() => setCurrent((value) => Math.max(0, value - 1))}
                className={chipClass}
              >
                <ArrowLeft size={12} aria-hidden /> Sebelumnya
              </button>
              <button
                type="button"
                disabled={current >= attempt.total_questions - 1}
                onClick={() =>
                  setCurrent((value) =>
                    Math.min(attempt.total_questions - 1, value + 1),
                  )
                }
                className={chipClass}
              >
                Berikutnya <ArrowRight size={12} aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-4 rounded-lg border border-border bg-surface">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-[13px] font-medium uppercase tracking-wide text-muted [&::-webkit-details-marker]:hidden">
          <Trophy size={13} aria-hidden /> Tryout SKD
          <span className="ml-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-normal normal-case">
            100 menit
          </span>
          <RefreshCw
            size={13}
            className="ml-auto"
            aria-hidden
            onClick={(event) => {
              event.preventDefault();
              void load();
            }}
          />
        </summary>

        <div className="px-4 pb-4">
          {loading && !bank && (
            <p className="text-[13px] text-muted">Memuat bank soal...</p>
          )}

          {error && (
            <p role="alert" className="mt-1 text-[12px] text-danger">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-1 rounded-lg border border-border px-3 py-2 text-[12px] text-muted">
              {notice}
            </p>
          )}

          {bank && (
            <>
              <p className="text-[12px] text-muted">
                Simulasi SKD penuh: TWK 30 · TIU 35 · TKP 45 · 100 menit. Butuh bank
                soal tiap seksi sebelum mulai.
              </p>
              <div className="mt-2 space-y-1.5">
                {SECTIONS.map(({ key, label, hint }) => {
                  const have = bank.counts[key] ?? 0;
                  const need = bank.required[key] ?? 0;
                  const enough = have >= need;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-[13px] font-medium">
                          {label}
                          <span
                            className={`rounded border px-1.5 text-[11px] font-normal ${
                              enough
                                ? "border-success/50 text-success"
                                : "border-border text-muted"
                            }`}
                          >
                            {have}/{need}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted">
                          {hint}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={busy === `gen-${key}`}
                        onClick={() => void generate(key)}
                        className={chipClass}
                      >
                        <Sparkles size={12} aria-hidden />
                        {busy === `gen-${key}` ? "Menyusun..." : "+10 soal"}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!ready || busy === "start"}
                  onClick={() => void start()}
                  className={primaryButton}
                >
                  <Play size={14} aria-hidden />
                  {busy === "start" ? "Menyiapkan..." : "Mulai tryout"}
                </button>
                {!ready && (
                  <span className="text-[12px] text-muted">
                    Kurang: {missing.map(({ key }) => SECTION_LABEL[key]).join(", ")}
                  </span>
                )}
              </div>
            </>
          )}

          {attempt?.result && (
            <div className="mt-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium">
                  Hasil tryout ({new Date(attempt.submitted_at ?? "").toLocaleString("id-ID")})
                </span>
                <span
                  className={`rounded border px-2 py-0.5 text-[12px] ${
                    attempt.result.passed
                      ? "border-success/50 text-success"
                      : "border-danger/50 text-danger"
                  }`}
                >
                  {attempt.result.passed ? "Lulus SKD" : "Belum lulus"}
                </span>
              </div>
              <div className="mt-2 space-y-1">
                {attempt.result.sections.map((row) => (
                  <div
                    key={row.section}
                    className="flex items-center justify-between text-[12px]"
                  >
                    <span className="text-muted">
                      {SECTION_LABEL[row.section]} · {row.correct}/{row.total}
                    </span>
                    <span className="flex items-center gap-2">
                      <span>
                        {row.score}/{row.total * 5}
                      </span>
                      <span className="text-muted">min {row.passing}</span>
                      <span
                        className={
                          row.passed ? "text-success" : "text-danger"
                        }
                      >
                        {row.passed ? "✓" : "✕"}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-[13px]">
                <span className="font-medium">
                  Total {attempt.result.total_score}/{attempt.result.total_max}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAttempt(null);
                    setAnswers({});
                    setNotice(null);
                  }}
                  className={chipClass}
                >
                  Tutup hasil
                </button>
              </div>
            </div>
          )}

          {history.some((item) => item.status === "submitted") && !attempt?.result && (
            <ul className="mt-3 space-y-1 border-t border-border pt-2">
              {history
                .filter((item) => item.status === "submitted")
                .slice(0, 5)
                .map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between text-[12px] text-muted"
                  >
                    <span>
                      {item.submitted_at
                        ? new Date(item.submitted_at).toLocaleDateString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </span>
                    <span
                      className={
                        item.result?.passed ? "text-success" : "text-danger"
                      }
                    >
                      {item.result?.total_score ?? 0}/{item.result?.total_max ?? 0}
                      {item.result?.passed ? " · Lulus" : " · Belum lulus"}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </details>
    </section>
  );
}