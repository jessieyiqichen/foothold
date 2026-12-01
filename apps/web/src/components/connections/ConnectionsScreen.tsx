"use client";

import { useSessionDb } from "@/components/auth/useSessionDb";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptySheet } from "@/components/ui/EmptySheet";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TODAY_PATH } from "@/lib/cards/constants";
import { isEmpty, type ConnectionCompany } from "@/lib/connections/lists";
import { countedHeading, CONNECTIONS_COPY } from "@/lib/connections/copy";
import { ConnectionCard } from "./ConnectionCard";
import { CompanySearch } from "./CompanySearch";
import { ConnectionsSignedOut } from "./ConnectionsSignedOut";
import { useConnections } from "./useConnections";

/** Connections (`/connections`, user 2026-12-01), signed in: a search for any company, then who the person could
 *  write to at the companies in their Tracker, then at today's five. Nothing is looked up when the page opens; the alumni search runs per company, on a key. */
export function ConnectionsScreen() {
  const { isLoaded, userId, withDb } = useSessionDb();
  const { state, retry, retryToday } = useConnections(withDb, isLoaded && userId !== null);
  // The server saw a session the browser no longer has (signed out in another tab): say what the page is, as signed out
  if (isLoaded && userId === null) return <ConnectionsSignedOut />;
  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader title={CONNECTIONS_COPY.title} intro={CONNECTIONS_COPY.intro} back={null} />
      <CompanySearch withDb={withDb} enabled={isLoaded && userId !== null} />
      {state.kind === "loading" && <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.loading}</p>}
      {state.kind === "failed" && <Problem message={state.message} onRetry={retry} />}
      {state.kind === "ready" && (
        <>
          {isEmpty(state.lists) && !state.todayFailed && (
            <EmptySheet shape="circle" color="cobalt" tile="off">
              <p className="text-item font-black text-ink">{CONNECTIONS_COPY.emptyTitle}</p>
              <p className="text-body text-ink">{CONNECTIONS_COPY.emptyLine}</p>
              <ButtonLink href={TODAY_PATH}>{CONNECTIONS_COPY.toToday}</ButtonLink>
            </EmptySheet>
          )}
          <Group id="connections-tracker" heading={CONNECTIONS_COPY.tracker} companies={state.lists.tracker} />
          <Group id="connections-today" heading={CONNECTIONS_COPY.today} companies={state.lists.today} />
          {state.todayFailed && <Problem message={CONNECTIONS_COPY.todayFailed} onRetry={retryToday} />}
        </>
      )}
    </div>
  );
}

function Group({ id, heading, companies }: { id: string; heading: string; companies: readonly ConnectionCompany[] }) {
  if (companies.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <SectionHeading id={id}>{countedHeading(heading, companies.length)}</SectionHeading>
      <ul className="flex flex-col gap-4">
        {companies.map((company) => <ConnectionCard key={company.card.companyId} company={company} />)}
      </ul>
    </section>
  );
}

function Problem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="font-bold text-danger">{message}</p>
      <Button variant="secondary" onClick={onRetry}>{CONNECTIONS_COPY.tryAgain}</Button>
    </div>
  );
}
