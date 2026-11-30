"use client";

import { useSessionDb } from "@/components/auth/useSessionDb";
import { OutLink } from "@/components/cards/CardParts";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { COMPANY_COPY, missingMessage } from "@/lib/company/copy";
import { MATCHES_PATH } from "@/lib/matches/constants";
import { LINK_SMALL } from "@/components/ui/styles";
import { fitWarnings } from "@/lib/company/fit";
import { mustHaveRows } from "@/lib/company/mustHaves";
import { glanceCells } from "@/lib/company/glance";
import { startingRole } from "@/lib/company/roles";
import type { CompanyBy, CompanyPage } from "@/lib/company/types";
import { ActionCard, LockedActionCard } from "./ActionCard";
import { CompanyActions } from "./CompanyActions";
import { RoleLayout } from "./RoleLayout";
import { MoreRoles } from "./MoreRoles";
import { AskYourAi } from "./AskYourAi";
import { CompanyFaq } from "./CompanyFaq";
import { askSubject } from "@/lib/company/askAi";
import { AsksSection, FactsSection, GlanceSection, RoleHeader } from "./RoleColumn";
import { useCompany } from "./useCompany";
import { usePosting, type PostingState } from "./usePosting";
import { useProfile } from "@/components/profile/useProfile";
import { graduationCheck } from "@/lib/graduation/check";
import { checkLine, glanceLabel } from "@/lib/graduation/copy";
import { personGraduation } from "@/lib/graduation/person";
import { postingWindow, type GraduationWindow } from "@/lib/graduation/window";
import type { GraduationCheck } from "@/lib/company/fit";

/** One company's page (`/companies/[id]` about its best role, or `/roles/[id]` about that role): Today, All roles and Saved all lead
 *  here, and saving and writing happen here (user, 2026-11-21). Since 2026-11-23 the chosen role leads, with an
 *  action card beside it: is it a fit, the first message about that role, and reaching out. */
export function CompanyScreen({ by, askedRole }: { by: CompanyBy; askedRole: string | null }) {
  const { userId } = useSessionDb();
  // A new mode (signing in or out on this page) starts the page afresh, so one mode's data never shows in the other
  return <CompanyBody key={userId ? "mine" : "public"} by={by} askedRole={askedRole} />;
}

function CompanyBody({ by, askedRole }: { by: CompanyBy; askedRole: string | null }) {
  const { isLoaded, userId, withDb } = useSessionDb();
  const mode = userId ? "mine" : "public";
  const { state, busy, error, retry, setDecision } = useCompany(by, withDb, isLoaded, mode);

  if (state.kind === "loading") return <p className="font-mono text-note text-muted">{COMPANY_COPY.loading}</p>;
  if (state.kind === "failed") return <Failed message={state.message} onRetry={retry} />;
  if (state.kind === "missing") return <Missing byRole={"role" in by} postingUrl={state.postingUrl} />;
  if (mode === "public") return <PublicCompanyView page={state.page} askedRole={askedRole} withDb={withDb} />;
  return (
    <CompanyView page={state.page} askedRole={askedRole} busy={busy} error={error} onDecide={setDecision} userId={userId} withDb={withDb} />
  );
}

interface ViewProps {
  page: CompanyPage;
  askedRole: string | null;
  busy: boolean;
  error: string | null;
  onDecide: Parameters<typeof CompanyActions>[0]["onDecide"];
  userId: string | null;
  withDb: ReturnType<typeof useSessionDb>["withDb"];
}

/** The page in two columns from `lg` (user, 2026-11-23, after Clera's role page, in Tape & Tile): the role leads on
 *  the left with what the posting says at a glance, what it asks for and the company's other roles; the action card
 *  on the right, sticky, with the company's facts under it. One page is one role: the role asked for, else the best
 *  fit; another role is another page. */
