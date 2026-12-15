import type { Rec, Result } from './fp';

export const KEYS = ['metrics', 'economic_buyer', 'decision_criteria', 'decision_process', 'paper_process', 'identify_pain', 'champion', 'competition'] as const;
export type Key = (typeof KEYS)[number];

/** side is worked out in code: where the quote sits in the transcript decides the speaker, and the speaker map decides the side. */
export type Side = 'buyer' | 'seller' | 'unknown';
export interface Speaker { readonly label: string; readonly name: string; readonly side: Side }
export interface Promised { readonly promise: string; readonly quote: string; readonly speaker: string; readonly due: string }
export type SourceKind = 'transcript' | 'notes' | 'report';
export interface Evidence { readonly quote: string; readonly speaker: string; readonly verified: boolean; readonly side?: Side; readonly tag?: 'change' | 'sustain'; readonly callId?: string }
export type ReviewState = 'pending' | 'accepted' | 'rejected';

interface ItemBase { readonly id: string; readonly text: string; readonly evidence: readonly Evidence[]; readonly confidence: number; readonly state: ReviewState; readonly by: 'user' | 'auto' | null; readonly edited?: boolean }
export type Item =
  | (ItemBase & { readonly kind: 'meddpicc'; readonly key: Key; readonly score: number; readonly gap: string;
      /** The seller's own question about this element, found in the transcript. null: looked for, none found. Absent: the call was analyzed before this was tracked. */
      readonly asked?: Evidence | null })
  | (ItemBase & { readonly kind: 'style'; readonly key: 'style'; readonly meta: Rec<string>; readonly mirror: readonly string[] })
  | (ItemBase & { readonly kind: 'driver'; readonly key: string; readonly use: string })
  | (ItemBase & { readonly kind: 'commitment'; readonly key: string; readonly hedging: string });
export type Meddpicc = Extract<Item, { kind: 'meddpicc' }>;

export interface VoicePhrase { readonly phrase: string; readonly english: string; readonly category: string; readonly speaker: string; readonly verified: boolean;
  /** Subcategory learned from this workspace's calls, e.g. "Route planning". Empty until sorted. */
  readonly topic?: string }
export interface Participant { readonly name: string; readonly role: string; readonly side: string }
export interface NextStep { readonly owner: string; readonly action: string; readonly due: string }
export interface Analysis {
  readonly summary: string; readonly call_type: string; readonly language: string;
  readonly participants: readonly Participant[]; readonly next_steps: readonly NextStep[];
  readonly risks: readonly string[]; readonly competitors: readonly string[];
  /** Who is behind each speaker label, and what kind of text this is. Absent on analyses made before these existed. */
  readonly speakers?: readonly Speaker[]; readonly source_kind?: SourceKind;
  /** What the seller's side committed to on the call. Each rests on a quote found in the transcript that the buyer did not say. */
  readonly promises?: readonly Promised[];
  readonly items: readonly Item[]; readonly voice: readonly VoicePhrase[]; readonly voiceDropped: number;
}

