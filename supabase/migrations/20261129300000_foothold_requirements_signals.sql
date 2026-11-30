-- Foothold: four requirement signals, part 1 of 2: the columns, the worker's write, and the signals every role carries
-- (docs/judge-signals.md). NOT APPLIED: written by data-scout on 2026-11-29 for the lead to apply. Part 2
-- (20261129300100_foothold_requirements_filters.sql) adds the filters to the roles lists and their counts; apply this
-- file first. Two files rather than one only to keep each under 400 lines.
--
-- What: four signals read from fh_postings.text, each yes / no / unclear / not stated (null here) with the sentence it
-- comes from, copied character for character, 1 to 400 characters; rules first, the model (fh-signals' model task)
-- only for sentences the rules cannot settle, as visa in v2. unclear (the user's decision, 2026-11-29): the post says
-- something the rules cannot settle, or its sentences disagree; the rules store unclear with the first such sentence
-- and send them to the model, which sets yes or no, keeps unclear, or finds nothing there (not stated). The filters
-- treat unclear like not stated: only an explicit contradiction hides a role. SIGNALS_VERSION becomes 3, so the rules task reads every open
-- posting again once the new worker is deployed.
-- Why: students on F-1 visas, and anyone who cannot move without help, need to know what a role asks of them before
-- they spend time on it.
--
-- The user's definitions, agreed one at a time on 2026-11-29:
--   sponsorship: conditional sponsorship ("may sponsor", "for exceptional candidates", "if applicable", "at our
--     discretion") = yes; H-1B transfers only / no new petitions = no; explicitly no ("not eligible for visa
--     sponsorship or transfers", "authorized to work without sponsorship now or in the future") = no; silence = not stated.
--   opt_cpt: yes only when the post explicitly accepts or supports OPT, STEM OPT or CPT; no only when it explicitly lists
--     OPT/CPT among statuses it cannot support (a list sentence after a no-sponsorship sentence; the quote is the list);
--     "no sponsorship now or in the future" alone = not stated. CPT counts only beside F-1, OPT, visa, student or
--     work-authorization words (never medical billing codes, "CPT coding" or phlebotomy certificates).
--   citizenship (US citizenship or security clearance required): yes = citizens / green-card holders / US persons only,
--     ITAR or export control, a clearance held or obtainable; a clearance only preferred = not stated; equal-opportunity
--     lines never count. no = an explicit statement that it is not required (basis 'stated'), OR the posting's
--     sponsorship is yes, in which case the quote is the sponsorship sentence and basis = 'sponsorship'.
--   relocation: yes = relocation support, assistance, a package or a stipend offered (for qualifying employees too);
--     no = explicitly none; "must be willing to relocate" without support = not stated.
-- visa (v2) keeps agreeing with them, checked below for rows of version 3 and later: sponsors <=> sponsorship yes;
-- citizens_only <=> citizenship yes (stated); no_sponsorship <=> sponsorship no and citizenship not yes.
--
-- Shape added to fh_signals_json (agreed with the lead and web-ui; every caller of fh_signals_json gets it):
--   "requirements": {"sponsorship": {"value": "yes"|"no"|"unclear"|"not_stated", "quote": "..."}, "opt_cpt": {...},
--                    "citizenship": {"value": ..., "quote": "...", "basis": "stated"|"sponsorship"}, "relocation": {...}}
-- absent when the posting has no row, its row is older than version 3 (not read yet), or its row was written empty by
-- fh_set_signals' safety path (`emptied`: a quote was not in the text, so nothing was read; showing "not stated" there
-- would be a claim the post never made); when present all four keys are there; quote exactly when value is yes, no
-- or unclear (basis with citizenship then); public callers (p_strip_emails) strip emails from quotes.
--
-- Apply this file BEFORE deploying the v3 worker: the v2 fh_set_signals would stamp the worker's rows version 3 while
-- dropping the requirement keys it does not know, so they would read as "not stated".
--
-- Security: no policy, grant or owner changes. fh_set_signals stays a service-role-only definer function with the same
-- refusal rules; fh_signals_json stays executable by authenticated only, and the public definer functions call it.
-- The values repeated here and in supabase/functions/fh-signals/lib/ are checked against each other by
-- lib/migration.test.ts.

-- 1. The columns ----------------------------------------------------------------------------------------------------

-- 'yes', 'no' or 'unclear', null = not stated; a value never without its quote. A v2 row (version 2) has them all null,
-- which the reads show as "not read yet". emptied: the row was written empty by fh_set_signals' safety path. Adding
-- nullable columns, and a not-null column with a constant default, rewrites nothing.
alter table public.fh_posting_signals
  add column sponsorship text check (sponsorship in ('yes', 'no', 'unclear')),
  add column sponsorship_quote text check (char_length(sponsorship_quote) between 1 and 400),
  add column opt_cpt text check (opt_cpt in ('yes', 'no', 'unclear')),
  add column opt_cpt_quote text check (char_length(opt_cpt_quote) between 1 and 400),
  add column citizenship text check (citizenship in ('yes', 'no', 'unclear')),
  add column citizenship_quote text check (char_length(citizenship_quote) between 1 and 400),
  add column citizenship_basis text check (citizenship_basis in ('stated', 'sponsorship')),
  add column relocation text check (relocation in ('yes', 'no', 'unclear')),
  add column relocation_quote text check (char_length(relocation_quote) between 1 and 400),
  add column emptied boolean not null default false,
  add constraint fh_posting_signals_sponsorship_quoted check ((sponsorship is null) = (sponsorship_quote is null)),
  add constraint fh_posting_signals_opt_cpt_quoted check ((opt_cpt is null) = (opt_cpt_quote is null)),
  add constraint fh_posting_signals_citizenship_quoted check (
    (citizenship is null) = (citizenship_quote is null) and (citizenship is null) = (citizenship_basis is null)),
  -- basis 'sponsorship' only for citizenship no beside sponsorship yes, quoted with the same sentence
  add constraint fh_posting_signals_citizenship_basis check (
    citizenship_basis is distinct from 'sponsorship'
    or coalesce(citizenship = 'no' and sponsorship = 'yes' and citizenship_quote = sponsorship_quote, false)),
  add constraint fh_posting_signals_relocation_quoted check ((relocation is null) = (relocation_quote is null)),
  -- No two truths: from version 3 on, visa is what the requirements say
  add constraint fh_posting_signals_visa_agrees check (version < 3 or (
    (visa is not distinct from 'sponsors') = (sponsorship is not distinct from 'yes')
    and (visa is not distinct from 'citizens_only') = (citizenship is not distinct from 'yes' and citizenship_basis is not distinct from 'stated')
    and (visa is not distinct from 'no_sponsorship') = (sponsorship is not distinct from 'no' and citizenship is distinct from 'yes')));

-- 2. The write -------------------------------------------------------------------------------------------------------

-- As in 20261122200000_foothold_posting_signals.sql, with the nine new columns. The same rules: a row is skipped when
-- its posting is gone, its text changed since the claim, or a newer version is stored; written EMPTY when any quote or
-- pending sentence is not a substring of the posting's current text, or a pending entry is malformed. Pending kinds:
-- {kind: 'years', sentence, value: 0..40}, {kind: 'sponsorship' | 'opt_cpt' | 'citizenship' | 'relocation', sentence},
-- and v2's {kind: 'visa', sentence}, still accepted so the v2 worker deployed until the lead deploys v3 is not refused
-- in between (the v3 worker never writes it). Anything the table's checks refuse fails the whole call.
-- A row written empty has emptied = true (fh_signals_json then shows no requirements); any other write sets it false.
-- Returns {"written", "emptied", "skipped"}. Every write sets model_tries back to 0. Only the worker calls it.
create or replace function public.fh_set_signals(version integer, rows jsonb)
returns jsonb
language sql volatile security definer set search_path = '' as $$
  with input as (
    select distinct on (r.posting_id) r.*
    from jsonb_to_recordset(case when jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) <= 500 then rows else '[]'::jsonb end) as r(
      posting_id bigint, text_md5 text, years_min integer, years_required boolean, years_quote text,
      salary_min numeric, salary_max numeric, salary_currency text, salary_period text, salary_ote boolean, salary_quote text,
      visa text, visa_quote text, equity boolean, equity_quote text, k401 boolean, k401_quote text,
      sponsorship text, sponsorship_quote text, opt_cpt text, opt_cpt_quote text,
      citizenship text, citizenship_quote text, citizenship_basis text, relocation text, relocation_quote text,
      pending jsonb, settled_by text)
    order by r.posting_id
  ),
  checked as (
    select i.*, (
      (i.years_quote is null or strpos(p.text, i.years_quote) > 0)
      and (i.salary_quote is null or strpos(p.text, i.salary_quote) > 0)
      and (i.visa_quote is null or strpos(p.text, i.visa_quote) > 0)
      and (i.equity_quote is null or strpos(p.text, i.equity_quote) > 0)
      and (i.k401_quote is null or strpos(p.text, i.k401_quote) > 0)
      and (i.sponsorship_quote is null or strpos(p.text, i.sponsorship_quote) > 0)
      and (i.opt_cpt_quote is null or strpos(p.text, i.opt_cpt_quote) > 0)
      and (i.citizenship_quote is null or strpos(p.text, i.citizenship_quote) > 0)
      and (i.relocation_quote is null or strpos(p.text, i.relocation_quote) > 0)
      and (i.pending is null or (jsonb_typeof(i.pending) = 'array' and not exists (
        select 1 from jsonb_array_elements(i.pending) e
        where jsonb_typeof(e) is distinct from 'object'
          or jsonb_typeof(e -> 'sentence') is distinct from 'string'
          or e ->> 'kind' is null
          or char_length(e ->> 'sentence') not between 1 and 400
          or strpos(p.text, e ->> 'sentence') = 0
          or not (
            (e ->> 'kind' in ('sponsorship', 'opt_cpt', 'citizenship', 'relocation', 'visa'))
            or (e ->> 'kind' = 'years' and case when jsonb_typeof(e -> 'value') = 'number'
                                                then (e ->> 'value')::numeric between 0 and 40 else false end))
      )))
    ) as ok
    from input i
    join public.fh_postings p on p.id = i.posting_id
    where md5(p.text) = i.text_md5
  ),
  written as (
    insert into public.fh_posting_signals as t (
      posting_id, version, text_md5, years_min, years_required, years_quote,
      salary_min, salary_max, salary_currency, salary_period, salary_ote, salary_quote,
      visa, visa_quote, equity, equity_quote, k401, k401_quote,
      sponsorship, sponsorship_quote, opt_cpt, opt_cpt_quote, citizenship, citizenship_quote, citizenship_basis,
      relocation, relocation_quote, emptied, pending, settled_by, extracted_at, checked_at)
    select c.posting_id, fh_set_signals.version, c.text_md5,
           case when c.ok then c.years_min end, case when c.ok then c.years_required end, case when c.ok then c.years_quote end,
           case when c.ok then c.salary_min end, case when c.ok then c.salary_max end, case when c.ok then c.salary_currency end,
           case when c.ok then c.salary_period end, case when c.ok then c.salary_ote end, case when c.ok then c.salary_quote end,
           case when c.ok then c.visa end, case when c.ok then c.visa_quote end,
           case when c.ok then c.equity end, case when c.ok then c.equity_quote end,
           case when c.ok then c.k401 end, case when c.ok then c.k401_quote end,
           case when c.ok then c.sponsorship end, case when c.ok then c.sponsorship_quote end,
           case when c.ok then c.opt_cpt end, case when c.ok then c.opt_cpt_quote end,
           case when c.ok then c.citizenship end, case when c.ok then c.citizenship_quote end, case when c.ok then c.citizenship_basis end,
           case when c.ok then c.relocation end, case when c.ok then c.relocation_quote end, not coalesce(c.ok, false),
           case when c.ok then c.pending end, case when c.ok then c.settled_by else 'rules' end, now(), now()
    from checked c
    on conflict (posting_id) do update set
      version = excluded.version, text_md5 = excluded.text_md5,
      years_min = excluded.years_min, years_required = excluded.years_required, years_quote = excluded.years_quote,
      salary_min = excluded.salary_min, salary_max = excluded.salary_max, salary_currency = excluded.salary_currency,
      salary_period = excluded.salary_period, salary_ote = excluded.salary_ote, salary_quote = excluded.salary_quote,
      visa = excluded.visa, visa_quote = excluded.visa_quote, equity = excluded.equity, equity_quote = excluded.equity_quote,
      k401 = excluded.k401, k401_quote = excluded.k401_quote,
      sponsorship = excluded.sponsorship, sponsorship_quote = excluded.sponsorship_quote,
      opt_cpt = excluded.opt_cpt, opt_cpt_quote = excluded.opt_cpt_quote,
      citizenship = excluded.citizenship, citizenship_quote = excluded.citizenship_quote, citizenship_basis = excluded.citizenship_basis,
      relocation = excluded.relocation, relocation_quote = excluded.relocation_quote, emptied = excluded.emptied,
      pending = excluded.pending, settled_by = excluded.settled_by,
      extracted_at = excluded.extracted_at, checked_at = excluded.checked_at, model_tries = 0
    where t.version <= excluded.version
    returning t.posting_id
  )
  select jsonb_build_object(
    'written', count(*) filter (where c.ok),
    'emptied', count(*) filter (where not coalesce(c.ok, false)),
    'skipped', (select count(*) from input) - count(*))
  from written w join checked c on c.posting_id = w.posting_id;
$$;
revoke all on function public.fh_set_signals(integer, jsonb) from public, anon, authenticated;
grant execute on function public.fh_set_signals(integer, jsonb) to service_role;

-- 3. What every role carries ---------------------------------------------------------------------------------------

-- As before, plus "requirements" (shape in the header) when the row is version 3 or later and not written empty. Same
-- signature, so every caller (fh_roles, fh_public_roles, fh_company, fh_public_company and the rest) returns it
-- without being replaced. jsonb_strip_nulls drops each quote and basis that is null (not stated) and the whole key for
-- older or emptied rows (and for a posting with no row, where s.emptied is null).
create or replace function public.fh_signals_json(s public.fh_posting_signals, p_strip_emails boolean default false)
returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'years', case when s.years_min is not null then jsonb_build_object(
      'min', s.years_min, 'required', s.years_required, 'quote', q.years) end,
    'salary', case when s.salary_min is not null then jsonb_build_object(
      'min', s.salary_min, 'max', s.salary_max, 'currency', s.salary_currency, 'period', s.salary_period,
      'ote', s.salary_ote, 'quote', q.salary) end,
    'visa', case when s.visa is not null then jsonb_build_object('value', s.visa, 'quote', q.visa) end,
    'equity', case when s.equity then jsonb_build_object('quote', q.equity) end,
    'k401', case when s.k401 then jsonb_build_object('quote', q.k401) end,
    'requirements', case when s.version >= 3 and not s.emptied then jsonb_build_object(
      'sponsorship', jsonb_build_object('value', coalesce(s.sponsorship, 'not_stated'), 'quote', q.sponsorship),
      'opt_cpt', jsonb_build_object('value', coalesce(s.opt_cpt, 'not_stated'), 'quote', q.opt_cpt),
      'citizenship', jsonb_build_object('value', coalesce(s.citizenship, 'not_stated'), 'quote', q.citizenship,
                                        'basis', s.citizenship_basis),
      'relocation', jsonb_build_object('value', coalesce(s.relocation, 'not_stated'), 'quote', q.relocation)) end))
  from (
    select case when p_strip_emails then public.fh_strip_emails(s.years_quote) else s.years_quote end as years,
           case when p_strip_emails then public.fh_strip_emails(s.salary_quote) else s.salary_quote end as salary,
           case when p_strip_emails then public.fh_strip_emails(s.visa_quote) else s.visa_quote end as visa,
           case when p_strip_emails then public.fh_strip_emails(s.equity_quote) else s.equity_quote end as equity,
           case when p_strip_emails then public.fh_strip_emails(s.k401_quote) else s.k401_quote end as k401,
           case when p_strip_emails then public.fh_strip_emails(s.sponsorship_quote) else s.sponsorship_quote end as sponsorship,
           case when p_strip_emails then public.fh_strip_emails(s.opt_cpt_quote) else s.opt_cpt_quote end as opt_cpt,
           case when p_strip_emails then public.fh_strip_emails(s.citizenship_quote) else s.citizenship_quote end as citizenship,
           case when p_strip_emails then public.fh_strip_emails(s.relocation_quote) else s.relocation_quote end as relocation
  ) q;
$$;
revoke all on function public.fh_signals_json(public.fh_posting_signals, boolean) from public, anon, authenticated, service_role;
grant execute on function public.fh_signals_json(public.fh_posting_signals, boolean) to authenticated;
