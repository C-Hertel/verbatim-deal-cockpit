/** The one place state changes. update(model, msg, env) returns the next model and the effects to run. Pure. */
import { alignTopics, assignTopics, renameTopic, tidyTopic, topicNames, unsorted } from './topics';
import { cleanSource, kindFromName, SOURCE_MAX, sourcesCut, titleFromName } from './sources';
import { applyAutonomy, buildAnalysis, decodeBrief, decodeCall, mergeQuestions, unlinkQuestions } from './analysis';
import { consentLine, consentValid, expired, mayProcess, mentions } from './compliance';
import { buildDemo } from './demo';
import { handover, handoverBlocks } from './handover';
import { pdf } from './pdf';
import { dealCalls, itemsOf, pendingCount, retrieve, reviewQueue, voiceAll } from './deal';
import { briefMarkdown, dealMarkdown, faqHtml, faqMarkdown, pipelineMarkdown, safeName, trainingJson, voiceCsv } from './exports';
import { arr, canon, drop, keep, obj, put, Rec, str, values } from './fp';
import { promptAngles, promptAnswer, promptAsk, promptCopy, promptPrep, promptQualify, promptRead, promptRules, promptTopics, promptVoice } from './prompts';
import { AiTag, Analysis, Angle, Answer, AuditEntry, Call, Cmd, Correction, Data, Deal, Entity, Env, Item, LEVELS, LISTS, ListName, MAXT, Model, Msg, Rule, Settings, Source, Ui, View } from './types';
import { cleanTranscript, makeVerifier } from './verify';

export type Step = readonly [Model, readonly Cmd[]];

const emptyData: Data = { deals: {}, calls: {}, answers: {}, rules: {}, corrections: {}, copy: {}, asks: {}, audit: {}, sources: {} };
const defaultSettings: Settings = { autonomy: 0, company: '', outLang: 'English', angles: [], demoOff: false, gdpr: false, retentionMonths: 24, controller: '', contact: '', behavior: true, guideSeen: false, slackChannel: null };
const defaultUi: Ui = { view: 'home', tab: 'overview', callFilter: 'all', showGrid: false, subject: '', callId: null, dealId: null, edit: null, reject: null, skip: 0, revTotal: 0, voiceCat: 'all', voiceDeal: 'all', ansCat: 'all', voiceTopic: 'all', ansTopic: 'all', copyOut: null, copyPreset: null, ask: null, busy: {}, queue: [] };
export const init: Model = { mode: 'loading', settings: defaultSettings, data: emptyData, ui: defaultUi, demo: false, access: { scope: 'me', me: '', canWrite: true, owner: true }, names: {} };

