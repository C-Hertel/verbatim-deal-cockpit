/** Reusable view pieces. Each is a function of its arguments; handlers only dispatch messages. */
import { scoreWord } from '../core/deal';
import { Rec } from '../core/fp';
import { Qualification, speakerName } from '../core/deal';
import { Call, Evidence, KEYS, LABELS, Msg, SCORE_WORD } from '../core/types';
import { buildIndex, contextOf, Index, locateIn } from '../core/verify';
import { $, h, Kid } from './h';
import { ICONS } from './icons';

export type Dispatch = (msg: Msg) => void;

export const icon = (name: string): Node => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ms" viewBox="0 -960 960 960" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
  return t.content.firstChild as Node;
};

/* A memo of transcript indexes. A cache only: it never changes what locate returns. */
const indexes = new Map<string, { readonly len: number; readonly index: Index }>();
export const locate = (c: Call, quote: string): readonly [number, number] | null => {
  const hit = indexes.get(c.id);
  const entry = hit && hit.len === c.transcript.length ? hit : { len: c.transcript.length, index: buildIndex(c.transcript) };
  if (entry !== hit) indexes.set(c.id, entry);
  return locateIn(entry.index, quote);
};

export const modal = (title: string, body: Kid, actions: ReadonlyArray<readonly [string, () => Promise<boolean | void> | boolean | void, string?]> = []): (() => void) => {
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape' && document.querySelector('.overlay:last-of-type') === ov) close(); };
  const close = (): void => { document.removeEventListener('keydown', onKey); ov.remove(); };
  document.addEventListener('keydown', onKey);
  const ov: HTMLElement = h('div', { class: 'overlay', onclick: (e: Event) => { if (e.target === ov) close(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-label': title }, h('h2', null, title), body,
      h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { class: 'btn', type: 'button', onclick: close }, 'Close'),
        actions.map(([label, fn, cls]) => h('button', { class: 'btn ' + (cls ?? 'pri'), type: 'button', onclick: async (ev: Event) => { const b = ev.target as HTMLButtonElement; b.disabled = true; try { if ((await fn()) !== true) close(); } finally { b.disabled = false; } } }, label)))));
  document.body.append(ov);
  return close;
};
export const toast = (text: string, action?: { readonly label: string; readonly run: () => void }): void => {
  const box = $('#toast');
  if (!box) return;
  while (box.children.length > 1) box.firstChild?.remove();
  const el: HTMLElement = h('div', null, h('span', null, text), action ? h('button', { type: 'button', onclick: () => { el.remove(); action.run(); } }, action.label) : null);
  box.append(el);
  setTimeout(() => el.remove(), action ? 6500 : 4200);
};
export const copyText = async (text: string, done = 'Copied'): Promise<void> => {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Copy is blocked here. Select the text instead.'); }
};

export const showTranscript = (c: Call, quote?: string): void => {
  const loc = quote ? locate(c, quote) : null, t = c.transcript;
  const mark = loc ? h('mark', null, t.slice(loc[0], loc[1])) : null;
  modal(c.title, h('div', { class: 'transcript', tabindex: '0' }, loc ? [t.slice(0, loc[0]), mark, t.slice(loc[1])] : t));
  if (mark) requestAnimationFrame(() => mark.scrollIntoView({ block: 'center' }));
};
/** A customer quote. Verified quotes open the transcript at that line. */
export const tape = (e: Evidence, call: Call | undefined): HTMLElement => {
  const can = !!call && e.verified;
  const open = (): void => { if (call) showTranscript(call, e.quote); };
  return h('div', { class: 'tape' + (can ? ' can' : ''), ...(can ? { role: 'button', tabindex: '0', title: 'Show in the transcript', onclick: open, onkeydown: (ev: KeyboardEvent) => { if (ev.key === 'Enter') open(); } } : {}) },
    h('span', { class: 'v' + (e.verified ? '' : ' no'), title: e.verified ? 'Found word for word in the transcript' : 'Not found word for word in the transcript' }, e.verified ? 'verified' : 'not found'),
    e.tag ? h('span', { class: 'who' }, e.tag === 'change' ? '[toward change] ' : '[toward staying] ') : null,
    e.speaker ? h('span', { class: 'who' }, speakerName(call, e.speaker) + (e.side && e.side !== 'unknown' ? ` (${e.side})` : '') + ': ') : null, `"${e.quote}"`);
};
export const context = (c: Call, evidence: readonly Evidence[]): HTMLElement | null => {
  const e = evidence.find(x => x.verified), loc = e ? locate(c, e.quote) : null, ctx = loc ? contextOf(c.transcript, loc) : null;
  return ctx ? h('div', { class: 'ctx' }, h('div', { class: 'small mute' }, 'Where it was said'), h('p', null, ctx.before, h('mark', null, ctx.hit), ctx.after)) : null;
};

export const pips = (n: number): HTMLElement => h('span', { class: 'pips', title: SCORE_WORD[n] ?? '' }, [1, 2, 3].map(i => h('span', { class: i <= n ? 'on' : '' })));
export const routeDiagram = (q: Readonly<Record<string, { readonly score: number; readonly asked?: Evidence | null } | null | undefined>>, pick: (k: string) => void): HTMLElement =>
  h('div', { class: 'route' }, KEYS.map((k, i) => {
    const sc = q[k]?.score ?? 0;
    return h('button', { type: 'button', class: 'pill s' + sc, style: '--i:' + i, onclick: () => pick(k) }, h('b', null, LABELS[k]), h('span', { class: 'st' }, pips(sc), h('small', null, scoreWord(q[k]))));
  }));
export const miniRoute = (q: Qualification): HTMLElement => h('div', { class: 'mini', 'aria-hidden': 'true' }, KEYS.map(k => h('span', { class: 's' + (q[k]?.score ?? 0) })));

/* Figures count up when their value changes. The last shown value is remembered between renders. */
const shown: Record<string, number> = {};
const fmtN = (n: number): string => n.toLocaleString('en-US');
export const fig = (key: string, n: number, suffix = ''): HTMLElement => h('span', { class: 'num', 'data-fig': key, 'data-to': n, 'data-suf': suffix }, fmtN(shown[key] ?? n) + suffix);
export const rollFigures = (fresh: boolean): void => {
  const still = window.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
  document.querySelectorAll<HTMLElement>('[data-fig]').forEach(el => {
    const k = el.dataset.fig ?? '', to = Number(el.dataset.to), suf = el.dataset.suf ?? '', from = fresh ? 0 : shown[k] ?? to;
    shown[k] = to;
    if (from === to || still) { el.textContent = fmtN(to) + suf; return; }
    const t0 = performance.now();
    const step = (t: number): void => { const x = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - x, 4); el.textContent = fmtN(Math.round(from + (to - from) * e)) + suf; if (x < 1 && el.isConnected) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
};
export const kpi = (ic: string, label: string, node: Node): HTMLElement => h('div', { class: 'kpi' }, h('div', { class: 'k' }, icon(ic), label), node);
export const btn = (label: string, cls: string, on: () => void, ic?: string, extra: Record<string, unknown> = {}): HTMLElement => h('button', { class: 'btn ' + cls, type: 'button', onclick: on, ...extra }, ic ? icon(ic) : null, label);
export const tabs = (items: ReadonlyArray<readonly [string, string]>, current: string, pick: (k: string) => void): HTMLElement => h('div', { class: 'tabs', role: 'tablist' }, items.map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === current), onclick: () => pick(k) }, l)));
export const busyOf = (b: Rec<true>, key: string): boolean => b[key] === true;
