/** A fictional deal shown in an empty workspace. Built through the same verification path as real calls. Pure. */
import { buildAnalysis } from './analysis';
import { Rec } from './fp';
import { Answer, Call, Deal } from './types';
import { makeVerifier } from './verify';

export const SAMPLE = `Sample call. Fictional people and company.
Mara (Seller): Thanks for making time, Jonas. Last week you said dispatch planning is eating your mornings. Where does it hurt most?
Jonas Reuter (Head of Operations, Northline Freight): Honestly, we are flying blind until ten o'clock. Three planners rebuild the same routes by hand every morning, and if one of them is sick the whole day slips.
Mara (Seller): What does a slipped day cost you?
Jonas Reuter: We counted it in March. Late departures cost us about 14,000 euros a month in penalties, and that is before overtime.
Mara (Seller): Who else feels that?
Jonas Reuter: Our CFO, Petra Lang. She signs anything above 50,000, and she has made penalties her topic for this year. I can get you in front of her, but she will ask what happens to our data.
Mara (Seller): Fair. What would she need to see?
Jonas Reuter: A pilot on one depot with real numbers. And where is the data hosted? Legal will not let anything leave the EU.
Mara (Seller): Hosting is in Frankfurt. How do you usually buy software like this?
Jonas Reuter: IT security review first, that takes about three weeks, then procurement wants two comparable offers. We are also looking at RouteGrid, mainly because our sister company uses them.
Mara (Seller): What do you like about them?
Jonas Reuter: Nothing special, to be honest. It is the safe choice. Nobody gets fired for picking what the group already runs.
Mara (Seller): And if you do nothing this year?
Jonas Reuter: Then I explain the same penalties to Petra in December. I do not want that conversation again. But I have to be careful, we burned a lot of goodwill with the last rollout that never got adopted.
Mara (Seller): What went wrong there?
Jonas Reuter: The planners never trusted it. If my planners do not trust the routes, it is dead on arrival. How long until a planner can work with your tool without calling support?
Mara (Seller): Most teams are independent within two weeks.
Jonas Reuter: Hm. Maybe. I would want to talk to someone who has done it at our size. Can you give me a reference in freight, not parcel?
Mara (Seller): Yes. I will send two this week.
Jonas Reuter: Good. If the pilot shows we get departures out by eight, I will take it to Petra myself. What does a pilot cost?
Mara (Seller): The one-depot pilot is a fixed fee for six weeks. I will put it in writing by Friday.
Jonas Reuter: Fine. Send it Friday, and I will try to get the security questionnaire started in parallel.`;

const Q = (quote: string, speaker = 'Jonas Reuter') => ({ quote, speaker });
const DEMO_A = {
  speakers: [{ label: 'Mara (Seller)', name: 'Mara', side: 'seller' }, { label: 'Jonas Reuter', name: 'Jonas Reuter', side: 'buyer' }, { label: 'Jonas Reuter (Head of Operations, Northline Freight)', name: 'Jonas Reuter', side: 'buyer' }],
  promises: [{ promise: 'Send two customer references this week.', quote: 'Yes. I will send two this week.', speaker: 'Mara (Seller)', due: 'this week' },
    { promise: 'Put the fixed fee for the six-week pilot at one depot in writing.', quote: 'The one-depot pilot is a fixed fee for six weeks. I will put it in writing by Friday.', speaker: 'Mara (Seller)', due: 'by Friday' },
    { promise: 'Teams work independently within two weeks.', quote: 'Most teams are independent within two weeks.', speaker: 'Mara (Seller)', due: '' }],summary:'Jonas Reuter runs operations at Northline Freight. Manual route planning costs about 14,000 euros a month in penalties, and the CFO has made that her topic. He wants a one-depot pilot and a freight reference before he takes it to her.',call_type:'discovery',language:'en',participants:[{name:'Jonas Reuter',role:'Head of Operations',side:'buyer'},{name:'Mara',role:'Account executive',side:'seller'}],
  meddpicc:{metrics:{score:3,finding:'Late departures cost about 14,000 euros a month in penalties, before overtime.',evidence:[Q('Late departures cost us about 14,000 euros a month in penalties')],confidence:.93,gap_question:''},
    economic_buyer:{score:3,finding:'CFO Petra Lang signs anything above 50,000 and has made penalties her topic this year.',evidence:[Q('She signs anything above 50,000')],confidence:.9,gap_question:'When can Petra join a call, and what does she need to see first?'},
    decision_criteria:{score:2,finding:'A pilot on one depot with real numbers, and planners who trust the routes.',evidence:[Q('A pilot on one depot with real numbers'),Q('If my planners do not trust the routes, it is dead on arrival')],confidence:.82,gap_question:'Which number from the pilot would make this a yes for you and for Petra?'},
    decision_process:{score:2,finding:'IT security review of about three weeks, then procurement asks for two comparable offers.',evidence:[Q('IT security review first, that takes about three weeks, then procurement wants two comparable offers')],confidence:.84,gap_question:'Who runs the security review, and can it start before the pilot ends?'},
    paper_process:{score:2,finding:'Legal requires that data stays in the EU.',evidence:[Q('Legal will not let anything leave the EU')],confidence:.78,gap_question:'What does legal need in writing about hosting?'},
    identify_pain:{score:3,finding:'Three planners rebuild routes by hand every morning. Nobody has a clear picture until ten, and one sick day slips the whole schedule.',evidence:[Q('Three planners rebuild the same routes by hand every morning'),Q('we are flying blind until ten o\'clock')],confidence:.95,gap_question:''},
    champion:{score:2,finding:'Jonas will take it to the CFO himself, if the pilot gets departures out by eight.',evidence:[Q('I will take it to Petra myself')],confidence:.74,gap_question:'What would you need from us to make that case to Petra?'},
    competition:{score:2,finding:'RouteGrid is in the running because the sister company uses it. Jonas calls it the safe choice.',evidence:[Q('We are also looking at RouteGrid, mainly because our sister company uses them')],confidence:.88,gap_question:'What would RouteGrid have to miss for the group to accept a different choice?'}},
  next_steps:[{owner:'Mara',action:'Send two freight references',due:'this week'},{owner:'Mara',action:'Put the one-depot pilot offer in writing',due:'Friday'},{owner:'Jonas',action:'Start the security questionnaire',due:''}],
  risks:['The last rollout was never adopted and cost goodwill.','RouteGrid is the default inside the group.'],competitors_named:['RouteGrid']};
