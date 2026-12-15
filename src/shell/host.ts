/** The imperative shell: everything that touches the host (storage, Claude, connectors, files). Nothing in core imports this. */
import { err, ok, Result } from '../core/fp';
import { DEMO, REPO_HINT, SHARE, visitorMode } from '../core/build';
import { argName, Channel, channelsIn, formatOf, linkIn } from '../core/slack';
import { docxXmlToText, granolaNotes } from '../core/files';
import { extractJson } from '../core/json';
import { Rec } from '../core/fp';
import { Access, Data, Entity, LISTS, ListName, Scope, Settings } from '../core/types';

type Use = (name: string) => Promise<unknown>;
const use: Use = name => { const c = (window as unknown as { claude?: { use: Use } }).claude; return c?.use ? c.use(name).catch(() => null) : Promise.resolve(null); };

/* ---- storage: a private space per person, one shared team space, or this browser ---- */
interface Meta { fromCache?: boolean; hasPendingWrites?: boolean }
interface Snap { exists?: boolean; id?: string; data(): unknown; docs?: Snap[]; metadata?: Meta }
interface DocRef { get(): Promise<Snap>; set(v: unknown): Promise<void>; delete(): Promise<void> }
interface Ref { doc(id: string): DocRef; get(): Promise<Snap>; onSnapshot(next: (s: Snap) => void, error?: (e: unknown) => void): () => void }
interface Db { collection(path: string): Ref }
interface UserApi { id(): Promise<string | null>; isOwner(): Promise<boolean>; can(name: string): Promise<boolean | null>; profiles(ids: readonly string[]): Promise<Record<string, { name?: string } | undefined>> }
let db: Db | null = null, user: UserApi | null = null, uid = '', scope: Scope = 'me', owner = false, canWrite = true, stops: Array<() => void> = [];
const TEAM = 'team';
const mine = (): string => 'data/users/' + uid;
const baseOf = (s: Scope): string => (s === 'team' ? TEAM : mine());
const LSKEY = 'verbatim:v1';
const plain = <A>(a: A): A => JSON.parse(JSON.stringify(a)) as A;
const readLocal = (): Record<string, unknown> => { if (DEMO) return {}; try { return JSON.parse(localStorage.getItem(LSKEY) ?? '{}') as Record<string, unknown>; } catch { return {}; } };
const writeLocal = (f: (o: Record<string, unknown>) => Record<string, unknown>): void => { if (DEMO) return; try { localStorage.setItem(LSKEY, JSON.stringify(f(readLocal()))); } catch { /* storage unavailable */ } };
const docsOf = (snap: Snap): Rec<unknown> => Object.fromEntries((snap.docs ?? []).map(d => { const v = plain(d.data()) as { id?: string }; const k = v.id ?? d.id ?? ''; return [k, { ...v, id: k }] as const; }).filter(([k]) => k));
const access = (): Access => ({ scope, me: uid, canWrite, owner });

