/**
 * Self-check for the pure analytics derivation.
 * Run: node src/lib/studyAnalytics.check.ts
 */
import assert from "node:assert/strict";

import {
  buildAnalytics,
  daysUntil,
  type AnalyticsTopic,
} from "./studyAnalytics.ts";

const NOW = new Date("2026-12-08T00:00:00Z");

function topic(partial: Partial<AnalyticsTopic>): AnalyticsTopic {
  return {
    id: partial.id ?? "t",
    title: partial.title ?? "Topik",
    seksi: partial.seksi ?? "",
    subject: partial.subject ?? "",
    status: partial.status ?? "active",
    progress: partial.progress ?? 0,
    target_date: partial.target_date ?? null,
    created_at: partial.created_at ?? null,
    quiz_history: partial.quiz_history ?? [],
    wrong_questions: partial.wrong_questions ?? [],
  };
}

// daysUntil: future positive, past negative, day-boundary math.
assert.equal(daysUntil("2026-12-10", NOW), 2);
assert.equal(daysUntil("2026-12-06", NOW), -2);
assert.equal(daysUntil("2026-12-08", NOW), 0);

// Trend + average over quiz history (sorted by `at`).
const trendTopics = [
  topic({
    quiz_history: [
      { score: 100, at: "2026-01-01" },
      { score: 100, at: "2026-01-02" },
      { score: 0, at: "2026-01-03" },
      { score: 0, at: "2026-01-04" },
    ],
  }),
];
const trend = buildAnalytics(trendTopics, NOW);
assert.equal(trend.count, 4);
assert.equal(trend.avg, 50);
assert.equal(trend.trend, -100); // latest half (0) minus earlier half (100)

// Area lemah: weakest average progress first.
const weak = buildAnalytics(
  [
    topic({ seksi: "TWK", progress: 40 }),
    topic({ seksi: "TWK", progress: 60, wrong_questions: [1] }),
    topic({ seksi: "TKP", progress: 10 }),
  ],
  NOW,
);
assert.deepEqual(
  weak.seksi.map((row) => row.name),
  ["TKP", "TWK"],
);
assert.equal(weak.seksi[1].progress, 50);
assert.equal(weak.seksi[1].wrong, 1);

// Pace: 10 days in, 10 days left => expected 50%; progress 10% is behind.
const pace = buildAnalytics(
  [
    topic({
      id: "pace",
      created_at: "2026-11-28T00:00:00Z",
      target_date: "2026-12-18T00:00:00Z",
      progress: 10,
    }),
  ],
  NOW,
);
assert.equal(pace.targets.length, 1);
assert.equal(pace.targets[0].left, 10);
assert.equal(pace.targets[0].behind, true);

// On-track topic (progress above linear expectation) is not flagged.
const onTrack = buildAnalytics(
  [
    topic({
      created_at: "2026-11-28T00:00:00Z",
      target_date: "2026-12-18T00:00:00Z",
      progress: 80,
    }),
  ],
  NOW,
);
assert.equal(onTrack.targets[0].behind, false);

// No history, no targets => empty panel.
const empty = buildAnalytics([topic({})], NOW);
assert.equal(empty.count, 0);
assert.equal(empty.targets.length, 0);

console.log("studyAnalytics: all checks passed");