function CompanyView({ page, askedRole, busy, error, onDecide, userId, withDb }: ViewProps) {
  const { card } = page;
  const role = card.roles.find((r) => r.id === startingRole(card.roles, askedRole, page.bestRole)) ?? null;
  const { state: posting, retry } = usePosting(role?.id ?? null, withDb);
  const profile = useProfile();
  const gradWindow = windowOf(posting);
  const mine = profile.state.kind === "ready" ? profile.state.profile : null;
  const graduation = checkOf(gradWindow, mine);
  const warnings = fitWarnings({ signals: role?.signals, graduation });
  const cells = role ? glanceCells(role.signals, role.postedAt, new Date(), gradWindow ? glanceLabel(gradWindow) : null) : [];
  const id = (part: string) => `company-${card.companyId}-${part}`;
  const location = posting.kind === "ready" ? posting.posting?.location ?? null : null;
  // The window is known only once the posting has loaded; until then the graduation row waits rather than saying "not stated"
  const checks = role && mine ? mustHaveRows({
    role: { family: role.family, level: role.level, title: role.title },
    families: mine.families, levels: mine.levels,
    graduation: posting.kind === "ready" ? { known: personGraduation(mine) !== null, check: graduation } : null,
    experience: { requirements: role.signals?.requirements ?? null, years: role.signals?.years ?? null },
  }) : [];
  return (
    <RoleLayout
      labelledBy={id("title")}
      header={<RoleHeader card={card} role={role} location={location} titleId={id("title")} />}
      card={<><ActionCard page={page} role={role} warnings={warnings} fitsNote={graduation?.state === "fits" ? graduation.label : null} checks={checks} busy={busy} error={error} onDecide={onDecide} userId={userId} withDb={withDb} /><AskYourAi id={id("ask")} subject={askSubject(card, role)} /></>}
      glance={cells.length > 0 && <GlanceSection id={id("glance")} cells={cells} />}
      asks={role && <AsksSection key={role.id} id={id("asks")} role={role} state={posting} quote={warnings[0]?.quote ?? null} onRetry={retry} />}
      roles={<><MoreRoles id={id("roles")} companyName={card.name} roles={card.roles} current={role} mode="mine" /><CompanyFaq id={id("faq")} name={card.name} roles={card.roles} total={card.recentRoles} /></>}
      about={<FactsSection id={id("facts")} card={card} />}
      aboutPhone={<FactsSection id={id("facts-phone")} card={card} />}
    />
  );
}

/** A company page for a signed-out visitor (user, 2026-11-21; this layout 2026-11-23): the role, what its posting says
 *  at a glance and what it asks for (read through fh_public_posting since 2026-11-24), the company's facts and every
 *  open role are open; the card asks them to sign in for why it fits and the first message, which brings them back. */
function PublicCompanyView({ page, askedRole, withDb }: { page: CompanyPage; askedRole: string | null; withDb: ViewProps["withDb"] }) {
  const { card } = page;
  const role = card.roles.find((r) => r.id === startingRole(card.roles, askedRole, null)) ?? null;
  const { state: posting, retry } = usePosting(role?.id ?? null, withDb, "public");
  const warnings = fitWarnings({ signals: role?.signals });
  const gradWindow = windowOf(posting);
  const cells = role ? glanceCells(role.signals, role.postedAt, new Date(), gradWindow ? glanceLabel(gradWindow) : null) : [];
  const id = (part: string) => `company-${card.companyId}-${part}`;
  const location = posting.kind === "ready" ? posting.posting?.location ?? null : null;
  return (
    <RoleLayout
      labelledBy={id("title")}
      header={<RoleHeader card={card} role={role} location={location} titleId={id("title")} />}
      card={<><LockedActionCard card={card} role={role} /><AskYourAi id={id("ask")} subject={askSubject(card, role)} /></>}
      glance={cells.length > 0 && <GlanceSection id={id("glance")} cells={cells} />}
      asks={role && <AsksSection key={role.id} id={id("asks")} role={role} state={posting} quote={warnings[0]?.quote ?? null} onRetry={retry} />}
      roles={<><MoreRoles id={id("roles")} companyName={card.name} roles={card.roles} current={role} mode="public" /><CompanyFaq id={id("faq")} name={card.name} roles={card.roles} total={card.recentRoles} /></>}
      about={<FactsSection id={id("facts")} card={card} />}
      aboutPhone={<FactsSection id={id("facts-phone")} card={card} />}
    />
  );
}

/** The graduation window the posting's text states, once it has loaded (lib/graduation, 2026-11-29). */
function windowOf(posting: PostingState): GraduationWindow | null {
  return posting.kind === "ready" && posting.posting ? postingWindow(posting.posting.text) : null;
}

/** The person's graduation month against the window: null while either is unknown. */
function checkOf(gradWindow: GraduationWindow | null, profile: Parameters<typeof personGraduation>[0]): GraduationCheck | null {
  const person = personGraduation(profile);
  if (!gradWindow || !person) return null;
  const result = graduationCheck(person.month, gradWindow);
  return { state: result.state, label: checkLine(result, person.month), quote: gradWindow.quote };
}

function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="font-bold text-danger">{message}</p>
      <Button variant="secondary" onClick={onRetry}>{COMPANY_COPY.tryAgain}</Button>
    </div>
  );
}

/** Nothing to show: the posting when there is a link, and always the way back to Jobs (design review, 2026-12-01: a
 *  signed-out visitor who opened such a role by its address had neither). */
function Missing({ byRole, postingUrl }: { byRole: boolean; postingUrl: string | null }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="font-bold text-ink">{missingMessage(byRole, postingUrl !== null)}</p>
      {byRole && postingUrl && <OutLink href={postingUrl}>{COMPANY_COPY.openPosting}</OutLink>}
      <Link href={MATCHES_PATH} className={LINK_SMALL}>{COMPANY_COPY.backToJobs}</Link>
    </div>
  );
}
