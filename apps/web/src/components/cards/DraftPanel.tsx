"use client";

import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { PaperDialog } from "@/components/ui/PaperDialog";
import { draftText, isEdited } from "@/lib/connector/client";
import { hasConsent, rememberConsent } from "@/lib/connector/consent";
import { CONSENT_LINES, DRAFT_COPY } from "@/lib/connector/copy";
import { canWrite, type Shown } from "@/lib/connector/draftView";
import { SENT_COPY } from "@/lib/tracker/sent";
import { Part } from "./CardParts";
import { useDraft } from "./useDraft";

/** The draft on a card: "Write a draft" until there is one, then the subject and message to edit, Copy and Write
 *  again. The two lines it rests on are checked before it is shown, not shown again (user, 2026-11-17). Write again asks first when the person has changed the draft, since a
 *  new one replaces their changes; while it is written, and if it is refused, their text stays. A saved draft that
 *  couldn't load says so. Before a person's first draft, a dialog says what is sent to Google Gemini and asks them to
 *  agree; a line under the button always says it. Foothold never sends anything; the line under it says so. */
export interface DraftHandle {
  /** Starts the first draft when there is none yet and none is being written; otherwise does nothing. */
  startIfEmpty: () => void;
}

interface DraftPanelProps {
  companyId: number;
  userId: string | null;
  withDb: WithDb;
  roleId?: number | null;
  note?: string;
  title?: string;
  onDraft?: (saved: boolean) => void;
  onSent?: () => void;
  /** The key that opens the box starts the first draft through this (user, 2026-12-01: the box opened empty and
   *  nothing was being written). */
  handle?: Ref<DraftHandle>;
}

export function DraftPanel({ companyId, userId, withDb, roleId = null, note, title = DRAFT_COPY.heading, onDraft, onSent, handle }: DraftPanelProps) {
  const { view, write, edit, remember } = useDraft(companyId, withDb, roleId);
  // Tells the page whether a draft is saved, so its key can say "Open your draft" before the panel shows
  useEffect(() => {
    if (view.loaded) onDraft?.(view.draft !== null);
  }, [view.loaded, view.draft, onDraft]);
  const { draft, shown, writing, error, unsaved, loaded, loadFailed } = view;
  const id = `draft-${companyId}`;
  const [asking, setAsking] = useState<"replace" | "consent" | null>(null);
  // What the person asked for: a fresh draft, or one away from the current draft's resume line ("Try another angle")
  const [another, setAnother] = useState(false);

  // Asked at the moment of the click: the agreement lives in this browser's storage, read only here
  const start = (away: boolean) => (hasConsent(userId) ? void write(away) : setAsking("consent"));
  const ask = (away: boolean) => {
    setAnother(away);
    if (draft && shown && isEdited(draft, shown)) setAsking("replace");
    else start(away);
  };
  useImperativeHandle(handle, () => ({
    startIfEmpty: () => {
      if (loaded && !loadFailed && !draft && canWrite(view)) start(false);
    },
  }));
  const agree = () => {
    rememberConsent(userId);
    setAsking(null);
    void write(another);
  };
  return (
    <Part id={id} title={title}>
      {note && <p className="font-mono text-note text-muted">{note}</p>}
      {/* The fields are there before the draft is, empty and waiting, so the box keeps its shape when the draft arrives
          (user, 2026-12-01: the page jumped longer when the message showed) */}
      <DraftEditor shown={draft && shown ? shown : EMPTY} waiting={!(draft && shown)} writing={writing} onChange={edit} onCopied={remember} id={id} onSent={onSent} />
      {loadFailed && <p role="alert" className="text-secondary font-bold text-danger">{DRAFT_COPY.loadFailed}</p>}
      {/* One line kept, so the keys under it stay put when "Writing…" shows */}
      <p role="status" className="min-h-[1lh] font-mono text-note text-ink">{writing ? DRAFT_COPY.writing : ""}</p>
      {error && <p role="alert" className="text-secondary font-bold text-danger">{error}</p>}
      {unsaved && draft && <p role="alert" className="text-secondary font-bold text-danger">{DRAFT_COPY.notKept}</p>}
      {loaded && (
        <div className="flex flex-wrap items-center gap-2">
          {draft && <Button variant="secondary" onClick={() => ask(true)} disabled={!canWrite(view)}>{DRAFT_COPY.angle}</Button>}
          <Button variant={draft ? "ghost" : "secondary"} onClick={() => ask(false)} disabled={!canWrite(view)}>
            {draft ? DRAFT_COPY.again : DRAFT_COPY.write}
          </Button>
        </div>
      )}
      <PaperDialog open={asking === "replace"} title={DRAFT_COPY.replaceTitle} closeLabel={DRAFT_COPY.keepEdits} onClose={() => setAsking(null)}>
        <div className="flex flex-col items-start gap-4">
          <p>{DRAFT_COPY.replaceBody}</p>
          <Button onClick={() => { setAsking(null); start(another); }}>{DRAFT_COPY.replace}</Button>
        </div>
      </PaperDialog>
      {/* Escape and the close key are "Not now": nothing is sent, nothing is kept */}
      <PaperDialog open={asking === "consent"} title={DRAFT_COPY.consentTitle} closeLabel={DRAFT_COPY.notNow} onClose={() => setAsking(null)}>
        <div className="flex flex-col items-start gap-4">
          <ul className="flex flex-col gap-2">{CONSENT_LINES.map((line) => <li key={line}>{line}</li>)}</ul>
          <Button onClick={agree}>{DRAFT_COPY.agree}</Button>
        </div>
      </PaperDialog>
    </Part>
  );
}

