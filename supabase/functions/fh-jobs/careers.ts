// The careers task's database side: which companies it takes and what it records (lib/careers-run.ts holds the
// logic). A real run claims through fh_claim_careers, which stamps careers_checked_at so a company's site is read once
// and again only after 30 days, and returns the stamp it replaced so an unfinished company can be put back as it was.
// A board is set only through fh_set_board_if_free, which takes it under a lock and refuses one another company has
// (migration 20261201400000_foothold_careers_pages.sql). A dry run reads the same kind of company with a plain select
// that does not use the new column, so it works before the migration is applied, and writes nothing.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Ats } from "./lib/parse.ts";
import { likeExactly } from "./lib/board-links.ts";
import type { CareersStore, Target } from "./lib/careers-run.ts";

type Row = { id: unknown; name: unknown; website: unknown; domain: unknown; slug: unknown; previous?: unknown };

/** Rows from the database, checked: an id and a name are required, the rest is a string or null. */
const targets = (data: unknown): Target[] =>
  (Array.isArray(data) ? (data as Row[]) : []).flatMap((r) => {
    if (!r || typeof r.id !== "number" || typeof r.name !== "string") return [];
    const s = (v: unknown) => (typeof v === "string" ? v : null);
    return [{ id: r.id, name: r.name, website: s(r.website), domain: s(r.domain), slug: s(r.slug), previous: s(r.previous) }];
  });

/** The company write shared with board discovery (index.ts). */
type SetBoard = (db: SupabaseClient, c: { id: number; name: string }, ats: Ats, slug: string, jobs: number) => Promise<void>;

export function careersStore(db: SupabaseClient, setBoard: SetBoard): CareersStore {
  return {
    async claim(n) {
      const { data, error } = await db.rpc("fh_claim_careers", { n });
      if (error) throw new Error(`fh_claim_careers: ${error.message}`);
      return targets(data);
    },
    async sample(n, offset) {
      // The claim's filter without its stamp: a website on https, no board, already checked by guessing, not an HN row.
      const { data, error } = await db.from("fh_companies").select("id, name, website, domain, slug")
        .is("ats", null).not("ats_checked_at", "is", null).neq("source", "hn").ilike("website", "https://%")
        .order("is_hiring", { ascending: false }).order("id").range(offset, offset + n - 1);
      if (error) throw new Error(`fh_companies (sample): ${error.message}`);
      return targets(data);
    },
    async boardTaken(id, ats, slug) {
      const { data, error } = await db.from("fh_companies").select("id")
        .eq("ats", ats).ilike("ats_slug", likeExactly(slug)).neq("id", id).limit(1);
      if (error) throw new Error(`fh_companies (board taken): ${error.message}`);
      return (data ?? []).length > 0;
    },
    async claimBoard(id, ats, slug) {
      const { data, error } = await db.rpc("fh_set_board_if_free", { p_company: id, p_ats: ats, p_slug: slug });
      if (error) throw new Error(`fh_set_board_if_free: ${error.message}`);
      return data === true;
    },
    async handBack(id, previous) {
      const { error } = await db.from("fh_companies").update({ careers_checked_at: previous }).eq("id", id);
      if (error) throw new Error(`fh_companies (hand back): ${error.message}`);
    },
    setBoard: (c, ats, slug, jobs) => setBoard(db, c, ats, slug, jobs),
  };
}
