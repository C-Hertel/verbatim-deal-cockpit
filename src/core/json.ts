/** Reads a JSON object out of a model reply that may carry prose, code fences, or stop mid-value. Pure and total. */
import { none, Option, some } from './fp';

const parse = (s: string): Option<unknown> => { try { return some(JSON.parse(s) as unknown); } catch { return none; } };
const isObject = (o: Option<unknown>): boolean => o.tag === 'some' && typeof o.value === 'object' && o.value !== null;

interface Scan { readonly spans: ReadonlyArray<readonly [number, number]>; readonly open: number; readonly commas: ReadonlyArray<{ readonly at: number; readonly stack: string }> }
/** One pass over the text: complete top-level {...} spans, and, for an unfinished one, every comma with the brackets open at that point. */
const scan = (text: string): Scan => {
  const spans: Array<readonly [number, number]> = [];
  let commas: Array<{ at: number; stack: string }> = [], stack = '', start = -1, inString = false, escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (start < 0) { if (ch === '{') { start = i; stack = '{'; commas = []; } continue; }
    if (inString) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') inString = false; continue; }
    if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') stack += ch;
    else if (ch === '}' || ch === ']') { stack = stack.slice(0, -1); if (stack === '') { spans.push([start, i + 1]); start = -1; } }
    else if (ch === ',') commas.push({ at: i, stack });
  }
  return { spans, open: start, commas: start < 0 ? [] : commas };
};
const closers = (stack: string): string => [...stack].reverse().map(c => (c === '{' ? '}' : ']')).join('');

export const extractJson = (reply: string): Option<unknown> => {
  const text = reply.trim(), whole = parse(text);
  if (isObject(whole)) return whole;
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map(m => parse((m[1] ?? '').trim())).find(isObject);
  if (fenced) return fenced;
  const s = scan(text);
  const complete = [...s.spans].sort((a, b) => b[1] - b[0] - (a[1] - a[0])).map(([a, b]) => parse(text.slice(a, b))).find(isObject);
  if (complete) return complete;
  /* An answer cut short: drop the unfinished tail at the last comma that leaves valid JSON, then close what was open. */
  const repaired = s.open < 0 ? undefined : [...s.commas].reverse().slice(0, 400).map(c => parse(text.slice(s.open, c.at) + closers(c.stack))).find(isObject);
  return repaired ?? none;
};
