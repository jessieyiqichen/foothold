import { SignInKey } from "@/components/public/SignInPrompt";
import { PageHeader } from "@/components/ui/PageHeader";
import { PEOPLE_COPY } from "@/lib/people/copy";

/** People for a signed-out visitor: what the page is and a sign-in key, back to this page after. No data. */
export function PeopleSignedOut() {
  return (
    <div className="flex w-full max-w-2xl flex-col gap-5">
      <PageHeader title={PEOPLE_COPY.title} intro={PEOPLE_COPY.intro} back={null} />
      <p className="text-body text-ink">{PEOPLE_COPY.signedOutWhy}</p>
      <div><SignInKey label={PEOPLE_COPY.signIn} /></div>
    </div>
  );
}