export type CallStatus = { readonly tag: 'new' } | { readonly tag: 'analyzing'; readonly stage: 1 | 2 | 3 } | { readonly tag: 'done' } | { readonly tag: 'error'; readonly message: string };
export interface Call {
  readonly id: string; readonly title: string; readonly autoTitle: boolean; readonly date: string; readonly dealId: string;
  readonly source: string; readonly transcript: string; readonly clipped: boolean; readonly status: CallStatus;
  readonly sample: boolean; readonly demo: boolean; readonly created: number; readonly analysis: Analysis | null;
  /** Id of the person who added the call. Names are resolved at render time and never stored. */
  readonly by?: string;
  /** The data protection record for this call. Required before storing or analyzing when data protection mode is on. */
  readonly consent?: Consent;
}
/** What the person adding a call confirmed, when, and who they are (an id, never a name). */
export interface Consent { readonly recording: 'all-agreed' | 'notes'; readonly method: string; readonly informed: boolean; readonly noSpecial: boolean; readonly note: string; readonly by: string; readonly ts: number }
/** One line of the audit trail. Holds what happened, never call content. */
export interface AuditEntry { readonly id: string; readonly ts: number; readonly by: string; readonly action: string; readonly ref: string; readonly detail: string }
export interface Brief {
  readonly ts: number; readonly objective: string; readonly opening: string;
  readonly questions: ReadonlyArray<{ readonly ask: string; readonly why: string }>;
  readonly objections: ReadonlyArray<{ readonly objection: string; readonly response: string }>;
  readonly proof: readonly string[]; readonly watch: readonly string[];
}
export type Outcome = 'open' | 'won' | 'lost';
export interface Deal { readonly id: string; readonly name: string; readonly outcome: Outcome; readonly created: number; readonly value: number; readonly hubspot: { readonly id: string; readonly name: string } | null; readonly brief: Brief | null; readonly demo: boolean }
export interface Verbatim { readonly quote: string; readonly callId: string; readonly verified: boolean }
export interface Answer { readonly id: string; readonly question: string; readonly category: string; readonly verbatims: readonly Verbatim[]; readonly answer: string; readonly needs: readonly string[]; readonly state: 'draft' | 'approved'; readonly created: number; readonly demo: boolean; readonly topic?: string }
/** What a reference document is about. */
export type SourceKind2 = 'messaging' | 'positioning' | 'product' | 'pricing' | 'proof' | 'voice' | 'other';
/** A reference document the seller added: what answers, copy and call preparation may draw facts from. */
export interface Source { readonly id: string; readonly name: string; readonly kind: SourceKind2; readonly text: string; readonly on: boolean; readonly ts: number; readonly by: string; readonly cut: boolean }
export interface Rule { readonly id: string; readonly text: string; readonly on: boolean; readonly source: 'learned' | 'manual'; readonly ts: number }
export interface Correction { readonly id: string; readonly ts: number; readonly kind: string; readonly key: string; readonly action: 'edit' | 'reject'; readonly before: unknown; readonly after: unknown; readonly reason: string; readonly distilled: boolean }
export interface CopyDraft { readonly id: string; readonly ts: number; readonly asset: string; readonly dealId: string; readonly lang: string; readonly brief: string; readonly text: string; readonly mirrored: readonly string[] }
export interface Ask { readonly id: string; readonly ts: number; readonly q: string; readonly dealId: string; readonly found: boolean; readonly answer: string; readonly evidence: readonly Evidence[] }
export interface Angle { readonly title: string; readonly format: string; readonly answers_question: string; readonly hook: string }

export type Autonomy = 0 | 1 | 2;
export interface Settings { readonly autonomy: Autonomy; readonly company: string; readonly outLang: string; readonly angles: readonly Angle[]; readonly demoOff: boolean;
  /** Data protection mode (GDPR): consent gate, retention, notice. On by default for European users. */
  readonly gdpr: boolean; readonly retentionMonths: number; readonly controller: string; readonly contact: string;
  /** Whether calls get a behavioral read of the buyer. */
  readonly behavior: boolean;
  /** Whether the person has opened the guide. Until then Home points to it. */
  readonly guideSeen: boolean;
  /** The Slack channel the last handover went to, offered again next time. */
  readonly slackChannel: { readonly id: string; readonly name: string } | null }

export interface Data {
  readonly deals: Rec<Deal>; readonly calls: Rec<Call>; readonly answers: Rec<Answer>; readonly rules: Rec<Rule>;
  readonly corrections: Rec<Correction>; readonly copy: Rec<CopyDraft>; readonly asks: Rec<Ask>; readonly audit: Rec<AuditEntry>; readonly sources: Rec<Source>;
}
export const LISTS = ['deals', 'calls', 'answers', 'rules', 'corrections', 'copy', 'asks', 'audit', 'sources'] as const;
export type ListName = (typeof LISTS)[number];
export type Entity = Deal | Call | Answer | Rule | Correction | CopyDraft | Ask | AuditEntry | Source;

export type View = 'home' | 'calls' | 'review' | 'call' | 'deals' | 'deal' | 'voice' | 'answers' | 'copy' | 'learning' | 'guide' | 'setup';
export interface CopyRequest { readonly asset: string; readonly dealId: string; readonly lang: string; readonly brief: string; readonly prev?: string; readonly feedback?: string }
export interface Ui {
  readonly view: View; readonly callId: string | null; readonly dealId: string | null;
  readonly edit: string | null; readonly reject: string | null; readonly skip: number; readonly revTotal: number;
  readonly voiceCat: string; readonly voiceDeal: string; readonly ansCat: string; readonly voiceTopic: string; readonly ansTopic: string;
  readonly copyOut: string | null; readonly copyPreset: { readonly asset: string; readonly dealId: string } | null;
  readonly ask: string | null; readonly tab: string; readonly callFilter: string; readonly showGrid: boolean; readonly subject: string; readonly busy: Rec<true>; readonly queue: readonly string[];
}
/** Which workspace is open: the person's private one, or the one shared by everyone with Contributor access. */
export type Scope = 'me' | 'team';
export interface Access { readonly scope: Scope; readonly me: string; readonly canWrite: boolean; readonly owner: boolean }
export interface Model { readonly mode: 'loading' | 'cloud' | 'local'; readonly settings: Settings; readonly data: Data; readonly ui: Ui; readonly demo: boolean; readonly access: Access; readonly names: Rec<string> }

