import { redirect } from "next/navigation";
import { CONNECTIONS_PATH } from "@/lib/connections/constants";

/** The page was People for an hour on 2026-12-01; it is Connections now (user), so an old link lands there. */
export default function PeoplePage() {
  redirect(CONNECTIONS_PATH);
}
