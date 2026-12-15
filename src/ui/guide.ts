/** The guide: an animated walkthrough of the product, the full user flow as a map, and a reference. It is the onboarding. */
import { DEMO } from '../core/build';
import { Model, Msg, View } from '../core/types';
import { h, Kid } from './h';
import { btn, icon } from './parts';
import { addCallModal } from './widgets';

type D = (m: Msg) => void;
interface Step { readonly n: string; readonly title: string; readonly text: string; readonly more: string; readonly cta: string; readonly go: (m: Model, d: D) => void; readonly scene: () => HTMLElement }
const to = (view: View) => (_m: Model, d: D): void => d({ type: 'Go', view });
const line = (cls: string, ...kids: Kid[]): HTMLElement => h('div', { class: 'sc-line ' + cls }, ...kids);
/** Sets when an element enters its scene, in steps of the scene clock. */
const at = (d: number, el: HTMLElement): HTMLElement => { el.style.setProperty('--d', String(d)); return el; };
const tick = (i: number, text: string): HTMLElement => h('div', { class: 'sc-check', style: `--d:${i}` }, h('i', null), h('span', null, text));
const bar = (i: number, text: string): HTMLElement => h('div', { class: 'sc-bar', style: `--d:${i}` }, h('span', null, text), h('i', null));

/* Each scene is a small moving picture built from the app's own parts. It replays whenever its step becomes active. */
const SCENES: Readonly<Record<string, () => HTMLElement>> = {
  add: () => h('div', { class: 'scene' }, h('div', { class: 'sc-drop' }, icon('upload_file'), h('span', null, 'Drop transcripts anywhere')),
    h('div', { class: 'sc-files' }, ['discovery.vtt', 'demo-call.docx', 'pricing.txt'].map((f, i) => h('span', { class: 'chip sc-in', style: `--d:${i + 1}` }, f))), at(4, line('sc-in', h('b', null, '3 files ready')))),
  consent: () => h('div', { class: 'scene' }, tick(0, 'Everyone agreed to the recording'), tick(1, 'They said yes on the recording'), tick(2, 'Participants received the privacy notice'), tick(3, 'No sensitive personal details'),
    h('span', { class: 'chip good sc-in', style: '--d:5' }, 'Consent on record')),
  analyze: () => h('div', { class: 'scene' }, bar(0, 'Qualifying the deal'), bar(1, 'Reading the buyer'), bar(2, 'Collecting words and questions'), h('span', { class: 'chip sc-in', style: '--d:7' }, 'About two minutes per call')),
  review: () => h('div', { class: 'scene' }, h('div', { class: 'sc-card' }, h('b', null, 'Decision criteria'), h('p', null, 'Customer data must stay in the EU.'),
    h('div', { class: 'tape sc-in', style: '--d:1' }, h('span', { class: 'v' }, 'verified'), h('span', { class: 'who' }, 'Jonas Reuter (buyer): '), '"Legal will not let anything leave the EU."'),
    h('div', { class: 'row sc-in', style: '--d:3' }, h('span', { class: 'btn pri sm sc-press' }, 'Approve'), h('span', { class: 'btn sm' }, 'Edit'), h('span', { class: 'btn sm' }, 'Reject')))),
  use: () => h('div', { class: 'scene' }, h('div', { class: 'sc-tiles' }, [1, 1, 3, 2, 1, 3, 1, 2].map((s, i) => h('i', { class: 's' + s, style: `--d:${i * 0.4}` }))),
    at(4, line('sc-in', h('b', null, 'Ask next: '), 'Who signs off the budget for the pilot depot?')), h('div', { class: 'sc-files' }, ['Prep brief', 'Follow-up email', 'FAQ page'].map((f, i) => h('span', { class: 'chip sc-in', style: `--d:${i + 5}` }, f)))),
  learn: () => h('div', { class: 'scene' }, at(0, line('sc-in', h('span', { class: 'chip warn' }, 'Your edit'), ' "A champion needs access to the budget holder."')),
    h('div', { class: 'sc-arrow sc-in', style: '--d:2' }, icon('chevron_right')), at(3, line('sc-in', h('span', { class: 'chip good' }, 'Rule'), ' Applied to every later analysis.')),
    bar(5, 'Approved as written')),
};

