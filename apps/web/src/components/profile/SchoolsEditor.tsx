"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Field";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { ALUMNI_COPY } from "@/lib/alumni/copy";
import { cleanSchools, MAX_STORED_SCHOOLS, personSchools } from "@/lib/alumni/schools";
import type { Profile, Result } from "@/lib/profile/types";
import { LINK_SMALL } from "@/components/ui/styles";


/** The schools the alumni search looks for (user, 2026-11-29, option A): read from the resume, shown as chips the
 *  person can remove or add to. Each change is saved at once; the last school cannot be removed, and "Use my resume's
 *  schools" goes back to the list read from the resume. */
export function SchoolsEditor({ profile, onSave }: { profile: Profile; onSave: (schools: string[] | null) => Promise<Result<Profile>> }) {
  const { schools, source } = personSchools(profile);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: string[] | null) {
    setBusy(true);
    setError(null);
    const result = await onSave(next);
    setBusy(false);
    if (!result.ok) setError(result.message);
    return result.ok;
  }
  async function add() {
    const next = cleanSchools([...schools, draft]);
    if (!next || next.length === schools.length) return setError(ALUMNI_COPY.schoolInvalid);
    if (await save(next)) setDraft("");
  }

  return (
    <section aria-labelledby="schools-title" className="flex flex-col gap-3">
      <SectionHeading id="schools-title">{ALUMNI_COPY.schoolsTitle}</SectionHeading>
      <p className="font-mono text-note leading-5 text-muted">{source === "resume" ? ALUMNI_COPY.schoolsFromResume : ALUMNI_COPY.schoolsSetByYou}</p>
      {schools.length === 0 && <p className="text-secondary text-muted">{ALUMNI_COPY.noSchools}</p>}
      <ul className="flex flex-wrap gap-2">
        {schools.map((school) => (
          <li key={school} className="flex items-center gap-2 border border-ink bg-wash px-2 py-1 text-secondary text-ink">
            {school}
            <button
              type="button" aria-label={`${ALUMNI_COPY.remove} ${school}`} disabled={busy || schools.length === 1}
              onClick={() => void save(schools.filter((s) => s !== school))} className="text-muted hover:text-ink disabled:opacity-40"
            >×</button>
          </li>
        ))}
      </ul>
      {schools.length < MAX_STORED_SCHOOLS && (
        <form className="flex items-center gap-3" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <label htmlFor="school-add" className="sr-only">{ALUMNI_COPY.addLabel}</label>
          <TextInput id="school-add" value={draft} maxLength={120} placeholder={ALUMNI_COPY.addPlaceholder} onChange={(e) => setDraft(e.target.value)} className="min-w-0 max-w-sm flex-1" />
          <Button type="submit" variant="secondary" disabled={busy || draft.trim().length < 2}>{ALUMNI_COPY.add}</Button>
        </form>
      )}
      {source === "you" && <button type="button" onClick={() => void save(null)} disabled={busy} className={`${LINK_SMALL} disabled:text-muted`}>{ALUMNI_COPY.useResume}</button>}
      <p role={error ? "alert" : "status"} className={error ? "text-secondary font-bold text-danger" : "sr-only"}>{error ?? ""}</p>
    </section>
  );
}
