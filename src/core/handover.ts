/** The handover from sales to the team that delivers: what the buyer said, what was promised, and what was never confirmed. Built from accepted findings only. The behavioral read of the buyer stays out. */
import { dealCalls, dealMed, speakerName, gapState } from './deal';
import { values } from './fp';
import { Block } from './pdf';
import { Call, Data, Deal, Evidence, Key, KEYS, LABELS } from './types';

export interface Line { readonly text: string; readonly quote: string; readonly who: string }
export interface Handover {
  readonly deal: string; readonly outcome: Deal['outcome']; readonly calls: number; readonly span: string;
  readonly why: readonly Line[]; readonly judged: readonly Line[]; readonly promised: readonly Line[];
  readonly unconfirmed: ReadonlyArray<{ readonly label: string; readonly text: string }>; readonly people: readonly string[]; readonly questions: readonly string[]; readonly next: readonly string[];
}
const WHY: readonly Key[] = ['identify_pain', 'metrics'], JUDGED: readonly Key[] = ['decision_criteria', 'decision_process', 'paper_process'];
const said = (call: Call | undefined, ev: readonly Evidence[]): Pick<Line, 'quote' | 'who'> => { const e = ev.find(x => x.verified && x.side !== 'seller') ?? ev.find(x => x.verified); return e ? { quote: e.quote, who: speakerName(call, e.speaker) } : { quote: '', who: '' }; };

export const handover = (d: Data, deal: Deal): Handover => {
  const calls = [...dealCalls(d, deal.id)].sort((a, b) => a.date.localeCompare(b.date)), q = dealMed(d, deal.id), last = calls[calls.length - 1];
  const lines = (keys: readonly Key[]): readonly Line[] => keys.flatMap(k => { const it = q[k]; return it && it.score >= 2 ? [{ text: it.text, ...said(d.calls[it.callId], it.evidence) }] : []; });
  const people = [...new Map(calls.flatMap(c => [...(c.analysis?.speakers ?? []).filter(s => s.side === 'buyer' && s.name).map(s => [s.name.toLowerCase(), s.name] as const),
    ...(c.analysis?.participants ?? []).filter(p => p.side === 'buyer' && p.name && !/unknown/i.test(p.name)).map(p => [p.name.toLowerCase(), p.role ? `${p.name}, ${p.role}` : p.name] as const)])).values()];
  const open = KEYS.filter(k => (q[k]?.score ?? 0) < 2);
  return {
    deal: deal.name, outcome: deal.outcome, calls: calls.length, span: calls.length ? (calls[0]?.date === last?.date ? calls[0]?.date ?? '' : `${calls[0]?.date ?? ''} to ${last?.date ?? ''}`) : '',
    why: lines(WHY), judged: lines(JUDGED),
    promised: calls.flatMap(c => (c.analysis?.promises ?? []).map(p => ({ text: p.due ? `${p.promise} (${p.due})` : p.promise, quote: p.quote, who: speakerName(c, p.speaker) }))),
    unconfirmed: open.map(k => ({ label: LABELS[k], text: q[k]?.text || 'Never came up on a call.' })),
    people, questions: open.flatMap(k => (q[k]?.gap ? [(q[k]?.gap ?? '') + (gapState(q[k]) === 'no_answer' ? ' (asked on a call, the buyer did not answer)' : '')] : [])),
    next: (last?.analysis?.next_steps ?? []).map(s => `${s.owner ? s.owner + ': ' : ''}${s.action}${s.due && !/not specified/i.test(s.due) ? ' (' + s.due + ')' : ''}`),
  };
};
export const handoverEmpty = (h: Handover): boolean => !h.why.length && !h.judged.length && !h.promised.length;

const SECTIONS = (h: Handover): ReadonlyArray<readonly [string, readonly Line[] | readonly string[]]> => [
  ['Why they bought', h.why], ['What they will judge us by', h.judged], ['What we promised', h.promised],
  ['Never confirmed', h.unconfirmed.map(u => `${u.label}: ${u.text}`)], ['People on the buyer side', h.people], ['Questions still open', h.questions], ['Agreed next steps', h.next]];
const isLine = (x: Line | string): x is Line => typeof x !== 'string';
const head = (h: Handover): string => `${h.calls} ${h.calls === 1 ? 'call' : 'calls'}${h.span ? ', ' + h.span : ''}. Every statement below was approved by the seller and rests on a sentence from the call.`;

/** The briefing as a chat message. 'slack' uses Slack's own formatting (*bold*), 'markdown' the standard one (**bold**); the connector says which it takes. */
export const handoverSlack = (h: Handover, style: 'slack' | 'markdown' = 'slack'): string => {
  const b = (t: string): string => (style === 'slack' ? `*${t}*` : `**${t}**`), dot = style === 'slack' ? '•' : '-';
  return [b(`Handover: ${h.deal}`), head(h), ...SECTIONS(h).filter(([, xs]) => xs.length).map(([title, xs]) => `\n${b(title)}\n` + xs.map(x => (isLine(x) ? `${dot} ${x.text}${x.quote ? `\n> ${x.who ? x.who + ': ' : ''}"${x.quote}"` : ''}` : `${dot} ${x}`)).join('\n'))].join('\n');
};

export const handoverBlocks = (h: Handover): readonly Block[] => [
  { kind: 'title', text: `Handover: ${h.deal}` }, { kind: 'meta', text: head(h) },
  ...SECTIONS(h).filter(([, xs]) => xs.length).flatMap(([title, xs]): Block[] => [{ kind: 'h', text: title }, ...xs.flatMap((x): Block[] => (isLine(x) ? [{ kind: 'p', text: x.text }, ...(x.quote ? [{ kind: 'quote' as const, text: `${x.who ? x.who + ': ' : ''}"${x.quote}"` }] : [])] : [{ kind: 'li', text: x }]))])];
export const handoverCount = (d: Data): number => values(d.deals).filter(x => x.outcome === 'won').length;
