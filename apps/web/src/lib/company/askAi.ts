// "Ask your AI about this role" (Clera study item 8, lead 2026-11-29): links that open Claude or ChatGPT with a question
// already typed. The question holds only what any visitor can see: the role's title, the company's name and Foothold's
// public link to the page. Never the person's profile, resume or anything personal: a link's query string lands in the
// other service's logs. Everything here is pure.
import type { CardRole, CompanyCard } from "../cards/types";

/** Foothold's public address: the link in the question must open for anyone, so never the local or preview host. */
export const PUBLIC_SITE = "https://foothold.vercel.app";

export const ASSISTANTS = [
  { id: "claude", label: "Claude", base: "https://claude.ai/new" },
  { id: "chatgpt", label: "ChatGPT", base: "https://chatgpt.com/" },
] as const;
export type AssistantId = (typeof ASSISTANTS)[number]["id"];

/** Longest role title or company name kept in the question: the rest is cut, so a link never grows without bound. */
export const ASK_MAX_NAME = 120;

export interface AskSubject {
  companyName: string;
  companyId: number;
  /** The role the page is about, or null for a company with no open role. */
  role: { id: string; title: string | null } | null;
}

/** What the question is about: the company and the role the page is on, nothing else from the card. */
export const askSubject = (card: Pick<CompanyCard, "name" | "companyId">, role: Pick<CardRole, "id" | "title"> | null): AskSubject =>
  ({ companyName: card.name, companyId: card.companyId, role: role ? { id: role.id, title: role.title } : null });

/** The same email pattern fh_public_company strips from public titles: signed in, titles come unstripped (review). */
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** One line, no email address, cut by character so an emoji is never split (a lone half made encodeURIComponent throw). */
const clean = (text: string): string =>
  Array.from(text.replace(EMAIL, "").replace(/\s+/g, " ").trim()).slice(0, ASK_MAX_NAME).join("").trim();

/** The page's public link: the role's page when there is a role, else the company's. */
export function publicLink(subject: AskSubject): string {
  return subject.role ? `${PUBLIC_SITE}/roles/${encodeURIComponent(subject.role.id)}` : `${PUBLIC_SITE}/companies/${subject.companyId}`;
}

/** The question, in plain words, shown on the page as it will be sent. */
export function askQuestion(subject: AskSubject): string {
  const company = clean(subject.companyName);
  const link = publicLink(subject);
  const title = subject.role?.title ? clean(subject.role.title) : null;
  return title
    ? `I'm a student or new grad looking at the ${title} role at ${company} (${link}). What should I know about this role and the company before I reach out, and what would make someone early in their career a strong fit?`
    : `I'm a student or new grad looking at ${company} (${link}). What should I know about this company before I reach out, and what would make someone early in their career a strong fit there?`;
}

/** The link that opens the assistant with the question typed in. */
export function askHref(assistant: AssistantId, question: string): string {
  const { base } = ASSISTANTS.find((a) => a.id === assistant) ?? ASSISTANTS[0];
  return `${base}?q=${encodeURIComponent(question)}`;
}
