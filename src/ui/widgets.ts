/** Dialogs. They hold short-lived form state in the DOM and end by dispatching a message. */
import { dealNoteHtml } from '../core/exports';
import { sortBy, values } from '../core/fp';
import { consentValid, METHODS, noticeText, RECORDING } from '../core/compliance';
import { Channel } from '../core/slack';
import { topicsOf } from '../core/topics';
import { Call, CallDraft, Consent, Deal, LEVELS, Model } from '../core/types';
import { SAMPLE } from '../core/demo';
import { dateFromFile, dealFromFile } from '../core/files';
import { granolaSearch, granolaTranscript, hubspotNote, hubspotSearch, mcpMessage, readFileText, gmailDraft, slackChannels, slackFormat, slackSend } from '../shell/host';
import { $, h, val } from './h';
import { copyText, Dispatch, icon, modal, toast } from './parts';

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The data protection gate: four structured statements the person adding a call has to make. read() gives a complete record or null. */
const gate = (prefix: string, prev?: Consent): { readonly node: HTMLElement; readonly read: () => Consent | null } => {
  const rec = h('select', { id: prefix + '-rec', value: prev?.recording ?? '' }, h('option', { value: '' }, 'Choose'), RECORDING.map(([k, l]) => h('option', { value: k }, l)));
  const how = h('select', { id: prefix + '-how', value: prev?.method ?? '' }, h('option', { value: '' }, 'Choose'), METHODS.map(([k, l]) => h('option', { value: k }, l)));
  const howWrap = h('label', null, 'How they agreed', how);
  const informed = h('input', { type: 'checkbox', id: prefix + '-inf', checked: !!prev?.informed }), clean = h('input', { type: 'checkbox', id: prefix + '-spc', checked: !!prev?.noSpecial });
  const note = h('input', { type: 'text', id: prefix + '-note', value: prev?.note ?? '', placeholder: 'Optional, e.g. where the written agreement is filed' });
  const sync = (): void => { howWrap.style.display = val(rec) === 'notes' ? 'none' : ''; };
  rec.addEventListener('change', sync); sync();
  const node = h('fieldset', { class: 'gate' }, h('legend', null, 'Recording and data protection'),
    h('label', null, 'Recording', rec), howWrap,
    h('label', { class: 'check' }, informed, h('span', null, 'The participants received our privacy notice: who processes the call, that AI analyzes it, how long it is kept and how to object.')),
    h('label', { class: 'check' }, clean, h('span', null, 'The text holds no health, religious, political, union or similar sensitive personal details. I removed any that came up.')),
    h('label', null, 'Note', note));
  const read = (): Consent | null => { const c: Consent = { recording: val(rec) === 'notes' ? 'notes' : 'all-agreed', method: val(rec) === 'notes' ? '' : val(how), informed: (informed as HTMLInputElement).checked, noSpecial: (clean as HTMLInputElement).checked, note: val(note).trim().slice(0, 300), by: '', ts: 0 }; return val(rec) && consentValid(c) ? c : null; };
  return { node, read };
};
export const consentModal = (call: Call, d: Dispatch): void => {
  const g = gate('cs', call.consent);
  modal('Record consent for this call', [h('p', { class: 'mute' }, 'Verbatim analyzes a call only when these statements are on record. They are stored with your user id and the time.'), g.node], [['Save record', () => { const c = g.read(); if (!c) { toast('Complete every statement first.'); return true; } d({ type: 'SetConsent', callId: call.id, consent: c }); return false; }, 'pri']]);
};
export const noticeModal = (m: Model): void => {
  const out = h('textarea', { id: 'notice-text', readonly: true, style: 'min-height:20rem', value: noticeText(m.settings, 'en') });
  const pick = h('div', { class: 'dial', role: 'group', 'aria-label': 'Language' }, (['en', 'de'] as const).map((l, i) => h('button', { type: 'button', 'aria-pressed': String(i === 0), onclick: (e: Event) => { [...pick.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.target))); (out as HTMLTextAreaElement).value = noticeText(m.settings, l); } }, l === 'en' ? 'English' : 'Deutsch')));
  modal('Privacy notice for call participants', [h('p', { class: 'mute' }, 'Send this with the meeting invite and say at the start of the call that it is recorded. Have your data protection officer or lawyer check the wording before first use.'), pick, out], [['Copy text', () => { void copyText(val(out), 'Notice copied'); return true; }, 'pri']]);
};
export const auditModal = (m: Model, d: Dispatch): void => {
  const rows = sortBy(values(m.data.audit), e => -e.ts).slice(0, 200);
  modal('Audit trail', [h('p', { class: 'mute' }, 'Every consent record, deletion, export and settings change, with time and user id. Call content is never written here.'),
    rows.length ? h('div', { class: 'scroll', style: 'max-height:24rem;overflow:auto' }, h('table', null, h('thead', null, h('tr', null, ['Time', 'Action', 'Detail'].map(x => h('th', null, x)))), h('tbody', null, rows.map(e => h('tr', null, h('td', { class: 'small', style: 'white-space:nowrap' }, new Date(e.ts).toLocaleString()), h('td', null, e.action), h('td', { class: 'small' }, [e.ref, e.detail].filter(Boolean).join(' · '))))))) : h('p', null, 'Nothing recorded yet.')],
    [['Export CSV', () => { d({ type: 'Export', target: { what: 'audit' } }); return true; }]]);
};
export const addCallModal = (m: Model, d: Dispatch, dropped?: readonly File[]): void => {
  const deals = sortBy(values(m.data.deals).filter(x => !x.demo), x => -x.created);
  const ta = h('textarea', { id: 'call-text', placeholder: 'Paste the call transcript. German or English.' });
  const title = h('input', { type: 'text', id: 'call-title', placeholder: 'Optional' });
  const date = h('input', { type: 'date', id: 'call-date', value: isoDay(Date.now()) });
  const dealName = h('input', { type: 'text', id: 'deal-name', placeholder: 'Company or opportunity' });
  const dealWrap = h('label', { style: 'flex:1 1 12rem' + (deals.length ? ';display:none' : '') }, 'New deal name', dealName);
  /* Opened from a deal or one of its calls: that deal is preselected. */
  const here = m.ui.view === 'deal' ? m.ui.dealId : m.ui.view === 'call' && m.ui.callId ? m.data.calls[m.ui.callId]?.dealId : null, pre = deals.find(x => x.id === here)?.id ?? deals[0]?.id;
  const dealSel = h('select', { id: 'call-deal', value: pre ?? '__new', onchange: () => { dealWrap.style.display = val(dealSel) === '__new' ? '' : 'none'; } }, deals.map(x => h('option', { value: x.id }, x.name)), h('option', { value: '__new' }, 'New deal'));
  const g = m.settings.gdpr ? gate('gt') : null;
  /** With data protection mode on, nothing leaves this dialog without a complete record. The sample call is fictional and exempt. */
  const cleared = (sample = false): boolean => { if (!g || sample || g.read()) return true; toast('Complete the recording and data protection section first.'); return false; };
  const draft = (extra: Partial<CallDraft>): CallDraft => { const c = g?.read(); return { dealId: val(dealSel), dealName: val(dealName).trim(), date: val(date), title: '', text: '', source: 'paste', ...(c ? { consent: c } : {}), ...extra }; };
  /* Files wait here until the person presses Add, so the consent section can be filled in before or after choosing them. */
  let pending: readonly File[] = [];
  const queue = h('div', { class: 'col', id: 'call-queue' });
  const showQueue = (): void => {
    const n = pending.length;
    queue.replaceChildren(...(n ? [h('div', { class: 'small' }, `${n} file${n === 1 ? '' : 's'} ready: `, pending.map(f => f.name).join(', ')),
      h('div', { class: 'row' }, h('button', { class: 'btn pri wide-m', type: 'button', id: 'files-go', onclick: () => void send(true) }, `Add and analyze ${n} call${n === 1 ? '' : 's'}`), h('button', { class: 'btn', type: 'button', id: 'files-add', onclick: () => void send(false) }, 'Add only'), h('button', { class: 'link', type: 'button', onclick: () => { pending = []; showQueue(); } }, 'Clear'))] : []));
  };
  const takeFiles = (files: FileList | readonly File[] | null | undefined): void => {
    const list = [...(files ?? [])], media = list.filter(f => /\.(mp4|mov|m4a|mp3|wav|webm)$/i.test(f.name));
    if (media.length) toast('Recordings need the transcribe script from the repo first. Then upload its .txt here.');
    pending = [...pending, ...list.filter(f => !media.includes(f) && !pending.some(p => p.name === f.name && p.size === f.size))];
    showQueue();
  };
  const send = async (analyze: boolean): Promise<void> => {
    if (!cleared()) return;
    /* New deal with no name typed: every file names its own deal, so four companies do not land in one. */
    const fromName = val(dealSel) === '__new' && !val(dealName).trim();
    const read = await Promise.all(pending.map(async f => ({ f, r: await readFileText(f) })));
    read.forEach(x => { if (x.r.tag === 'err') toast(x.r.error); });
    const drafts = read.flatMap(x => (x.r.tag === 'ok' ? [draft({ text: x.r.value, name: x.f.name.replace(/\.[^.]+$/, ''), source: 'file', ...(dateFromFile(x.f.name) ? { date: dateFromFile(x.f.name) ?? '' } : {}), ...(fromName ? { own: true, dealName: dealFromFile(x.f.name) || x.f.name.replace(/\.[^.]+$/, '') } : {}) })] : []));
    if (drafts.length) { close(); d({ type: 'AddCalls', drafts, analyze }); }
  };
  const file = h('input', { type: 'file', id: 'call-files', multiple: true, accept: '.txt,.md,.vtt,.srt,.json,.docx,.mp4,.mov,.m4a,.mp3,.wav', style: 'display:none', onchange: () => { takeFiles((file as HTMLInputElement).files); (file as HTMLInputElement).value = ''; } });
  const add = (): void => { const text = val(ta); if (!cleared(text === SAMPLE)) return; close(); d({ type: 'AddCalls', drafts: [draft({ text, title: val(title).trim(), sample: text === SAMPLE })], analyze: true }); };
  const drop: HTMLElement = h('div', { class: 'drop', tabindex: '0', role: 'button', 'aria-label': 'Choose transcript files', onclick: () => file.click(), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } }, ondragover: (e: Event) => { e.preventDefault(); drop.classList.add('on'); }, ondragleave: () => drop.classList.remove('on'), ondrop: (e: DragEvent) => { e.preventDefault(); drop.classList.remove('on'); e.stopPropagation(); takeFiles(e.dataTransfer?.files); } },
    icon('upload_file'), h('b', null, 'Drop transcript files here'), h('span', { class: 'small mute' }, 'Or choose files. Transcripts from Zoom and Teams (.vtt), Google Meet and Word (.docx), or any .txt, .md, .srt. Several at once is fine.'));
  const panes: Readonly<Record<string, HTMLElement>> = {
    paste: h('div', { class: 'col', style: 'display:none' }, ta, h('div', { class: 'row' }, h('button', { class: 'btn pri wide-m', type: 'button', onclick: add }, 'Analyze call'), h('button', { class: 'link', type: 'button', onclick: () => { (ta as HTMLTextAreaElement).value = SAMPLE; } }, 'Use the sample call'))),
    upload: h('div', { class: 'col' }, drop, file, queue, h('p', { class: 'small mute' }, 'With New deal selected and no name typed, each file starts or joins a deal named after the file, and a date in the file name becomes the call date.'), h('p', { class: 'small mute' }, 'For .mp4 recordings, run scripts/transcribe.py from the repo and upload the text it writes.')),
    granola: h('div', { class: 'col', style: 'display:none' }, h('p', null, 'Pick meetings from your Granola account.'), h('p', { class: 'small mute' }, 'A paid Granola plan gives the word-for-word transcript. The free plan gives Granola\u2019s notes from the last 30 days: Verbatim labels such a call as notes and keeps its wording out of the customer voice bank. For checked quotes, upload the transcript file.'), h('div', { class: 'row' }, h('button', { class: 'btn pri wide-m', type: 'button', id: 'gr-open', onclick: () => granolaModal(draft, d, () => close(), () => cleared()) }, 'Choose meetings'))),
  };
  const tabs: HTMLElement = h('div', { class: 'dial', role: 'group', 'aria-label': 'How to add the call' }, [['upload', 'Upload files'], ['paste', 'Paste text'], ['granola', 'From Granola']].map(([k, l], i) =>
    h('button', { type: 'button', 'aria-pressed': String(i === 0), onclick: (e: Event) => { [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.target))); Object.entries(panes).forEach(([n, p]) => { p.style.display = n === k ? '' : 'none'; }); } }, l)));
  const close = modal('Add a call', [h('div', { class: 'toolbar' }, h('label', { style: 'flex:1 1 12rem' }, 'Deal', dealSel), dealWrap, h('label', { style: 'flex:1 1 12rem' }, 'Call date', date), h('label', { style: 'flex:1 1 12rem' }, 'Call title', title)), g?.node ?? null, tabs, panes.upload, panes.paste, panes.granola]);
  if (dropped?.length) takeFiles(dropped);
};