const STEPS: readonly Step[] = [
  { n: '1', title: 'Add a call', text: 'Drop transcript files anywhere on the app, paste text, or pick a meeting from Granola.', more: 'Exports from Zoom, Teams and Google Meet work as they are. Several files at once become one deal each, named after the file.', cta: 'Add a call', go: (m, d) => addCallModal(m, d), scene: SCENES.add as () => HTMLElement },
  { n: '2', title: 'Record consent', text: 'With data protection mode on, a call is stored only after you confirm how the participants agreed.', more: 'The record is saved with your user id and the time. You fill it in once per batch of files.', cta: 'Open data protection', go: to('setup'), scene: SCENES.consent as () => HTMLElement },
  { n: '3', title: 'Verbatim analyzes', text: 'Three passes: qualification with MEDDPICC, a read of the buyer, then the buyer’s words and questions.', more: 'Every quote is looked up in the transcript. A quote that is not there word for word is marked and cannot raise a score.', cta: 'See your calls', go: to('calls'), scene: SCENES.analyze as () => HTMLElement },
  { n: '4', title: 'You review', text: 'Approve, edit or reject each finding. Nothing counts toward a deal until you approve it.', more: 'Keys A, E, R and S work in review. One click on a quote shows where it was said.', cta: 'Open review', go: to('review'), scene: SCENES.review as () => HTMLElement },
  { n: '5', title: 'Use what it found', text: 'The deal page shows how qualified the deal is, what is at risk and what to ask on the next call.', more: 'Buyer phrases feed the voice bank and copy. Buyer questions become an answer library you can export as a FAQ page.', cta: 'Open deals', go: to('deals'), scene: SCENES.use as () => HTMLElement },
  { n: '6', title: 'It learns from you', text: 'Your edits and rejections become rules. Won and lost deals show which elements mattered.', more: 'Learning shows how often you approved findings as written, so you can see the analysis improve.', cta: 'Open learning', go: to('learning'), scene: SCENES.learn as () => HTMLElement },
];

/** The walkthrough. It advances by itself, pauses while the pointer or focus is on it, and stops when its screen is left. */
const tour = (m: Model, d: D): HTMLElement => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, SECONDS = 7;
  let at = 0, held = false;
  const stage = h('div', { class: 'tour-stage', 'aria-live': 'polite' }), rail = h('ol', { class: 'tour-rail' });
  const show = (i: number): void => {
    at = (i + STEPS.length) % STEPS.length;
    const s = STEPS[at] as Step;
    [...rail.children].forEach((li, k) => { li.classList.toggle('on', k === at); li.classList.toggle('done', k < at); li.querySelector('button')?.setAttribute('aria-current', k === at ? 'step' : 'false'); });
    stage.replaceChildren(h('div', { class: 'tour-text' }, h('span', { class: 'tour-n' }, `Step ${s.n} of ${STEPS.length}`), h('h2', null, s.title), h('p', { class: 'tour-lead' }, s.text), h('p', { class: 'mute' }, s.more),
      h('div', { class: 'row' }, btn(s.cta, 'pri', () => s.go(m, d)), btn('Back', '', () => show(at - 1), undefined, { disabled: at === 0 }), btn(at === STEPS.length - 1 ? 'Start again' : 'Next', 'tonal', () => show(at + 1)))),
      h('div', { class: 'tour-pic', 'aria-hidden': 'true' }, s.scene()));
  };
  STEPS.forEach((s, i) => rail.append(h('li', null, h('button', { type: 'button', onclick: () => show(i) }, h('i', null, s.n), h('span', null, s.title)), h('em', { style: `--secs:${SECONDS}s` }))));
  const root = h('section', { class: 'panel tour' + (still ? ' still' : ''), id: 'tour', onmouseenter: () => { held = true; root.classList.add('held'); }, onmouseleave: () => { held = false; root.classList.remove('held'); }, onfocusin: () => { held = true; root.classList.add('held'); }, onfocusout: () => { held = false; root.classList.remove('held'); } }, rail, stage);
  show(0);
  if (!still) { let t = 0; const id = setInterval(() => { if (!root.isConnected) return clearInterval(id); if (held || document.hidden) return; t += 0.25; if (t >= SECONDS) { t = 0; show(at + 1); } }, 250); rail.addEventListener('click', () => { t = 0; }); stage.addEventListener('click', () => { t = 0; }); }
  return root;
};

