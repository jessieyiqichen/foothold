"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { GRADUATION_COPY } from "@/lib/graduation/copy";
import { monthLabel, ym } from "@/lib/graduation/dates";
import { personGraduation, toStored } from "@/lib/graduation/person";
import type { Profile, Result } from "@/lib/profile/types";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const YEARS_AHEAD = 6;

/** The person's graduation month (user, 2026-11-29, option A): read from the resume and shown with the words it came
 *  from; Change sets it by hand, and then it wins over the resume until "Use my resume's date". Roles that state a
 *  graduation window are checked against it on the role page. */
export function GraduationEditor({ profile, onSave }: { profile: Profile; onSave: (month: string | null) => Promise<Result<Profile>> }) {
  const known = personGraduation(profile);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(month: string | null) {
    setBusy(true);
    setError(null);
    const result = await onSave(month);
    setBusy(false);
    if (result.ok) setEditing(false);
    else setError(result.message);
  }

  return (
    <section aria-labelledby="graduation-title" className="flex flex-col gap-3">
      <SectionHeading id="graduation-title">{GRADUATION_COPY.profileTitle}</SectionHeading>
      {!editing && known && (
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-base text-ink">
          <span className="font-bold">{monthLabel(known.month)}</span>
          <span className="font-mono text-xs text-muted">
            {known.source === "resume" ? `${GRADUATION_COPY.fromResume}: "${known.quote}"` : GRADUATION_COPY.setByYou}
          </span>
          <button type="button" onClick={() => setEditing(true)} className="font-mono text-xs text-link underline underline-offset-4">{GRADUATION_COPY.change}</button>
        </p>
      )}
      {!editing && !known && (
        <div className="flex flex-col items-start gap-2">
          <p className="font-mono text-xs leading-5 text-muted">{GRADUATION_COPY.none}</p>
          <Button variant="secondary" onClick={() => setEditing(true)}>{GRADUATION_COPY.add}</Button>
        </div>
      )}
      {editing && (
        <MonthForm
          initial={known?.month ?? null} busy={busy} canUseResume={profile.graduation !== null}
          onSave={(month) => void save(toStored(month))} onUseResume={() => void save(null)} onCancel={() => setEditing(false)}
        />
      )}
      <p role={error ? "alert" : "status"} className={error ? "text-sm font-bold text-danger" : "sr-only"}>{error ?? ""}</p>
    </section>
  );
}

interface MonthFormProps {
  initial: number | null;
  busy: boolean;
  canUseResume: boolean;
  onSave: (month: number) => void;
  onUseResume: () => void;
  onCancel: () => void;
}

function MonthForm({ initial, busy, canUseResume, onSave, onUseResume, onCancel }: MonthFormProps) {
  const thisYear = new Date().getFullYear();
  const [month, setMonth] = useState(initial === null ? 6 : (initial % 12) + 1);
  const [year, setYear] = useState(initial === null ? thisYear + 1 : Math.floor(initial / 12));
  // The year it holds is always offered, even outside the usual range, so the select never shows another one
  const years = [...new Set([...Array.from({ length: YEARS_AHEAD + 2 }, (_, i) => thisYear - 1 + i), year])].sort((a, b) => a - b);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="sr-only" htmlFor="graduation-month">{GRADUATION_COPY.month}</label>
      <Select id="graduation-month" value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-auto">
        {MONTHS.map((m) => <option key={m} value={m}>{monthLabel(ym(2000, m)).split(" ")[0]}</option>)}
      </Select>
      <label className="sr-only" htmlFor="graduation-year">{GRADUATION_COPY.year}</label>
      <Select id="graduation-year" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-auto">
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </Select>
      <Button onClick={() => onSave(ym(year, month))} disabled={busy}>{GRADUATION_COPY.save}</Button>
      <Button variant="secondary" onClick={onCancel} disabled={busy}>{GRADUATION_COPY.cancel}</Button>
      {canUseResume && <button type="button" onClick={onUseResume} disabled={busy} className="font-mono text-xs text-link underline underline-offset-4">{GRADUATION_COPY.useResume}</button>}
    </div>
  );
}
