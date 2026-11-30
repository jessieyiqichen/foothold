import { SectionHeading } from "@/components/ui/SectionHeading";
import type { CardRole } from "@/lib/cards/types";
import { companyFaq } from "@/lib/company/faq";
import { FAQ_COPY } from "@/lib/company/faqCopy";

/** Questions about the company, each answered from the counts of its open roles (lib/company/faq.ts); nothing shows
 *  when it has no open role. */
export function CompanyFaq({ id, name, roles, total }: { id: string; name: string; roles: readonly CardRole[]; total: number | null }) {
  const items = companyFaq(name, roles, new Date(), total);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-hairline pt-4">
      <SectionHeading id={id}>{FAQ_COPY.heading(name)}</SectionHeading>
      <dl className="flex flex-col">
        {items.map((item) => (
          <div key={item.key} className="flex flex-col gap-0.5 border-b border-hairline py-2.5 last:border-b-0">
            <dt className="text-body font-bold text-ink">{item.question}</dt>
            <dd className="text-body leading-6 text-ink">{item.answer}</dd>
          </div>
        ))}
      </dl>
      <p className="font-mono text-note text-muted">{FAQ_COPY.source}</p>
    </section>
  );
}
