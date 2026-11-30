import type { Metadata } from "next";
import { TrackerScreen } from "@/components/tracker/TrackerScreen";
import { AppShell } from "@/components/ui/AppShell";

export const metadata: Metadata = { title: "Tracker · Foothold" };

/** Every company the person kept, with its stage (docs/tracker.md). Signed-in only (`src/proxy.ts`); fh_saved answers for
 *  the caller. Was `/saved` until 2026-11-30, which still sends you here. */
export default function TrackerPage() {
  return (
    <AppShell>
      <TrackerScreen />
    </AppShell>
  );
}
