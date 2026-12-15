/** Text matching. The trust layer of the product: a quote counts only if it is in the transcript. Pure. */

export const norm = (s: string): string => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');

export type Verifier = (quote: string) => boolean;
export const makeVerifier = (transcript: string): Verifier => {
  const t = norm(transcript);
  return quote => { const q = norm(quote); return q.length >= 5 && t.includes(q); };
};

/** Normalized text plus, for each normalized character, its position in the original. */
export interface Index { readonly n: string; readonly map: readonly number[] }
export const buildIndex = (text: string): Index => {
  const parts: string[] = [], map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const x = norm(text[i] ?? '');
    for (const ch of x) { parts.push(ch); map.push(i); }
  }
  return { n: parts.join(''), map };
};
/** Where a quote sits in the original text, as [start, end). */
export const locateIn = (index: Index, quote: string): readonly [number, number] | null => {
  const q = norm(quote);
  if (q.length < 5) return null;
  const at = index.n.indexOf(q);
  const a = index.map[at], b = index.map[at + q.length - 1];
  return at < 0 || a === undefined || b === undefined ? null : [a, b + 1];
};
/** The quote with one line of talk before and after it. */
/** The speaker label of the line a position falls in ("Sprecher 2" for a line starting "Sprecher 2: "), or '' when the line has none. */
export const speakerAt = (text: string, pos: number): string => { const start = text.lastIndexOf('\n', pos - 1) + 1; return /^([^:\n]{1,40}):\s/.exec(text.slice(start, start + 60))?.[1]?.trim() ?? ''; };
export const contextOf = (text: string, loc: readonly [number, number]): { readonly before: string; readonly hit: string; readonly after: string } | null => {
  const prev = text.lastIndexOf('\n', loc[0] - 1);
  const start = prev < 0 ? 0 : text.lastIndexOf('\n', prev - 1) + 1;
  const next = text.indexOf('\n', loc[1]);
  const next2 = next < 0 ? -1 : text.indexOf('\n', next + 1);
  const end = next < 0 ? text.length : next2 < 0 ? text.length : next2;
  return end - start > 900 ? null : { before: text.slice(start, loc[0]), hit: text.slice(loc[0], loc[1]), after: text.slice(loc[1], end) };
};

const HEAD_A = /^\s*[\[(]?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?[\])]?\s*[-\u2013:]?\s*([^\d\s][^.?!]{0,38}?)\s*:?\s*$/;
/* Teams and Meet documents put the time after the name: "Dana Kowalski  0:03". */
const HEAD_B = /^\s*([^\d\s][^.?!:]{1,38}?)\s+[\[(]?\d{1,2}:\d{2}(?::\d{2})?[\])]?\s*$/;
const HEAD = { test: (l: string): boolean => HEAD_A.test(l) || HEAD_B.test(l), exec: (l: string): RegExpExecArray | null => HEAD_A.exec(l) ?? HEAD_B.exec(l) };
/** Recorder exports that put "00:00:05 Speaker 2" on its own line above each sentence: fold them into "Speaker 2: sentence sentence". */
export const foldSpeakerLines = (text: string): string => {
  const lines = text.split('\n'), full = lines.filter(l => l.trim()), heads = full.filter(l => HEAD.test(l)).length;
  if (full.length < 8 || heads / full.length < 0.3) return text;
  const first = lines.findIndex(l => HEAD.test(l));
  const folded = lines.slice(first).reduce<{ out: string[]; speaker: string; last: string }>((acc, line) => {
    const head = HEAD.exec(line);
    if (head) return { ...acc, speaker: (head[1] ?? '').trim() };
    if (!line.trim()) return acc;
    if (acc.speaker === acc.last && acc.out.length) return { ...acc, out: [...acc.out.slice(0, -1), acc.out[acc.out.length - 1] + ' ' + line.trim()] };
    return { out: [...acc.out, `${acc.speaker}: ${line.trim()}`], speaker: acc.speaker, last: acc.speaker };
  }, { out: [], speaker: '', last: '\u0000' });
  return folded.out.join('\n');
};

/** Caption files repeat the speaker on every cue. Consecutive lines of one speaker become one turn. */
export const mergeTurns = (text: string): string =>
  text.split('\n').reduce<{ out: string[]; who: string }>((acc, line) => {
    const m = /^([^:\n]{1,40}):\s+(.*)$/.exec(line), last = acc.out.length - 1;
    if (m && m[1] === acc.who && last >= 0) return { ...acc, out: [...acc.out.slice(0, last), acc.out[last] + ' ' + (m[2] ?? '').trim()] };
    if (!m && line.trim() && acc.who && last >= 0 && (acc.out[last] ?? '').trim()) return { ...acc, out: [...acc.out.slice(0, last), acc.out[last] + ' ' + line.trim()] };
    return { out: [...acc.out, line], who: m ? (m[1] ?? '') : line.trim() ? acc.who : '' };
  }, { out: [], who: '' }).out.join('\n');
/** Zoom, Teams and Meet exports, recorder documents and plain text all become "Speaker: what they said", one turn per line. */
export const cleanTranscript = (text: string, name = ''): string => {
  const t = text.replace(/\r/g, '').replace(/^\uFEFF/, '');
  const cues = /\.(vtt|srt)$/i.test(name) || /^WEBVTT/.test(t);
  const body = cues
    ? mergeTurns(t.split('\n').filter(l => l.trim() && !/^WEBVTT/.test(l) && !/^\d+$/.test(l.trim()) && !/-->/.test(l) && !/^(NOTE|STYLE|REGION)\b/.test(l) && !/^[0-9a-f-]{8,}(\/\d+-\d+)?$/i.test(l.trim())).join('\n').replace(/<v(?:\.[^\s>]*)?\s+([^>]+)>/g, '$1: ').replace(/<\/?[^>]+>/g, ''))
    : t.replace(/\*\*([^*\n]{1,40}):\*\*/g, '$1:');
  return foldSpeakerLines(body).replace(/\n{3,}/g, '\n\n').trim();
};

const STOP = new Set('the and for with that this was were are from you they she his her our not but what how who when why have has had will would can could about der die das und oder für mit dass ein eine wir sie ich nicht was wie wer wann warum haben hat wird kann über auch noch'.split(' '));
export const tokens = (t: string): readonly string[] => t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
export const queryTerms = (q: string): ReadonlySet<string> => new Set(tokens(q).filter(t => !STOP.has(t)));

/** Underline every reused customer phrase in a text. Returns alternating plain and marked segments. */
export const segments = (text: string, phrases: readonly string[]): ReadonlyArray<{ readonly text: string; readonly hit: boolean }> => {
  const low = text.toLowerCase();
  const hits = [...phrases].filter(p => p.length > 2).sort((a, b) => b.length - a.length).reduce<Array<readonly [number, number]>>((acc, p) => {
    const pl = p.toLowerCase();
    const found: Array<readonly [number, number]> = [];
    for (let i = low.indexOf(pl); i >= 0; i = low.indexOf(pl, i + pl.length)) found.push([i, i + pl.length]);
    return [...acc, ...found.filter(([s, e]) => !acc.some(([a, b]) => s < b && e > a))];
  }, []).sort((a, b) => a[0] - b[0]);
  const out: Array<{ text: string; hit: boolean }> = [];
  const end = hits.reduce((at, [s, e]) => {
    if (s < at) return at;
    if (s > at) out.push({ text: text.slice(at, s), hit: false });
    out.push({ text: text.slice(s, e), hit: true });
    return e;
  }, 0);
  if (end < text.length) out.push({ text: text.slice(end), hit: false });
  return out;
};
