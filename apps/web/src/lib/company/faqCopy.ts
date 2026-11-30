/** The words around the company's questions and the "Ask your AI" keys. Foothold's voice: no full stops in short lines. */
export const FAQ_COPY = {
  heading: (name: string) => `Questions about ${name}`,
  source: "Counted from the open roles on this page, and what their postings say",
  askRole: "Ask your AI about this role",
  askCompany: "Ask your AI about this company",
  askLine: "Opens with this question typed in. It holds the role, the company and this page's public link, nothing from your profile or resume",
  askKey: (assistant: string) => `Ask ${assistant}`,
} as const;