/** What an AI call was for. The answer comes back carrying this tag. */
export type AiTag =
  | { readonly k: 'qualify'; readonly callId: string }
  | { readonly k: 'read'; readonly callId: string; readonly a: unknown }
  | { readonly k: 'voice'; readonly callId: string; readonly a: unknown; readonly b: unknown }
  | { readonly k: 'answer'; readonly id: string }
  | { readonly k: 'copy'; readonly req: CopyRequest }
  | { readonly k: 'rules' }
  | { readonly k: 'topics' }
  | { readonly k: 'angles' }
  | { readonly k: 'ask'; readonly q: string; readonly dealId: string }
  | { readonly k: 'prep'; readonly dealId: string };

export interface CallDraft { readonly dealId: string; readonly dealName: string; readonly date: string; readonly title: string; readonly text: string; readonly name?: string; readonly consent?: Consent; /** True when the deal is taken from the file name: the call joins a deal of that name or starts one. */ readonly own?: boolean; readonly source: string; readonly sample?: boolean }
export type ExportWhat = { readonly what: 'deal' | 'brief' | 'handover'; readonly dealId: string } | { readonly what: 'pipeline' | 'faq' | 'faqpage' | 'training' | 'voice' | 'all' | 'audit' };

/** Every way the model can change. */
export type Msg =
  | { readonly type: 'Loaded'; readonly mode: 'cloud' | 'local'; readonly settings: Partial<Settings>; readonly data: Partial<Data>; readonly hash: string; readonly access?: Access }
  | { readonly type: 'Remote'; readonly list: ListName; readonly items: Rec<unknown> }
  | { readonly type: 'Names'; readonly names: Rec<string> }
  | { readonly type: 'SetScope'; readonly scope: Scope }
  | { readonly type: 'CopyToTeam' }
  | { readonly type: 'HandoverSent'; readonly dealId: string; readonly channel: { readonly id: string; readonly name: string } }
  | { readonly type: 'SetConsent'; readonly callId: string; readonly consent: Consent }
  | { readonly type: 'SaveCompliance'; readonly patch: Partial<Settings> }
  | { readonly type: 'Purge' }
  | { readonly type: 'EraseSubject'; readonly name: string }
  | { readonly type: 'Done'; readonly key: string; readonly text?: string }
  | { readonly type: 'Go'; readonly view: View; readonly callId?: string; readonly dealId?: string }
  | { readonly type: 'Ui'; readonly patch: Partial<Ui> }
  | { readonly type: 'AddCalls'; readonly drafts: readonly CallDraft[]; readonly analyze: boolean }
  | { readonly type: 'Analyze'; readonly callId: string }
  | { readonly type: 'AnalyzeAllNew' }
  | { readonly type: 'AiDone'; readonly tag: AiTag; readonly result: Result<unknown> }
  | { readonly type: 'DeleteCall'; readonly id: string }
  | { readonly type: 'DeleteDeal'; readonly id: string }
  | { readonly type: 'SetItemState'; readonly callId: string; readonly itemId: string; readonly state: ReviewState }
  | { readonly type: 'RestoreItem'; readonly callId: string; readonly itemId: string; readonly state: ReviewState; readonly by: Item['by'] }
  | { readonly type: 'EditItem'; readonly callId: string; readonly itemId: string; readonly text: string; readonly score: number | null; readonly reason: string }
  | { readonly type: 'RejectItem'; readonly callId: string; readonly itemId: string; readonly reason: string }
  | { readonly type: 'ApproveVerified'; readonly callId: string }
  | { readonly type: 'SetAutonomy'; readonly level: Autonomy }
  | { readonly type: 'SetOutcome'; readonly dealId: string; readonly outcome: Outcome }
  | { readonly type: 'SetDealValue'; readonly dealId: string; readonly value: number }
  | { readonly type: 'LinkHubspot'; readonly dealId: string; readonly link: Deal['hubspot'] }
  | { readonly type: 'PrepCall'; readonly dealId: string }
  | { readonly type: 'AskCalls'; readonly q: string; readonly dealId: string }
  | { readonly type: 'DraftAnswer'; readonly id: string }
  | { readonly type: 'SaveAnswer'; readonly id: string; readonly text: string }
  | { readonly type: 'RemoveAnswer'; readonly id: string }
  | { readonly type: 'Angles' }
  | { readonly type: 'ClearAngles' }
  | { readonly type: 'WriteCopy'; readonly req: CopyRequest }
  | { readonly type: 'Distill' }
  | { readonly type: 'AddRule'; readonly text: string }
  | { readonly type: 'SortTopics' }
  | { readonly type: 'RenameTopic'; readonly from: string; readonly to: string }
  | { readonly type: 'AddSources'; readonly docs: ReadonlyArray<{ readonly name: string; readonly text: string }> }
  | { readonly type: 'SetSource'; readonly id: string; readonly patch: { readonly on?: boolean; readonly kind?: SourceKind2 } }
  | { readonly type: 'RemoveSource'; readonly id: string }
  | { readonly type: 'ToggleRule'; readonly id: string; readonly on: boolean }
  | { readonly type: 'RemoveRule'; readonly id: string }
  | { readonly type: 'SaveSetup'; readonly company: string; readonly outLang: string }
  | { readonly type: 'ClearDemo' }
  | { readonly type: 'DeleteAll' }
  | { readonly type: 'Restore'; readonly payload: unknown }
  | { readonly type: 'Export'; readonly target: ExportWhat }
  | { readonly type: 'Note'; readonly text: string };

