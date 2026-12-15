/** Views. Each is a function from the model to DOM. They read, they never change state: every handler dispatches a message. */
import { DEMO, REPO_HINT, SHARE } from '../core/build';
import { handover, handoverEmpty, handoverSlack, Line } from '../core/handover';
import { consentValid, expired, mayProcess, mentions, METHODS } from '../core/compliance';
import { accepted, BankPhrase, calibration, dealCalls, dealHealth, dealMed, dealRisks, dealsAsking, gaps, itemsOf, pendingCount, reviewQueue, reviewStats, riskLevel, voiceAll, askStats, gapState, scoreWord } from '../core/deal';
import { fmt } from '../core/exports';
import { sortBy, sum, values } from '../core/fp';
import { Answer, ASSETS, Call, Deal, Evidence, HELP, Item, KEYS, LABELS, LEVELS, LISTS, Model, SCORE_WORD, Source, View } from '../core/types';
import { norm, segments } from '../core/verify';
import { connectorStatus, desktopInstall } from '../shell/host';
import { h, Kid, val } from './h';
import { btn, busyOf, context, copyText, Dispatch, fig, icon, kpi, miniRoute, pips, routeDiagram, tabs, tape } from './parts';
import { guide } from './guide';
import { addSources, slackModal, topicsModal } from './widgets';
import { unsorted } from '../core/topics';
import { kindLabel, SOURCE_BUDGET, SOURCE_KINDS, sourceShares } from '../core/sources';
import { addCallModal, auditModal, autonomyModal, confirmModal, consentModal, gmailDraftModal, hubspotLinkModal, hubspotPushModal, noticeModal } from './widgets';

export interface Ctx { readonly m: Model; readonly d: Dispatch; readonly now: number }
type ViewFn = (c: Ctx) => HTMLElement;
const cap = (s: string): string => (s[0]?.toUpperCase() ?? '') + s.slice(1);
const filterChips = (options: readonly string[], current: string, pick: (k: string) => void): HTMLElement => h('div', { class: 'row', style: 'gap:0.5rem' }, options.map(k => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(current === k), onclick: () => pick(k) }, cap(k))));
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
const ul = (items: readonly Kid[], cls = ''): HTMLElement => h('ul', cls ? { class: cls } : null, items.map(x => h('li', null, x)));
const itemLabel = (it: Item): string => (it.kind === 'meddpicc' ? LABELS[it.key] : it.kind === 'style' ? 'Communication style' : it.kind === 'driver' ? 'Decision driver: ' + it.key : 'Commitment: ' + it.key);

