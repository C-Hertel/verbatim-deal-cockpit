/** Read-only questions about the data. Every function is pure: Data in, answer out. */
import { Rec, sortBy, sum, values } from './fp';
import { Call, Data, Deal, Evidence, Item, KEYS, Key, Meddpicc, SCORE_WORD, VoicePhrase } from './types';
import { norm, queryTerms, tokens } from './verify';

export const dealCalls = (d: Data, dealId: string): readonly Call[] => sortBy(values(d.calls).filter(c => c.dealId === dealId), c => c.date);
export const itemsOf = (c: Call): readonly Item[] => c.analysis?.items ?? [];
export const accepted = <K extends Item['kind']>(calls: readonly Call[], kind: K): ReadonlyArray<Extract<Item, { kind: K }>> =>
  calls.flatMap(c => itemsOf(c).filter((i): i is Extract<Item, { kind: K }> => i.kind === kind && i.state === 'accepted'));

export type Sourced = Meddpicc & { readonly callId: string; readonly callTitle: string };
export type Qualification = Readonly<Record<Key, Sourced | null>>;
/** Per element, the strongest accepted finding across a deal's calls. Later calls win ties. */
export const dealMed = (d: Data, dealId: string): Qualification => {
  const calls = dealCalls(d, dealId);
  const best = (k: Key): Sourced | null =>
    calls.reduce<Sourced | null>((acc, c) => {
      const it = itemsOf(c).find((i): i is Meddpicc => i.kind === 'meddpicc' && i.key === k && i.state === 'accepted');
      return it && (!acc || it.score >= acc.score) ? { ...it, callId: c.id, callTitle: c.title } : acc;
    }, null);
  /* For an element nobody answered, remember whether any call of the deal asked about it. */
  const probe = (k: Key, b: Sourced | null): Sourced | null => {
    if (!b || b.score > 0) return b;
    const all = calls.flatMap(c => itemsOf(c).filter((i): i is Meddpicc => i.kind === 'meddpicc' && i.key === k && i.state !== 'rejected').map(i => ({ i, c })));
    const hit = all.find(x => x.i.asked), tracked = all.some(x => x.i.asked !== undefined);
    return hit ? { ...b, asked: { ...hit.i.asked!, callId: hit.c.id } } : tracked ? { ...b, asked: null } : b;
  };
  return Object.fromEntries(KEYS.map(k => [k, probe(k, best(k))])) as Qualification;
};
/** Why an element is open. 'not_asked': the seller never raised it. 'no_answer': the seller asked and the buyer did not answer. 'unknown': analyzed before this was tracked. */
export type GapState = 'not_asked' | 'no_answer' | 'unknown';
export const gapState = (it: { readonly score: number; readonly asked?: Evidence | null } | null | undefined): GapState | null =>
  !it ? 'unknown' : it.score > 0 ? null : it.asked ? 'no_answer' : it.asked === null ? 'not_asked' : 'unknown';
export const GAP_WORD: Readonly<Record<GapState, string>> = { not_asked: 'Not asked yet', no_answer: 'Asked, no answer', unknown: 'Not discussed' };
/** The label next to the score. A zero says why it is a zero. */
export const scoreWord = (it: { readonly score: number; readonly asked?: Evidence | null } | null | undefined): string => { const g = gapState(it); return g ? GAP_WORD[g] : SCORE_WORD[it?.score ?? 0] ?? ''; };
/** Per element, across every analyzed transcript: how often it was answered, asked without an answer, or never asked. The coaching view. */
export const askStats = (d: Data, withDemo = false): ReadonlyArray<{ readonly k: Key; readonly answered: number; readonly noAnswer: number; readonly notAsked: number }> => {
  const items = values(d.calls).filter(c => isTranscript(c) && (withDemo || !c.demo)).flatMap(c => itemsOf(c).filter((i): i is Meddpicc => i.kind === 'meddpicc' && i.state !== 'rejected' && i.asked !== undefined));
  return KEYS.map(k => { const xs = items.filter(i => i.key === k); return { k, answered: xs.filter(i => i.score >= 2).length, noAnswer: xs.filter(i => i.score < 2 && i.asked).length, notAsked: xs.filter(i => i.score < 2 && !i.asked).length }; });
};
export const scoreOf = (q: Qualification, k: Key): number => q[k]?.score ?? 0;
export const dealHealth = (d: Data, dealId: string): number => { const q = dealMed(d, dealId); return Math.round((sum(KEYS.map(k => scoreOf(q, k))) / 24) * 100); };
export const gaps = (q: Qualification): readonly Key[] => KEYS.filter(k => scoreOf(q, k) < 2);
export const pendingCount = (d: Data, dealId?: string): number => sum(values(d.calls).filter(c => !dealId || c.dealId === dealId).map(c => itemsOf(c).filter(i => i.state === 'pending').length));

