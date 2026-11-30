/** The words around the "Ask your AI" keys. Foothold's voice: no full stops in short lines. */
export const FAQ_COPY = {
  askRole: "Ask your AI about this role",
  askCompany: "Ask your AI about this company",
  askKey: (assistant: string) => `Ask ${assistant}`,
} as const;
