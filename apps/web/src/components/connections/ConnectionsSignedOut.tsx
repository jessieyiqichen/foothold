import { SignInKey } from "@/components/public/SignInPrompt";
import { PageHeader } from "@/components/ui/PageHeader";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";

/** Connections for a signed-out visitor: what the page is and a sign-in key, back to this page after. No data. */
export function ConnectionsSignedOut() {
  return (
    <div className="flex w-full max-w-2xl flex-col gap-5">
      <PageHeader title={CONNECTIONS_COPY.title} intro={CONNECTIONS_COPY.intro} back={null} shape="half" tile="green" />
      <p className="text-body text-ink">{CONNECTIONS_COPY.signedOutWhy}</p>
      <div><SignInKey label={CONNECTIONS_COPY.signIn} /></div>
    </div>
  );
}
