"use client";

import {
  AlertTriangle,
  BarChart3,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useMemo } from "react";

import type { StudyTopic } from "@/lib/api";
import { buildAnalytics } from "@/lib/studyAnalytics";

/** Belajar analytics panel: score trend, weakest section, deadline pace. */
export function StudyAnalytics({ topics }: { topics: StudyTopic[] }) {
  const model = useMemo(() => buildAnalytics(topics), [topics]);

  if (model.count === 0 && model.targets.length === 0) return null;

  return (
    <section className="mt-4 rounded-lg border border-border bg-surface">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-[13px] font-medium uppercase tracking-wide text-muted [&::-webkit-details-marker]:hidden">
          <BarChart3 size={13} aria-hidden /> Analitik
        </summary>
        <div className="space-y-4 px-4 pb-4">
          {model.count > 0 && (
            <div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-foreground">Tren skor</span>
                <span className="flex items-center gap-1.5">
                  {model.trend > 0 ? (
                    <>
                      <TrendingUp size={13} className="text-success" aria-hidden />
                      <span className="text-success">+{model.trend}</span>
                    </>
                  ) : model.trend < 0 ? (
                    <>
                      <TrendingDown size={13} className="text-danger" aria-hidden />
                      <span className="text-danger">{model.trend}</span>
                    </>
                  ) : (
                    <span className="text-muted">stabil</span>
                  )}
                  <span className="text-muted">
                    · rata-rata {model.avg} · {model.count} kuis
                  </span>
                </span>
              </div>
              <div
                className="mt-2 flex h-14 items-end gap-1"
                role="img"
                aria-label="Grafik skor kuis terakhir"
              >
                {model.recent.map((attempt, index) => (
                  <span
                    key={index}
                    title={`${attempt.score}`}
                    className={`w-full rounded-sm ${
                      attempt.score >= 75
                        ? "bg-primary"
                        : attempt.score >= 50
                          ? "bg-primary/50"
                          : "bg-danger/60"
                    }`}
                    style={{ height: `${Math.max(6, attempt.score)}%` }}
                  />
                ))}
              </div>
            </div>
          )}

          {model.seksi.length > 0 && (
            <div>
              <h3 className="text-[12px] font-medium text-foreground">
                Area lemah
              </h3>
              <div className="mt-2 space-y-1.5">
                {model.seksi.map((row, index) => (
                  <div
                    key={row.name}
                    className="flex items-center gap-2 text-[12px]"
                  >
                    <span className="w-24 shrink-0 truncate">{row.name}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                      <span
                        className={`block h-full ${
                          index === 0 && row.progress < 100
                            ? "bg-danger/70"
                            : "bg-primary"
                        }`}
                        style={{ width: `${row.progress}%` }}
                      />
                    </span>
                    <span className="w-9 shrink-0 text-right tabular-nums">
                      {row.progress}%
                    </span>
                    {row.wrong > 0 && (
                      <span className="w-16 shrink-0 text-right text-muted">
                        {row.wrong} salah
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {model.targets.length > 0 && (
            <div>
              <h3 className="text-[12px] font-medium text-foreground">
                Pace target
              </h3>
              <div className="mt-2 space-y-1.5">
                {model.targets.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="min-w-0 truncate">{row.title}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-muted">
                        {row.left >= 0
                          ? `${row.left} hari lagi`
                          : `lewat ${-row.left} hari`}
                      </span>
                      <span className="tabular-nums">{row.progress}%</span>
                      {row.behind && (
                        <span className="flex items-center gap-0.5 text-danger">
                          <AlertTriangle size={12} aria-hidden /> tertinggal
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