/** How the reviewer judged the analysis: the share of findings approved as written is the tool's measured accuracy. */
export interface ReviewStats { readonly reviewed: number; readonly unchanged: number; readonly edited: number; readonly rejected: number; readonly byKey: ReadonlyArray<{ readonly k: Key; readonly reviewed: number; readonly unchanged: number }> }
export const reviewStats = (d: Data): ReviewStats => {
  const items = values(d.calls).filter(c => !c.demo && !c.sample).flatMap(itemsOf).filter(i => i.by === 'user' && i.state !== 'pending');
  const unchanged = (xs: readonly Item[]): number => xs.filter(i => i.state === 'accepted' && !i.edited).length;
  return { reviewed: items.length, unchanged: unchanged(items), edited: items.filter(i => i.state === 'accepted' && i.edited).length, rejected: items.filter(i => i.state === 'rejected').length,
    byKey: KEYS.map(k => { const xs = items.filter(i => i.kind === 'meddpicc' && i.key === k); return { k, reviewed: xs.length, unchanged: unchanged(xs) }; }) };
};
/** In how many deals each buyer question came up. A question from one deal is an anecdote; from several it is a pattern. */
export const dealsAsking = (d: Data, a: { readonly verbatims: ReadonlyArray<{ readonly callId: string }> }): number => new Set(a.verbatims.map(v => d.calls[v.callId]?.dealId).filter(Boolean)).size;

/** Risk flags, worked out from accepted findings and dates. No model involved. */
export const dealRisks = (d: Data, dealId: string, now: number): readonly string[] => {
  const calls = dealCalls(d, dealId).filter(c => c.analysis);
  const last = calls[calls.length - 1];
  if (!last?.analysis) return [];
  const q = dealMed(d, dealId), s = (k: Key) => scoreOf(q, k);
  const days = Math.floor((now - new Date(last.date).getTime()) / 864e5);
  const commitment = itemsOf(last).find(i => i.kind === 'commitment' && i.state === 'accepted');
  const buyers = new Set(calls.flatMap(c => (c.analysis?.participants ?? []).filter(p => p.side === 'buyer' && p.name).map(p => norm(p.name))));
  const rule = (on: boolean, text: string): readonly string[] => (on ? [text] : []);
  return [
    ...rule(s('economic_buyer') < 2, 'No confirmed economic buyer'),
    ...rule(s('champion') < 2, 'No champion'),
    ...rule(s('identify_pain') < 2, 'Pain not confirmed by the buyer'),
    ...rule(s('metrics') < 2, 'No number attached to the problem'),
    ...rule(s('decision_process') < 2 && s('paper_process') < 2, 'Path to signature unknown'),
    ...rule(days > 21, `No call for ${days} days`),
    ...rule(last.analysis.next_steps.length === 0, 'Last call ended without a next step'),
    ...rule(!!commitment && /low/i.test(commitment.key), 'Buyer commitment reads low'),
    ...rule(buyers.size === 1, 'Only one buyer contact so far'),
  ];
};
export type RiskLevel = readonly ['good' | 'warn' | 'bad', string];
export const riskLevel = (r: readonly string[]): RiskLevel => (r.length >= 4 ? ['bad', 'At risk'] : r.length >= 2 ? ['warn', 'Watch'] : ['good', 'On track']);