/** Verbatim's own message when it has one for this failure, otherwise the connector's. */
const said = (e: unknown): string => { const x = (e ?? {}) as { code?: string; message?: string }; return x.code === 'tool_error' && x.message && !/paid Granola/i.test(x.message) && x.message.length < 160 ? x.message : mcpMessage(e, 'Granola'); };
const granolaModal = (draft: (extra: Partial<CallDraft>) => CallDraft, d: Dispatch, closeParent: () => void, cleared: () => boolean): void => {
  const q = h('input', { type: 'text', id: 'gr-q', placeholder: 'Optional: company or topic' });
  const from = h('input', { type: 'date', id: 'gr-from', value: isoDay(Date.now() - 30 * 864e5) });
  const list = h('div', { class: 'col' });
  const search = async (): Promise<void> => {
    list.replaceChildren(h('p', { class: 'mute' }, h('span', { class: 'spin' }), ' Searching Granola'));
    try {
      const ms = await granolaSearch(val(q).trim(), val(from));
      list.replaceChildren(...(ms.length ? ms.map(mt => h('div', { class: 'row' }, h('div', { style: 'flex:1;min-width:0' }, h('div', null, mt.title), h('div', { class: 'small mute' }, mt.at)),
        h('button', { class: 'btn sm', type: 'button', onclick: async (ev: Event) => {
          if (!cleared()) return;
          const b = ev.target as HTMLButtonElement; b.disabled = true; b.textContent = 'Importing';
          try {
            const r = await granolaTranscript(mt.id), base = draft({});
            close(); closeParent();
            d({ type: 'AddCalls', analyze: false, drafts: [{ ...base, dealName: base.dealName || mt.title, text: r.text, title: mt.title, date: mt.at || base.date, source: r.notes ? 'granola-notes' : 'granola' }] });
            if (r.notes) d({ type: 'Note', text: 'Imported Granola\u2019s notes. Your Granola plan does not include transcripts, so quotes come from the notes.' });
          } catch (e) { toast(said(e)); b.disabled = false; b.textContent = 'Import'; }
        } }, 'Import'))) : [h('p', { class: 'mute' }, 'No meetings found in that range.')]));
    } catch (e) { list.replaceChildren(h('p', { class: 'mute' }, said(e))); }
  };
  const close = modal('Import from Granola', [h('div', { class: 'toolbar' }, h('label', { style: 'flex:1 1 12rem' }, 'Search', q), h('label', { style: 'flex:0 1 10rem' }, 'From', from), h('button', { class: 'btn', type: 'button', onclick: search }, 'Search')), list]);
  void search();
};

