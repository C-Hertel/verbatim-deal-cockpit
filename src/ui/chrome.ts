/** The application frame: navigation drawer or rail, search bar, bottom bar, floating action button. Built once; update() syncs it to the model. */
import { pendingCount } from '../core/deal';
import { tabOf, viewOfHash } from '../core/update';
import { LEVELS, Model, View } from '../core/types';
import { $, h, val } from './h';
import { Dispatch, icon } from './parts';
import { DEMO } from '../core/build';
import { addCallModal, autonomyModal } from './widgets';

type Dest = readonly [View, string, string];
const GROUPS: ReadonlyArray<readonly [string, readonly Dest[]]> = [
  ['Workspace', [['home', 'Home', 'home'], ['review', 'Review', 'fact_check'], ['calls', 'Calls', 'call'], ['deals', 'Deals', 'handshake']]],
  ['Library', [['voice', 'Voice', 'format_quote'], ['answers', 'Answers', 'quiz'], ['copy', 'Copy', 'edit_note']]],
  ['System', [['learning', 'Learning', 'school'], ['guide', 'Guide', 'help'], ['setup', 'Setup', 'settings']]],
];
const BOTTOM: readonly Dest[] = [['home', 'Home', 'home'], ['calls', 'Calls', 'call'], ['deals', 'Deals', 'handshake'], ['review', 'Review', 'fact_check']];

export const buildChrome = (root: HTMLElement, model: () => Model, d: Dispatch): ((m: Model) => void) => {
  const closeDrawer = (): void => drawer.classList.remove('open');
  const item = ([view, label, ic]: Dest): HTMLElement => h('a', { class: 'nav-i', href: '#' + view, 'data-view': view, onclick: () => { closeDrawer(); if (location.hash === '#' + view) d({ type: 'Go', view }); } }, icon(ic), h('span', { class: 'l' }, label), view === 'review' ? h('span', { class: 'badge', hidden: true }) : null);
  const fab = (id: string): HTMLElement => h('button', { class: 'fab', id, type: 'button', 'aria-label': 'Add a call', onclick: () => addCallModal(model(), d) }, icon('add'), h('span', null, 'Add call'));
  const drawer: HTMLElement = h('nav', { id: 'drawer', 'aria-label': 'Main' }, h('a', { class: 'brand', href: '#home', onclick: closeDrawer }, h('i', null, 'V'), h('span', null, 'Verbatim')), fab('dfab'), GROUPS.map(([title, dests]) => [h('div', { class: 'nav-h' }, title), dests.map(item)]));
  const search: HTMLElement = h('input', { type: 'search', id: 'q', 'aria-label': 'Ask your calls', placeholder: 'Ask your calls anything', enterkeyhint: 'search', onkeydown: (e: KeyboardEvent) => { const q = val(search).trim(); if (e.key === 'Enter' && q) { d({ type: 'Go', view: 'home' }); d({ type: 'AskCalls', q, dealId: 'all' }); (search as HTMLInputElement).value = ''; search.blur(); } } });
  const auto = h('button', { class: 'chip', id: 'auto', type: 'button', 'aria-haspopup': 'dialog', onclick: () => { if (model().mode !== 'loading') autonomyModal(model(), d); } }, icon('tune'), h('span', null, LEVELS[0]));
  const mode = h('span', { class: 'chip', id: 'mode' }, 'Loading');
  root.replaceChildren(drawer, h('div', { id: 'scrim', onclick: closeDrawer }),
    h('div', { id: 'content' }, h('header', { class: 'top' }, h('div', { class: 'search' }, icon('search'), search), mode, auto), h('main', { id: 'main' })),
    h('nav', { id: 'bbar', 'aria-label': 'Main' }, BOTTOM.map(item), h('button', { class: 'nav-i', type: 'button', onclick: () => drawer.classList.add('open') }, icon('menu'), h('span', { class: 'l' }, 'More'))), fab('mfab'));
  return m => {
    const tab = tabOf(m.ui.view), n = pendingCount(m.data);
    root.querySelectorAll<HTMLElement>('.nav-i[data-view]').forEach(a => (a.dataset.view === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    root.querySelectorAll<HTMLElement>('.badge').forEach(b => { b.hidden = n === 0; b.textContent = String(n); });
    const label = $('span', auto);
    if (label) label.textContent = LEVELS[m.settings.autonomy];
    mode.textContent = DEMO ? 'Public demo' : m.mode !== 'cloud' ? 'This browser only' : m.access.scope === 'team' ? 'Team workspace' : 'Personal workspace';
    mode.className = 'chip' + (m.mode === 'cloud' ? ' good' : '');
  };
};
export const routeHash = (model: () => Model, d: Dispatch): void => { const v = viewOfHash(location.hash); if (v && tabOf(model().ui.view) !== v) d({ type: 'Go', view: v }); };
