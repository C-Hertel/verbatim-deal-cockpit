/** Turns untrusted model output into verified domain values. Pure and total: bad input degrades, never throws. */
import { tidyTopic } from './topics';
import { arr, clamp, keep, num, obj, put, Rec, str, values } from './fp';
import { Analysis, Answer, Autonomy, Brief, Call, Evidence, Item, KEYS, Promised, Side, SourceKind, Speaker, Verbatim } from './types';
import { buildIndex, locateIn, makeVerifier, norm, speakerAt } from './verify';

/** Looks a quote up in the transcript. The speaker is read from the line it was found on, so the model cannot attribute a seller's sentence to the buyer. */
type Reader = (quote: string, claimed: string) => { readonly verified: boolean; readonly speaker: string; readonly side: Side };
const side = (x: string): Side => (x === 'buyer' || x === 'seller' ? x : 'unknown');
const makeReader = (transcript: string, speakers: readonly Speaker[]): Reader => {
  const index = buildIndex(transcript), sides = new Map(speakers.flatMap(s => [[norm(s.label), s.side] as const, ...(s.name ? [[norm(s.name), s.side] as const] : [])]));
  return (quote, claimed) => { const loc = locateIn(index, quote), speaker = (loc ? speakerAt(transcript, loc[0]) : '') || claimed; return { verified: !!loc, speaker, side: sides.get(norm(speaker)) ?? 'unknown' }; };
};
const evidence = (read: Reader, list: unknown, tag?: Evidence['tag']): readonly Evidence[] =>
  arr(list).map(obj).filter(e => str(e.quote)).slice(0, 3).map(e => ({ quote: str(e.quote), ...read(str(e.quote), str(e.speaker)), ...(tag ? { tag } : {}) }));
const conf = (x: unknown): number => clamp(0, 1, num(x));

/** ids: one per review item, at least 15. */
export const buildAnalysis = (rawA: unknown, rawB: unknown, transcript: string, ids: readonly string[]): Analysis => {
  const a = obj(rawA), b = obj(rawB), med = obj(a.meddpicc), found = makeVerifier(transcript);
  const speakers: readonly Speaker[] = arr(a.speakers).slice(0, 20).map(obj).map(s => ({ label: str(s.label).trim(), name: str(s.name).trim(), side: side(str(s.side)) })).filter(s => s.label);
  const kind = str(a.source_kind), source_kind: SourceKind = kind === 'notes' || kind === 'report' ? kind : 'transcript';
  const ok = makeReader(transcript, speakers);
  /* A promise is the mirror of a buyer statement: it counts only with a quote that is in the transcript and that the buyer did not say. */
  const promises: readonly Promised[] = arr(a.promises).slice(0, 12).map(obj).filter(p => str(p.promise) && str(p.quote)).flatMap(p => { const r = ok(str(p.quote), str(p.speaker)); return r.verified && r.side !== 'buyer' ? [{ promise: str(p.promise), quote: str(p.quote), speaker: r.speaker, due: str(p.due) }] : []; });
  const pending = { state: 'pending', by: null } as const;
  const id = (i: number): string => ids[i] ?? `item-${i}`;
  const meddpicc: readonly Item[] = KEYS.map((key, i) => {
    const m = obj(med[key]), ev = evidence(ok, m.evidence), claimed = clamp(0, 3, Math.round(num(m.score)));
    /* A buyer statement needs a quote that exists. Without one the score cannot exceed "hinted". */
    /* It also has to be the buyer's sentence: a verified quote from the seller's side proves only that the seller said it. */
    const score = claimed > 1 && !ev.some(e => e.verified && e.side !== 'seller') ? 1 : claimed;
    /* Whether the seller asked: counts only with a question that is in the transcript and that the buyer's side did not say. */
    const q = obj(m.asked), probe = str(q.quote) ? { quote: str(q.quote), ...ok(str(q.quote), str(q.speaker)) } : null, asked = probe && probe.verified && probe.side !== 'buyer' ? probe : null;
    return { id: id(i), kind: 'meddpicc', key, score, text: str(m.finding), gap: str(m.gap_question), evidence: ev, confidence: conf(m.confidence), asked, ...pending };
  });
  const st = obj(b.style), cm = obj(b.commitment);
  const style: Item = { id: id(8), kind: 'style', key: 'style', text: str(st.read), meta: keep({ Pace: str(st.pace), 'Detail need': str(st.detail_need), 'Risk posture': str(st.risk_posture), 'Decision mode': str(st.decision_mode) }, v => v !== ''), mirror: arr(st.mirror).map(str).filter(Boolean), evidence: evidence(ok, st.evidence), confidence: conf(st.confidence), ...pending };
  const drivers: readonly Item[] = arr(b.drivers).slice(0, 5).map(obj).map((d, i) => ({ id: id(9 + i), kind: 'driver', key: str(d.driver) || 'driver', text: str(d.read), use: str(d.how_to_use), evidence: evidence(ok, d.evidence), confidence: conf(d.confidence), ...pending }));
  const commitment: Item = { id: id(14), kind: 'commitment', key: str(cm.level) || 'mixed', text: str(cm.read), hedging: str(cm.hedging), evidence: [...evidence(ok, cm.change_talk, 'change'), ...evidence(ok, cm.sustain_talk, 'sustain')], confidence: conf(cm.confidence), ...pending };
  const voice = arr(b.voice).map(obj).filter(v => str(v.phrase)).map(v => ({ phrase: str(v.phrase), english: str(v.english), category: str(v.category) || 'term', topic: tidyTopic(str(v.topic)), ...(r => ({ speaker: r.speaker, verified: r.verified && r.side !== 'seller' }))(ok(str(v.phrase), str(v.speaker))) }));
  return {
    summary: str(a.summary), call_type: str(a.call_type) || 'other', language: str(a.language),
    participants: arr(a.participants).slice(0, 12).map(obj).map(p => ({ name: str(p.name), role: str(p.role), side: str(p.side) })),
    next_steps: arr(a.next_steps).slice(0, 10).map(obj).map(n => ({ owner: str(n.owner), action: str(n.action), due: str(n.due) })),
    risks: arr(a.risks).map(str).filter(Boolean).slice(0, 8),
    competitors: arr(a.competitors_named).map(str).filter(x => x && found(x)).slice(0, 8), speakers, source_kind, promises,
    /* No buyer read was made (the step is switched off or returned nothing): leave those cards out instead of showing empty ones. */
    items: [...meddpicc, ...(style.text || style.evidence.length ? [style] : []), ...drivers, ...(commitment.text || commitment.evidence.length ? [commitment] : [])], voice, voiceDropped: voice.filter(v => !v.verified).length,
  };
};

