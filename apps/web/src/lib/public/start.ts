/** What the server already knows about a signed-out visit, handed to the page so it need not wait for Clerk (speed
 *  work, 2026-11-30): the cached first views when the request had no filter, else nulls. Raw public answers, checked on
 *  the page by the same readers as its own reads. Absent (null) when the server saw a signed-in person. */
export interface PublicStart {
  roles: unknown[] | null;
  stats: unknown | null;
}

/** Show the signed-out page: Clerk's answer once loaded, the server's answer before that. */
export const showPublic = ({ isLoaded, signedIn, serverSignedOut }: { isLoaded: boolean; signedIn: boolean; serverSignedOut: boolean }): boolean =>
  isLoaded ? !signedIn : serverSignedOut;