export type BankPhrase = VoicePhrase & { readonly callId: string; readonly dealId: string; readonly callTitle: string };
/** Only a word-for-word transcript can feed the customer voice bank. Notes and reports hold their author's wording. */
export const isTranscript = (c: Call): boolean => (c.analysis?.source_kind ?? 'transcript') === 'transcript';
/** How a speaker label is shown: the real name when the call gave one, and the side. */
export const speakerName = (c: Call | undefined, label: string): string => { const s = c?.analysis?.speakers?.find(x => x.label === label || x.name === label); return s?.name || label; };
export const voiceAll = (d: Data): readonly BankPhrase[] =>
  values(d.calls).filter(isTranscript).flatMap(c => (c.analysis?.voice ?? []).filter(v => v.verified).map(v => ({ ...v, callId: c.id, dealId: c.dealId, callTitle: c.title })));

export interface Calibration { readonly n: number; readonly won: number; readonly lost: number; readonly rows: ReadonlyArray<{ readonly k: Key; readonly won: number | null; readonly lost: number | null }> }
/** Average accepted score per element in won versus lost deals. */
export const calibration = (d: Data): Calibration => {
  const closed = values(d.deals).filter(x => x.outcome !== 'open');
  const avg = (o: Deal['outcome'], k: Key): number | null => {
    const ds = closed.filter(x => x.outcome === o);
    return ds.length ? sum(ds.map(x => scoreOf(dealMed(d, x.id), k))) / ds.length : null;
  };
  return { n: closed.length, won: closed.filter(x => x.outcome === 'won').length, lost: closed.filter(x => x.outcome === 'lost').length, rows: KEYS.map(k => ({ k, won: avg('won', k), lost: avg('lost', k) })) };
};

export interface Passage { readonly call: Call; readonly text: string }
/** Pick the transcript passages most relevant to a question, within a character budget. */
export const retrieve = (d: Data, question: string, dealId: string, budget = 70000): readonly Passage[] => {
  const calls = sortBy(values(d.calls).filter(c => c.transcript && (dealId === 'all' || c.dealId === dealId)), c => c.date);
  if (sum(calls.map(c => c.transcript.length)) <= budget) return calls.map(call => ({ call, text: call.transcript }));
  const q = queryTerms(question);
  const chunksOf = (c: Call) => {
    const out: string[] = [];
    const last = c.transcript.split('\n').reduce((buf, line) => { if (buf.length + line.length > 1500) { out.push(buf); return line + '\n'; } return buf + line + '\n'; }, '');
    return [...out, last].filter(t => t.trim()).map((text, i) => {
      const t = tokens(text);
      return { call: c, i, text, score: t.filter(w => q.has(w)).length / Math.sqrt(t.length + 1) };
    });
  };
  const ranked = sortBy(calls.flatMap(chunksOf), c => -c.score);
  const kept = ranked.reduce<{ used: number; list: typeof ranked }>((acc, ch) => (acc.used + ch.text.length > budget ? acc : { used: acc.used + ch.text.length, list: [...acc.list, ch] }), { used: 0, list: [] }).list;
  const byCall: Rec<Passage> = sortBy(kept, c => c.i).reduce<Rec<Passage>>((m, ch) => ({ ...m, [ch.call.id]: { call: ch.call, text: (m[ch.call.id]?.text ?? '') + ch.text + '[...]\n' } }), {});
  return values(byCall);
};

export const reviewQueue = (d: Data): ReadonlyArray<{ readonly call: Call; readonly item: Item }> =>
  sortBy(values(d.calls), c => c.created).flatMap(call => itemsOf(call).filter(i => i.state === 'pending').map(item => ({ call, item })));
