-- Foothold: the month a person graduates, when they set it themself (user, 2026-11-29, graduation window option A).
-- Roles that state a graduation window ("You will graduate between Fall 2026 and Summer 2027") are checked against the
-- person's graduation month: fits, close (up to three months after) or outside. The month is read from the resume in
-- the browser ("Sep 2025 – Jul 2027 (Expected)") and shown on the profile next to the words it came from; this column
-- holds it only when the person changes it, and then it wins over the resume. Null: use the resume.
--
-- One column on the person's own row, 'YYYY-MM'. Nothing else changes: the row's policies (each person reads and
-- writes only their own row) and the table's grants (20261111180000_foothold_profiles.sql: select, insert, update and
-- delete to authenticated only, nothing to anon or service_role) already cover a new column. A new resume (upsert of
-- the resume columns) leaves it as it is. Rolled-back trial 2026-11-29: the owner sets it, another person changes 0
-- rows, anon is refused, '2027-13' is refused. Reviewed 2026-11-29; applied 2026-11-29 on the user's word (log.md).

alter table public.fh_profiles
  add column graduation text check (graduation ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$');