/** What the autonomy level accepts without a human. Never touches a human decision. */
export const applyAutonomy = (level: Autonomy, call: Call): Call => {
  if (!call.analysis) return call;
  const auto = (it: Item): boolean => {
    if (it.state !== 'pending' || it.by === 'user') return false;
    const solid = it.confidence >= 0.75 && it.evidence.length > 0 && it.evidence.every(e => e.verified);
    const nothingClaimed = it.kind === 'meddpicc' && it.score === 0;
    return level === 2 || (level === 1 && (solid || nothingClaimed));
  };
  return { ...call, analysis: { ...call.analysis, items: call.analysis.items.map(it => (auto(it) ? { ...it, state: 'accepted', by: 'auto' } : it)) } };
};

/** Remove one call's question wordings. Entries left with no wording and no answer disappear. */
export const unlinkQuestions = (answers: Rec<Answer>, callId: string): Rec<Answer> =>
  keep(Object.fromEntries(Object.entries(answers).map(([k, a]) => [k, { ...a, verbatims: a.verbatims.filter(v => v.callId !== callId) }])), a => a.verbatims.length > 0 || a.answer !== '');

/** Fold a call's questions into the library: match an existing canonical question or open a new entry. */
export const mergeQuestions = (answers: Rec<Answer>, call: Call, rawQuestions: unknown, ids: readonly string[], now: number): Rec<Answer> => {
  const ok = makeVerifier(call.transcript);
  return arr(rawQuestions).map(obj).filter(q => str(q.verbatim) && str(q.normalized)).reduce<Rec<Answer>>((lib, q, i) => {
    const verbatim: Verbatim = { quote: str(q.verbatim), callId: call.id, verified: ok(str(q.verbatim)) };
    const hit = lib[str(q.match_id)] ?? values(lib).find(x => norm(x.question) === norm(str(q.normalized)));
    const base: Answer = hit ?? { id: ids[i] ?? `q-${now}-${i}`, question: str(q.normalized), category: str(q.category) || 'other', topic: tidyTopic(str(q.topic)), verbatims: [], answer: '', needs: [], state: 'draft', created: now, demo: call.demo };
    return put(lib, { ...base, verbatims: [...base.verbatims, verbatim] });
  }, unlinkQuestions(answers, call.id));
};

export const decodeBrief = (raw: unknown, now: number): Brief => {
  const r = obj(raw);
  return {
    ts: now, objective: str(r.objective), opening: str(r.opening_line),
    questions: arr(r.questions).slice(0, 8).map(obj).map(q => ({ ask: str(q.ask), why: str(q.why) })).filter(q => q.ask),
    objections: arr(r.objections).slice(0, 5).map(obj).map(o => ({ objection: str(o.objection), response: str(o.response) })).filter(o => o.objection),
    proof: arr(r.proof_to_bring).map(str).filter(Boolean).slice(0, 5), watch: arr(r.watch_for).map(str).filter(Boolean).slice(0, 5),
  };
};

/** Data saved by earlier versions used a plain string for the call status. */
export const decodeCall = (raw: unknown): Call | null => {
  const c = obj(raw);
  if (!str(c.id) || !str(c.transcript)) return null;
  const s = c.status, tag = typeof s === 'string' ? s : str(obj(s).tag);
  const status: Call['status'] = tag === 'done' ? { tag: 'done' } : tag === 'error' ? { tag: 'error', message: str(c.error) || str(obj(s).message) } : { tag: 'new' };
  return { ...(c as unknown as Call), autoTitle: !!c.autoTitle, clipped: !!c.clipped, sample: !!c.sample, demo: !!c.demo, status, analysis: (c.analysis as Analysis | undefined) ?? null };
};