const askPanel = ({ m, d }: Ctx, dealId: string): HTMLElement => {
  const send = (q: string): void => { if (q.trim()) d({ type: 'AskCalls', q: q.trim(), dealId }); };
  const inp: HTMLElement = h('input', { type: 'text', id: 'ask-' + dealId, 'aria-label': 'Question', placeholder: dealId === 'all' ? 'Ask anything across all calls' : 'Ask anything about this deal', onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') send(val(inp)); } });
  const cur = m.ui.ask ? m.data.asks[m.ui.ask] : undefined, show = cur && cur.dealId === dealId ? cur : null, waiting = busyOf(m.ui.busy, 'ask');
  const ideas = dealId === 'all' ? ['Which objections come up most?', 'What do buyers say about price?', 'Why do buyers look at competitors?'] : ['Who decides, and how?', 'What worries this buyer most?', 'What did we promise to send?'];
  return h('div', { class: 'panel' }, h('div', { class: 'row' }, icon('forum'), h('h2', null, 'Ask your calls')),
    dealId === 'all' ? (show || waiting ? null : h('p', { class: 'mute' }, 'Type a question in the search bar, or start with one of these.')) : h('div', { class: 'row' }, h('div', { style: 'flex:1;min-width:12.5rem' }, inp), h('button', { class: 'btn pri wide-m', type: 'button', disabled: waiting, onclick: () => (val(inp).trim() ? send(val(inp)) : inp.focus()) }, waiting ? 'Reading calls' : 'Ask')),
    waiting ? h('div', { class: 'progress' }) : null,
    !show && !waiting ? h('div', { class: 'row' }, ideas.map(x => h('button', { class: 'chip', type: 'button', onclick: () => send(x) }, x))) : null,
    show && !waiting ? h('div', { class: 'col' }, h('b', null, show.q), h('p', { class: 'out' }, show.answer),
      show.evidence.map(e => { const call = e.callId ? m.data.calls[e.callId] : undefined; return h('div', { class: 'col', style: 'gap:0.25rem' }, tape(e, call), call ? h('button', { class: 'link small', type: 'button', style: 'align-self:flex-start', onclick: () => d({ type: 'Go', view: 'call', callId: call.id }) }, call.title) : null); }),
      show.found && !show.evidence.some(e => e.verified) ? h('p', { class: 'small', style: 'color:var(--bad)' }, 'No quote from the transcripts backs this answer. Check the calls before you rely on it.') : null,
      h('button', { class: 'link small', type: 'button', style: 'align-self:flex-start', onclick: () => d({ type: 'Ui', patch: { ask: null } }) }, 'Ask something else')) : null);
};

const statusChip = (x: Call, m?: Model): HTMLElement => {
  if (m && !mayProcess(m.settings, x) && x.status.tag !== 'analyzing') return h('span', { class: 'chip warn' }, 'Consent missing');
  const p = itemsOf(x).filter(i => i.state === 'pending').length;
  switch (x.status.tag) {
    case 'analyzing': return h('span', { class: 'chip' }, h('span', { class: 'spin' }), 'Analyzing');
    case 'done': return p ? h('span', { class: 'chip warn' }, p + ' to review') : h('span', { class: 'chip good' }, icon('check'), 'Reviewed');
    case 'error': return h('span', { class: 'chip bad' }, 'Failed');
    case 'new': return h('span', { class: 'chip' }, 'Not analyzed');
  }
};
const riskChip = (deal: Deal, risks: readonly string[], hasCalls: boolean): Kid =>
  deal.outcome !== 'open' ? h('span', { class: 'chip ' + (deal.outcome === 'won' ? 'good' : 'bad') }, deal.outcome === 'won' ? 'Won' : 'Lost') : hasCalls ? h('span', { class: 'chip ' + riskLevel(risks)[0] }, riskLevel(risks)[1]) : null;

const home: ViewFn = c => {
  const { m, d, now } = c, data = m.data;
  const calls = sortBy(values(data.calls), x => -x.created), open = values(data.deals).filter(x => x.outcome === 'open');
  const ranked = sortBy(open.map(deal => ({ deal, r: dealRisks(data, deal.id, now) })), x => -x.r.length);
  const risky = ranked.filter(x => x.r.length >= 4).length, pend = pendingCount(data), fresh = calls.filter(x => x.status.tag === 'new' || x.status.tag === 'error').length;
  const avg = open.length ? Math.round(sum(open.map(x => dealHealth(data, x.id))) / open.length) : 0;
  const banner = (cls: string, ic: string, title: string, text: string, action: Kid): HTMLElement => h('div', { class: 'panel ' + cls }, h('div', { class: 'row' }, icon(ic), h('div', { style: 'flex:1;min-width:12.5rem' }, h('b', { style: 'font-size:var(--t1);line-height:1.5rem' }, title), h('div', null, text)), action));
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Home'), h('div', { class: 'spacer' }), fresh ? btn(`Analyze ${fresh} waiting`, 'tonal', () => d({ type: 'AnalyzeAllNew' })) : null),
    DEMO ? h('div', { class: 'panel focus', id: 'demo-note' }, h('h2', null, 'You are looking at a public demo'), h('p', { style: 'max-width:70ch' }, 'Northline Freight is a fictional deal with a finished analysis: qualification with quotes checked against the transcript, a read of the buyer, customer voice, buyer questions and copy. Open the deal and click any quote to see where it was said. Nothing you do here is stored. ' + REPO_HINT), SHARE ? h('ol', { class: 'small', style: 'max-width:70ch;margin:0;padding-left:1.25rem' }, ['Sign in to Claude.', 'Choose "Make your own" on this page (or "Duplicate" in its menu).', 'Open your copy and add a call. In the Claude desktop app, "Install as app" gives it its own window.'].map(x => h('li', null, x))) : null, h('div', { class: 'row' }, btn('Take the tour', 'pri', () => d({ type: 'Go', view: 'guide' })))) : null,
    !DEMO && !m.settings.guideSeen ? banner('tert', 'help', 'New here? Take the two-minute tour', 'Six steps from a transcript to a deal you can act on, with the full flow on one map.', btn('Open the guide', 'text', () => d({ type: 'Go', view: 'guide' }))) : null,
    m.demo && !DEMO ? banner('tert', 'lightbulb', 'You are looking at demo data', 'A fictional deal, so you can see the product at work. Your first call replaces it.', btn('Clear demo', 'text', () => d({ type: 'ClearDemo' }))) : null,
    !calls.length ? h('div', { class: 'panel filled', style: 'padding:2rem;gap:1.5rem' }, h('h1', { class: 'statement' }, h('span', { class: 'k' }, 'Add your first call.'), ' Get a deal you can prove.'),
        h('div', { class: 'parts' }, h('div', null, h('h3', null, 'Add calls'), h('span', { class: 'mute' }, 'Paste, upload or pull from Granola.')), h('div', null, h('h3', null, 'Check the findings'), h('span', { class: 'mute' }, 'Approve, edit or reject. One key each.')), h('div', null, h('h3', null, 'Use the output'), h('span', { class: 'mute' }, 'Deal cards, answers and copy.'))),
        h('div', { class: 'row' }, btn('Add a call', 'pri', () => addCallModal(m, d), 'add')))
      : pend ? banner('tonal', 'fact_check', `${pend} ${plural(pend, 'finding needs', 'findings need')} your review`, 'They do not count toward a deal until you approve them.', btn('Start review', 'pri', () => d({ type: 'Go', view: 'review' })))
      : risky ? banner('filled', 'warning', `${risky} ${plural(risky, 'deal is', 'deals are')} at risk`, 'Open the deal to see what is missing and what to ask next.', btn('Open deals', 'tonal', () => d({ type: 'Go', view: 'deals' })))
      : banner('filled', 'check_circle', 'All reviewed', 'Your pipeline is current.', null),
    calls.length ? h('div', { class: 'kpis' }, kpi('handshake', 'Open deals', fig('h-open', open.length)), kpi('payments', 'Open value', fig('h-val', sum(open.map(x => x.value)))), kpi('trending_up', 'Qualified on average', fig('h-avg', avg, '%')), kpi('quiz', 'Buyer questions', fig('h-q', values(data.answers).length))) : null,
    calls.length ? askPanel(c, 'all') : null,
    calls.length ? h('div', { class: 'two' },
      h('div', { class: 'panel flush' }, h('div', { class: 'card-h' }, h('h2', null, 'Recent calls'), h('div', { class: 'spacer' }), btn('All calls', 'text', () => d({ type: 'Go', view: 'calls' }))),
        h('div', { class: 'list' }, calls.slice(0, 6).map(x => h('button', { class: 'li', type: 'button', onclick: () => d({ type: 'Go', view: 'call', callId: x.id }) }, h('span', { class: 'av' }, icon('call')), h('span', { class: 't' }, h('b', null, x.title), h('span', null, `${data.deals[x.dealId]?.name ?? ''} · ${x.date}`)), statusChip(x))))),
      h('div', { class: 'panel flush' }, h('div', { class: 'card-h' }, h('h2', null, risky ? 'Deals that need you' : 'Deals'), h('div', { class: 'spacer' }), btn('All deals', 'text', () => d({ type: 'Go', view: 'deals' }))),
        h('div', { class: 'list' }, ranked.slice(0, 5).map(x => h('button', { class: 'li', type: 'button', onclick: () => d({ type: 'Go', view: 'deal', dealId: x.deal.id }) }, h('span', { class: 'av' }, (x.deal.name[0] ?? '?').toUpperCase()), h('span', { class: 't' }, h('b', null, x.deal.name), h('span', null, `${dealHealth(data, x.deal.id)}% qualified${x.r[0] ? ' · ' + x.r[0] : ''}`)), riskChip(x.deal, x.r, true)))))) : null);
};

/** A person's name as this viewer may see it. Ids are stored, names are looked up. */
const who = (m: Model, id: string | undefined): string => (!id ? '–' : id === m.access.me ? 'You' : m.names[id] || 'A teammate');
/** The handover briefing for the team that delivers: on screen, as Slack text and as a PDF. */
const handoverTab = (m: Model, d: Dispatch, deal: Deal): Kid => {
  const ho = handover(m.data, deal), empty = handoverEmpty(ho);
  const quoted = (xs: readonly Line[]): Kid => xs.map(x => h('div', { class: 'col', style: 'gap:0.5rem' }, h('p', { style: 'margin:0' }, x.text), x.quote ? h('div', { class: 'tape' }, x.who ? h('span', { class: 'who' }, x.who + ': ') : null, `"${x.quote}"`) : null));
  const section = (title: string, body: Kid, note?: string): HTMLElement => h('div', { class: 'panel' }, h('h2', null, title), note ? h('p', { class: 'small mute', style: 'margin:0' }, note) : null, body);
  return [
    h('div', { class: 'panel focus', id: 'handover' }, h('div', { class: 'row' }, h('div', { style: 'flex:1;min-width:12.5rem' }, h('h2', null, 'Handover briefing'), h('p', { class: 'mute', style: 'margin:0;max-width:60ch' }, deal.outcome === 'won' ? 'For the team that delivers. Built from findings you approved, each with the sentence it rests on. The read of the buyer\u2019s behavior is left out.' : 'A preview. Mark the deal won when it closes, then hand this to the team that delivers. The read of the buyer\u2019s behavior is left out.')),
      DEMO ? btn('Copy briefing', 'pri', () => void copyText(handoverSlack(ho), 'Briefing copied'), 'content_copy', { id: 'ho-slack', disabled: empty })
      : btn('Send to Slack', 'pri', () => slackModal(`Send the ${deal.name} handover to Slack`, style => handoverSlack(ho, style), m.settings.slackChannel, channel => d({ type: 'HandoverSent', dealId: deal.id, channel })), 'forum', { id: 'ho-slack', disabled: empty }), btn('Download PDF', '', () => d({ type: 'Export', target: { what: 'handover', dealId: deal.id } }), 'download', { id: 'ho-pdf', disabled: empty }))),
    empty ? h('div', { class: 'panel filled' }, h('p', null, 'Nothing to hand over yet. Approve findings on this deal\u2019s calls first; only approved findings appear here.')) : null,
    h('div', { class: 'two half' }, section('Why they bought', ho.why.length ? quoted(ho.why) : h('p', { class: 'mute' }, 'No approved finding yet.')), section('What they will judge us by', ho.judged.length ? quoted(ho.judged) : h('p', { class: 'mute' }, 'No approved finding yet.'))),
    h('div', { class: 'two half' }, section('What we promised', ho.promised.length ? quoted(ho.promised) : h('p', { class: 'mute' }, 'No promise found. Calls analyzed before this view existed need "Analyze again".'), 'Commitments the seller made on the calls, in the seller\u2019s words.'),
      section('Never confirmed', ho.unconfirmed.length ? h('dl', { class: 'facts' }, ho.unconfirmed.map(u => [h('dt', null, u.label), h('dd', null, u.text)])) : h('p', { class: 'mute' }, 'Every element was stated by the buyer.'), 'Where the weak spots are. These tend to surface in the first month.')),
    h('div', { class: 'two half' }, section('People on the buyer side', ho.people.length ? ul(ho.people) : h('p', { class: 'mute' }, 'No names were said on the calls.')), section('Questions still open', ho.questions.length ? ul(ho.questions) : h('p', { class: 'mute' }, 'None.'))),
    ho.next.length ? section('Agreed next steps', ul(ho.next)) : null];
};
const callsView: ViewFn = ({ m, d }) => {
  const all = sortBy(values(m.data.calls), x => -x.created), f = m.ui.callFilter;
  const match = (x: Call): boolean => f === 'all' || (f === 'review' && itemsOf(x).some(i => i.state === 'pending')) || (f === 'new' && x.status.tag === 'new') || (f === 'failed' && x.status.tag === 'error');
  const list = all.filter(match), fresh = all.filter(x => x.status.tag === 'new' || x.status.tag === 'error').length, team = m.access.scope === 'team';
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Calls'), h('div', { class: 'spacer' }), fresh ? btn(`Analyze ${fresh} waiting`, 'tonal', () => d({ type: 'AnalyzeAllNew' })) : null, btn('Add call', 'pri', () => addCallModal(m, d), 'add')),
    h('div', { class: 'toolbar' }, h('div', { class: 'row', style: 'gap:0.5rem' }, ([['all', 'All'], ['review', 'To review'], ['new', 'Not analyzed'], ['failed', 'Failed']] as const).map(([k, l]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(f === k), onclick: () => d({ type: 'Ui', patch: { callFilter: k } }) }, l)))),
    list.length ? h('div', { class: 'panel flush' }, h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Call', 'Deal', 'Date', 'Type', ...(team ? ['Added by'] : []), 'Status'].map(x => h('th', null, x)))),
      h('tbody', null, list.map(x => h('tr', { class: 'click', tabindex: '0', onclick: () => d({ type: 'Go', view: 'call', callId: x.id }), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') d({ type: 'Go', view: 'call', callId: x.id }); } },
        h('td', null, h('b', null, x.title), x.demo ? h('span', { class: 'chip', style: 'margin-left:0.5rem' }, 'Demo') : null), h('td', null, m.data.deals[x.dealId]?.name ?? ''), h('td', null, x.date), h('td', null, x.analysis?.call_type ?? '–'), team ? h('td', null, who(m, x.by)) : null, h('td', null, statusChip(x, m))))))))
      : h('div', { class: 'panel filled', style: 'padding:2rem;align-items:flex-start' }, h('h2', null, all.length ? 'No calls match this filter.' : 'No calls yet.'), h('p', { class: 'mute' }, 'Paste a transcript, upload files or pull meetings from Granola.'), btn('Add a call', 'pri', () => addCallModal(m, d), 'add')));
};

