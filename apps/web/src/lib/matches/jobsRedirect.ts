import { MATCHES_PATH } from "./constants";

/** Where an old /jobs address goes: Jobs (/matches) with the same query, so /jobs?exp=new_grad keeps its filter
 *  (user, 2026-12-01: "修一下 /jobs 链接丢筛选的问题"). A repeated key keeps every value, in order. The path is fixed,
 *  so the query cannot send anyone off the site. */
export function jobsRedirectHref(params: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
    for (const v of values) query.append(key, v);
  }
  const text = query.toString();
  return text ? `${MATCHES_PATH}?${text}` : MATCHES_PATH;
}
