// The search task's database side (lib/search-run.ts holds the logic). A real run claims through fh_claim_search,
// which stamps search_checked_at (again after 60 days) and returns the stamp it replaced. Every search, dry runs too,
// is first counted by fh_take_search against the day's budget (migration 20261201400100_foothold_board_search.sql,
// which needs 20261201400000 first). A dry run reads its sample with a plain select and stamps nothing; its sample is
// the companies the careers task read with no board found (the claim also takes companies with no https website).

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { targetsFrom } from "./lib/batch.ts";
import { boardStore, type SetBoard } from "./careers.ts";
import type { SearchStore, Take } from "./lib/search-run.ts";

const TAKES: readonly Take[] = ["ok", "daily budget", "too soon"];

export function searchStore(db: SupabaseClient, setBoard: SetBoard): SearchStore {
  return {
    ...boardStore(db, setBoard),
    async claim(n) {
      const { data, error } = await db.rpc("fh_claim_search", { n });
      if (error) throw new Error(`fh_claim_search: ${error.message}`);
      return targetsFrom(data);
    },
    async sample(n, offset) {
      const { data, error } = await db.from("fh_companies").select("id, name, website, domain, slug")
        .is("ats", null).not("ats_checked_at", "is", null).neq("source", "hn").not("careers_checked_at", "is", null)
        .order("is_hiring", { ascending: false }).order("id").range(offset, offset + n - 1);
      if (error) throw new Error(`fh_companies (search sample): ${error.message}`);
      return targetsFrom(data);
    },
    async takeSearch(id) {
      const { data, error } = await db.rpc("fh_take_search", { p_company: id });
      if (error) throw new Error(`fh_take_search: ${error.message}`);
      const take = TAKES.find((t) => t === data);
      if (!take) throw new Error("fh_take_search: unexpected answer");
      return take;
    },
    async handBack(id, previous) {
      const { error } = await db.from("fh_companies").update({ search_checked_at: previous }).eq("id", id);
      if (error) throw new Error(`fh_companies (search hand back): ${error.message}`);
    },
  };
}