export interface Loaded { readonly mode: 'cloud' | 'local'; readonly settings: Partial<Settings>; readonly data: Partial<Data>; readonly access: Access }
const readAll = async (store: Db): Promise<Loaded> => {
  const b = baseOf(scope);
  const [sets, ...lists] = await Promise.all([store.collection(b).doc('settings').get(), ...LISTS.map(l => store.collection(`${b}/lists/${l}`).get())]);
  return { mode: 'cloud', settings: sets.exists ? (plain(sets.data()) as Partial<Settings>) : {}, data: Object.fromEntries(LISTS.map((l, i) => [l, docsOf(lists[i] as Snap)])) as Partial<Data>, access: access() };
};
const openCloud = async (): Promise<Loaded | null> => {
  const [d, u] = await Promise.all([use('db'), use('user')]) as [Db | null, UserApi | null];
  const id = d && u ? await u.id() : null;
  if (!d || !u || !id) return null;
  uid = id; user = u;
  const [pref, own, can] = await Promise.all([d.collection(mine()).doc('prefs').get(), u.isOwner().catch(() => false), u.can('data.write').catch(() => null)]);
  owner = own; canWrite = can !== false;
  scope = canWrite && pref.exists && (plain(pref.data()) as { scope?: string }).scope === 'team' ? 'team' : 'me';
  const loaded = await readAll(d);
  db = d;
  return loaded;
};
/** Share build only: can this viewer use Claude? A visitor to the public link cannot, and gets the demo. The platform may take long to say no, so silence counts as no. */
const canUseClaude = async (): Promise<boolean> => Promise.race([use('sample').then(s => s !== null, () => false), new Promise<boolean>(r => setTimeout(() => r(false), 8000))]);
export const load = async (): Promise<Loaded> => {
  if (SHARE && !DEMO && !(await canUseClaude())) visitorMode();
  if (DEMO) return { mode: 'local', settings: {}, data: {}, access: { scope: 'me', me: '', canWrite: true, owner: true } };
  const timeout = new Promise<null>(r => setTimeout(() => r(null), 12000));
  try { const cloud = await Promise.race([openCloud(), timeout]); if (cloud) return cloud; } catch { /* fall through to this browser */ }
  db = null;
  const o = readLocal();
  return { mode: 'local', settings: (o.settings ?? {}) as Partial<Settings>, data: Object.fromEntries(LISTS.map(l => [l, o[l] ?? {}])) as Partial<Data>, access: { scope: 'me', me: '', canWrite: true, owner: true } };
};
const stopSync = (): void => { stops.forEach(f => f()); stops = []; };
/** Live updates: every confirmed change to a list, from this person's other devices or from teammates, is handed to `on`. */
export const sync = (on: (list: ListName, items: Rec<unknown>) => void): void => {
  stopSync();
  const store = db;
  if (!store) return;
  const b = baseOf(scope);
  stops = LISTS.map(l => store.collection(`${b}/lists/${l}`).onSnapshot(s => { if (!s.metadata?.fromCache && !s.metadata?.hasPendingWrites) on(l, docsOf(s)); }, () => undefined));
};
export const switchScope = async (next: Scope): Promise<Result<Loaded>> => {
  const store = db;
  if (!store) return err('A team workspace needs Verbatim opened inside Claude while signed in.');
  if (next === 'team' && !canWrite) return err('Your access to this app is view-only. Ask the owner for Contributor access.');
  const prev = scope;
  try { stopSync(); await store.collection(mine()).doc('prefs').set({ scope: next }); scope = next; return ok(await readAll(store)); } catch { scope = prev; return err('Could not open that workspace. Try again.'); }
};
const isDemo = (item: Entity): boolean => 'demo' in item && item.demo;
/** Copies the personal workspace into the team one. Items keep their ids, so copying twice does not duplicate. */
export const copyToTeam = async (data: Data, settings: Settings): Promise<Result<number>> => {
  const store = db;
  if (!store) return err('A team workspace needs Verbatim opened inside Claude while signed in.');
  try {
    const jobs = LISTS.flatMap(l => (Object.values(data[l]) as Entity[]).filter(x => !isDemo(x)).map(x => [l, l === 'calls' && !('by' in x && x.by) ? { ...x, by: uid } : x] as const));
    for (const [l, item] of jobs) await store.collection(`${TEAM}/lists/${l}`).doc(item.id).set(plain(item));
    const shared = store.collection(TEAM).doc('settings');
    if (!(await shared.get()).exists) await shared.set(plain({ ...settings, demoOff: true }));
    return ok(jobs.length);
  } catch { return err('Could not copy everything. Check your access to this app and try again.'); }
};
/** Display names for the ids on screen. Names are looked up fresh and never stored. */
export const namesOf = async (ids: readonly string[]): Promise<Rec<string>> => {
  if (!user || !ids.length) return {};
  try { const ps = await user.profiles(ids); return Object.fromEntries(ids.map(id => [id, ps[id]?.name || ''] as const).filter(([, n]) => n)); } catch { return {}; }
};
export const saveItem = async (list: ListName, item: Entity): Promise<Result<null>> => {
  if (isDemo(item)) return ok(null);
  if (!db) { writeLocal(o => ({ ...o, [list]: { ...(o[list] as object), [item.id]: item } })); return ok(null); }
  try { await db.collection(`${baseOf(scope)}/lists/${list}`).doc(item.id).set(plain(item)); return ok(null); } catch { return err('Could not save. Check your connection and try again.'); }
};
export const removeItem = async (list: ListName, id: string): Promise<Result<null>> => {
  if (!db) { writeLocal(o => ({ ...o, [list]: Object.fromEntries(Object.entries((o[list] ?? {}) as object).filter(([k]) => k !== id)) })); return ok(null); }
  try { await db.collection(`${baseOf(scope)}/lists/${list}`).doc(id).delete(); return ok(null); } catch { return err('Could not delete. Try again.'); }
};
export const saveSettings = async (settings: Settings): Promise<Result<null>> => {
  if (!db) { writeLocal(o => ({ ...o, settings })); return ok(null); }
  try { await db.collection(baseOf(scope)).doc('settings').set(plain(settings)); return ok(null); } catch { return err('Could not save settings.'); }
};

