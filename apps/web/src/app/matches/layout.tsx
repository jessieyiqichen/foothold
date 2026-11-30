import { InitialProfileProvider } from "@/components/profile/InitialProfile";
import { serverDbForRequest } from "@/lib/db/server";
import { readInitialProfileSafely } from "@/lib/profile/initial";

/** Longest the server waits for the profile before leaving the read to the browser. */
const PROFILE_READ_LIMIT_MS = 3000;

/** Jobs reads the signed-in person's profile on the server, as them, while the browser loads Clerk, so the roles go out
 *  as soon as Clerk is ready instead of after a second read (speed work, 2026-11-30). In the layout, not the page:
 *  Next keeps a layout when only the URL's filters change, so a filter change never waits for this read. Handed over
 *  as a promise, so nothing here holds back the shell. */
export default function MatchesLayout({ children }: { children: React.ReactNode }) {
  return <InitialProfileProvider value={readInitialProfileSafely(serverDbForRequest, PROFILE_READ_LIMIT_MS)}>{children}</InitialProfileProvider>;
}
