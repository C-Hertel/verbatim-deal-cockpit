/** What Verbatim needs to know about the Slack connector, worked out from the connector's own answers. Pure. */
export interface Channel { readonly id: string; readonly name: string }
const props = (schema: unknown): readonly string[] => Object.keys(((schema ?? {}) as { properties?: Record<string, unknown> }).properties ?? {});
/** The argument a tool uses for a thing, read from its schema. Falls back to the first candidate when the connector gave no schema. */
export const argName = (schema: unknown, candidates: readonly string[]): string => candidates.find(c => props(schema).includes(c)) ?? candidates[0] ?? '';
/** Slack's own formatting when the tool asks for it, standard Markdown when it asks for that. */
export const formatOf = (description: string, schema: unknown): 'slack' | 'markdown' => { const t = (description + ' ' + JSON.stringify(schema ?? '')).toLowerCase(); return !t.includes('mrkdwn') && /\bmarkdown\b/.test(t) ? 'markdown' : 'slack'; };
const isId = (x: unknown): x is string => typeof x === 'string' && /^[CGD][A-Z0-9]{8,}$/.test(x);
/** Channels in a search answer, whether it came as data or as text. */
export const channelsIn = (payload: unknown): readonly Channel[] => {
  const walk = (v: unknown): Channel[] => {
    if (Array.isArray(v)) return v.flatMap(walk);
    if (!v || typeof v !== 'object') return [];
    const o = v as Record<string, unknown>, id = [o.id, o.channel_id, o.channelId].find(isId);
    return id ? [{ id, name: String(o.name ?? o.channel_name ?? o.name_normalized ?? id).replace(/^#/, '') }] : Object.values(o).flatMap(walk);
  };
  const fromText = (t: string): Channel[] => t.split('\n').flatMap(line => { const id = /\b([CG][A-Z0-9]{8,})\b/.exec(line)?.[1]; if (!id) return []; const name = /#([\p{L}\p{N}_-]{1,80})/u.exec(line)?.[1] ?? /\bname["':=\s]+([\p{L}\p{N}_-]{1,80})/iu.exec(line)?.[1] ?? id; return [{ id, name }]; });
  const found = typeof payload === 'string' ? fromText(payload) : walk(payload);
  return [...new Map(found.map(c => [c.id, c] as const)).values()].slice(0, 20);
};
/** The link to the posted message, when the connector returned one. */
export const linkIn = (payload: unknown): string | null => /https:\/\/[a-z0-9.-]+\.slack\.com\/[^\s"')<>]+/i.exec(typeof payload === 'string' ? payload : JSON.stringify(payload ?? ''))?.[0] ?? null;
