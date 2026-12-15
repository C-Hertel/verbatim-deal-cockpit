/** Runtime. Holds the one mutable cell (the current model), feeds messages to the pure update, runs the effects it returns, and renders. */
import { DEMO } from './core/build';
import { init, update } from './core/update';
import { Call, Cmd, Env, Model, Msg } from './core/types';
import { ai, copyToTeam, load, Loaded, namesOf, removeItem, saveFile, saveItem, saveSettings, switchScope, sync } from './shell/host';
import { $ } from './ui/h';
import { buildChrome, routeHash } from './ui/chrome';
import { rollFigures, toast } from './ui/parts';
import { VIEWS } from './ui/views';
import { addCallModal, exportFallback, addSources } from './ui/widgets';

let model: Model = init;
let lastKey = '', enterTimer = 0;

const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const EU = (Intl.DateTimeFormat().resolvedOptions().timeZone ?? '').startsWith('Europe/');
const env = (): Env => ({ now: Date.now(), today: new Date().toISOString().slice(0, 10), ids: Array.from({ length: 80 }, uid), eu: EU });

const render = (): void => {
  const main = $('#main'), m = model;
  if (!main || m.mode === 'loading') return;
  const key = `${m.ui.view}|${m.ui.callId ?? ''}|${m.ui.dealId ?? ''}|${m.ui.tab}`, fresh = key !== lastKey;
  lastKey = key;
  main.replaceChildren(VIEWS[m.ui.view]({ m, d: dispatch, now: Date.now() }));
  if (fresh) { main.classList.add('enter'); clearTimeout(enterTimer); enterTimer = window.setTimeout(() => main.classList.remove('enter'), 900); }
  rollFigures(fresh);
  syncChrome(m);
  document.documentElement.classList.toggle('showgrid', m.ui.showGrid);
  const field = (m.ui.edit && $('#ed-' + m.ui.edit)) || (m.ui.reject && $('#rj-' + m.ui.reject));
  if (field) field.focus();
};

const run = (cmd: Cmd): void => {
  const report = (p: Promise<{ tag: 'ok' } | { tag: 'err'; error: string }>): void => void p.then(r => { if (r.tag === 'err') toast(r.error); });
  switch (cmd.type) {
    case 'Save': return report(saveItem(cmd.list, cmd.item));
    case 'Remove': return report(removeItem(cmd.list, cmd.id));
    case 'SaveSettings': return report(saveSettings(cmd.settings));
    case 'Ai': return void ai(cmd.prompt, cmd.tier).then(result => dispatch({ type: 'AiDone', tag: cmd.tag, result }));
    case 'Toast': { const a = cmd.action; return toast(cmd.text, a ? { label: a.label, run: () => dispatch(a.msg) } : undefined); }
    case 'SaveFile': return void saveFile(cmd.name, cmd.data).then(o => (o === 'saved' ? toast('Saved ' + cmd.name) : o === 'busy' ? toast('A save prompt is already open.') : o === 'unavailable' ? exportFallback(cmd.name, cmd.data) : undefined));
    case 'SetHash': { if (location.hash !== '#' + cmd.hash) location.hash = cmd.hash; return; }
    case 'ScrollTop': return window.scrollTo(0, 0);
    case 'Dispatch': return dispatch(cmd.msg);
    case 'Switch': return void switchScope(cmd.scope).then(r => (r.tag === 'ok' ? opened(r.value) : (live(), dispatch({ type: 'Done', key: 'scope', text: r.error }))));
    case 'CopyToTeam': return void copyToTeam(cmd.data, cmd.settings).then(r => dispatch({ type: 'Done', key: 'copy', text: r.tag === 'ok' ? `Copied ${r.value} item${r.value === 1 ? '' : 's'} to the team workspace.` : r.error }));
  }
};

function dispatch(msg: Msg): void {
  const [next, cmds] = update(model, msg, env());
  if (next === model && cmds.length === 0) return;
  model = next;
  render();
  cmds.forEach(run);
}

const syncChrome = buildChrome($('#chrome') ?? document.body, () => model, dispatch);
window.addEventListener('hashchange', () => routeHash(() => model, dispatch));
document.addEventListener('keydown', e => {
  if (!DEMO && e.shiftKey && e.key === 'G' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) dispatch({ type: 'Ui', patch: { showGrid: !model.ui.showGrid } });
  if (model.ui.view !== 'review' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.overlay')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) return;
  const act = ({ a: 'approve', e: 'edit', r: 'reject', s: 'skip' } as Record<string, string>)[e.key.toLowerCase()];
  const button = act ? document.querySelector<HTMLElement>(`#main [data-act="${act}"]`) : null;
  if (button) { e.preventDefault(); button.click(); }
});
/** People whose names are not known yet. Each id is asked for once per visit. */
const asked = new Set<string>();
const resolveNames = (): void => {
  const ids = [...new Set(Object.values(model.data.calls).map((c: Call) => c.by ?? '').filter(id => id && !asked.has(id)))];
  ids.forEach(id => asked.add(id));
  if (ids.length) void namesOf(ids).then(names => { if (Object.keys(names).length) dispatch({ type: 'Names', names }); });
};
/** A workspace was read: show it, then keep it live. */
function opened(l: Loaded): void {
  dispatch({ type: 'Loaded', mode: l.mode, settings: l.settings, data: l.data, access: l.access, hash: location.hash });
  resolveNames();
  live();
}
function live(): void { sync((list, items) => { dispatch({ type: 'Remote', list, items }); if (list === 'calls') resolveNames(); }); }
/* Drop transcript files anywhere on the app: the Add a call dialog opens with them queued. */
const hasFiles = (e: DragEvent): boolean => [...(e.dataTransfer?.types ?? [])].includes('Files');
window.addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); document.body.classList.add('dragging'); } });
window.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
window.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault(); document.body.classList.remove('dragging');
  const files = [...(e.dataTransfer?.files ?? [])];
  if (!files.length || model.mode === 'loading' || document.querySelector('.overlay')) return;
  /* On Setup, dropped files are reference documents. Everywhere else they are calls. */
  if (model.ui.view === 'setup') void addSources(files, dispatch); else addCallModal(model, dispatch, files);
});
void load().then(opened);
