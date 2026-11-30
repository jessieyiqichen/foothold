import { DataSync } from "@/components/auth/DataSync";

/** The goals store for this Assignment 5 (Nudge) page and the pages under it. It is mounted here, not in the root
 *  layout, so Foothold's pages do not read goals and entries they never show (speed work, 2026-11-29). */
export default function NudgeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <DataSync />
      {children}
    </>
  );
}