const itemCard = ({ m, d }: Ctx, call: Call, it: Item): HTMLElement => {
  const editing = m.ui.edit === it.id, rejecting = m.ui.reject === it.id, inReview = m.ui.view === 'review';
  const head = h('div', { class: 'col', style: 'gap:0.5rem' }, h('div', { class: 'row' }, h('h3', null, itemLabel(it)), it.kind === 'meddpicc' ? [pips(it.score), h('span', { class: 'mute small' }, scoreWord(it))] : null), h('div', { class: 'row', style: 'gap:0.5rem' },
    h('span', { class: 'chip ' + (it.state === 'accepted' ? 'good' : it.state === 'rejected' ? '' : 'warn') }, it.state === 'accepted' ? (it.by === 'auto' ? 'Accepted by AI' : 'Accepted') : it.state === 'rejected' ? 'Rejected' : 'Needs review'),
    h('span', { class: 'chip', title: 'Model confidence' }, Math.round(it.confidence * 100) + '% confidence')));
  const editor = (): Kid => {
    const ta = h('textarea', { id: 'ed-' + it.id, value: it.text });
    const sc = it.kind === 'meddpicc' ? h('select', { id: 'sc-' + it.id, value: String(it.score), style: 'max-width:15rem' }, SCORE_WORD.map((w, i) => h('option', { value: i }, `${i} · ${w}`))) : null;
    const why = h('input', { type: 'text', id: 'why-' + it.id, placeholder: 'Why? One line teaches the system (optional)' });
    return [sc, ta, why, h('div', { class: 'row' }, h('button', { class: 'btn pri sm', type: 'button', onclick: () => d({ type: 'EditItem', callId: call.id, itemId: it.id, text: val(ta).trim(), score: sc ? Number(val(sc)) : null, reason: val(why).trim() }) }, 'Save and accept'), h('button', { class: 'btn sm', type: 'button', onclick: () => d({ type: 'Ui', patch: { edit: null } }) }, 'Cancel'))];
  };
  const rejector = (): Kid => {
    const why = h('input', { type: 'text', id: 'rj-' + it.id, placeholder: 'Why is this wrong? (optional, teaches the system)' });
    return h('div', { class: 'row' }, h('div', { style: 'flex:1 1 12rem;min-width:0' }, why), h('button', { class: 'btn sm danger', type: 'button', onclick: () => d({ type: 'RejectItem', callId: call.id, itemId: it.id, reason: val(why).trim() }) }, 'Confirm reject'), h('button', { class: 'btn sm', type: 'button', onclick: () => d({ type: 'Ui', patch: { reject: null } }) }, 'Cancel'));
  };
  const actions = (): Kid => h('div', { class: 'row' },
    it.state !== 'accepted' ? h('button', { class: 'btn pri sm', type: 'button', 'data-act': 'approve', onclick: () => d({ type: 'SetItemState', callId: call.id, itemId: it.id, state: 'accepted' }) }, 'Approve') : null,
    h('button', { class: 'btn sm tonal', type: 'button', 'data-act': 'edit', onclick: () => d({ type: 'Ui', patch: { edit: it.id, reject: null } }) }, 'Edit'),
    it.state !== 'rejected' ? h('button', { class: 'btn sm', type: 'button', 'data-act': 'reject', onclick: () => d({ type: 'Ui', patch: { reject: it.id, edit: null } }) }, 'Reject') : h('button', { class: 'btn sm', type: 'button', onclick: () => d({ type: 'SetItemState', callId: call.id, itemId: it.id, state: 'pending' }) }, 'Reopen'));
  const body: Kid = editing ? editor() : [
    it.kind === 'meddpicc' ? h('p', { class: 'small mute' }, HELP[it.key]) : null,
    h('p', null, it.text || h('span', { class: 'mute' }, 'No finding.')),
    it.kind === 'style' ? [h('dl', { class: 'facts' }, ['Pace', 'Detail need', 'Risk posture', 'Decision mode'].filter(k => it.meta[k]).map(k => [h('dt', null, k), h('dd', null, cap(it.meta[k] ?? ''))])), it.mirror.length ? h('div', null, h('div', { class: 'small mute', style: 'font-weight:500' }, 'How to mirror this buyer'), ul(it.mirror)) : null] : null,
    it.kind === 'driver' && it.use ? h('p', { class: 'small' }, h('b', null, 'Address it honestly: '), it.use) : null,
    it.kind === 'commitment' && it.hedging ? h('p', { class: 'small' }, h('b', null, 'Hedging: '), it.hedging) : null,
    it.evidence.map(e => tape(e, call)), inReview ? context(call, it.evidence) : null,
    !it.evidence.length && !(it.kind === 'meddpicc' && it.score === 0) ? h('p', { class: 'small mute' }, 'No quote supports this. Treat with care.') : null,
    it.kind === 'meddpicc' ? askedNote(it, call) : null,
    it.kind === 'meddpicc' && it.gap && it.score < 3 ? h('p', { class: 'small' }, h('b', null, gapState(it) === 'no_answer' ? 'Ask again: ' : 'Ask next: '), it.gap) : null,
    rejecting ? rejector() : actions(),
  ];
  return h('div', { class: 'panel flag-' + it.state, id: it.kind === 'meddpicc' ? 'it-' + it.key : null }, head, body);
};

const review: ViewFn = c => {
  const { m, d } = c, q = reviewQueue(m.data), total = Math.max(m.ui.revTotal, q.length), at = q[m.ui.skip % Math.max(1, q.length)];
  if (!at) return h('div', null, h('div', { class: 'head' }, h('h1', null, 'Review')), h('div', { class: 'panel filled', style: 'padding:2rem;gap:1.5rem' }, h('h1', { class: 'statement' }, h('span', { class: 'k' }, 'Nothing left to review.'), ' The deals are up to date.'), h('div', { class: 'row' }, h('button', { class: 'btn pri', type: 'button', onclick: () => d({ type: 'Go', view: 'deals' }) }, 'Open deals'), h('button', { class: 'btn', type: 'button', onclick: () => addCallModal(m, d) }, 'Add another call'))));
  const card = itemCard(c, at.call, at.item), deal = m.data.deals[at.call.dealId];
  card.classList.add('focus', 'swap');
  return h('div', { class: 'narrow' },
    h('div', { class: 'head' }, h('h1', null, 'Review'), h('div', { class: 'spacer' }), h('span', { class: 'chip' }, q.length + ' left')),
    h('div', { class: 'bar' }, h('span', { style: `width:${Math.round(((total - q.length) / total) * 100)}%` })),
    h('p', { class: 'mute' }, `${deal ? deal.name + ' · ' : ''}${at.call.title} · `, h('button', { class: 'link', type: 'button', onclick: () => d({ type: 'Go', view: 'call', callId: at.call.id }) }, 'Open call')),
    card,
    h('div', { class: 'row' }, h('button', { class: 'btn sm', 'data-act': 'skip', type: 'button', onclick: () => d({ type: 'Ui', patch: { skip: (m.ui.skip % q.length) + 1, edit: null, reject: null } }) }, 'Skip for now'), h('div', { class: 'spacer' }), h('span', { class: 'small mute' }, h('kbd', null, 'A'), ' approve  ', h('kbd', null, 'E'), ' edit  ', h('kbd', null, 'R'), ' reject  ', h('kbd', null, 'S'), ' skip')));
};

const callView: ViewFn = c => {
  const { m, d } = c, call = m.ui.callId ? m.data.calls[m.ui.callId] : undefined;
  if (!call) return callsView(c);
  const a = call.analysis, deal = m.data.deals[call.dealId], st = call.status, tab = m.ui.tab;
  const setTab = (k: string): void => d({ type: 'Ui', patch: { tab: k } });
  const stages = ['Qualifying the deal', 'Reading the buyer', 'Collecting the buyer\u2019s words and questions'];
  const head = [
    h('div', { class: 'head' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Back to calls', onclick: () => d({ type: 'Go', view: 'calls' }) }, icon('arrow_back')), h('h1', { style: 'flex:1;min-width:12.5rem' }, call.title),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Delete call', title: 'Delete call', onclick: () => confirmModal('Delete this call?', 'The transcript, its findings and its question quotes are removed. This cannot be undone.', 'Delete call', () => d({ type: 'DeleteCall', id: call.id })) }, icon('delete'))),
    h('div', { class: 'row' }, call.demo ? h('span', { class: 'chip acc' }, 'Demo') : call.sample ? h('span', { class: 'chip acc' }, 'Sample') : null,
      !m.settings.gdpr || call.demo || call.sample ? null : consentValid(call.consent) ? h('button', { class: 'chip good', type: 'button', id: 'consent-chip', title: `${call.consent.recording === 'notes' ? 'Own notes, nothing recorded' : METHODS.find(([k]) => k === call.consent?.method)?.[1] ?? ''} · ${new Date(call.consent.ts).toLocaleDateString()}`, onclick: () => consentModal(call, d) }, 'Consent on record') : h('button', { class: 'chip warn', type: 'button', id: 'consent-chip', onclick: () => consentModal(call, d) }, 'Record consent'),
      a?.source_kind && a.source_kind !== 'transcript' ? h('span', { class: 'chip warn', id: 'kind-chip', title: 'Quotes are checked against this text, which is its author\u2019s wording. Its phrases stay out of the customer voice bank.' }, a.source_kind === 'report' ? 'Report, not a transcript' : 'Notes, not a transcript') : null, deal ? h('button', { class: 'link', type: 'button', onclick: () => d({ type: 'Go', view: 'deal', dealId: deal.id }) }, deal.name) : null, h('span', { class: 'chip' }, call.date), a ? h('span', { class: 'chip' }, a.call_type) : null, a?.language ? h('span', { class: 'chip' }, a.language.toUpperCase()) : null, call.clipped ? h('span', { class: 'chip warn' }, 'Clipped at 150k characters') : null, call.source === 'granola-notes' ? h('span', { class: 'chip warn' }, 'From notes, not a transcript') : null,
      h('div', { class: 'spacer' }), a ? btn('Write follow-up email', 'tonal', () => { d({ type: 'Ui', patch: { copyOut: null, copyPreset: { asset: ASSETS[0], dealId: call.dealId } } }); d({ type: 'Go', view: 'copy' }); d({ type: 'WriteCopy', req: { asset: ASSETS[0], dealId: call.dealId, lang: m.settings.outLang, brief: '' } }); }, 'mail') : null,
      btn(a ? 'Analyze again' : 'Analyze', a ? '' : 'pri', () => d({ type: 'Analyze', callId: call.id }), undefined, { disabled: st.tag === 'analyzing' })),
    st.tag === 'analyzing' ? h('div', { class: 'panel filled' }, h('div', { class: 'stages' }, stages.map((t, i) => h('div', { class: st.stage > i + 1 ? 'done' : st.stage === i + 1 ? 'on' : '' }, h('i', null), t))), h('div', { class: 'progress' })) : null,
    st.tag === 'error' ? h('div', { class: 'panel', style: 'background:var(--error-c);color:var(--on-error-c);border-color:transparent' }, 'Analysis failed: ' + st.message) : null,
  ];
  const transcript = (): HTMLElement => h('div', { class: 'panel' }, h('div', { class: 'transcript full' }, call.transcript));
  if (!a) return h('div', null, head, transcript());
  const pend = a.items.filter(i => i.state === 'pending'), safe = pend.filter(i => i.evidence.length > 0 && i.evidence.every(e => e.verified));
  const med = a.items.filter(i => i.kind === 'meddpicc'), rest = a.items.filter(i => i.kind !== 'meddpicc');
  const qs = values(m.data.answers).filter(x => x.verbatims.some(v => v.callId === call.id)), voice = a.voice.filter(v => v.verified);
  const body = (): Kid => {
    switch (tab) {
      case 'qualification': return h('div', { class: 'grid' }, med.map(i => itemCard(c, call, i)));
      case 'buyer': return rest.length ? h('div', { class: 'grid' }, rest.map(i => itemCard(c, call, i))) : h('p', { class: 'mute' }, 'No buyer read for this call.');
      case 'voice': return [
        h('div', { class: 'panel' }, h('h2', null, 'In the buyer’s words'), voice.length ? voice.map(v => h('div', { class: 'tape' }, h('span', { class: 'v' }, v.category), `"${v.phrase}"`, v.english && norm(v.english) !== norm(v.phrase) ? h('div', { class: 'who' }, v.english) : null)) : h('p', { class: 'mute' }, 'No phrases found.'), a.voiceDropped ? h('p', { class: 'small mute' }, `${a.voiceDropped} ${plural(a.voiceDropped, 'phrase was', 'phrases were')} dropped because the wording was not found in the transcript.`) : null),
        qs.length ? h('div', { class: 'panel' }, h('div', { class: 'row' }, h('h2', null, 'Questions the buyer asked'), h('div', { class: 'spacer' }), btn('Answer library', 'text', () => d({ type: 'Go', view: 'answers' }))), qs.map(x => h('div', { class: 'col', style: 'gap:0.25rem' }, h('b', null, x.question), x.verbatims.filter(v => v.callId === call.id).map(v => tape({ quote: v.quote, speaker: '', verified: v.verified }, call))))) : null];
      case 'transcript': return transcript();
      default: return [
        pend.length ? h('div', { class: 'panel tonal' }, h('div', { class: 'row' }, icon('fact_check'), h('div', { style: 'flex:1;min-width:12.5rem' }, h('b', { style: 'font-size:var(--t1);line-height:1.5rem' }, `${pend.length} ${plural(pend.length, 'finding needs', 'findings need')} your review`), h('div', null, `${safe.length} rest only on quotes found word for word in the transcript.`)), safe.length ? btn(`Approve the ${safe.length} verified`, 'text', () => d({ type: 'ApproveVerified', callId: call.id })) : null, btn('Review one by one', 'pri', () => d({ type: 'Go', view: 'review' })))) : null,
        h('div', { class: 'panel' }, h('h2', null, 'Summary'), h('p', { class: 'lead' }, a.summary), h('h3', null, 'Qualification at a glance'), routeDiagram(Object.fromEntries(med.filter(i => i.state !== 'rejected').map(i => [i.key, i.kind === 'meddpicc' ? i : null])), () => setTab('qualification'))),
        a.next_steps.length || a.risks.length ? h('div', { class: 'grid' }, a.next_steps.length ? h('div', { class: 'panel' }, h('h2', null, 'Next steps'), ul(a.next_steps.map(n => `${n.owner ? n.owner + ': ' : ''}${n.action}${n.due ? ` (${n.due})` : ''}`))) : null, a.risks.length ? h('div', { class: 'panel' }, h('h2', null, 'Risks'), ul(a.risks)) : null) : null];
    }
  };
  return h('div', null, head, tabs([['overview', 'Overview'], ['qualification', `Qualification`], ['buyer', 'Buyer read'], ['voice', 'Voice and questions'], ['transcript', 'Transcript']], tab, setTab), body());
};