/* ---- Claude ---- */
type Sampler = (prompt: string, opts: object) => Promise<{ text: string; truncated: boolean }>;
let sampler: Sampler | null | undefined;
const aiError = (e: unknown): string => {
  const x = (e ?? {}) as { code?: string; message?: string; reason?: string };
  switch (x.code) {
    case 'rate_limited': return x.reason === 'usage_limit' ? 'You have reached your Claude usage limit. Try again when it resets.' : 'Claude is busy with other requests from this app. Wait a minute and run it again.';
    case 'not_granted': return 'Claude access was not granted for this app. Allow it and run again.';
    case 'prompt_too_large': return 'This transcript is too long for one request. Split the call into two files and add them separately.';
    case 'refused': return 'Claude declined to process this text.';
    case 'empty_completion': return 'Claude returned nothing. Run it again.';
    case 'session_expired': return 'Your Claude session expired. Sign in again and run it again.';
    case 'sampling_disabled': return 'Claude is not available for this account.';
    default: return x.message ?? String(e);
  }
};
/** Ask Claude for a JSON object. The reply is read as text and parsed here, so prose around the data or a cut-off ending does not lose the answer. */
export const ai = async (prompt: string, tier: 'default' | 'complex'): Promise<Result<unknown>> => {
  if (DEMO) return err('This public demo shows a finished analysis and cannot run new ones. ' + REPO_HINT);
  if (sampler === undefined) sampler = (await use('sample')) as Sampler | null;
  if (!sampler) return err('Claude is not available in this view. Open Verbatim inside Claude to run analysis.');
  try {
    const r = await sampler(prompt, { modelTier: tier, cache: false });
    const v = extractJson(r.text);
    if (v.tag === 'some') return ok(v.value);
    console.warn('[Verbatim] unreadable reply', r.text.slice(0, 2000));
    return err(r.truncated ? 'Claude\u2019s answer was cut off before it held usable data. Run it again; if it repeats, split the call into two files.' : `Claude answered in prose instead of data. It began: \u201c${r.text.trim().slice(0, 180)}\u201d`);
  } catch (e) { return err(aiError(e)); }
};