/** Effects, described as data. Only the shell runs them. */
export type Cmd =
  | { readonly type: 'Save'; readonly list: ListName; readonly item: Entity }
  | { readonly type: 'Remove'; readonly list: ListName; readonly id: string }
  | { readonly type: 'SaveSettings'; readonly settings: Settings }
  | { readonly type: 'Ai'; readonly prompt: string; readonly tier: 'default' | 'complex'; readonly tag: AiTag }
  | { readonly type: 'Toast'; readonly text: string; readonly action?: { readonly label: string; readonly msg: Msg } }
  | { readonly type: 'SaveFile'; readonly name: string; readonly data: string }
  | { readonly type: 'SetHash'; readonly hash: string }
  | { readonly type: 'ScrollTop' }
  | { readonly type: 'Dispatch'; readonly msg: Msg }
  | { readonly type: 'Switch'; readonly scope: Scope }
  | { readonly type: 'CopyToTeam'; readonly data: Data; readonly settings: Settings };

/** Impure inputs, supplied by the shell so update stays pure. */
export interface Env { readonly now: number; readonly today: string; readonly ids: readonly string[]; /** True when the device is set to a European time zone. Decides the default of data protection mode. */ readonly eu?: boolean }

export const LABELS: Readonly<Record<Key, string>> = { metrics: 'Metrics', economic_buyer: 'Economic buyer', decision_criteria: 'Decision criteria', decision_process: 'Decision process', paper_process: 'Paper process', identify_pain: 'Identified pain', champion: 'Champion', competition: 'Competition' };
export const SHORT: Readonly<Record<Key, string>> = { metrics: 'Metrics', economic_buyer: 'Buyer', decision_criteria: 'Criteria', decision_process: 'Process', paper_process: 'Paper', identify_pain: 'Pain', champion: 'Champion', competition: 'Rivals' };
export const HELP: Readonly<Record<Key, string>> = { metrics: 'The number the buyer wants to move.', economic_buyer: 'Who signs and controls the budget.', decision_criteria: 'What they will judge options by.', decision_process: 'The steps and people between now and yes.', paper_process: 'Legal, security and procurement steps.', identify_pain: 'The problem that makes them act.', champion: 'Who sells for you when you are not in the room.', competition: 'Other vendors, in-house builds, or doing nothing.' };
export const SCORE_WORD = ['Not discussed', 'Hinted', 'Buyer stated', 'Stated with specifics'] as const;
export const ASSETS = ['Follow-up email after this call', 'Cold email to a similar buyer', 'LinkedIn post', 'Landing page section', 'Objection reply', 'Call opener for the next meeting'] as const;
export const LEVELS = ['Review all', 'Auto if verified', 'Full auto'] as const;
export const MAXT = 150000;