const deals: ViewFn = c => {
  const { m, d, now } = c, data = m.data, all = sortBy(values(data.deals).map(deal => ({ deal, r: dealRisks(data, deal.id, now) })), x => (x.deal.outcome === 'open' ? 0 : 1), x => -x.r.length, x => -x.deal.created);
  if (!all.length) return h('div', null, h('div', { class: 'head' }, h('h1', null, 'Deals')), h('div', { class: 'panel filled', style: 'padding:2rem;align-items:flex-start' }, h('h2', null, 'No deals yet.'), h('p', { class: 'mute' }, 'Add a call and name the deal. The deal builds itself from the findings you accept.'), btn('Add a call', 'pri', () => addCallModal(m, d), 'add')));
  const open = all.filter(x => x.deal.outcome === 'open'), risky = open.filter(x => x.r.length >= 4), value = (xs: typeof all): number => sum(xs.map(x => x.deal.value));
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Deals'), h('div', { class: 'spacer' }), btn('Export pipeline review', '', () => d({ type: 'Export', target: { what: 'pipeline' } }), 'download')),
    h('div', { class: 'kpis' }, kpi('handshake', 'Open deals', fig('p-open', open.length)), kpi('payments', 'Open value', fig('p-val', value(open))), kpi('warning', 'At risk' + (value(risky) ? ' · ' + fmt(value(risky)) : ''), fig('p-risk', risky.length))),
    h('div', { class: 'panel flush' }, h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Deal', 'Status', 'Qualified', 'Evidence', 'Value', 'Calls', 'Top risk'].map(x => h('th', null, x)))),
      h('tbody', null, all.map(({ deal, r }) => { const p = dealHealth(data, deal.id), n = dealCalls(data, deal.id).length, pc = pendingCount(data, deal.id);
        return h('tr', { class: 'click', tabindex: '0', onclick: () => d({ type: 'Go', view: 'deal', dealId: deal.id }), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') d({ type: 'Go', view: 'deal', dealId: deal.id }); } },
          h('td', null, h('b', null, deal.name), deal.demo ? h('span', { class: 'chip', style: 'margin-left:0.5rem' }, 'Demo') : null), h('td', null, riskChip(deal, r, n > 0)), h('td', null, h('div', { class: 'row', style: 'flex-wrap:nowrap;gap:0.5rem' }, h('span', { style: 'width:2.25rem' }, p + '%'), h('div', { class: 'bar', style: 'width:4.5rem' }, h('span', { style: `width:${p}%` })))),
          h('td', null, miniRoute(dealMed(data, deal.id))), h('td', null, fmt(deal.value)), h('td', null, n, pc ? h('span', { class: 'chip warn', style: 'margin-left:0.5rem' }, pc + ' to review') : null), h('td', null, deal.outcome === 'open' ? r[0] ?? '–' : '–')); }))))));
};