const HASH_VIEWS: readonly View[] = ['home', 'review', 'calls', 'deals', 'voice', 'answers', 'copy', 'learning', 'guide', 'setup'];
export const tabOf = (v: View): View => (v === 'call' ? 'calls' : v === 'deal' ? 'deals' : v);
export const viewOfHash = (hash: string): View | null => HASH_VIEWS.find(v => v === hash.replace(/^#/, '')) ?? null;

/** Stored data is untrusted: decode it into complete entities. Idempotent. */
const normalize = (raw: Partial<Data>): Data => {
  const calls = Object.fromEntries(values((raw.calls ?? {}) as Rec<unknown>).map(decodeCall).filter((c): c is Call => c !== null).map(c => [c.id, c]));
  const deals = Object.fromEntries(values(raw.deals ?? {}).map(x => [x.id, { ...x, value: x.value ?? 0, brief: x.brief ?? null, hubspot: x.hubspot ?? null, demo: false }]));
  const answers = Object.fromEntries(values(raw.answers ?? {}).map(a => [a.id, { ...a, needs: a.needs ?? [], demo: false }]));
  const rules = Object.fromEntries(values(raw.rules ?? {}).map(r => [r.id, { ...r, on: r.on !== false }]));
  return { ...emptyData, ...raw, calls, deals, answers, rules };
};
const withData = (m: Model, patch: Partial<Data>): Model => ({ ...m, data: { ...m.data, ...patch } });
const withUi = (m: Model, patch: Partial<Ui>): Model => ({ ...m, ui: { ...m.ui, ...patch } });
const busy = (m: Model, key: string, on: boolean): Model => withUi(m, { busy: on ? { ...m.ui.busy, [key]: true } : drop(m.ui.busy, key) });
const save = (list: ListName, item: Entity): Cmd => ({ type: 'Save', list, item });
const toast = (text: string): Cmd => ({ type: 'Toast', text });
const mapItem = (c: Call, itemId: string, f: (it: Item) => Item): Call => (c.analysis ? { ...c, analysis: { ...c.analysis, items: c.analysis.items.map(it => (it.id === itemId ? f(it) : it)) } } : c);
const findItem = (c: Call | undefined, itemId: string): Item | undefined => (c ? itemsOf(c).find(i => i.id === itemId) : undefined);
/** Saves and removals that turn one version of a list into another. */
const diff = <A extends Entity>(list: ListName, before: Rec<A>, after: Rec<A>): readonly Cmd[] => [
  ...values(after).filter(a => JSON.stringify(before[a.id]) !== JSON.stringify(a)).map(a => save(list, a)),
  ...Object.keys(before).filter(id => !after[id]).map((id): Cmd => ({ type: 'Remove', list, id })),
];
const go = (m: Model, view: View, extra: Partial<Ui> = {}): Step => [
  withUi(m, { view, tab: 'overview', edit: null, reject: null, skip: 0, revTotal: view === 'review' ? reviewQueue(m.data).length : 0, ...extra }),
  [{ type: 'SetHash', hash: tabOf(view) }, { type: 'ScrollTop' }],
];
const withoutDemo = (m: Model): Model =>
  m.demo ? { ...withUi(m, { ask: null }), demo: false, settings: { ...m.settings, demoOff: true }, data: Object.fromEntries(LISTS.map(l => [l, keep(m.data[l] as Rec<Entity>, e => !('demo' in e && e.demo))])) as unknown as Data } : m;
/** Deletes several calls with their findings and question quotes, as one step. */
const removeCalls = (m: Model, ids: readonly string[], why: string): Step => {
  if (!ids.length) return [m, [toast(`No calls ${why}.`)]];
  const answers = ids.reduce(unlinkQuestions, m.data.answers), gone = new Set(ids);
  return [withData(m, { calls: keep(m.data.calls, c => !gone.has(c.id)), answers }), [...ids.map((id): Cmd => ({ type: 'Remove', list: 'calls', id })), ...diff('answers', m.data.answers, answers), toast(`Deleted ${ids.length} call${ids.length === 1 ? '' : 's'} ${why}.`)]];
};
const nextInQueue = (m: Model): Step => {
  const [head, ...rest] = m.ui.queue;
  return head ? [withUi(m, { queue: rest }), [{ type: 'Dispatch', msg: { type: 'Analyze', callId: head } }]] : [m, []];
};
const correction = (env: Env, i: number, c: Omit<Correction, 'id' | 'ts' | 'distilled'>): Correction => ({ id: env.ids[i] ?? `c-${env.now}`, ts: env.now, distilled: false, ...c });

const aiDone = (m: Model, tag: AiTag, value: unknown, env: Env): Step => {
  const r = obj(value), d = m.data;
  switch (tag.k) {
    case 'qualify': {
      const call = d.calls[tag.callId];
      if (!call) return [m, []];
      if (!m.settings.behavior) return [withData(m, { calls: put(d.calls, { ...call, status: { tag: 'analyzing', stage: 3 } }) }), [{ type: 'Ai', prompt: promptVoice(m, call.transcript.slice(0, MAXT)), tier: 'default', tag: { k: 'voice', callId: call.id, a: value, b: {} } }]];
      const next: Call = { ...call, status: { tag: 'analyzing', stage: 2 } };
      return [withData(m, { calls: put(d.calls, next) }), [{ type: 'Ai', prompt: promptRead(m, call.transcript.slice(0, MAXT)), tier: 'complex', tag: { k: 'read', callId: call.id, a: value } }]];
    }
    case 'read': {
      const call = d.calls[tag.callId];
      if (!call) return [m, []];
      const next: Call = { ...call, status: { tag: 'analyzing', stage: 3 } };
      return [withData(m, { calls: put(d.calls, next) }), [{ type: 'Ai', prompt: promptVoice(m, call.transcript.slice(0, MAXT)), tier: 'default', tag: { k: 'voice', callId: call.id, a: tag.a, b: value } }]];
    }
    case 'voice': {
      const call = d.calls[tag.callId];
      if (!call) return [m, []];
      /* Notes imported from a connector are notes whatever the model makes of them. */
      /* Subcategories: reuse the workspace's spelling where a label means the same, so the set stays small. */
      const raw = buildAnalysis(tag.a, { ...obj(tag.b), ...r }, call.transcript, env.ids), vt = alignTopics(topicNames(d), raw.voice.map(v => v.topic ?? ''));
      const built = { ...raw, voice: raw.voice.map((v, i) => ({ ...v, topic: vt.out[i] ?? '' })) }, analysis: Analysis = call.source === 'granola-notes' ? { ...built, source_kind: 'notes' } : built;
      const title = call.autoTitle && str(obj(tag.a).title) ? str(obj(tag.a).title) : call.title;
      const done = applyAutonomy(m.settings.autonomy, { ...call, title, autoTitle: false, analysis, status: { tag: 'done' } });
      const merged = mergeQuestions(d.answers, done, r.questions, env.ids.slice(15), env.now), fresh = values(merged).filter(a => !d.answers[a.id]);
      const qt = alignTopics(vt.known, fresh.map(a => a.topic ?? '')), answers = fresh.reduce((lib, a, i) => put(lib, { ...a, topic: qt.out[i] ?? '' }), merged);
      const [m2, more] = nextInQueue(withData(m, { calls: put(d.calls, done), answers }));
      return [m2, [save('calls', done), ...diff('answers', d.answers, answers), ...more]];
    }
    case 'answer': {
      const a = d.answers[tag.id];
      if (!a) return [busy(m, 'ans:' + tag.id, false), []];
      const needs = arr(r.needs).map(str).filter(Boolean);
      const next: Answer = { ...a, answer: str(r.answer), needs, state: m.settings.autonomy === 2 && needs.length === 0 ? 'approved' : 'draft' };
      return [busy(withData(m, { answers: put(d.answers, next) }), 'ans:' + tag.id, false), [save('answers', next)]];
    }
    case 'copy': {
      const draft = { id: env.ids[0] ?? `copy-${env.now}`, ts: env.now, asset: tag.req.asset, dealId: tag.req.dealId, lang: tag.req.lang, brief: tag.req.brief, text: str(r.text), mirrored: arr(r.mirrored).map(str) };
      const lesson = tag.req.feedback ? [correction(env, 1, { kind: 'copy', key: tag.req.asset, action: 'edit', before: { text: (tag.req.prev ?? '').slice(0, 600) }, after: null, reason: tag.req.feedback })] : [];
      const m2 = withData(m, { copy: put(d.copy, draft), corrections: lesson.reduce(put, d.corrections) });
      return [busy(withUi(m2, { copyOut: draft.id, copyPreset: null }), 'copy', false), [save('copy', draft), ...lesson.map(c => save('corrections', c))]];
    }
    case 'topics': {
      const out = assignTopics(d, arr(r.assign).map(obj).map(x => [str(x.ref), str(x.topic)] as const));
      const left = unsorted({ ...d, calls: out.calls, answers: out.answers }).length;
      return [busy(withData(m, { calls: out.calls, answers: out.answers }), 'topics', false), [...diff('calls', d.calls, out.calls), ...diff('answers', d.answers, out.answers), toast(out.n ? `${out.n} sorted into subcategories.${left ? ` ${left} left: run it again.` : ''}` : 'Nothing could be sorted. Try again.')]];
    }
    case 'rules': {
      const learned: readonly Rule[] = arr(r.rules).map(str).filter(Boolean).slice(0, 12).map((text, i) => ({ id: env.ids[i] ?? `r-${i}`, text, on: true, source: 'learned', ts: env.now + i }));
      const rules = learned.reduce(put, keep(d.rules, x => x.source !== 'learned'));
      const corrections = Object.fromEntries(Object.entries(d.corrections).map(([k, c]) => [k, { ...c, distilled: true }]));
      return [busy(withData(m, { rules, corrections }), 'rules', false), [...diff('rules', d.rules, rules), ...diff('corrections', d.corrections, corrections), toast('Rules updated. They apply to every analysis from now on.')]];
    }
    case 'angles': {
      const angles: readonly Angle[] = arr(r.angles).slice(0, 10).map(obj).map(g => ({ title: str(g.title), format: str(g.format), answers_question: str(g.answers_question), hook: str(g.hook) }));
      const settings = { ...m.settings, angles };
      return [busy({ ...m, settings }, 'angles', false), [{ type: 'SaveSettings', settings }]];
    }
    case 'ask': {
      const evidence = arr(r.evidence).map(obj).filter(e => str(e.quote) && d.calls[str(e.call_id)]).slice(0, 6).map(e => {
        const call = d.calls[str(e.call_id)];
        return { quote: str(e.quote), speaker: str(e.speaker), callId: str(e.call_id), verified: call ? makeVerifier(call.transcript)(str(e.quote)) : false };
      });
      const ask = { id: env.ids[0] ?? `ask-${env.now}`, ts: env.now, q: tag.q, dealId: tag.dealId, found: r.found !== false, answer: str(r.answer), evidence };
      return [busy(withUi(withData(m, { asks: put(d.asks, ask) }), { ask: ask.id }), 'ask', false), [save('asks', ask)]];
    }
    case 'prep': {
      const deal = d.deals[tag.dealId];
      if (!deal) return [busy(m, 'prep:' + tag.dealId, false), []];
      const next: Deal = { ...deal, brief: decodeBrief(value, env.now) };
      return [busy(withData(m, { deals: put(d.deals, next) }), 'prep:' + deal.id, false), [save('deals', next)]];
    }
  }
};
const aiFailed = (m: Model, tag: AiTag, error: string): Step => {
  if (tag.k === 'qualify' || tag.k === 'read' || tag.k === 'voice') {
    const call = m.data.calls[tag.callId];
    if (!call) return [m, []];
    const failed: Call = { ...call, status: { tag: 'error', message: error } };
    const [m2, more] = nextInQueue(withData(m, { calls: put(m.data.calls, failed) }));
    return [m2, [save('calls', failed), ...more]];
  }
  const key = tag.k === 'answer' ? 'ans:' + tag.id : tag.k === 'prep' ? 'prep:' + tag.dealId : tag.k;
  return [busy(m, key, false), [toast(error)]];
};

/** What a message leaves in the audit trail. Describes the act, never the content of a call. */
const auditOf = (m: Model, msg: Msg, env: Env): ReadonlyArray<readonly [string, string, string]> => {
  const d = m.data, n = (ids: readonly unknown[]): string => `${ids.length} call${ids.length === 1 ? '' : 's'}`;
  switch (msg.type) {
    case 'AddCalls': return msg.drafts.filter(o => !o.sample && cleanTranscript(o.text, o.name).length >= 200 && mayProcess(m.settings, { sample: false, demo: false, consent: o.consent })).map(o => ['call.added', o.title || o.name || 'Untitled call', o.consent ? consentLine(o.consent) : 'data protection mode off'] as const);
    case 'SetConsent': return consentValid(msg.consent) && d.calls[msg.callId] ? [['consent.recorded', msg.callId, consentLine(msg.consent)]] : [];
    case 'DeleteCall': return d.calls[msg.id] && !d.calls[msg.id]?.demo ? [['call.deleted', msg.id, '']] : [];
    case 'DeleteDeal': return d.deals[msg.id] && !d.deals[msg.id]?.demo ? [['deal.deleted', msg.id, n(dealCalls(d, msg.id))]] : [];
    case 'DeleteAll': return m.access.scope === 'team' && !m.access.owner ? [] : [['workspace.deleted', m.access.scope, '']];
    case 'Export': return [['export', msg.target.what, '']];
    case 'AddSources': return msg.docs.length ? [['sources.added', msg.docs.map(o => titleFromName(o.name)).join(', ').slice(0, 200), '']] : [];
    case 'RemoveSource': return d.sources[msg.id] ? [['source.removed', d.sources[msg.id]?.name ?? msg.id, '']] : [];
    case 'HandoverSent': return [['handover.sent-to-slack', msg.dealId, 'channel ' + msg.channel.id]];
    case 'CopyToTeam': return m.mode === 'cloud' ? [['workspace.copied-to-team', '', '']] : [];
    case 'SaveCompliance': return [['compliance.changed', '', Object.entries(msg.patch).filter(([k]) => k !== 'controller' && k !== 'contact').map(([k, v]) => `${k}=${String(v)}`).join('; ')]];
    case 'Purge': { const ids = values(d.calls).filter(c => expired(m.settings, c, env.today)); return ids.length ? [['retention.purged', '', n(ids)]] : []; }
    case 'EraseSubject': { const ids = values(d.calls).filter(c => !c.demo && mentions(c, msg.name)); return ids.length ? [['subject.erased', '', n(ids)]] : []; }
    default: return [];
  }
};
/** update = the state change, plus its lines in the audit trail. */
export const update = (m: Model, msg: Msg, env: Env): Step => {
  const events = m.mode === 'loading' ? [] : auditOf(m, msg, env), [next, cmds] = step(m, msg, env);
  if (!events.length) return [next, cmds];
  const entries: readonly AuditEntry[] = events.map(([action, ref, detail], i) => ({ id: env.ids[env.ids.length - 1 - i] ?? `a-${env.now}-${i}`, ts: env.now + i, by: m.access.me, action, ref, detail }));
  return [withData(next, { audit: entries.reduce(put, next.data.audit) }), [...cmds, ...entries.map(e => save('audit', e))]];
};
const step = (m: Model, msg: Msg, env: Env): Step => {
  const d = m.data;
  switch (msg.type) {
    case 'Loaded': {
      const settings: Settings = { ...defaultSettings, gdpr: env.eu ?? false, ...msg.settings };
      const loaded = normalize(msg.data);
      const empty = values(loaded.calls).length === 0 && values(loaded.deals).length === 0 && !settings.demoOff;
      const data = empty ? { ...loaded, ...buildDemo(env.now, env.today) } : loaded;
      return [{ mode: msg.mode, settings, data, demo: empty, access: msg.access ?? m.access, names: m.names, ui: { ...defaultUi, view: viewOfHash(msg.hash) ?? 'home' } }, []];
    }
    case 'Remote': {
      // A confirmed state of one list from the store: this person's other device, or a teammate.
      if (m.mode === 'loading') return [m, []];
      const local = keep(d[msg.list] as Rec<Entity>, e => !('demo' in e && e.demo));
      const running = msg.list === 'calls' ? keep(local as Rec<Call>, c => c.status.tag === 'analyzing') : {};
      const next = { ...(normalize({ [msg.list]: msg.items } as Partial<Data>)[msg.list] as Rec<Entity>), ...running };
      if (canon(next) === canon(local)) return [m, []];
      if (m.demo && Object.keys(next).length === 0) return [m, []];
      return [withData(withoutDemo(m), { [msg.list]: next } as Partial<Data>), []];
    }
    case 'Names': return [{ ...m, names: { ...m.names, ...msg.names } }, []];
    case 'SetScope': return msg.scope === m.access.scope || m.mode !== 'cloud' || m.ui.busy.scope ? [m, []] : [busy(m, 'scope', true), [{ type: 'Switch', scope: msg.scope }]];
    case 'CopyToTeam': return m.mode !== 'cloud' || m.ui.busy.copy ? [m, []] : [busy(m, 'copy', true), [{ type: 'CopyToTeam', data: withoutDemo(m).data, settings: m.settings }]];
    case 'Done': return [busy(m, msg.key, false), msg.text ? [toast(msg.text)] : []];
    case 'Go': {
      if (msg.view === 'review' && m.ui.view === 'review') return [m, []];
      if (msg.view === 'guide' && !m.settings.guideSeen) { const settings = { ...m.settings, guideSeen: true }, [next, cmds] = go({ ...m, settings }, 'guide', {}); return [next, [...cmds, { type: 'SaveSettings', settings }]]; }
      return go(m, msg.view, { callId: msg.callId ?? m.ui.callId, dealId: msg.dealId ?? m.ui.dealId });
    }
    case 'Ui': return [withUi(m, msg.patch), []];
    case 'AddCalls': {
      const base = withoutDemo(m);
      const folded = msg.drafts.reduce<{ m: Model; cmds: readonly Cmd[]; made: readonly Call[]; newDeal: string | null }>((acc, o, i) => {
        const text = cleanTranscript(o.text, o.name);
        if (text.length < 200) return { ...acc, cmds: [...acc.cmds, toast('That transcript is too short to analyze. Paste the full call.')] };
        if (!o.sample && values(acc.m.data.calls).some(c => !c.demo && c.transcript === text)) return { ...acc, cmds: [...acc.cmds, toast(`Already in Verbatim: ${o.title || o.name || 'this call'}. It was not added twice.`)] };
        if (!mayProcess(m.settings, { sample: !!o.sample, demo: false, consent: o.consent })) return { ...acc, cmds: [...acc.cmds, toast('The recording and data protection details are incomplete. The call was not added.')] };
        const named = o.own && o.dealName ? values(acc.m.data.deals).find(x => !x.demo && x.name.toLowerCase() === o.dealName.toLowerCase())?.id : undefined;
        const existing = acc.m.data.deals[o.dealId] ? o.dealId : named ?? (o.own ? null : acc.newDeal);
        const deal: Deal | null = existing ? null : { id: env.ids[2 * i] ?? `d-${env.now}-${i}`, name: o.dealName || (o.sample ? 'Northline Freight (sample)' : 'Untitled deal'), outcome: 'open', created: env.now + i, value: 0, hubspot: null, brief: null, demo: false };
        const call: Call = { id: env.ids[2 * i + 1] ?? `c-${env.now}-${i}`, title: o.title || o.name || 'Untitled call', autoTitle: !o.title, date: o.date || env.today, dealId: existing ?? deal?.id ?? '', source: o.source, transcript: text.slice(0, MAXT), clipped: text.length > MAXT, status: { tag: 'new' }, sample: !!o.sample, demo: false, created: env.now + i, analysis: null, ...(m.access.me ? { by: m.access.me } : {}), ...(o.consent ? { consent: { ...o.consent, by: m.access.me, ts: env.now } } : {}) };
        const data = { ...acc.m.data, calls: put(acc.m.data.calls, call), deals: deal ? put(acc.m.data.deals, deal) : acc.m.data.deals };
        return { m: { ...acc.m, data }, cmds: [...acc.cmds, ...(deal ? [save('deals', deal)] : []), save('calls', call)], made: [...acc.made, call], newDeal: acc.newDeal ?? deal?.id ?? null };
      }, { m: base, cmds: m.demo ? [{ type: 'SaveSettings', settings: base.settings }] : [], made: [], newDeal: null });
      const first = folded.made[0];
      if (!first) return [folded.m, folded.cmds];
      if (msg.analyze && folded.made.length === 1) {
        const [m2, nav] = go(folded.m, 'call', { callId: first.id });
        return [m2, [...folded.cmds, ...nav, { type: 'Dispatch', msg: { type: 'Analyze', callId: first.id } }]];
      }
      const [m2, nav] = go(folded.m, 'calls');
      const n = folded.made.length;
      return [m2, [...folded.cmds, ...nav, { type: 'Toast', text: `${n} call${n > 1 ? 's' : ''} added`, action: { label: 'Analyze now', msg: { type: 'AnalyzeAllNew' } } }]];
    }
    case 'Analyze': {
      const call = d.calls[msg.callId];
      if (!call || call.status.tag === 'analyzing') return [m, []];
      if (!mayProcess(m.settings, call)) return [m, [toast('Record the consent for this call before analyzing it.')]];
      /* Re-clean on every run, so calls stored before a cleaning rule existed benefit from it. */
      const next: Call = { ...call, transcript: cleanTranscript(call.transcript), status: { tag: 'analyzing', stage: 1 } };
      return [withData(m, { calls: put(d.calls, next) }), [{ type: 'Ai', prompt: promptQualify(m, next.transcript.slice(0, MAXT)), tier: 'complex', tag: { k: 'qualify', callId: call.id } }]];
    }
    case 'AnalyzeAllNew': return nextInQueue(withUi(m, { queue: values(d.calls).filter(c => (c.status.tag === 'new' || c.status.tag === 'error') && mayProcess(m.settings, c)).map(c => c.id) }));
    case 'AiDone': return msg.result.tag === 'ok' ? aiDone(m, msg.tag, msg.result.value, env) : aiFailed(m, msg.tag, msg.result.error);
    case 'HandoverSent': { const settings = { ...m.settings, slackChannel: msg.channel }; return [{ ...m, settings }, [{ type: 'SaveSettings', settings }]]; }
    case 'SetConsent': {
      const call = d.calls[msg.callId];
      if (!call || !consentValid(msg.consent)) return [m, [toast('The recording and data protection details are incomplete.')]];
      const next: Call = { ...call, consent: { ...msg.consent, by: m.access.me, ts: env.now } };
      return [withData(m, { calls: put(d.calls, next) }), [save('calls', next), toast('Consent recorded')]];
    }
    case 'SaveCompliance': { const settings = { ...m.settings, ...msg.patch }; return [{ ...m, settings }, [{ type: 'SaveSettings', settings }, toast('Saved')]]; }
    case 'Purge': return removeCalls(m, values(d.calls).filter(c => expired(m.settings, c, env.today)).map(c => c.id), 'past retention');
    case 'EraseSubject': return removeCalls(withUi(m, { subject: '' }), values(d.calls).filter(c => !c.demo && mentions(c, msg.name)).map(c => c.id), 'for this person');
    case 'DeleteCall': {
      const answers = unlinkQuestions(d.answers, msg.id);
      const [m2, nav] = go(withData(m, { calls: drop(d.calls, msg.id), answers }), 'calls');
      return [m2, [{ type: 'Remove', list: 'calls', id: msg.id }, ...diff('answers', d.answers, answers), ...nav]];
    }
    case 'DeleteDeal': {
      const gone = dealCalls(d, msg.id).map(c => c.id);
      const answers = gone.reduce(unlinkQuestions, d.answers);
      const [m2, nav] = go(withData(m, { deals: drop(d.deals, msg.id), calls: keep(d.calls, c => c.dealId !== msg.id), answers }), 'deals');
      return [m2, [{ type: 'Remove', list: 'deals', id: msg.id }, ...gone.map((id): Cmd => ({ type: 'Remove', list: 'calls', id })), ...diff('answers', d.answers, answers), ...nav]];
    }
    case 'SetItemState': {
      const call = d.calls[msg.callId], prev = findItem(call, msg.itemId);
      if (!call || !prev) return [m, []];
      const next = mapItem(call, msg.itemId, it => ({ ...it, state: msg.state, by: 'user' }));
      const undo: readonly Cmd[] = m.ui.view === 'review' && msg.state !== 'pending' ? [{ type: 'Toast', text: msg.state === 'accepted' ? 'Approved' : 'Rejected', action: { label: 'Undo', msg: { type: 'RestoreItem', callId: call.id, itemId: prev.id, state: prev.state, by: prev.by } } }] : [];
      return [withData(m, { calls: put(d.calls, next) }), [save('calls', next), ...undo]];
    }
    case 'RestoreItem': {
      const call = d.calls[msg.callId];
      if (!call) return [m, []];
      const next = mapItem(call, msg.itemId, it => ({ ...it, state: msg.state, by: msg.by }));
      return [withData(m, { calls: put(d.calls, next) }), [save('calls', next)]];
    }
    case 'EditItem': {
      const call = d.calls[msg.callId], prev = findItem(call, msg.itemId);
      if (!call || !prev) return [m, []];
      const score = prev.kind === 'meddpicc' ? (msg.score ?? prev.score) : null;
      const next = mapItem(call, msg.itemId, it => (it.kind === 'meddpicc' ? { ...it, text: msg.text, score: score ?? it.score, edited: true, state: 'accepted', by: 'user' } : { ...it, text: msg.text, edited: true, state: 'accepted', by: 'user' }));
      const c = correction(env, 0, { kind: prev.kind, key: prev.key, action: 'edit', before: { score: prev.kind === 'meddpicc' ? prev.score : null, text: prev.text }, after: { score, text: msg.text }, reason: msg.reason });
      const m2 = withUi(withData(m, { calls: put(d.calls, next), corrections: put(d.corrections, c) }), { edit: null });
      const undo: readonly Cmd[] = m.ui.view === 'review' ? [toast('Saved and approved')] : [];
      return [m2, [save('calls', next), save('corrections', c), ...undo]];
    }
    case 'RejectItem': {
      const call = d.calls[msg.callId], prev = findItem(call, msg.itemId);
      if (!call || !prev) return [m, []];
      const next = mapItem(call, msg.itemId, it => ({ ...it, state: 'rejected', by: 'user' }));
      const c = correction(env, 0, { kind: prev.kind, key: prev.key, action: 'reject', before: { score: prev.kind === 'meddpicc' ? prev.score : null, text: prev.text }, after: null, reason: msg.reason });
      return [withUi(withData(m, { calls: put(d.calls, next), corrections: put(d.corrections, c) }), { reject: null }), [save('calls', next), save('corrections', c)]];
    }
    case 'ApproveVerified': {
      const call = d.calls[msg.callId];
      if (!call?.analysis) return [m, []];
      const next: Call = { ...call, analysis: { ...call.analysis, items: call.analysis.items.map(it => (it.state === 'pending' && it.evidence.length > 0 && it.evidence.every(e => e.verified) ? { ...it, state: 'accepted', by: 'user' } : it)) } };
      return [withData(m, { calls: put(d.calls, next) }), [save('calls', next)]];
    }
    case 'SetAutonomy': {
      const settings = { ...m.settings, autonomy: msg.level };
      const calls = Object.fromEntries(Object.entries(d.calls).map(([k, c]) => [k, applyAutonomy(msg.level, c)]));
      const n = pendingCount(d) - pendingCount({ ...d, calls });
      return [{ ...withData(m, { calls }), settings }, [{ type: 'SaveSettings', settings }, ...diff('calls', d.calls, calls), toast(`${LEVELS[msg.level]} is on.${n ? ` ${n} waiting findings accepted.` : ''}`)]];
    }
    case 'SetOutcome': case 'SetDealValue': case 'LinkHubspot': {
      const deal = d.deals[msg.dealId];
      if (!deal) return [m, []];
      const next: Deal = msg.type === 'SetOutcome' ? { ...deal, outcome: msg.outcome } : msg.type === 'SetDealValue' ? { ...deal, value: msg.value } : { ...deal, hubspot: msg.link };
      return [withData(m, { deals: put(d.deals, next) }), [save('deals', next), ...(msg.type === 'LinkHubspot' && msg.link ? [toast('Linked to ' + msg.link.name)] : [])]];
    }
    case 'PrepCall': {
      const deal = d.deals[msg.dealId];
      return deal ? [busy(m, 'prep:' + deal.id, true), [{ type: 'Ai', prompt: promptPrep(m, deal, env.now), tier: 'complex', tag: { k: 'prep', dealId: deal.id } }]] : [m, []];
    }
    case 'AskCalls': {
      const parts = retrieve(d, msg.q, msg.dealId);
      return parts.length ? [busy(m, 'ask', true), [{ type: 'Ai', prompt: promptAsk(m, msg.q, parts), tier: 'complex', tag: { k: 'ask', q: msg.q, dealId: msg.dealId } }]] : [m, [toast('Add a call first.')]];
    }
    case 'DraftAnswer': {
      const a = d.answers[msg.id];
      return a ? [busy(m, 'ans:' + a.id, true), [{ type: 'Ai', prompt: promptAnswer(m, a), tier: 'default', tag: { k: 'answer', id: a.id } }]] : [m, []];
    }
    case 'SaveAnswer': {
      const a = d.answers[msg.id], text = msg.text.trim();
      if (!a) return [m, []];
      if (!text) return [m, [toast('Write or draft an answer first.')]];
      const lesson = a.answer && text !== a.answer ? [correction(env, 0, { kind: 'answer', key: a.question, action: 'edit', before: { text: a.answer }, after: { text }, reason: '' })] : [];
      const next: Answer = { ...a, answer: text, state: 'approved' };
      return [withData(m, { answers: put(d.answers, next), corrections: lesson.reduce(put, d.corrections) }), [save('answers', next), ...lesson.map(c => save('corrections', c))]];
    }
    case 'RemoveAnswer': return [withData(m, { answers: drop(d.answers, msg.id) }), [{ type: 'Remove', list: 'answers', id: msg.id }]];
    case 'Angles': return [busy(m, 'angles', true), [{ type: 'Ai', prompt: promptAngles(m), tier: 'default', tag: { k: 'angles' } }]];
    case 'ClearAngles': { const settings = { ...m.settings, angles: [] }; return [{ ...m, settings }, [{ type: 'SaveSettings', settings }]]; }
    case 'WriteCopy': return voiceAll(d).length ? [busy(m, 'copy', true), [{ type: 'Ai', prompt: promptCopy(m, msg.req), tier: 'default', tag: { k: 'copy', req: msg.req } }]] : [withUi(m, { copyPreset: null }), [toast('Analyze a call first. Copy is built from the customer voice bank.')]];
    case 'SortTopics': return unsorted(d).length ? [busy(m, 'topics', true), [{ type: 'Ai', prompt: promptTopics(m), tier: 'default', tag: { k: 'topics' } }]] : [m, [toast('Everything already has a subcategory.')]];
    case 'RenameTopic': {
      if (!msg.from || tidyTopic(msg.to) === msg.from) return [m, []];
      const out = renameTopic(d, msg.from, tidyTopic(msg.to));
      return [withUi(withData(m, out), { voiceTopic: 'all', ansTopic: 'all' }), [...diff('calls', d.calls, out.calls), ...diff('answers', d.answers, out.answers), toast(tidyTopic(msg.to) ? 'Subcategory updated everywhere.' : 'Subcategory removed.')]];
    }
    case 'Distill': return [busy(m, 'rules', true), [{ type: 'Ai', prompt: promptRules(m), tier: 'default', tag: { k: 'rules' } }]];
    case 'AddRule': { const r: Rule = { id: env.ids[0] ?? `r-${env.now}`, text: msg.text, on: true, source: 'manual', ts: env.now }; return [withData(m, { rules: put(d.rules, r) }), [save('rules', r)]]; }
    case 'ToggleRule': { const r = d.rules[msg.id]; if (!r) return [m, []]; const next = { ...r, on: msg.on }; return [withData(m, { rules: put(d.rules, next) }), [save('rules', next)]]; }
    case 'AddSources': {
      const made = msg.docs.reduce<readonly Source[]>((acc, o, i) => {
        const all = cleanSource(o.text), text = all.slice(0, SOURCE_MAX);
        return text.length < 40 || [...values(d.sources), ...acc].some(s => s.text === text) ? acc : [...acc, { id: env.ids[i] ?? `s-${env.now}-${i}`, name: titleFromName(o.name), kind: kindFromName(o.name), text, on: true, ts: env.now + i, by: m.access.me, cut: all.length > SOURCE_MAX }];
      }, []);
      const skipped = msg.docs.length - made.length, next = withData(m, { sources: made.reduce(put, d.sources) });
      const note = !made.length ? 'Nothing added. The files were empty or already here.' : `${made.length} document${made.length === 1 ? '' : 's'} added.${skipped ? ` ${skipped} skipped (empty or already here).` : ''}${made.some(s => s.cut) ? ' One was longer than Verbatim keeps and was cut at the end.' : ''}${sourcesCut(next.data) ? ' Together they are more than one request reads. See the list.' : ''}`;
      return [next, [...made.map(s => save('sources', s)), toast(note)]];
    }
    case 'SetSource': { const s = d.sources[msg.id]; if (!s) return [m, []]; const next = { ...s, ...msg.patch }; return [withData(m, { sources: put(d.sources, next) }), [save('sources', next)]]; }
    case 'RemoveSource': return [withData(m, { sources: drop(d.sources, msg.id) }), [{ type: 'Remove', list: 'sources', id: msg.id }]];
    case 'RemoveRule': return [withData(m, { rules: drop(d.rules, msg.id) }), [{ type: 'Remove', list: 'rules', id: msg.id }]];
    case 'SaveSetup': { const settings = { ...m.settings, company: msg.company.trim(), outLang: msg.outLang }; return [{ ...m, settings }, [{ type: 'SaveSettings', settings }, toast('Saved')]]; }
    case 'ClearDemo': { const m2 = withoutDemo(m); return [m2, [{ type: 'SaveSettings', settings: m2.settings }]]; }
    case 'DeleteAll': {
      if (m.access.scope === 'team' && !m.access.owner) return [m, [toast('Only the owner of this app can delete the team workspace.')]];
      const removals = LISTS.filter(l => l !== 'audit').flatMap(l => Object.keys(d[l]).map((id): Cmd => ({ type: 'Remove', list: l, id })));
      const settings = { ...m.settings, angles: [] };
      const [m2, nav] = go({ ...m, data: { ...emptyData, audit: d.audit }, settings, demo: false }, 'home', { copyOut: null, ask: null });
      return [m2, [...removals, { type: 'SaveSettings', settings }, ...nav]];
    }
    case 'Restore': {
      const p = obj(msg.payload);
      const incoming = Object.fromEntries(LISTS.map(l => [l, keep(obj(p[l]) as Rec<Entity>, x => !!x && typeof x === 'object' && 'id' in x)])) as unknown as Data;
      const [loaded] = update({ ...m, data: emptyData }, { type: 'Loaded', mode: m.mode === 'cloud' ? 'cloud' : 'local', settings: { ...m.settings, ...obj(p.settings), demoOff: true }, data: incoming, hash: m.ui.view }, env);
      const merged = Object.fromEntries(LISTS.map(l => [l, { ...withoutDemo(m).data[l], ...loaded.data[l] }])) as unknown as Data;
      const n = LISTS.reduce((a, l) => a + Object.keys(loaded.data[l]).length, 0);
      return n === 0 ? [m, [toast('That file is not a Verbatim export.')]] : [{ ...m, demo: false, settings: loaded.settings, data: merged }, [...LISTS.flatMap(l => values(loaded.data[l] as Rec<Entity>).map(x => save(l, x))), { type: 'SaveSettings', settings: loaded.settings }, toast(`${n} items restored`)]];
    }
    case 'Export': {
      const t = msg.target, file = (name: string, data: string): Step => [m, [{ type: 'SaveFile', name, data }]];
      if (t.what === 'deal' || t.what === 'brief' || t.what === 'handover') {
        const deal = d.deals[t.dealId];
        if (deal && t.what === 'handover') return file(safeName(deal.name) + ' handover.pdf', pdf(handoverBlocks(handover(d, deal)), `Handover: ${deal.name}, made with Verbatim on ${env.today}`));
        return deal ? (t.what === 'deal' ? file(safeName(deal.name) + ' MEDDPICC.md', dealMarkdown(d, deal)) : file(safeName(deal.name) + ' call brief.md', briefMarkdown(deal))) : [m, []];
      }
      switch (t.what) {
        case 'pipeline': return file(`pipeline-review-${env.today}.md`, pipelineMarkdown(d, env.today, env.now));
        case 'faq': return file('faq.md', faqMarkdown(d));
        case 'faqpage': return file('faq.html', faqHtml(d, m.settings.company));
        case 'training': return file('training-data.json', trainingJson(d));
        case 'voice': return file('customer-voice.csv', voiceCsv(d));
        case 'audit': return file(`audit-trail-${env.today}.csv`, 'time,person,action,reference,detail\n' + [...values(d.audit)].sort((a, b) => a.ts - b.ts).map(e => [new Date(e.ts).toISOString(), e.by, e.action, e.ref, e.detail].map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n'));
        case 'all': return file('verbatim-export.json', JSON.stringify({ settings: m.settings, ...Object.fromEntries(LISTS.map(l => [l, keep(d[l] as Rec<Entity>, e => !('demo' in e && e.demo))])) }, null, 1));
      }
    }
    // eslint-disable-next-line no-fallthrough
    case 'Note': return [m, [toast(msg.text)]];
  }
};
