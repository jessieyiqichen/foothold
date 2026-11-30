// How the signed-in Companies list waits for the server's first page (speed work, 2026-11-30). Waiting through a
// Suspense boundary (use()) after a click held the rows back until React's next reveal: measured live, the rows came
// on a roughly 300 ms beat after the skeleton, about 150 ms after the data on average. After a click the screen now
// shows its own skeleton and the rows the moment the promise resolves. A full page load still hydrates the React way,
// so the rows the server already put in the HTML match.

/** The status React and Next set on a promise they track ("fulfilled" once its value is in). */
export type PromiseStatus = "pending" | "fulfilled" | "rejected" | undefined;

/** "use": read the promise with use() (hydrating, or already fulfilled, so it does not suspend after a click);
 *  "arrived": the value came through the effect; "skeleton": a click, the answer still on its way. */
export function revealPath({ hydrated, status, arrived }: { hydrated: boolean; status: PromiseStatus; arrived: boolean }): "use" | "arrived" | "skeleton" {
  if (arrived) return "arrived";
  if (!hydrated || status === "fulfilled") return "use";
  return "skeleton";
}
