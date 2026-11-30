"use client";

import { useEffect, useState } from "react";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FOCUS, LINK } from "@/components/ui/styles";
import { PROFILE_COPY } from "@/lib/profile/copy";
import { currentSection, PROFILE_SECTIONS } from "@/lib/profile/sections";

/** How far down the window a heading must come before its section counts as the one being read. */
const READING_LINE = 120;

/** Which section is being read, followed as the page scrolls. */
function useCurrentSection(): number {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    function update() {
      const tops = PROFILE_SECTIONS.map((s) => document.getElementById(s.id)?.getBoundingClientRect().top ?? null);
      setCurrent(currentSection(tops, READING_LINE));
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return current;
}

/** "On this page": the profile's sections as links, held in view on the right from 1024px (user, 2026-11-29, option
 *  C). A framed paper sheet with no shadow (design system: shadows belong to keys) and a section heading, so it reads
 *  as part of the page (user: the first version was too faint). The one being read is ink and bold with an ink bar;
 *  the rest are cobalt links at body size. Below 1024px the page is one column and the index is not shown. */
export function ProfileIndex() {
  const current = useCurrentSection();
  return (
    <nav aria-labelledby="profile-index" className="sticky top-8 flex flex-col gap-4 border-2 border-ink bg-surface p-5">
      <SectionHeading id="profile-index">{PROFILE_COPY.indexTitle}</SectionHeading>
      <ul className="flex flex-col gap-2.5">
        {PROFILE_SECTIONS.map((s, i) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={i === current ? "location" : undefined}
              className={`block border-l-4 pl-3 text-body ${i === current ? `border-ink font-bold text-ink ${FOCUS}` : `border-transparent ${LINK}`}`}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
