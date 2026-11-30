import type { ReactNode } from "react";

/** The role page's frame (user, 2026-11-23, Clera's layout in Tape & Tile). On a phone the parts read in this order:
 *  header, card, at a glance, what they ask for, more roles, ask your AI, about the company. From `lg` two columns:
 *  the header and then the rest on the left; the action card alone on the right. "Ask your AI" and "About" sit under
 *  the other roles, where the company's questions were (user, 2026-11-30), so each is rendered once. */
export function RoleLayout({ labelledBy, header, card, glance, asks, roles, ask, about }: {
  labelledBy: string;
  header: ReactNode;
  card: ReactNode;
  glance?: ReactNode;
  asks?: ReactNode;
  roles: ReactNode;
  ask: ReactNode;
  about: ReactNode;
}) {
  return (
    <article
      aria-labelledby={labelledBy}
      className="flex w-full flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-6"
    >
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">{header}</div>
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">{card}</div>
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-2">
        {glance}
        {asks}
        {roles}
        {ask}
        {about}
      </div>
    </article>
  );
}