const DEMO_B = {style:{pace:'measured',detail_need:'high',risk_posture:'cautious',decision_mode:'evidence first, then escalate',read:'Jonas answers in numbers and names the risk before the benefit. He decides on proof from peers, then carries it upward.',mirror:['Lead with his number: 14,000 euros a month.','Offer the freight reference before he asks again.','Name the adoption risk yourself and say how the pilot tests it.'],evidence:[Q('I would want to talk to someone who has done it at our size')],confidence:.8},
  drivers:[{driver:'status quo bias',read:'The group standard feels safe, whatever its merits.',how_to_use:'Show a freight customer of his size, so the choice has a precedent.',evidence:[Q('Nobody gets fired for picking what the group already runs')],confidence:.9},
    {driver:'loss aversion',read:'He wants to avoid explaining the same penalties again.',how_to_use:'Tie the pilot to the December review he mentioned, with the real penalty figure.',evidence:[Q('I do not want that conversation again')],confidence:.85},
    {driver:'social proof',read:'A peer in his own segment counts more than any feature.',how_to_use:'Send the two freight references this week, as promised.',evidence:[Q('Can you give me a reference in freight, not parcel?')],confidence:.86}],
  commitment:{level:'mixed',change_talk:[Q('I will take it to Petra myself'),Q('Send it Friday, and I will try to get the security questionnaire started in parallel')],sustain_talk:[Q('I have to be careful, we burned a lot of goodwill with the last rollout that never got adopted')],hedging:'One clear hedge on time to independence.',read:'Real interest with a stated condition. He commits to steps, and he guards against a second failed rollout.',confidence:.76},
  voice:[['flying blind until ten o\'clock','pain','Morning visibility'],['rebuild the same routes by hand every morning','pain','Route planning'],['the whole day slips','pain','Late departures'],['the safe choice','objection','Incumbent vendor'],['dead on arrival','metaphor','Data residency'],['A pilot on one depot with real numbers','goal','Pilot'],['departures out by eight','goal','Late departures'],['burned a lot of goodwill','trigger','Late departures'],['freight, not parcel','term','Route planning'],['Legal will not let anything leave the EU','objection','Data residency']].map(([phrase, category, topic]) => ({ phrase, english: '', category, topic, speaker: 'Jonas Reuter' }))};
const DEMO_Q: ReadonlyArray<readonly [string, string, string, string]> = [['And where is the data hosted?','Where is customer data hosted?','risk','Customer data is hosted in Frankfurt and stays inside the EU.'],['How long until a planner can work with your tool without calling support?','How long until users work independently?','implementation',''],['Can you give me a reference in freight, not parcel?','Do you have a reference customer in our segment?','proof',''],['What does a pilot cost?','What does a pilot cost?','pricing','']];
const PENDING_IN_DEMO = ['decision_process', 'competition', 'mixed', 'social proof'];

export const buildDemo = (now: number, today: string): { readonly deals: Rec<Deal>; readonly calls: Rec<Call>; readonly answers: Rec<Answer> } => {
  const ok = makeVerifier(SAMPLE);
  const deal: Deal = { id: 'demo-deal', demo: true, name: 'Northline Freight', outcome: 'open', created: now, value: 85000, hubspot: null, brief: null };
  const raw = buildAnalysis(DEMO_A, DEMO_B, SAMPLE, Array.from({ length: 15 }, (_, i) => 'demo-item-' + i));
  const analysis = { ...raw, items: raw.items.map(it => (PENDING_IN_DEMO.includes(it.key) ? it : { ...it, state: 'accepted' as const, by: 'auto' as const })) };
  const call: Call = { id: 'demo-call', demo: true, sample: false, title: 'Northline Freight discovery call', autoTitle: false, date: today, dealId: deal.id, source: 'demo', transcript: SAMPLE, clipped: false, status: { tag: 'done' }, created: now, analysis };
  const answers = Object.fromEntries(DEMO_Q.map(([quote, question, category, answer], i): [string, Answer] => ['demo-q' + i, { id: 'demo-q' + i, demo: true, question, category, verbatims: [{ quote, callId: call.id, verified: ok(quote) }], answer, needs: [], state: answer ? 'approved' : 'draft', created: now - i, topic: ['Data residency', 'Onboarding', 'References', 'Pilot'][i] ?? '' }]));
  return { deals: { [deal.id]: deal }, calls: { [call.id]: call }, answers };
};
