"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { PaperDialog } from "@/components/ui/PaperDialog";
import { draftText } from "@/lib/connector/client";
import { hasConsent, rememberConsent } from "@/lib/connector/consent";
import { CONSENT_LINES, DRAFT_COPY } from "@/lib/connector/copy";
import { TRACKER_PAGE_COPY } from "@/lib/tracker/copy";
import { requestFollowUp } from "@/lib/tracker/followUp";

type View =
  | { kind: "writing" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; subject: string; body: string; status: string | null; asking: boolean };

interface FollowUpPanelProps {
  companyId: number;
  userId: string | null;
  /** "Mark followed up": the role leaves Needs you for 7 days. */
  onFollowedUp: () => void;
}

/** "Draft a follow-up" on a Needs you row: asks for a short second note written from the saved first message (one of
 *  today's drafts), shows it to edit and copy, then "Copied. Sent it?". Before the person's first draft the same
 *  agreement as first messages is asked for. The note is not saved: copy it before leaving. */
export function FollowUpPanel({ companyId, userId, onFollowedUp }: FollowUpPanelProps) {
  const [view, setView] = useState<View | null>(null);
  const [consent, setConsent] = useState(false);

  async function write() {
    setView({ kind: "writing" });
    const result = await requestFollowUp(companyId);
    setView(result.ok ? { kind: "ready", subject: result.value.subject, body: result.value.body, status: null, asking: false } : { kind: "failed", message: result.message });
  }
  const start = () => (hasConsent(userId) ? void write() : setConsent(true));

  async function copy() {
    if (view?.kind !== "ready") return;
    try {
      await navigator.clipboard.writeText(draftText(view));
      setView({ ...view, status: TRACKER_PAGE_COPY.sentQuestion, asking: true });
    } catch (cause) {
      console.error("Foothold follow-up: the clipboard refused", cause);
      setView({ ...view, status: DRAFT_COPY.copyFailed, asking: false });
    }
  }

  const id = `follow-up-${companyId}`;
  return (
    <div className="flex w-full flex-col gap-3">
      {view === null && <Button variant="secondary" onClick={start}>{TRACKER_PAGE_COPY.draftFollowUp}</Button>}
      <p role="status" className="font-mono text-note text-ink">{view?.kind === "writing" ? TRACKER_PAGE_COPY.writing : ""}</p>
      {view?.kind === "failed" && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-secondary font-bold text-danger">{view.message}</p>
          <Button variant="ghost" onClick={start}>{DRAFT_COPY.again}</Button>
        </div>
      )}
      {view?.kind === "ready" && (
        <div className="flex flex-col gap-3">
          <p className="font-mono text-note leading-4 text-muted">{TRACKER_PAGE_COPY.followUpNote}</p>
          <Field id={`${id}-subject`} label={DRAFT_COPY.subject}>
            {(control) => <TextInput {...control} value={view.subject} onChange={(event) => setView({ ...view, subject: event.target.value })} />}
          </Field>
          <Field id={`${id}-body`} label={DRAFT_COPY.body}>
            {(control) => <TextArea {...control} value={view.body} rows={6} onChange={(event) => setView({ ...view, body: event.target.value })} className="resize-y" />}
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={copy}>{DRAFT_COPY.copy}</Button>
            <p role="status" className="font-mono text-note text-ink">{view.status ?? ""}</p>
            {view.asking && (
              <>
                <Button variant="secondary" onClick={() => { setView({ ...view, asking: false, status: TRACKER_PAGE_COPY.followedUp }); onFollowedUp(); }}>
                  {TRACKER_PAGE_COPY.markedFollowedUp}
                </Button>
                <Button variant="ghost" onClick={() => setView({ ...view, asking: false, status: DRAFT_COPY.copied })}>{TRACKER_PAGE_COPY.notYet}</Button>
              </>
            )}
          </div>
          <p className="font-mono text-note leading-4 text-muted">{DRAFT_COPY.notKept}</p>
        </div>
      )}
      {/* Escape and the close key are "Not now": nothing is sent */}
      <PaperDialog open={consent} title={DRAFT_COPY.consentTitle} closeLabel={DRAFT_COPY.notNow} onClose={() => setConsent(false)}>
        <div className="flex flex-col items-start gap-4">
          <ul className="flex flex-col gap-2">{CONSENT_LINES.map((line) => <li key={line}>{line}</li>)}</ul>
          <Button onClick={() => { rememberConsent(userId); setConsent(false); void write(); }}>{DRAFT_COPY.agree}</Button>
        </div>
      </PaperDialog>
    </div>
  );
}