/* The whole flow on one map. Every box opens the screen it stands for. */
const FLOW: ReadonlyArray<{ readonly title: string; readonly note: string; readonly nodes: ReadonlyArray<readonly [string, View | 'add', string?]> }> = [
  { title: 'Capture', note: 'A transcript comes in', nodes: [['Upload files', 'add', 'Zoom, Teams, Meet, Word, text'], ['Paste text', 'add'], ['Granola', 'add', 'pick meetings']] },
  { title: 'Gate', note: 'Data protection', nodes: [['Consent record', 'setup', 'required in data protection mode'], ['Duplicate check', 'calls', 'same transcript is added once']] },
  { title: 'Analyze', note: 'Three passes by Claude', nodes: [['Qualification', 'calls', 'MEDDPICC, scored 0 to 3'], ['Buyer read', 'calls', 'style, drivers, commitment'], ['Voice and questions', 'calls', 'the buyer’s own words']] },
  { title: 'Review', note: 'A person decides', nodes: [['Approve', 'review', 'counts toward the deal'], ['Edit', 'review', 'becomes a correction'], ['Reject', 'review', 'becomes a correction']] },
  { title: 'Use', note: 'Sales and marketing', nodes: [['Deal overview', 'deals', 'qualified, risks, next questions'], ['Prep brief and email', 'deals', 'Gmail draft, HubSpot note'], ['Handover', 'deals', 'for delivery: Slack, PDF'], ['Voice bank', 'voice', 'phrases across deals'], ['Answers', 'answers', 'FAQ page, training data'], ['Copy', 'copy', 'mirrors customer wording']] },
  { title: 'Learn', note: 'Feeds the next analysis', nodes: [['Rules', 'learning', 'from your corrections'], ['Calibration', 'learning', 'from won and lost deals'], ['Accuracy', 'learning', 'approved as written']] },
];
const flow = (m: Model, d: D): HTMLElement => h('section', { class: 'panel', id: 'flow' }, h('h2', null, 'The full flow'), h('p', { class: 'mute', style: 'max-width:70ch' }, 'From a transcript to a deal you can act on, and back into the next analysis. Every box opens its screen.'),
  h('div', { class: 'flow' }, FLOW.map((col, i) => h('div', { class: 'flow-col', style: `--i:${i}` }, h('div', { class: 'flow-h' }, h('i', null, String(i + 1)), h('b', null, col.title), h('span', { class: 'small mute' }, col.note)),
    col.nodes.map(([label, view, sub]) => h('button', { class: 'flow-node', type: 'button', onclick: () => (view === 'add' ? addCallModal(m, d) : d({ type: 'Go', view })) }, h('b', null, label), sub ? h('span', { class: 'small mute' }, sub) : null))))),
  h('div', { class: 'flow-loop' }, icon('chevron_right'), h('span', null, 'Rules and calibration are written into the next analysis, so the same mistake is not made twice.')));