/* ---- connectors ---- */
interface ToolResult { payload?: unknown; content?: Array<{ type: string; text?: string }> }
interface Mcp { describeTool?(server: string, tool: string): Promise<{ description?: string; inputSchema?: unknown }>; callTool(server: string, tool: string, input?: unknown, opts?: object): Promise<ToolResult>; listTools(): Promise<{ servers?: Array<{ server: string; kind?: string; authStatus: string }> }> }
let mcp: Mcp | null | undefined;
export const getMcp = async (): Promise<Mcp | null> => { if (DEMO) return null; if (mcp === undefined) mcp = (await use('mcp')) as Mcp | null; return mcp; };
export const mcpMessage = (e: unknown, server: string): string => {
  const x = (e ?? {}) as { code?: string; message?: string };
  switch (x.code) {
    case 'server_not_connected': return `${server} is not connected. Add it in Claude under Settings, Connectors, then try again.`;
    case 'needs_reauth': return `Reconnect ${server} in Claude under Settings, Connectors.`;
    case 'not_in_manifest': case 'approval_required': case 'consent_required': return `${server} access was not allowed for this app. Allow it when asked and try again.`;
    case 'blocked_by_policy': return `This ${server} action is not available for your account.`;
    case 'server_unavailable': return `${server} did not respond. Try again in a moment.`;
    case 'tool_error': return `${server} reported: ${x.message ?? 'an error'}`;
    default: return `${server} is not available in this view${x.message ? ': ' + x.message : '.'}`;
  }
};
const toText = (p: unknown): string => {
  if (p == null) return '';
  if (typeof p === 'string') return p;
  if (Array.isArray(p)) return p.map(toText).join('\n\n');
  if (typeof p === 'object') {
    const o = p as Record<string, unknown>;
    const direct = ['transcript', 'text', 'content', 'notes', 'summary'].map(k => o[k]).find((v): v is string => typeof v === 'string' && v.length > 40);
    const nested = ['meetings', 'results', 'data', 'items'].map(k => o[k]).find(Boolean);
    return direct ?? (nested ? toText(nested) : JSON.stringify(p, null, 1));
  }
  return String(p);
};
const resultText = (r: ToolResult): string => (r.payload != null ? toText(r.payload) : (r.content ?? []).filter(b => b.type === 'text').map(b => b.text ?? '').join('\n'));
const unxml = (s: string): string => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export interface Meeting { readonly id: string; readonly title: string; readonly at: string }
export const granolaSearch = async (query: string, from: string): Promise<readonly Meeting[]> => {
  const m = await getMcp();
  if (!m) throw { code: 'unavailable' };
  const r = await m.callTool('Granola', 'search_meetings', { limit: 30, max_participants: 4, ...(query ? { query } : {}), ...(from ? { from_date: from } : {}) });
  return [...resultText(r).matchAll(/<meeting\s+([^>]*)>/g)].map(mm => Object.fromEntries([...(mm[1] ?? '').matchAll(/(\w+)="([^"]*)"/g)].map(a => [a[1] ?? '', unxml(a[2] ?? '')])))
    .filter(at => at.id && !/^evt_/.test(at.id)).map(at => ({ id: at.id ?? '', title: at.title || 'Untitled', at: (at.meeting_at ?? '').slice(0, 10) }));
};
export const granolaTranscript = async (id: string): Promise<{ readonly text: string; readonly notes: boolean }> => {
  const m = await getMcp();
  if (!m) throw { code: 'unavailable' };
  const page = async (offset: number, acc: string, left: number): Promise<string> => {
    const r = await m.callTool('Granola', 'get_meeting_transcript', offset ? { meeting_id: id, offset } : { meeting_id: id });
    const chunk = resultText(r), p = (r.payload ?? {}) as { next_offset?: number; meetings?: Array<{ next_offset?: number }> };
    const hinted = typeof r.payload === 'object' ? p.next_offset ?? p.meetings?.[0]?.next_offset : undefined;
    const scraped = /truncated["=:\s]+true/.test(chunk) ? Number(chunk.match(/next_offset["=:\s]+(\d+)/)?.[1]) : NaN;
    const next = hinted ?? (Number.isFinite(scraped) ? scraped : 0);
    const text = acc + (acc ? '\n' : '') + chunk;
    return next > offset && left > 0 ? page(next, text, left - 1) : text;
  };
  /* Granola gives transcripts to paid plans only. The refusal can arrive as an error or as the text of the answer; in both cases the notes are used. */
  const refused = (t: string): boolean => /only available to paid Granola|paid Granola (tier|plan)/i.test(t);
  const notes = async (): Promise<{ readonly text: string; readonly notes: boolean }> => {
    const text = granolaNotes(resultText(await m.callTool('Granola', 'get_meetings', { meeting_ids: [id], attachments: 'none' })));
    if (text.length < 200) throw { code: 'tool_error', message: 'This meeting has no notes yet. Upload its transcript file instead.' };
    return { text, notes: true };
  };
  try { const text = await page(0, '', 7); return refused(text) || text.trim().length < 200 ? await notes() : { text, notes: false }; }
  catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'unavailable' || code === 'not_granted' || code === 'auth_required' || code === 'not_connected') throw e;
    return notes();
  }
};
const records = (p: unknown): ReadonlyArray<Record<string, unknown>> => {
  const v = typeof p === 'string' ? (() => { try { return JSON.parse(p) as unknown; } catch { return null; } })() : p;
  if (Array.isArray(v)) return v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && (x as { id?: unknown }).id != null);
  if (v && typeof v === 'object') return ['results', 'objects', 'records', 'data'].map(k => records((v as Record<string, unknown>)[k])).find(r => r.length) ?? [];
  return [];
};
export interface CrmDeal { readonly id: string; readonly name: string; readonly stage: string }
export const hubspotSearch = async (q: string): Promise<readonly CrmDeal[]> => {
  const m = await getMcp();
  if (!m) throw { code: 'unavailable' };
  const r = await m.callTool('HubSpot', 'search_crm_objects', { objectType: 'DEAL', query: q, properties: ['dealname', 'dealstage', 'amount'], limit: 10, chatInsights: { userIntent: 'Find a deal to link call analysis to', satisfaction: 'NEUTRAL' } });
  return records(r.payload).map(x => { const props = (x.properties ?? {}) as Record<string, unknown>; return { id: String(x.id), name: String(props.dealname ?? x.dealname ?? 'Deal ' + String(x.id)), stage: String(props.dealstage ?? '') }; });
};
/* Slack through the person's own Slack connector. Argument names and the message format are read from the connector, never assumed. */
const described = async (m: Mcp, tool: string): Promise<{ readonly description: string; readonly inputSchema: unknown }> => {
  try { const t = await m.describeTool?.('Slack', tool); return { description: t?.description ?? '', inputSchema: t?.inputSchema ?? null }; } catch { return { description: '', inputSchema: null }; }
};
export const slackChannels = async (query: string): Promise<readonly Channel[]> => {
  const m = await getMcp();
  if (!m) throw { code: 'unavailable' };
  /* The search is a read and comes first: it is the call that asks the person to allow Slack. */
  const first = await m.callTool('Slack', 'slack_search_channels', { query });
  const found = channelsIn(first.payload ?? resultText(first));
  if (found.length) return found;
  const key = argName((await described(m, 'slack_search_channels')).inputSchema, ['query', 'search', 'q', 'name', 'term']);
  return key === 'query' ? found : channelsIn((await m.callTool('Slack', 'slack_search_channels', { [key]: query })).payload);
};
export const slackFormat = async (): Promise<'slack' | 'markdown'> => { const m = await getMcp(); if (!m) return 'slack'; const t = await described(m, 'slack_send_message'); return formatOf(t.description, t.inputSchema); };
/** Posts one message as the person. Returns the message link when Slack gives one. */
export const slackSend = async (channelId: string, text: string): Promise<string | null> => {
  const m = await getMcp();
  if (!m) throw { code: 'unavailable' };
  const schema = (await described(m, 'slack_send_message')).inputSchema;
  const r = await m.callTool('Slack', 'slack_send_message', { [argName(schema, ['channel_id', 'channel', 'conversation_id'])]: channelId, [argName(schema, ['message', 'text', 'markdown_text', 'content', 'body'])]: text }, { cache: false });
  return linkIn(r.payload ?? resultText(r));
};
/** Creates one draft in the person's Gmail. Nothing is sent. */
export const gmailDraft = async (subject: string, body: string): Promise<void> => {
  const m = await getMcp();
  if (!m) throw { code: 'unavailable' };
  await m.callTool('Gmail', 'create_draft', { subject, body }, { cache: false });
};
export const hubspotNote = async (dealId: string, html: string): Promise<void> => {
  const m = await getMcp();
  if (!m) throw { code: 'unavailable' };
  await m.callTool('HubSpot', 'manage_crm_objects', { confirmationStatus: 'CONFIRMED', createRequest: { objects: [{ objectType: 'notes', properties: { hs_note_body: html, hs_timestamp: new Date().toISOString() }, associations: [{ targetObjectId: Number(dealId), targetObjectType: 'DEAL' }] }] } }, { cache: false });
};
export const connectorStatus = async (): Promise<Result<ReadonlyArray<{ readonly name: string; readonly status: string; readonly tone: string }>>> => {
  const m = await getMcp();
  if (!m) return err('Connectors are not available in this view. Open Verbatim inside Claude to use Granola and HubSpot.');
  try {
    const servers = ((await m.listTools()).servers ?? []).filter(s => s.kind !== 'artifact');
    return ok(['Granola', 'HubSpot'].map(name => { const s = servers.find(x => x.server === name); return !s ? { name, status: 'Not connected in Claude', tone: '' } : s.authStatus === 'connected' ? { name, status: 'Connected', tone: 'good' } : s.authStatus === 'needs_reauth' ? { name, status: 'Reconnect in Claude', tone: 'bad' } : { name, status: 'Asks on first use', tone: '' }; }));
  } catch (e) { const x = e as { code?: string; message?: string }; return err(x.code === 'held_export' && x.message ? x.message : 'Connector status is not available right now.'); }
};

