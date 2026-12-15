/** Subcategories learned from the workspace's own calls. There is no fixed list: the first calls create them, later calls reuse them. Pure. */
import { put, Rec, sortBy, values } from './fp';
import { Answer, Call, Data } from './types';
import { isTranscript } from './deal';

export interface Topic { readonly name: string; readonly phrases: number; readonly questions: number }
/** A label as it is kept: one to three words, no trailing punctuation, first letter upper case. */
export const tidyTopic = (raw: string): string => { const t = raw.replace(/[\s_/]+/g, ' ').replace(/^[\s"'#.:;,-]+|[\s"'.:;,-]+$/g, '').split(' ').filter(Boolean).slice(0, 3).join(' ').slice(0, 32).trim(); return /^(other|misc|miscellaneous|general|none|n\/?a|sonstiges|allgemein)$/i.test(t) ? '' : t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };
/** Two labels are the same subcategory when they differ only in case, spacing, hyphens or a plural ending. */
const fold = (t: string): string => { const x = t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); return /ies$/.test(x) ? x.replace(/ies$/, 'y') : x.replace(/s$/, '').replace(/e$/, ''); };
export const matchTopic = (known: readonly string[], raw: string): string => { const t = tidyTopic(raw); return t ? known.find(k => fold(k) === fold(t)) ?? t : ''; };
/** Folds labels one after another, so two new spellings of one subcategory in the same batch end up as one. */
export const alignTopics = (known: readonly string[], raws: readonly string[]): { readonly known: readonly string[]; readonly out: readonly string[] } =>
  raws.reduce<{ readonly known: readonly string[]; readonly out: readonly string[] }>((acc, raw) => { const t = matchTopic(acc.known, raw); return { known: t && !acc.known.includes(t) ? [...acc.known, t] : acc.known, out: [...acc.out, t] }; }, { known, out: [] });

const phrasesOf = (d: Data): ReadonlyArray<{ readonly call: Call; readonly i: number; readonly phrase: string; readonly category: string; readonly topic: string }> =>
  values(d.calls).filter(isTranscript).flatMap(call => (call.analysis?.voice ?? []).map((v, i) => ({ call, i, v })).filter(x => x.v.verified).map(x => ({ call, i: x.i, phrase: x.v.phrase, category: x.v.category, topic: x.v.topic ?? '' })));
/** Every subcategory in the workspace, most used first. */
export const topicsOf = (d: Data): readonly Topic[] => {
  const names = [...new Set([...phrasesOf(d).map(p => p.topic), ...values(d.answers).map(a => a.topic ?? '')].filter(Boolean))];
  return sortBy(names.map(name => ({ name, phrases: phrasesOf(d).filter(p => p.topic === name).length, questions: values(d.answers).filter(a => a.topic === name).length })), t => -(t.phrases + t.questions), t => t.name);
};
export const topicNames = (d: Data): readonly string[] => topicsOf(d).map(t => t.name);
/** What still has no subcategory, as references an AI answer can point back to. */
export const unsorted = (d: Data): ReadonlyArray<{ readonly ref: string; readonly kind: 'phrase' | 'question'; readonly text: string; readonly category: string }> => [
  ...phrasesOf(d).filter(p => !p.topic && !p.call.demo).map(p => ({ ref: `v:${p.call.id}:${p.i}`, kind: 'phrase' as const, text: p.phrase, category: p.category })),
  ...values(d.answers).filter(a => !a.topic && !a.demo).map(a => ({ ref: `q:${a.id}`, kind: 'question' as const, text: a.question, category: a.category })),
];
/** Writes assignments back. Unknown references and empty labels are ignored. */
export const assignTopics = (d: Data, pairs: ReadonlyArray<readonly [string, string]>): { readonly calls: Rec<Call>; readonly answers: Rec<Answer>; readonly n: number } => {
  const aligned = alignTopics(topicNames(d), pairs.map(([, t]) => t)).out, todo = pairs.map(([ref], i) => [ref, aligned[i] ?? ''] as const).filter(([, t]) => t);
  return todo.reduce<{ readonly calls: Rec<Call>; readonly answers: Rec<Answer>; readonly n: number }>((acc, [ref, topic]) => {
    const [k, a, b] = ref.split(':');
    if (k === 'q') { const x = acc.answers[a ?? '']; return x ? { ...acc, answers: put(acc.answers, { ...x, topic }), n: acc.n + 1 } : acc; }
    const call = acc.calls[a ?? ''], i = Number(b);
    if (k !== 'v' || !call?.analysis || !call.analysis.voice[i]) return acc;
    return { ...acc, calls: put(acc.calls, { ...call, analysis: { ...call.analysis, voice: call.analysis.voice.map((v, j) => (j === i ? { ...v, topic } : v)) } }), n: acc.n + 1 };
  }, { calls: d.calls, answers: d.answers, n: 0 });
};
/** Renames a subcategory everywhere. Renaming to an existing one merges them; renaming to nothing removes the label. */
export const renameTopic = (d: Data, from: string, to: string): { readonly calls: Rec<Call>; readonly answers: Rec<Answer> } => {
  const target = to.trim() ? matchTopic(topicNames(d).filter(n => n !== from), to) : '';
  const calls = Object.fromEntries(Object.entries(d.calls).map(([id, c]) => [id, c.analysis?.voice.some(v => v.topic === from) ? { ...c, analysis: { ...c.analysis, voice: c.analysis.voice.map(v => (v.topic === from ? { ...v, topic: target } : v)) } } : c]));
  const answers = Object.fromEntries(Object.entries(d.answers).map(([id, a]) => [id, a.topic === from ? { ...a, topic: target } : a]));
  return { calls, answers };
};