const REF: ReadonlyArray<readonly [string, readonly Kid[]]> = [
  ['What the scores mean', [h('dl', { class: 'facts' }, [['Not asked yet', 'Nobody raised it. The seller did not ask and the buyer did not say.'], ['Asked, no answer', 'The seller asked, the question is in the transcript, and the buyer did not answer. Go back to it.'], ['Not discussed', 'Shown for calls analyzed before the two cases above were told apart. "Analyze again" sorts them.'], ['Hinted', 'It was touched on, or only the seller said it.'], ['Buyer stated', 'Someone on the buyer’s side said it, and the quote is in the transcript.'], ['Stated with specifics', 'The buyer gave numbers, names or dates.']].map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    h('p', null, 'The qualified percentage of a deal is the sum of its accepted scores across the eight elements and all of its calls.')]],
  ['Getting calls in', [h('p', null, 'Drop files anywhere on the app. They wait in a queue while you fill in the consent section, then "Add and analyze" runs them.'), h('dl', { class: 'facts' }, [['Zoom', 'The .vtt transcript file.'], ['Microsoft Teams', 'The .vtt or .docx transcript.'], ['Google Meet', 'The transcript document, saved as .docx or .txt.'], ['Recorder apps', '.docx, .txt or .srt.'], ['Audio and video', 'Run scripts/transcribe.py from the repository first.']].map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    h('p', null, 'With "New deal" selected and no name typed, each file starts or joins a deal named after the file. A date in the file name becomes the call date.')]],
  ['Review and autonomy', [h('p', null, 'Review all is the default: every finding waits for you. "Auto if verified" accepts findings whose quotes were all found in the transcript. "Full auto" accepts everything. Your own decisions are never overridden.'), h('p', null, 'In review, A approves, E edits, R rejects and S skips.')]],
  ['Reports and notes', [h('p', null, 'A written analysis or your own notes can be added like a transcript. Verbatim labels them, and their wording stays out of the customer voice bank because it belongs to the author.')]],
  ['Handover to delivery', [h('p', null, 'Every deal has a Handover tab for the team that does the work after the close. It shows why the buyer bought and what they will judge you by, each in the buyer\u2019s sentence, the promises the seller made in the seller\u2019s words, and the points that were never confirmed. Send it to a Slack channel through your Slack connection, or download it as a PDF. The read of the buyer\u2019s behavior is left out.')]],
  ['Subcategories', [h('p', null, 'Verbatim has no fixed list of topics. It reads them from your first calls, in the words your industry uses, and reuses them on later calls. They appear as a second filter row in Voice and Answers. "Edit" renames, merges or removes one. Calls analyzed earlier are sorted with one click.')]],
  ['Reference documents', [h('p', null, 'Add your messaging framework, positioning and product explanation in Setup as Markdown, text or Word files. Answers, copy, call preparation and Ask take facts and wording from them. Call scoring never reads them: a score rests on what the buyer said. The list shows whether each document is read in full.')]],
  ['Workspaces', [h('p', null, 'Personal: only you can read it, on any device. Team: everyone with Contributor access works in the same deals, answers and rules, and sees changes live. Switch in Setup.')]],
  ['Data protection', [h('p', null, 'Data protection mode is on by default in European time zones. It requires a consent record per call, flags calls past the retention period, finds and deletes a person’s calls on request, and keeps an audit trail without call content. Setup holds the privacy notice for participants in English and German.')]],
  ['What Verbatim does not do', [h('p', null, 'It does not record or join meetings, coach sellers or forecast revenue, so it does not replace Gong or similar tools. It holds no contacts, stages or tasks, so your CRM stays the system of record. Verbatim starts when you have a transcript and ends with a checked read of the deal.')]],
  ['If something goes wrong', [h('dl', { class: 'facts' }, [['Analysis failed', 'Open the call and press Analyze again. The message says what the reply looked like.'], ['Consent missing', 'Open the call and press "Record consent". Until then it cannot be analyzed.'], ['A quote says "not found"', 'The wording differs from the transcript. Edit or reject the finding.'], ['Speakers are "Sprecher 2"', 'The recorder did not name them. Verbatim works out names and sides from the call where it can.']].map(([k, v]) => [h('dt', null, k), h('dd', null, v)]))]],
];
const reference = (): HTMLElement => h('section', { class: 'panel', id: 'reference' }, h('h2', null, 'Reference'), REF.map(([title, body], i) => h('details', { class: 'ref', ...(i === 0 ? { open: true } : {}) }, h('summary', null, title), h('div', { class: 'col' }, ...body))));

export const guide = ({ m, d }: { readonly m: Model; readonly d: D }): HTMLElement => h('div', null,
  h('div', { class: 'head' }, h('h1', null, 'Guide')),
  h('p', { class: 'sub' }, DEMO ? 'How Verbatim works, in six steps. This demo shows the result on a fictional deal.' : 'How Verbatim works, in six steps. The walkthrough plays by itself; every step has a button that takes you there.'),
  tour(m, d), flow(m, d), reference());