const dealView: ViewFn = c => {
  const { m, d, now } = c, deal = m.ui.dealId ? m.data.deals[m.ui.dealId] : undefined;
  if (!deal) return deals(c);
  const data = m.data, q = dealMed(data, deal.id), p = dealHealth(data, deal.id), calls = dealCalls(data, deal.id), pc = pendingCount(data, deal.id), open = gaps(q), risks = dealRisks(data, deal.id, now), tab = m.ui.tab, live = deal.outcome === 'open' ? risks : [];
  const style = accepted(calls, 'style').at(-1), drivers = accepted(calls, 'driver'), b = deal.brief, prepping = busyOf(m.ui.busy, 'prep:' + deal.id);
  const setTab = (k: string): void => d({ type: 'Ui', patch: { tab: k } });
  const section = (title: string, items: readonly Kid[]): Kid => (items.length ? [h('h3', null, title), ul(items)] : null);
  const head = [
    h('div', { class: 'head' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Back to deals', onclick: () => d({ type: 'Go', view: 'deals' }) }, icon('arrow_back')), h('h1', { style: 'flex:1;min-width:12.5rem' }, deal.name),
      h('div', { class: 'dial', role: 'group', 'aria-label': 'Outcome', style: 'align-self:center' }, (['open', 'won', 'lost'] as const).map(o => h('button', { type: 'button', 'aria-pressed': String(deal.outcome === o), onclick: () => d({ type: 'SetOutcome', dealId: deal.id, outcome: o }) }, o[0]?.toUpperCase() + o.slice(1)))),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Delete deal', title: 'Delete deal', onclick: () => confirmModal('Delete this deal?', `The deal and its ${calls.length} ${plural(calls.length, 'call', 'calls')} are removed. This cannot be undone.`, 'Delete deal', () => d({ type: 'DeleteDeal', id: deal.id })) }, icon('delete'))),
    h('div', { class: 'row' }, deal.demo ? h('span', { class: 'chip acc' }, 'Demo') : null, riskChip(deal, risks, calls.length > 0), pc ? h('span', { class: 'chip warn' }, pc + ' findings to review') : null, h('div', { class: 'spacer' }),
      btn('Export', 'text', () => d({ type: 'Export', target: { what: 'deal', dealId: deal.id } }), 'download'),
      deal.hubspot ? btn('Push note to HubSpot', 'text', () => hubspotPushModal(m, deal)) : null, btn(deal.hubspot ? 'HubSpot: ' + deal.hubspot.name : 'Link HubSpot', 'text', () => hubspotLinkModal(deal, d), 'link'),
      btn(prepping ? 'Preparing' : b ? 'Prepare again' : 'Prepare next call', 'pri', () => d({ type: 'PrepCall', dealId: deal.id }), 'lightbulb', { disabled: prepping || !calls.some(x => x.analysis) })),
    prepping ? h('div', { class: 'progress' }) : null,
  ];
  const body = (): Kid => {
    switch (tab) {
      case 'qualification': return h('div', { class: 'grid' }, KEYS.map(k => { const it = q[k], ev = it?.evidence.find(e => e.verified); return h('div', { class: 'panel', id: 'el-' + k }, h('div', { class: 'row' }, h('h3', null, LABELS[k]), pips(it?.score ?? 0), h('div', { class: 'spacer' }), h('span', { class: 'mute small' }, scoreWord(it))),
        h('p', { class: 'small mute' }, HELP[k]), h('p', null, it?.text || h('span', { class: 'mute' }, 'Nothing accepted yet.')), ev && it ? tape(ev, data.calls[it.callId]) : null, it ? askedNote(it, data.calls[it.asked?.callId ?? it.callId]) : null, it && it.gap && it.score < 3 ? h('p', { class: 'small' }, h('b', null, gapState(it) === 'no_answer' ? 'Ask again: ' : 'Ask next: '), it.gap) : null,
        it ? h('button', { class: 'link small', type: 'button', style: 'align-self:flex-start', onclick: () => d({ type: 'Go', view: 'call', callId: it.callId }) }, 'From: ' + it.callTitle) : null); }));
      case 'buyer': return style || drivers.length ? h('div', { class: 'grid' }, style ? h('div', { class: 'panel' }, h('h3', null, 'How to mirror this buyer'), h('p', null, style.text), ul(style.mirror)) : null, drivers.map(x => h('div', { class: 'panel' }, h('h3', null, x.key), h('p', null, x.text), x.use ? h('p', { class: 'small' }, h('b', null, 'Address it honestly: '), x.use) : null, x.evidence.filter(e => e.verified).slice(0, 1).map(e => tape(e, undefined))))) : h('p', { class: 'mute' }, 'No accepted buyer read yet. Review the findings of this deal’s calls.');
      case 'handover': return handoverTab(m, d, deal);
      case 'calls': return [h('div', { class: 'row' }, h('div', { class: 'spacer' }), btn('Add call to this deal', 'tonal', () => addCallModal(m, d), 'add')), h('div', { class: 'panel flush' }, h('div', { class: 'list' }, calls.length ? calls.map(x => h('button', { class: 'li', type: 'button', onclick: () => d({ type: 'Go', view: 'call', callId: x.id }) }, h('span', { class: 'av' }, icon('call')), h('span', { class: 't' }, h('b', null, x.title), h('span', null, x.date)), statusChip(x))) : h('p', { class: 'mute', style: 'padding:1rem' }, 'No calls in this deal.')))];
      case 'ask': return askPanel(c, deal.id);
      default: return [
        h('div', { class: 'kpis' }, kpi('trending_up', 'Qualified', fig('d-' + deal.id, p, '%')), kpi('help', 'Open gaps', h('span', { class: 'num' }, open.length, h('small', null, ' of ' + KEYS.length))), kpi('warning', 'Risks', h('span', { class: 'num' }, live.length)),
          kpi('payments', 'Deal value', h('input', { type: 'text', id: 'deal-value', 'aria-label': 'Deal value', inputmode: 'numeric', placeholder: 'e.g. 48000', value: deal.value ? String(deal.value) : '', onchange: (e: Event) => d({ type: 'SetDealValue', dealId: deal.id, value: Number(val(e.target as HTMLElement).replace(/[^\d]/g, '')) || 0 }) }))),
        h('div', { class: 'two half' },
          h('div', { class: 'panel' }, h('h2', null, 'Qualification'), routeDiagram(q, () => setTab('qualification')), h('p', { class: 'small mute' }, `From ${calls.length} ${plural(calls.length, 'call', 'calls')}. Only findings you accepted count.`)),
          h('div', { class: 'panel' }, h('h2', null, 'Risks'), live.length ? ul(live) : h('p', { class: 'mute' }, deal.outcome === 'open' ? 'No risk flags right now.' : 'This deal is closed.'), live.length ? h('p', { class: 'small mute' }, 'Worked out from accepted findings and call dates.') : null)),
        b ? h('div', { class: 'panel focus' }, h('div', { class: 'row' }, h('h2', null, 'Brief for the next call'), h('div', { class: 'spacer' }), h('span', { class: 'small mute' }, new Date(b.ts).toLocaleDateString()), btn('Export', 'text', () => d({ type: 'Export', target: { what: 'brief', dealId: deal.id } }), 'download')),
          h('p', { class: 'lead' }, h('b', null, 'Objective: '), b.objective), b.opening ? h('p', null, h('b', null, 'Open with: '), b.opening) : null,
          section('Ask', b.questions.map(x => [h('b', null, x.ask), x.why ? h('span', { class: 'mute' }, ' ' + x.why) : null])), section('Expect', b.objections.map(o => [h('b', null, o.objection), ' ' + o.response])), section('Bring', b.proof), section('Watch for', b.watch))
        : open.length ? h('div', { class: 'panel focus' }, h('div', { class: 'row' }, h('h2', null, 'Ask this on your next call'), h('div', { class: 'spacer' }), btn('Copy questions', 'text', () => void copyText(open.map(k => '- ' + (q[k]?.gap || 'Ask about: ' + LABELS[k])).join('\n'), 'Questions copied'), 'content_copy')), ul(open.map(k => [h('b', null, LABELS[k] + ': '), q[k]?.gap || 'Not covered yet.']))) : null];
    }
  };
  return h('div', null, head, tabs([['overview', 'Overview'], ['qualification', 'Qualification'], ['buyer', 'Buyer read'], ['calls', `Calls (${calls.length})`], ['handover', 'Handover'], ['ask', 'Ask']], tab, setTab), body());
};

const insights = (m: Model, all: readonly BankPhrase[]): Kid => {
  if (!all.length) return null;
  const cats = sortBy(Object.entries(all.reduce<Record<string, number>>((acc, v) => ({ ...acc, [v.category]: (acc[v.category] ?? 0) + 1 }), {})), x => -x[1]);
  const max = cats[0]?.[1] ?? 1;
  const named = values(m.data.calls).flatMap(c => (c.analysis?.competitors ?? []).map(n => [n.trim(), c.dealId] as const)).filter(([n]) => n);
  const comp = sortBy([...new Set(named.map(([n]) => n))].map(n => [n, new Set(named.filter(([x]) => x === n).map(([, id]) => id)).size] as const), x => -x[1]).slice(0, 8);
  return h('div', { class: 'grid' },
    h('div', { class: 'panel' }, h('h2', null, 'What buyers talk about'), cats.map(([k, n]) => h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('span', { style: 'width:5.25rem;flex:none' }, cap(k)), h('div', { class: 'bar', style: 'flex:1' }, h('span', { style: `width:${Math.round((n / max) * 100)}%` })), h('span', { style: 'width:1.75rem;text-align:right;flex:none' }, n)))),
    h('div', { class: 'panel' }, h('h2', null, 'Competitors buyers named'), comp.length ? h('table', null, h('tbody', null, comp.map(([n, k]) => h('tr', null, h('td', null, n), h('td', { style: 'text-align:right;padding-right:0' }, `${k} ${plural(k, 'deal', 'deals')}`))))) : h('p', { class: 'mute' }, 'None named yet.')));
};
/** The subcategory row: what this workspace's calls turned out to be about. Counts follow the filters above it. */
const topicBar = (m: Model, d: Dispatch, kind: 'phrase' | 'question', topics: readonly string[], current: string, pick: (k: string) => void): Kid => {
  const counts = new Map<string, number>(); topics.filter(Boolean).forEach(t => counts.set(t, (counts.get(t) ?? 0) + 1));
  const names = sortBy([...counts.keys()], t => -(counts.get(t) ?? 0), t => t), open = unsorted(m.data).filter(x => x.kind === kind).length, working = busyOf(m.ui.busy, 'topics');
  if (!names.length && !open) return null;
  const chip = (k: string, label: string): HTMLElement => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(current === k), onclick: () => pick(k) }, label);
  return h('div', { class: 'toolbar', id: 'topics', style: 'align-items:center' }, h('span', { class: 'small mute', style: 'flex:0 0 auto' }, 'Subcategory'),
    names.length ? h('div', { class: 'row', style: 'gap:0.5rem;flex:1 1 20rem' }, chip('all', 'All'), names.map(t => chip(t, `${t} ${counts.get(t)}`))) : h('span', { class: 'small', style: 'flex:1 1 20rem' }, 'None yet. Verbatim builds them from your calls.'),
    open && !DEMO ? h('button', { class: 'btn sm', type: 'button', id: 'topics-sort', disabled: working, onclick: () => d({ type: 'SortTopics' }) }, working ? 'Sorting' : `Sort ${open} unsorted`) : null,
    names.length ? h('button', { class: 'btn sm', type: 'button', id: 'topics-edit', onclick: () => topicsModal(m, d) }, 'Edit') : null);
};
const voice: ViewFn = ({ m, d }) => {
  const all = voiceAll(m.data), cats = ['all', 'pain', 'goal', 'objection', 'term', 'metaphor', 'trigger'];
  const scoped = all.filter(v => (m.ui.voiceCat === 'all' || v.category === m.ui.voiceCat) && (m.ui.voiceDeal === 'all' || v.dealId === m.ui.voiceDeal));
  const list = scoped.filter(v => m.ui.voiceTopic === 'all' || v.topic === m.ui.voiceTopic);
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Customer voice'), h('div', { class: 'spacer' }), all.length ? btn('Export CSV', '', () => d({ type: 'Export', target: { what: 'voice' } }), 'download') : null),
    h('p', { class: 'sub' }, 'Phrases buyers used, word for word. Every phrase here was found in a transcript. Copy generation draws on this bank.'),
    h('div', { class: 'toolbar' }, h('label', { style: 'flex:0 1 15rem' }, 'Deal', h('select', { id: 'v-deal', value: m.ui.voiceDeal, onchange: (e: Event) => d({ type: 'Ui', patch: { voiceDeal: val(e.target as HTMLElement) } }) }, h('option', { value: 'all' }, 'All deals'), values(m.data.deals).map(x => h('option', { value: x.id }, x.name)))),
      filterChips(cats, m.ui.voiceCat, k => d({ type: 'Ui', patch: { voiceCat: k, voiceTopic: 'all' } }))),
    topicBar(m, d, 'phrase', scoped.map(v => v.topic ?? ''), m.ui.voiceTopic, k => d({ type: 'Ui', patch: { voiceTopic: k } })),
    insights(m, all),
    list.length ? h('div', { class: 'grid' }, list.map(v => h('div', { class: 'panel' }, h('div', { class: 'tape' }, `"${v.phrase}"`), v.english && norm(v.english) !== norm(v.phrase) ? h('p', { class: 'small mute' }, v.english) : null, h('div', { class: 'row' }, h('span', { class: 'chip acc' }, cap(v.category)), v.topic ? h('span', { class: 'chip' }, v.topic) : null, h('span', { class: 'mute small' }, m.data.deals[v.dealId]?.name ?? ''), h('div', { class: 'spacer' }), h('button', { class: 'btn sm', type: 'button', onclick: () => copyText(v.phrase) }, 'Copy')))))
      : h('div', { class: 'panel' }, h('p', { class: 'mute' }, all.length ? 'No phrases match this filter.' : 'No phrases yet. Analyze a call to fill the bank.')));
};

const needCompany = (m: Model, d: Dispatch): Kid => (m.settings.company ? null : h('div', { class: 'panel' }, h('div', { class: 'row' }, h('div', { style: 'flex:1;min-width:12.5rem' }, h('b', null, 'Tell Verbatim what you sell'), h('div', { class: 'small mute' }, 'Answers and copy only use facts you wrote in Setup. Without them, drafts stay vague.')), h('button', { class: 'btn sm', type: 'button', onclick: () => d({ type: 'Go', view: 'setup' }) }, 'Open Setup'))));

