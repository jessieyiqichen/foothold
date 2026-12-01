"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { PROFILE_COPY } from "@/lib/profile/copy";
import type { Family } from "@/lib/profile/roles";
import type { TagEdits } from "@/lib/profile/tagEdits";
import type { Profile, Result } from "@/lib/profile/types";
import { ResumeEditor } from "./ResumeEditor";
import { MemoryPanel } from "./MemoryPanel";
import { ProfileIndex } from "./ProfileIndex";
import { GraduationEditor } from "./GraduationEditor";
import { PitchEditor } from "./PitchEditor";
import { SchoolsEditor } from "./SchoolsEditor";
import { SavedProfile } from "./SavedProfile";
import { useProfile } from "./useProfile";

/** What the screen does with a profile, and the one line saying what just happened. */
function useProfileActions() {
  const { state, retry, save, saveEdits, pickFamilies, keepPitch, keepGraduation, keepSchools, remove, userId, withDb } = useProfile();
  const [replacing, setReplacing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function saveDraft(draft: { text: string; name: string | null }): Promise<Result<Profile>> {
    const result = await save(draft);
    if (result.ok) {
      setReplacing(false);
      setNotice(PROFILE_COPY.saved);
    }
    return result;
  }

  async function deleteResume(): Promise<Result<null>> {
    const result = await remove();
    if (result.ok) setNotice(PROFILE_COPY.deleted);
    return result;
  }

  /** A change refused because the profile changed in another tab is said here: the section may be gone by then. */
  async function said(result: Promise<Result<Profile>>): Promise<Result<Profile>> {
    const answer = await result;
    setNotice(!answer.ok && answer.message === PROFILE_COPY.changedElsewhere ? answer.message : null);
    return answer;
  }
  const editTags = (edits: TagEdits) => said(saveEdits(edits));
  const chooseFamilies = (families: Family[]) => said(pickFamilies(families));
  const savePitch = (pitch: string) => said(keepPitch(pitch));
  const saveGraduation = (month: string | null) => said(keepGraduation(month));
  const saveSchoolList = (schools: string[] | null) => said(keepSchools(schools));

  function setReplacingTo(on: boolean) {
    if (on) setNotice(null);
    setReplacing(on);
  }

  return { state, retry, replacing, notice, saveDraft, deleteResume, editTags, chooseFamilies, savePitch, saveGraduation, saveSchoolList, setReplacingTo, userId, withDb };
}

/** The profile page: loading, couldn't load, no resume yet (the editor), a saved profile, or replacing it (the editor
 *  again, starting from what is saved). */
export function ProfileScreen() {
  const { state, retry, replacing, notice, saveDraft, deleteResume, editTags, chooseFamilies, savePitch, saveGraduation, saveSchoolList, setReplacingTo, userId, withDb } = useProfileActions();

  const saved = state.kind === "ready" && state.profile !== null && !replacing;

  // Option C (user, 2026-11-29): from 1024px the page is a 768px column on the left, under the wordmark, and the
  // "On this page" index fills the right, so the width is used on both sides. One column below that.
  return (
    <div className="w-full lg:grid lg:grid-cols-[minmax(0,48rem)_minmax(0,1fr)] lg:gap-16">
      <div className="flex w-full min-w-0 flex-col gap-6">
        <PageHeader title={PROFILE_COPY.title} intro={PROFILE_COPY.intro} back={null} shape="square" tile="navy" />
        <p role="status" className={notice ? "font-bold text-ink" : "sr-only"}>{notice ?? ""}</p>

        {state.kind === "loading" && <p className="font-mono text-note text-muted">{PROFILE_COPY.loading}</p>}
        {state.kind === "failed" && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="font-bold text-danger">{state.message}</p>
            <Button variant="secondary" onClick={retry}>{PROFILE_COPY.tryAgain}</Button>
          </div>
        )}
        {state.kind === "ready" && (state.profile === null || replacing ? (
          <ResumeEditor initial={state.profile} onSave={saveDraft} onCancel={state.profile ? () => setReplacingTo(false) : undefined} />
        ) : (
          <SavedProfile profile={state.profile} onEdit={editTags} onFamilies={chooseFamilies} onReplace={() => setReplacingTo(true)} onDelete={deleteResume}>
            <div className="border-t-2 border-ink pt-5">
              <PitchEditor profile={state.profile} userId={userId} onSave={savePitch} />
            </div>
            <div className="border-t-2 border-ink pt-5">
              <GraduationEditor profile={state.profile} onSave={saveGraduation} />
            </div>
            <div className="border-t-2 border-ink pt-5">
              <SchoolsEditor profile={state.profile} onSave={saveSchoolList} />
            </div>
            <div className="border-t-2 border-ink pt-5">
              <MemoryPanel userId={userId} withDb={withDb} />
            </div>
          </SavedProfile>
        ))}
      </div>
      {saved && (
        <aside className="hidden lg:block">
          <ProfileIndex />
        </aside>
      )}
    </div>
  );
}
