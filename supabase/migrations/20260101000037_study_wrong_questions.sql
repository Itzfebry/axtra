-- AXTRA — Belajar: bank soal salah.
-- After grading, the wrong answers are kept so the topic can be re-drilled
-- and rescheduled (SM-2 lite). Each entry: {index, answer, explanation}.

alter table public.study_topics
    add column if not exists wrong_questions jsonb not null default '[]'::jsonb;
