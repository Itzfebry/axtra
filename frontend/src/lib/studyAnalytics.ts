/**
 * Belajar analytics — pure derivation used by the "Analitik" panel.
 * Kept free of React/DOM imports so it can be exercised with `node`.
 */

export type AnalyticsTopic = {
  id: string;
  title: string;
  seksi: string;
  subject: string;
  status: string;
  progress: number;
  target_date: string | null;
  created_at: string | null;
  quiz_history: { score: number; at: string | null }[];
  wrong_questions: unknown[];
};

export type SeksiRow = { name: string; progress: number; wrong: number };
export type TargetRow = {
  id: string;
  title: string;
  left: number;
  progress: number;
  behind: boolean;
};

const DAY = 86_400_000;

/** Whole days from today to an ISO date (negative once the date has passed). */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const target = new Date(iso);
  return Math.ceil(
    (Date.UTC(target.getFullYear(), target.getMonth(), target.getDate()) -
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
      DAY,
  );
}

export function buildAnalytics(topics: AnalyticsTopic[], now: Date = new Date()) {
  const attempts = topics
    .flatMap((topic) => topic.quiz_history)
    .slice()
    .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
  const mean = (list: typeof attempts) =>
    list.length
      ? Math.round(list.reduce((sum, item) => sum + item.score, 0) / list.length)
      : 0;
  const half = Math.floor(attempts.length / 2);
  const trend =
    attempts.length >= 4
      ? mean(attempts.slice(half)) - mean(attempts.slice(0, half))
      : 0;

  // Area lemah: average progress per section, weakest first.
  const groups = new Map<string, { n: number; sum: number; wrong: number }>();
  for (const topic of topics) {
    const key = (topic.seksi || topic.subject).trim() || "Tanpa seksi";
    const row = groups.get(key) ?? { n: 0, sum: 0, wrong: 0 };
    row.n += 1;
    row.sum += topic.progress;
    row.wrong += topic.wrong_questions.length;
    groups.set(key, row);
  }
  const seksi: SeksiRow[] = [...groups.entries()]
    .map(([name, row]) => ({
      name,
      wrong: row.wrong,
      progress: Math.round(row.sum / row.n),
    }))
    .sort((a, b) => a.progress - b.progress || b.wrong - a.wrong);

  // Pace target: linear expectation between creation and the deadline.
  // ponytail: assumes uniform daily pace; swap for per-day plan tasks if we
  // ever want "expected by the plan" instead of "expected by the calendar".
  const targets: TargetRow[] = topics
    .filter((topic) => topic.status === "active" && topic.target_date)
    .map((topic) => {
      const left = daysUntil(topic.target_date as string, now);
      const start = topic.created_at ? new Date(topic.created_at) : now;
      const total = Math.max(
        1,
        Math.ceil(
          (new Date(topic.target_date as string).getTime() - start.getTime()) /
            DAY,
        ),
      );
      const expected = Math.min(
        100,
        Math.max(0, Math.round(((total - left) / total) * 100)),
      );
      return {
        id: topic.id,
        title: topic.title,
        left,
        progress: topic.progress,
        behind: topic.progress < expected - 5,
      };
    })
    .sort((a, b) => Number(b.behind) - Number(a.behind) || a.left - b.left);

  return {
    count: attempts.length,
    recent: attempts.slice(-12),
    avg: mean(attempts),
    trend,
    seksi,
    targets,
  };
}