const answers: ViewFn = ({ m, d }) => {
  const all = sortBy(values(m.data.answers), a => -a.verbatims.length, a => -a.created), cats = ['all', ...new Set(all.map(a => a.category))];
  const scoped = all.filter(a => m.ui.ansCat === 'all' || a.category === m.ui.ansCat), list = scoped.filter(a => m.ui.ansTopic === 'all' || a.topic === m.ui.ansTopic), approved = all.filter(a => a.state === 'approved'), thinking = busyOf(m.ui.busy, 'angles');
  const card = (a: Answer): HTMLElement => {
    const ta = h('textarea', { id: 'ans-' + a.id, value: a.answer, placeholder: 'No answer yet. Draft one, or write it yourself.' }), drafting = busyOf(m.ui.busy, 'ans:' + a.id);
    return h('div', { class: 'panel' }, h('div', { class: 'row' }, h('h2', { style: 'flex:1;min-width:12.5rem' }, a.question), h('span', { class: 'chip acc' }, `asked ${a.verbatims.length}×`), dealsAsking(m.data, a) > 1 ? h('span', { class: 'chip good' }, `in ${dealsAsking(m.data, a)} deals`) : null, h('span', { class: 'chip' }, cap(a.category)), a.topic ? h('span', { class: 'chip' }, a.topic) : null, h('span', { class: 'chip ' + (a.state === 'approved' ? 'good' : 'warn') }, a.state === 'approved' ? 'Approved' : 'Draft')),
      a.verbatims.slice(0, 3).map(v => tape({ quote: v.quote, speaker: '', verified: v.verified }, m.data.calls[v.callId])), a.verbatims.length > 3 ? h('p', { class: 'small mute' }, `+${a.verbatims.length - 3} more wordings`) : null, ta,
      a.needs.length ? h('p', { class: 'small', style: 'color:var(--warn)' }, h('b', null, 'Facts the answer still needs from you: '), a.needs.join('; ')) : null,
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', disabled: drafting, onclick: () => d({ type: 'DraftAnswer', id: a.id }) }, drafting ? 'Drafting' : a.answer ? 'Draft again' : 'Draft answer'),
        h('button', { class: 'btn pri', type: 'button', onclick: () => d({ type: 'SaveAnswer', id: a.id, text: val(ta) }) }, a.state === 'approved' ? 'Save' : 'Approve'),
        h('button', { class: 'btn danger', type: 'button', onclick: () => d({ type: 'RemoveAnswer', id: a.id }) }, 'Remove')));
  };
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Answer library'), h('div', { class: 'spacer' }),
      btn('Export FAQ', '', () => d({ type: 'Export', target: { what: 'faq' } }), 'download', { disabled: !approved.length }),
      btn('Export FAQ web page', '', () => d({ type: 'Export', target: { what: 'faqpage' } }), 'download', { disabled: !approved.length }),
      btn('Export training data', '', () => d({ type: 'Export', target: { what: 'training' } }), 'download', { disabled: !approved.length }),
      btn(thinking ? 'Working' : 'Marketing angles', 'pri', () => d({ type: 'Angles' }), 'lightbulb', { disabled: !all.length || thinking })),
    h('p', { class: 'sub' }, `${all.length} ${plural(all.length, 'question', 'questions')} buyers asked, ${approved.length} with an approved answer. Each is normalized into one canonical question, with the original wording kept underneath.`),
    needCompany(m, d),
    all.length ? h('div', { class: 'toolbar' }, filterChips(cats, m.ui.ansCat, k => d({ type: 'Ui', patch: { ansCat: k, ansTopic: 'all' } }))) : null,
    all.length ? topicBar(m, d, 'question', scoped.map(a => a.topic ?? ''), m.ui.ansTopic, k => d({ type: 'Ui', patch: { ansTopic: k } })) : null,
    m.settings.angles.length ? h('div', { class: 'panel' }, h('div', { class: 'row' }, h('h2', null, 'Marketing angles'), h('div', { class: 'spacer' }), h('button', { class: 'btn sm', type: 'button', onclick: () => d({ type: 'ClearAngles' }) }, 'Clear')),
      h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Piece', 'Format', 'Answers', 'Opening line'].map(x => h('th', null, x)))), h('tbody', null, m.settings.angles.map(g => h('tr', null, h('td', null, g.title), h('td', null, g.format), h('td', null, g.answers_question), h('td', null, g.hook))))))) : null,
    list.length ? list.map(card) : h('div', { class: 'panel' }, h('p', { class: 'mute' }, 'No questions yet. They are collected from every call you analyze.')));
};

const copy: ViewFn = ({ m, d }) => {
  const o = m.ui.copyOut ? m.data.copy[m.ui.copyOut] : undefined, seed = o ?? m.ui.copyPreset, writing = busyOf(m.ui.busy, 'copy');
  const asset = h('select', { id: 'cp-asset', value: seed?.asset ?? ASSETS[0] }, ASSETS.map(a => h('option', { value: a }, a)));
  const deal = h('select', { id: 'cp-deal', value: seed?.dealId ?? 'all' }, h('option', { value: 'all' }, 'All deals (general voice)'), values(m.data.deals).map(x => h('option', { value: x.id }, x.name)));
  const lang = h('select', { id: 'cp-lang', value: o?.lang ?? m.settings.outLang }, h('option', { value: 'English' }, 'English'), h('option', { value: 'German' }, 'German'));
  const brief = h('textarea', { id: 'cp-brief', style: 'min-height:4.375rem', placeholder: 'What should this piece do? Who is it for?', value: o?.brief ?? '' });
  const fb = h('input', { type: 'text', id: 'cp-fb', placeholder: 'What should change? Your feedback also teaches the system.' });
  const run = (prev?: string, feedback?: string): void => d({ type: 'WriteCopy', req: { asset: val(asset), dealId: val(deal), lang: val(lang), brief: val(brief).trim(), prev, feedback } });
  const earlier = sortBy(values(m.data.copy), x => -x.ts).filter(x => x.id !== o?.id).slice(0, 12);
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Copy')),
    h('p', { class: 'sub' }, 'Drafts reuse phrases from the voice bank. Reused customer wording is underlined so you can see the mirror at work.'),
    needCompany(m, d),
    h('div', { class: 'panel' },
      h('div', { class: 'toolbar' }, h('label', { style: 'flex:0 1 20rem' }, 'Asset', asset), h('label', { style: 'flex:0 1 15rem' }, 'Voice from', deal), h('label', { style: 'flex:0 1 10rem' }, 'Language', lang)), h('label', null, 'Brief', brief),
      h('button', { class: 'btn pri', type: 'button', style: 'align-self:flex-start', disabled: writing, onclick: () => run() }, writing ? 'Writing' : 'Write it'), writing ? h('div', { class: 'progress' }) : null),
    o ? h('div', { class: 'panel' }, h('div', { class: 'row' }, h('h3', null, o.asset), h('span', { class: 'chip acc' }, o.mirrored.length + ' customer phrases mirrored'), h('div', { class: 'spacer' }), m.mode === 'cloud' ? h('button', { class: 'btn sm', type: 'button', id: 'to-gmail', onclick: () => gmailDraftModal(o.text) }, 'Save as Gmail draft') : null, h('button', { class: 'btn sm', type: 'button', onclick: () => copyText(o.text) }, 'Copy')),
      h('div', { class: 'out' }, segments(o.text, o.mirrored).map(s => (s.hit ? h('mark', null, s.text) : s.text))),
      h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('div', { style: 'flex:1;min-width:0' }, fb), h('button', { class: 'btn', type: 'button', disabled: writing, onclick: () => (val(fb).trim() ? run(o.text, val(fb).trim()) : d({ type: 'Note', text: 'Say what should change first.' })) }, 'Revise'))) : null,
    earlier.length ? h('div', { class: 'panel' }, h('h3', null, 'Earlier drafts'), earlier.map(x => h('div', { class: 'row' }, h('button', { class: 'link', type: 'button', onclick: () => d({ type: 'Ui', patch: { copyOut: x.id } }) }, x.asset), h('span', { class: 'mute small' }, `${new Date(x.ts).toLocaleDateString()} · ${x.text.slice(0, 70)}…`)))) : null);
};

/** For an open element: the seller's own question, when there was one. Shows that the gap is an unanswered question and where it was asked. */
const askedNote = (it: { readonly score: number; readonly asked?: Evidence | null }, call: Call | undefined): Kid =>
  it.score < 2 && it.asked ? h('div', { class: 'col', style: 'gap:0.25rem' }, h('p', { class: 'small mute' }, it.score === 0 ? 'You asked. The buyer did not answer.' : 'You asked. The answer stayed vague.'), tape(it.asked, call)) : null;
