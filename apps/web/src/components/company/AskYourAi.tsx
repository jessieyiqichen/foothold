import { ButtonLink } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { askHref, askQuestion, ASSISTANTS, type AskSubject } from "@/lib/company/askAi";
import { FAQ_COPY } from "@/lib/company/faqCopy";

/** "Ask your AI about this role": the question shown as it will be sent, then one key per assistant, each opening it
 *  in a new tab with the question typed in. Only public facts go in the question (lib/company/askAi.ts). */
export function AskYourAi({ id, subject }: { id: string; subject: AskSubject }) {
  const question = askQuestion(subject);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-hairline pt-4">
      <SectionHeading id={id}>{subject.role ? FAQ_COPY.askRole : FAQ_COPY.askCompany}</SectionHeading>
      <p className="text-secondary text-muted">{FAQ_COPY.askLine}</p>
      <p className="bg-wash px-3 py-2.5 text-secondary leading-5 break-words text-ink">{question}</p>
      <div className="flex flex-wrap gap-2">
        {ASSISTANTS.map((assistant) => (
          <ButtonLink key={assistant.id} variant="secondary" external href={askHref(assistant.id, question)}>
            {FAQ_COPY.askKey(assistant.label)}
          </ButtonLink>
        ))}
      </div>
    </section>
  );
}