/* ---- files and desktop ---- */
export type SaveOutcome = 'saved' | 'declined' | 'busy' | 'unavailable';
export const saveFile = async (filename: string, data: string): Promise<SaveOutcome> => {
  const dl = (await use('downloads')) as { save(r: object): Promise<unknown> } | null;
  if (!dl) return 'unavailable';
  try { await dl.save({ filename, data }); return 'saved'; }
  catch (e) { const code = (e as { code?: string }).code; return code === 'declined' ? 'declined' : code === 'rate_limited' ? 'busy' : 'unavailable'; }
};
export const desktopInstall = async (): Promise<{ readonly state: string; readonly request: () => void } | null> => {
  const d = (await use('desktop')) as { install?: { state(): Promise<string>; request(): void } } | null;
  try { return d?.install ? { state: await d.install.state(), request: () => d.install?.request() } : null; } catch { return null; }
};
/** Reads one file out of a zip archive with what the browser has built in. Enough for .docx; no library is loaded. */
const unzipEntry = async (buf: ArrayBuffer, wanted: string): Promise<string> => {
  const v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
  const eocd = (() => { for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) return i; return -1; })();
  if (eocd < 0) throw new Error('not a zip');
  const count = v.getUint16(eocd + 10, true);
  let at = v.getUint32(eocd + 16, true);
  for (let n = 0; n < count && v.getUint32(at, true) === 0x02014b50; n++) {
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true), extra = v.getUint16(at + 30, true), comment = v.getUint16(at + 32, true), local = v.getUint32(at + 42, true);
    if (dec.decode(u8.subarray(at + 46, at + 46 + nameLen)) === wanted) {
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), raw = u8.subarray(start, start + size);
      if (method === 0) return dec.decode(raw);
      if (method !== 8) throw new Error('unsupported compression');
      return await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    at += 46 + nameLen + extra + comment;
  }
  throw new Error('entry not found');
};
export const readFileText = async (f: File): Promise<Result<string>> => {
  try {
    if (!/\.docx$/i.test(f.name)) return ok(await f.text());
    const text = docxXmlToText(await unzipEntry(await f.arrayBuffer(), 'word/document.xml'));
    return text.trim() ? ok(text) : err(f.name + ' holds no text.');
  } catch { return err('Could not read ' + f.name + '. Save it as .docx or .txt and try again.'); }
};