/** Coaching: per element, whether open gaps come from questions never asked or from questions the buyer left open. */
const coachingPanel = (m: Model): HTMLElement => {
  const rows = askStats(m.data, m.demo), n = sum(rows.map(r => r.answered + r.noAnswer + r.notAsked)) / KEYS.length;
  const worst = sortBy(rows.filter(r => r.notAsked > 0), r => -r.notAsked)[0];
  return h('div', { class: 'panel', id: 'coaching' }, h('h2', null, 'Where the gaps come from'),
    n ? [h('p', { class: 'mute small', style: 'max-width:70ch' }, `Across ${n} analyzed ${plural(n, 'call', 'calls')}. "Never asked" is a habit to change. "Asked, no clear answer" is a buyer to go back to.`),
        h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Element', 'Buyer answered', 'Asked, no clear answer', 'Never asked'].map((x, i) => h('th', i ? { style: 'text-align:right' } : null, x)))),
          h('tbody', null, rows.map(r => h('tr', null, h('td', null, LABELS[r.k]), [r.answered, r.noAnswer, r.notAsked].map((v, i) => h('td', { style: 'text-align:right' + (i === 2 && worst && r.k === worst.k ? ';font-weight:500' : '') }, String(v)))))))),
        worst ? h('p', { class: 'small' }, `${LABELS[worst.k]} is the element left unasked most often: ${worst.notAsked} of ${worst.answered + worst.noAnswer + worst.notAsked} calls.`) : h('p', { class: 'small' }, 'Every element was asked about on every call.')]
      : h('p', { class: 'mute' }, 'Analyze a call and this shows, per element, whether it was answered, asked without an answer, or never asked. Calls analyzed before this was tracked need "Analyze again".'));
};
const learning: ViewFn = ({ m, d }) => {
  const cors = sortBy(values(m.data.corrections), x => -x.ts), fresh = cors.filter(x => !x.distilled).length, rules = sortBy(values(m.data.rules), r => r.ts), cal = calibration(m.data), busy = busyOf(m.ui.busy, 'rules');
  const nr = h('input', { type: 'text', id: 'rule-new', placeholder: 'Add your own rule, e.g. Treat a named budget owner as the economic buyer only if they sign.' });
  const cell = (n: number | null): string => (n == null ? '–' : n.toFixed(1)), rs = reviewStats(m.data);
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Learning'), h('div', { class: 'spacer' }), btn(busy ? 'Learning' : 'Turn corrections into rules', 'pri', () => d({ type: 'Distill' }), undefined, { disabled: !fresh || busy })),
    h('p', { class: 'sub' }, `${cors.length} ${plural(cors.length, 'correction', 'corrections')} logged, ${fresh} not yet turned into rules. Your edits and rejections become rules that every later analysis follows. Won and lost deals show which elements separated outcomes for you.`),
    h('div', { class: 'panel' }, h('h2', null, 'Rules in force'),
      rules.length ? rules.map(r => h('div', { class: 'row' }, h('input', { type: 'checkbox', id: 'r-' + r.id, checked: r.on, 'aria-label': 'Rule active', onchange: (e: Event) => d({ type: 'ToggleRule', id: r.id, on: (e.target as HTMLInputElement).checked }) }), h('div', { style: 'flex:1;min-width:12.5rem' }, r.text), h('span', { class: 'chip' }, r.source === 'manual' ? 'Yours' : 'Learned'), h('button', { class: 'btn sm danger', type: 'button', onclick: () => d({ type: 'RemoveRule', id: r.id }) }, 'Remove')))
        : h('p', { class: 'mute' }, 'No rules yet. Edit or reject a finding and say why, then turn the corrections into rules.'),
      h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('div', { style: 'flex:1;min-width:0' }, nr), h('button', { class: 'btn', type: 'button', onclick: () => { if (val(nr).trim()) d({ type: 'AddRule', text: val(nr).trim() }); } }, 'Add rule'))),
    h('div', { class: 'panel', id: 'accuracy' }, h('h2', null, 'How often the analysis was right'),
      rs.reviewed ? [h('div', { class: 'kpis' }, kpi('check_circle', 'Approved as written', h('span', { class: 'num' }, Math.round((rs.unchanged / rs.reviewed) * 100), h('small', null, '%'))), kpi('edit', 'Edited by you', h('span', { class: 'num' }, rs.edited)), kpi('close', 'Rejected', h('span', { class: 'num' }, rs.rejected)), kpi('fact_check', 'Findings reviewed', h('span', { class: 'num' }, rs.reviewed))),
        h('p', { class: 'mute small', style: 'max-width:70ch' }, rs.reviewed < 40 ? `Based on ${rs.reviewed} reviewed ${plural(rs.reviewed, 'finding', 'findings')}. Read it as a first signal until about 40 are reviewed.` : 'Your own review decisions on real calls. The demo and sample calls are left out.'),
        h('div', { class: 'facts-row' }, rs.byKey.filter(x => x.reviewed).map(x => h('span', { class: 'chip' }, `${LABELS[x.k]} ${x.unchanged}/${x.reviewed}`)))]
        : h('p', { class: 'mute' }, 'Review findings on a real call and this shows how many you approved as written, edited or rejected.')),
    coachingPanel(m),
    h('div', { class: 'panel' }, h('h2', null, 'Outcome calibration'), cal.n ? [h('p', { class: 'mute small' }, `${cal.won} won, ${cal.lost} lost. Average accepted score per element, 0 to 3.` + (cal.n < 3 || !cal.won || !cal.lost ? ' The analysis starts using this after 3 closed deals with at least one won and one lost.' : ' This now informs the risk read of every new call.')),
      h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Element', 'Won', 'Lost', 'Gap'].map(x => h('th', null, x)))), h('tbody', null, cal.rows.map(r => { const g = r.won != null && r.lost != null ? r.won - r.lost : null; return h('tr', null, h('td', null, LABELS[r.k]), h('td', null, cell(r.won)), h('td', null, cell(r.lost)), h('td', null, g == null ? '–' : h('span', { class: 'chip ' + (g >= 1 ? 'good' : g <= -0.5 ? 'bad' : '') }, (g > 0 ? '+' : '') + g.toFixed(1)))); }))))]
      : h('p', { class: 'mute' }, 'Mark deals as won or lost on their deal page. The comparison appears here.')),
    cors.length ? h('div', { class: 'panel' }, h('h2', null, 'Correction log'), h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['When', 'What', 'Action', 'Your reason'].map(x => h('th', null, x)))), h('tbody', null, cors.slice(0, 40).map(x => h('tr', null, h('td', null, new Date(x.ts).toLocaleDateString()), h('td', null, x.kind === 'meddpicc' ? LABELS[x.key as keyof typeof LABELS] ?? x.key : `${x.kind}: ${x.key.slice(0, 50)}`), h('td', null, x.action === 'reject' ? 'Rejected' : 'Edited'), h('td', null, x.reason || h('span', { class: 'mute' }, 'none')))))))) : null);
};