export const hubspotLinkModal = (deal: Deal, d: Dispatch): void => {
  const q = h('input', { type: 'text', id: 'hs-q', value: deal.name, placeholder: 'Deal name in HubSpot' });
  const list = h('div', { class: 'col' });
  const search = async (): Promise<void> => {
    list.replaceChildren(h('p', { class: 'mute' }, h('span', { class: 'spin' }), ' Searching HubSpot'));
    try {
      const rs = await hubspotSearch(val(q).trim());
      list.replaceChildren(...(rs.length ? rs.map(r => h('div', { class: 'row' }, h('div', { style: 'flex:1' }, r.name, r.stage ? h('span', { class: 'mute small' }, ' · ' + r.stage) : null), h('button', { class: 'btn sm', type: 'button', onclick: () => { close(); d({ type: 'LinkHubspot', dealId: deal.id, link: { id: r.id, name: r.name } }); } }, 'Link'))) : [h('p', { class: 'mute' }, 'No HubSpot deals match.')]));
    } catch (e) { list.replaceChildren(h('p', { class: 'mute' }, mcpMessage(e, 'HubSpot'))); }
  };
  const close = modal('Link a HubSpot deal', [h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('div', { style: 'flex:1;min-width:0' }, q), h('button', { class: 'btn', type: 'button', onclick: search }, 'Search')), list,
    deal.hubspot ? h('button', { class: 'link', type: 'button', style: 'align-self:flex-start', onclick: () => { close(); d({ type: 'LinkHubspot', dealId: deal.id, link: null }); } }, 'Unlink ' + deal.hubspot.name) : null]);
};
/** A written draft goes to Gmail as a draft, after the person has seen exactly what is saved. */
export const gmailDraftModal = (text: string): void => {
  const first = /^\s*(?:subject|betreff)\s*:\s*(.+)\n/i.exec(text), subject = h('input', { type: 'text', id: 'gm-subject', value: first?.[1]?.trim() ?? '' });
  const body = h('textarea', { id: 'gm-body', style: 'min-height:16rem', value: (first ? text.slice(first[0].length) : text).trim() });
  modal('Save as a Gmail draft?', [h('p', { class: 'mute small' }, 'Verbatim creates one draft in your Gmail, without a recipient. Nothing is sent.'), h('label', null, 'Subject', subject), h('label', null, 'Text', body)], [['Save draft in Gmail', async () => {
    try { await gmailDraft(val(subject).trim(), val(body)); toast('Draft saved in Gmail'); return false; }
    catch (e) { toast(mcpMessage(e, 'Gmail')); return true; }
  }, 'pri']]);
};
/** Rename, merge or remove subcategories. Typing the name of another one merges the two. */
export const topicsModal = (m: Model, d: Dispatch): void => {
  const ts = topicsOf(m.data);
  const rows = ts.map(t => { const inp = h('input', { type: 'text', value: t.name, 'aria-label': 'Name of ' + t.name, maxlength: '32' }); return { t, inp }; });
  modal('Subcategories', [h('p', { class: 'mute small', style: 'max-width:52ch' }, 'Verbatim learned these from your calls. Rename one and it changes everywhere. Give two the same name to merge them. Clear a name to remove it.'),
    h('div', { class: 'col', style: 'gap:0.5rem;max-height:50vh;overflow:auto' }, rows.map(({ t, inp }) => h('div', { class: 'row', style: 'gap:0.75rem;flex-wrap:nowrap' }, h('div', { style: 'flex:1 1 auto;min-width:0' }, inp), h('span', { class: 'mute small', style: 'flex:0 0 9.5rem;text-align:right' }, `${t.phrases} phrases, ${t.questions} questions`))))],
  [['Save', () => { rows.filter(({ t, inp }) => val(inp).trim() !== t.name).forEach(({ t, inp }) => d({ type: 'RenameTopic', from: t.name, to: val(inp) })); }]]);
};
/** Reads dropped or picked files as reference documents. Markdown, text and Word are read; anything else is named and left out. */
export const addSources = async (files: readonly File[], d: Dispatch): Promise<void> => {
  const ok = files.filter(f => /\.(md|markdown|txt|docx)$/i.test(f.name)), other = files.filter(f => !ok.includes(f));
  const read = await Promise.all(ok.map(async f => ({ f, r: await readFileText(f) })));
  const docs = read.flatMap(({ f, r }) => (r.tag === 'ok' ? [{ name: f.name, text: r.value }] : []));
  const failed = [...other.map(f => f.name), ...read.filter(x => x.r.tag === 'err').map(x => x.f.name)];
  if (docs.length) d({ type: 'AddSources', docs });
  if (failed.length) toast(`Not read: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? ' and more' : ''}. Use .md, .txt or .docx.`);
};
/** Sends a briefing to a Slack channel through the person's Slack connector. The dialog is the confirmation: it shows the channel and the exact text. */
export const slackModal = (title: string, textFor: (style: 'slack' | 'markdown') => string, last: Channel | null, sent: (c: Channel) => void): void => {
  let picked: Channel | null = last;
  const q = h('input', { type: 'text', id: 'sl-q', placeholder: 'Channel name, e.g. delivery' }), list = h('div', { class: 'col', id: 'sl-list', style: 'gap:0.5rem' });
  const body = h('textarea', { id: 'sl-text', style: 'min-height:14rem', value: textFor('slack') });
  const to = h('p', { class: 'small', id: 'sl-to' });
  const show = (): void => { to.textContent = picked ? `Goes to #${picked.name}, posted as you.` : 'Choose a channel first.'; };
  const pick = (c: Channel): void => { picked = c; [...list.querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === c.id))); show(); };
  const render = (cs: readonly Channel[]): void => list.replaceChildren(h('div', { class: 'row', style: 'gap:0.5rem' }, cs.map(c => h('button', { class: 'chip', type: 'button', 'data-id': c.id, 'aria-pressed': String(picked?.id === c.id), onclick: () => pick(c) }, '#' + c.name))));
  const search = async (): Promise<void> => {
    if (!val(q).trim()) { toast('Type part of the channel name.'); return; }
    list.replaceChildren(h('p', { class: 'mute' }, h('span', { class: 'spin' }), ' Searching Slack'));
    try {
      const cs = await slackChannels(val(q).trim());
      if (cs.length) render(cs); else list.replaceChildren(h('p', { class: 'mute' }, 'No channel found with that name.'));
      /* Now that Slack is allowed, ask which formatting its send tool takes and keep the text the person has not edited in step. */
      const untouched = val(body) === textFor('slack'), style = await slackFormat();
      if (untouched && style === 'markdown') (body as HTMLTextAreaElement).value = textFor('markdown');
    } catch (e) { list.replaceChildren(h('p', { class: 'mute' }, mcpMessage(e, 'Slack'))); }
  };
  if (last) render([last]);
  show();
  modal(title, [h('p', { class: 'mute small' }, 'Verbatim posts one message through your Slack connection. Nothing else in Slack changes.'),
    h('div', { class: 'toolbar' }, h('label', { style: 'flex:1 1 14rem' }, 'Channel', q), h('button', { class: 'btn', type: 'button', id: 'sl-search', onclick: () => void search() }, 'Search')), list, h('label', null, 'Message', body), to],
  [['Send to Slack', async () => {
    const c = picked;
    if (!c) { toast('Choose a channel first.'); return true; }
    try { const link = await slackSend(c.id, val(body)); sent(c); toast(link ? 'Sent to #' + c.name : 'Sent to #' + c.name + '. Open Slack to see it.'); return false; }
    catch (e) { const code = (e as { code?: string }).code; toast(mcpMessage(e, 'Slack') + (code === 'server_unavailable' || code === 'upstream_error' ? ' Check the channel before sending again; the message may have been posted.' : '')); return true; }
  }, 'pri'], ['Copy text instead', () => { void copyText(val(body), 'Briefing copied'); return true; }, '']]);
};
export const hubspotPushModal = (m: Model, deal: Deal): void => {
  if (!deal.hubspot) return;
  const html = dealNoteHtml(m.data, deal), link = deal.hubspot;
  const preview = h('div', { class: 'panel', style: 'background:var(--paper)' });
  preview.innerHTML = html; /* built from escaped text only, see dealNoteHtml */
  modal(`Add this note to ${link.name}?`, [h('p', { class: 'mute small' }, 'Verbatim writes one note on the HubSpot deal. Nothing else in HubSpot changes.'), preview], [['Add note to HubSpot', async () => {
    try { await hubspotNote(link.id, html); toast('Note added in HubSpot'); return false; }
    catch (e) { const code = (e as { code?: string }).code; toast(mcpMessage(e, 'HubSpot') + (code === 'server_unavailable' || code === 'upstream_error' ? ' Check HubSpot before trying again; the note may exist.' : '')); return true; }
  }]]);
};
export const autonomyModal = (m: Model, d: Dispatch): void => {
  const text = ['Nothing counts until you approve it. Start here.', 'Findings with high confidence and quotes found in the transcript are accepted for you. You review the rest.', 'Every finding is accepted. You check afterwards.'];
  const close = modal('How much should the AI decide alone?', [h('div', { class: 'col', style: 'gap:0.5rem' }, ([0, 1, 2] as const).map(i => h('button', { class: 'opt', type: 'button', 'aria-pressed': String(m.settings.autonomy === i), onclick: () => { close(); d({ type: 'SetAutonomy', level: i }); } }, h('b', null, LEVELS[i]), h('span', { class: 'small mute' }, text[i])))), h('p', { class: 'small mute' }, 'HubSpot is only written to after you confirm, at every level.')]);
};
export const confirmModal = (title: string, text: string, label: string, run: () => void): void => { modal(title, h('p', null, text), [[label, run, 'danger']]); };
export const exportFallback = (name: string, data: string): void => {
  const ta = h('textarea', { id: 'export-text', readonly: true, style: 'min-height:16.25rem', value: data });
  modal('Copy ' + name, [h('p', { class: 'mute small' }, 'File saving is not available in this view. Copy the content instead.'), ta], [['Copy', async () => { try { await navigator.clipboard.writeText(data); toast('Copied'); } catch { (ta as HTMLTextAreaElement).select(); } return true; }]]);
};
export const focusField = (id: string): void => { $(id)?.focus(); };
