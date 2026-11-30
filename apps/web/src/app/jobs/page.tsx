import type { Metadata } from "next";
import { DataSync } from "@/components/auth/DataSync";
import { JobsScreen } from "@/components/jobs/JobsScreen";
import { AppShell } from "@/components/ui/AppShell";

export const metadata: Metadata = { title: "Jobs · Nudge" };

export default function JobsPage() {
  return (
    <AppShell>
      {/* The goals store, which this Assignment 5 page reads; not in the root layout, so Foothold's pages skip it */}
      <DataSync />
      <JobsScreen />
    </AppShell>
  );
}
