-- AXTRA — Belajar: Tryout SKD (CPNS) — bank soal per seksi + attempt ber-timer.
-- The bank is kept separate from per-topic study quizzes. An attempt snapshots
-- the full SKD composition (TWK 30 / TIU 35 / TKP 45) and a 100-minute deadline.

create table if not exists public.tryout_questions (
    id uuid primary key default extensions.gen_random_uuid(),
    user_id uuid not null default '00000000-0000-0000-0000-000000000001',
    section text not null,                 -- twk | tiu | tkp
    question text not null,
    options jsonb not null default '[]'::jsonb,
    answer integer not null default 0,
    explanation text not null default '',
    created_at timestamptz not null default now()
);

create index if not exists tryout_questions_user_section_idx
    on public.tryout_questions (user_id, section);

create table if not exists public.tryout_attempts (
    id uuid primary key default extensions.gen_random_uuid(),
    user_id uuid not null default '00000000-0000-0000-0000-000000000001',
    status text not null default 'active', -- active | submitted | expired
    questions jsonb not null default '[]'::jsonb,  -- snapshot (holds answer keys)
    answers jsonb not null default '[]'::jsonb,
    result jsonb not null default '{}'::jsonb,
    started_at timestamptz not null default now(),
    expires_at timestamptz not null,
    submitted_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists tryout_attempts_user_status_idx
    on public.tryout_attempts (user_id, status, created_at desc);