const EMPTY: Shown = { subject: "", body: "" };

interface DraftEditorProps {
  shown: Shown;
  /** No draft yet: the fields hold its place, empty and switched off. */
  waiting: boolean;
  /** A draft is being written: the waiting fields pulse. */
  writing: boolean;
  onChange: (text: Shown) => void;
  /** After a copy: keeps how the person changed the draft, for the next one; false when it could not. */
  onCopied: () => Promise<boolean>;
  id: string;
  /** Given while the company is not reached out yet: after a copy, "Copied. Sent it?" with Mark reached out and Not
   *  yet, since a copied message is not a sent one (docs/tracker.md). */
  onSent?: () => void;
}

/** The draft as text the person edits and copies. Edits stay on the page; copying a changed draft keeps the change. */
function DraftEditor({ shown, waiting, writing, onChange, onCopied, id, onSent }: DraftEditorProps) {
  const hold = waiting ? `bg-wash ${writing ? "animate-pulse motion-reduce:animate-none" : ""}` : "";
  const [copied, setCopied] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(draftText(shown));
      setCopied(onSent ? SENT_COPY.question : DRAFT_COPY.copied);
      setAsking(Boolean(onSent));
      if (!(await onCopied())) setCopied(DRAFT_COPY.editNotKept);
    } catch (cause) {
      console.error("Foothold drafts: the clipboard refused", cause);
      setCopied(DRAFT_COPY.copyFailed);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Field id={`${id}-subject`} label={DRAFT_COPY.subject}>
        {(control) => <TextInput {...control} value={shown.subject} disabled={waiting} className={hold} onChange={(event) => onChange({ ...shown, subject: event.target.value })} />}
      </Field>
      <Field id={`${id}-body`} label={DRAFT_COPY.body}>
        {(control) => <TextArea {...control} value={shown.body} rows={9} disabled={waiting} placeholder={waiting ? DRAFT_COPY.bodyWaiting : undefined} onChange={(event) => onChange({ ...shown, body: event.target.value })} className={`resize-y ${hold}`} />}
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        {/* Hidden, not greyed, until there is something to copy: its place is kept */}
        <Button variant="secondary" onClick={copy} disabled={waiting} className={waiting ? "invisible" : ""}>{DRAFT_COPY.copy}</Button>
        <p role="status" className="font-mono text-note text-ink">{copied ?? ""}</p>
        {asking && onSent && (
          <>
            <Button variant="secondary" onClick={() => { setAsking(false); setCopied(SENT_COPY.marked); onSent(); }}>{SENT_COPY.yes}</Button>
            <Button variant="ghost" onClick={() => { setAsking(false); setCopied(DRAFT_COPY.copied); }}>{SENT_COPY.no}</Button>
          </>
        )}
      </div>
    </div>
  );
}