/** Reference documents: the messaging framework, positioning and product explanation that answers, copy and call preparation draw facts from. */
const sourcesPanel = (m: Model, d: Dispatch): HTMLElement => {
  const all = sortBy(values(m.data.sources), s => s.ts), shares = new Map(sourceShares(m.data).map(x => [x.source.id, x.read] as const));
  const used = sum([...shares.values()]), cut = all.some(s => s.on && (shares.get(s.id) ?? 0) < s.text.length);
  const pick: HTMLElement = h('input', { type: 'file', id: 'src-file', accept: '.md,.markdown,.txt,.docx', multiple: true, style: 'display:none', onchange: () => { const fs = [...((pick as HTMLInputElement).files ?? [])]; (pick as HTMLInputElement).value = ''; void addSources(fs, d); } });
  const words = (n: number): string => `${(n >= 600 ? Math.round(n / 600) * 100 : Math.round(n / 6)).toLocaleString('en-US')} words`;
  const row = (s: Source): HTMLElement => {
    const read = shares.get(s.id) ?? 0, part = !s.on ? 'Off' : read >= s.text.length ? 'Read in full' : read > 0 ? `Read to ${Math.round((read / s.text.length) * 100)}%` : 'No room left';
    const kind = h('select', { 'aria-label': 'Kind of ' + s.name, value: s.kind, onchange: (e: Event) => d({ type: 'SetSource', id: s.id, patch: { kind: (e.target as HTMLSelectElement).value as Source['kind'] } }) }, SOURCE_KINDS.map(([k, l]) => h('option', { value: k }, l)));
    return h('tr', null, h('td', null, h('b', null, s.name), s.cut ? h('div', { class: 'mute small' }, 'Cut at the end when added') : null), h('td', { style: 'min-width:12rem' }, kind), h('td', null, words(s.text.length)),
      h('td', null, h('span', { class: 'chip ' + (!s.on ? '' : read >= s.text.length ? 'good' : 'warn') }, part)),
      h('td', { style: 'text-align:right;white-space:nowrap' }, h('button', { class: 'btn', type: 'button', 'aria-pressed': String(s.on), onclick: () => d({ type: 'SetSource', id: s.id, patch: { on: !s.on } }) }, s.on ? 'Turn off' : 'Turn on'), ' ',
        h('button', { class: 'btn', type: 'button', 'aria-label': 'Remove ' + s.name, onclick: () => confirmModal('Remove this document?', `"${s.name}" (${kindLabel(s.kind)}) leaves this workspace. Answers and copy already written stay as they are.`, 'Remove', () => d({ type: 'RemoveSource', id: s.id })) }, 'Remove')));
  };
  return h('div', { class: 'panel', id: 'sources' }, h('h2', null, 'Reference documents'),
    h('p', { style: 'max-width:62ch' }, 'Add your messaging framework, positioning and product explanation as Markdown, text or Word files. Answers, copy, call preparation and Ask read them as the source of facts and wording. Call scoring never does: scores rest on what the buyer said.'),
    all.length ? h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Document', 'Kind', 'Length', 'Used', ''].map(x => h('th', null, x)))), h('tbody', null, all.map(row)))) : h('p', { class: 'mute' }, 'No documents yet. Drop files anywhere on this page, or choose them.'),
    all.length ? h('p', { class: 'small ' + (cut ? '' : 'mute') }, cut ? `Together the active documents are longer than one request reads (${words(SOURCE_BUDGET)}). They are read in the order added. Turn off what matters least, or shorten a file.` : `${words(used)} of ${words(SOURCE_BUDGET)} per request in use.`) : null,
    pick, h('div', { class: 'row' }, btn('Add documents', all.length ? '' : 'pri', () => (pick as HTMLInputElement).click(), 'upload_file', { id: 'src-add' })));
};
const setup: ViewFn = ({ m, d }) => {
  const comp = h('textarea', { id: 'set-company', value: m.settings.company, placeholder: 'What you sell, to whom, and the facts you can prove (numbers, customers, certifications). Answers and copy only use facts written here and in your reference documents.' });
  const lang = h('select', { id: 'set-lang', value: m.settings.outLang }, h('option', { value: 'English' }, 'English'), h('option', { value: 'German' }, 'German'));
  const conn = h('div', { class: 'col' }, h('p', { class: 'mute' }, 'Checking connectors…'));
  void connectorStatus().then(r => conn.replaceChildren(...(r.tag === 'err' ? [h('p', { class: 'mute' }, r.error)] : r.value.map(s => h('div', { class: 'row' }, h('b', { style: 'min-width:5.625rem' }, s.name), h('span', { class: 'chip ' + s.tone }, s.status))))));
  const real = values(m.data.calls).filter(x => !x.demo && !x.sample), noConsent = real.filter(x => !consentValid(x.consent)).length, today = new Date().toISOString().slice(0, 10), old = real.filter(x => expired(m.settings, x, today)).length;
  const ctrl = h('input', { type: 'text', id: 'cmp-ctrl', value: m.settings.controller, placeholder: 'Company name and address' }), mail = h('input', { type: 'text', inputmode: 'email', autocomplete: 'email', id: 'cmp-mail', value: m.settings.contact, placeholder: 'privacy@company.com' });
  const keepSel = h('select', { id: 'cmp-keep', value: String(m.settings.retentionMonths) }, ([[6, '6 months'], [12, '12 months'], [24, '24 months'], [36, '36 months'], [0, 'Never (not advised)']] as const).map(([k, l]) => h('option', { value: String(k) }, l)));
  const subj = h('input', { type: 'text', id: 'subj-name', value: m.ui.subject, placeholder: 'First and last name' }), hits = m.ui.subject ? real.filter(x => mentions(x, m.ui.subject)) : [];
  const inst = h('div', null), team = m.access.scope === 'team', count = m.demo ? 0 : LISTS.reduce((n, l) => n + Object.keys(m.data[l]).length, 0);
  void desktopInstall().then(x => inst.replaceChildren(x?.state === 'available' ? h('button', { class: 'btn', type: 'button', onclick: x.request }, 'Install as desktop app') : x?.state === 'installed' ? h('span', { class: 'chip good' }, 'Installed as desktop app') : h('p', { class: 'mute small' }, 'To install Verbatim as its own app, open it in the Claude desktop app.')));
  const file: HTMLElement = h('input', { type: 'file', id: 'imp', accept: '.json', style: 'display:none', onchange: async () => { const f = (file as HTMLInputElement).files?.[0]; const payload = f ? await f.text().then(t => JSON.parse(t) as unknown).catch(() => null) : null; (file as HTMLInputElement).value = ''; d({ type: 'Restore', payload }); } });
  return h('div', null,
    h('div', { class: 'head' }, h('h1', null, 'Setup')),
    h('div', { class: 'panel' }, h('h2', null, 'Your offer'), h('label', null, 'What you sell', comp), h('label', { style: 'max-width:15rem' }, 'Output language', lang), h('p', { class: 'mute small' }, 'Calls can be German or English. Quotes always stay in the language they were spoken in.'),
      h('button', { class: 'btn pri', type: 'button', style: 'align-self:flex-start', onclick: () => d({ type: 'SaveSetup', company: val(comp), outLang: val(lang) }) }, 'Save')),
    sourcesPanel(m, d),
    h('div', { class: 'panel' }, h('h2', null, 'Autonomy'), h('p', { style: 'max-width:58ch' }, 'How much the AI decides alone. Now: ', h('b', null, LEVELS[m.settings.autonomy]), '.'), h('button', { class: 'btn', type: 'button', style: 'align-self:flex-start', onclick: () => autonomyModal(m, d) }, 'Change')),
    DEMO ? null : h('div', { class: 'panel' }, h('h2', null, 'Layout grid'), h('p', { style: 'max-width:58ch' }, 'Every screen follows one grid: 12, 8 or 4 columns and a 4-pixel baseline that scale with the window. Shift+G shows it anywhere.'), h('button', { class: 'btn', type: 'button', style: 'align-self:flex-start', onclick: () => d({ type: 'Ui', patch: { showGrid: !m.ui.showGrid } }) }, m.ui.showGrid ? 'Hide grid' : 'Show grid')),
    h('div', { class: 'panel' }, h('h2', null, 'Connectors'), conn, h('p', { class: 'mute small' }, 'Granola: pulls meetings into Calls. HubSpot: links deals and adds a MEDDPICC note, always after you confirm it.')),
    h('div', { class: 'panel', id: 'compliance' }, h('h2', null, 'Data protection'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'gdpr-on', checked: m.settings.gdpr, onchange: (e: Event) => d({ type: 'SaveCompliance', patch: { gdpr: (e.target as HTMLInputElement).checked } }) }), h('span', null, h('b', null, 'Data protection mode (GDPR). '), 'For teams in Germany and the EU, or with buyers there. A call is stored and analyzed only with a complete consent record.')),
      m.settings.gdpr ? [
        h('div', { class: 'toolbar' }, h('label', { style: 'flex:2 1 16rem' }, 'Company responsible for the data', ctrl), h('label', { style: 'flex:1 1 12rem' }, 'Contact for privacy requests', mail), h('label', { style: 'flex:0 1 10rem' }, 'Delete calls after', keepSel)),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'beh-on', checked: m.settings.behavior, onchange: (e: Event) => d({ type: 'SaveCompliance', patch: { behavior: (e.target as HTMLInputElement).checked } }) }), h('span', null, h('b', null, 'Behavioral read of the buyer. '), 'Communication style, decision drivers and commitment signals. This is profiling of a person: keep it on only if your notice says so and your balancing of interests covers it.')),
        h('div', { class: 'row' }, h('button', { class: 'btn pri', type: 'button', id: 'cmp-save', onclick: () => d({ type: 'SaveCompliance', patch: { controller: val(ctrl).trim(), contact: val(mail).trim(), retentionMonths: Number(val(keepSel)) || 0 } }) }, 'Save'), h('button', { class: 'btn', type: 'button', id: 'cmp-notice', onclick: () => noticeModal(m) }, 'Privacy notice for participants'), h('button', { class: 'btn', type: 'button', id: 'cmp-audit', onclick: () => auditModal(m, d) }, 'Audit trail')),
        h('div', { class: 'facts-row' }, h('span', { class: 'chip ' + (noConsent ? 'warn' : 'good') }, noConsent ? `${noConsent} call${noConsent === 1 ? '' : 's'} without consent record` : 'Every call has a consent record'), h('span', { class: 'chip ' + (old ? 'warn' : 'good') }, old ? `${old} call${old === 1 ? '' : 's'} past retention` : 'No call past retention'), old ? h('button', { class: 'btn', type: 'button', id: 'cmp-purge', onclick: () => confirmModal('Delete calls past retention?', `${old} call${old === 1 ? '' : 's'} with transcripts, findings and question quotes are removed. This cannot be undone.`, 'Delete them', () => d({ type: 'Purge' })) }, 'Delete them') : null),
        h('h3', null, 'Request from a person'), h('p', { class: 'mute small', style: 'max-width:70ch' }, 'For access or erasure requests. Type the name as it was spoken or written in the call.'),
        h('div', { class: 'toolbar' }, h('label', { style: 'flex:1 1 14rem' }, 'Name', subj), h('button', { class: 'btn', type: 'button', id: 'subj-find', onclick: () => d({ type: 'Ui', patch: { subject: val(subj).trim() } }) }, 'Find calls')),
        m.ui.subject ? h('div', { class: 'col' }, h('p', null, hits.length ? `${hits.length} ${hits.length === 1 ? 'call mentions' : 'calls mention'} “${m.ui.subject}”.` : `No call mentions “${m.ui.subject}”.`), hits.map(x => h('button', { class: 'link', type: 'button', style: 'align-self:flex-start', onclick: () => d({ type: 'Go', view: 'call', callId: x.id }) }, `${x.title} · ${x.date}`)),
          hits.length ? h('div', { class: 'row' }, h('button', { class: 'btn danger', type: 'button', id: 'subj-erase', onclick: () => confirmModal('Delete these calls?', `${hits.length} call${hits.length === 1 ? '' : 's'} with transcripts, findings and question quotes are removed. Delete the person in your CRM and in Granola separately. This cannot be undone.`, 'Delete calls', () => d({ type: 'EraseSubject', name: m.ui.subject })) }, 'Delete these calls')) : null) : null,
        h('p', { class: 'mute small', style: 'max-width:70ch' }, 'This gate documents what you confirm. It does not replace legal advice, a processing agreement with Anthropic, or your own record of processing. The repo holds the full checklist in docs/COMPLIANCE.md.')] : null),
    h('div', { class: 'panel' }, h('h2', null, 'Workspace'),
      m.mode !== 'cloud' ? h('p', { class: 'mute', style: 'max-width:70ch' }, 'Stored in this browser only. Open Verbatim inside Claude while signed in to keep a personal workspace across devices or to work in a team workspace.')
        : [h('div', { class: 'row', style: 'gap:0.5rem', role: 'group', 'aria-label': 'Workspace' }, ([['me', 'Personal'], ['team', 'Team']] as const).map(([k, l]) => h('button', { class: 'chip', type: 'button', id: 'ws-' + k, 'aria-pressed': String(team === (k === 'team')), disabled: !!m.ui.busy.scope || (k === 'team' && !m.access.canWrite), onclick: () => d({ type: 'SetScope', scope: k }) }, l)), m.ui.busy.scope ? h('span', { class: 'mute small' }, 'Opening…') : null),
          h('p', { style: 'max-width:70ch' }, team ? 'Team workspace. Everyone with Contributor access to this app works in the same deals, calls, answers and learned rules, and sees changes as they happen. Transcripts are visible to all of them. People with view-only access see none of it.' : 'Personal workspace. Deals, calls, answers and learned rules sit in your private space and follow you across devices. Nobody else who opens Verbatim can read them, the owner included.'),
          !m.access.canWrite ? h('p', { class: 'mute small' }, 'Your access to this app is view-only. Ask the owner for Contributor access to join the team workspace.') : null,
          !team && m.access.canWrite ? h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', id: 'ws-copy', disabled: !!m.ui.busy.copy || count === 0, onclick: () => confirmModal('Copy to the team workspace?', `${count} item${count === 1 ? '' : 's'}, full transcripts included, become visible to everyone with Contributor access to this app. Your personal copy stays as it is.`, 'Copy to team', () => d({ type: 'CopyToTeam' })) }, m.ui.busy.copy ? 'Copying…' : 'Copy this workspace to the team')) : null]),
    h('div', { class: 'panel' }, h('h2', null, 'Your data'), h('p', { class: 'mute', style: 'max-width:70ch' }, 'Export gives you one file with everything in the open workspace. Restore reads such a file back in.'),
      h('div', { class: 'row' }, inst, h('button', { class: 'btn', type: 'button', onclick: () => d({ type: 'Export', target: { what: 'all' } }) }, 'Export everything'), file, h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Restore from export'),
        team && !m.access.owner ? null : h('button', { class: 'btn danger', type: 'button', onclick: () => confirmModal(team ? 'Delete the team workspace?' : 'Delete all data?', team ? 'All deals, calls, answers, rules and drafts are removed for everyone on the team. This cannot be undone.' : 'All deals, calls, answers, rules and drafts are removed. This cannot be undone.', 'Delete everything', () => d({ type: 'DeleteAll' })) }, 'Delete all data'))));
};

export const VIEWS: Readonly<Record<View, ViewFn>> = { home, calls: callsView, review, call: callView, deals, deal: dealView, voice, answers, copy, learning, guide, setup };
