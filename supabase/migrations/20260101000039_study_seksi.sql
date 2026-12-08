-- AXTRA — Belajar: struktur Ujian -> Seksi -> Topik.
-- `exam` is the collection (e.g. CPNS) and `seksi` is the structured section
-- (TWK/TIU/TKP). Both are additive; the legacy free-text `subject` stays for
-- backward compatibility and is backfilled here.

alter table public.study_topics
    add column if not exists exam text not null default '',
    add column if not exists seksi text not null default '';

-- Backfill: derive seksi from the title/category when it mentions a section.
update public.study_topics
set seksi = substring(upper(title || ' ' || subject) from '(TWK|TIU|TKP)')
where seksi = ''
  and upper(title || ' ' || subject) ~ '(TWK|TIU|TKP)';

-- Backfill: an explicit category that is already a section name.
update public.study_topics
set seksi = upper(subject)
where seksi = '' and upper(subject) in ('TWK', 'TIU', 'TKP');

-- Backfill: default exam bucket for CPNS material.
update public.study_topics
set exam = 'CPNS'
where exam = '' and upper(title || ' ' || subject) ~ 'CPNS';