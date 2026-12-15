/** Documents the user can take away. Pure text builders. */
import { values } from './fp';
import { dealCalls, dealHealth, dealMed, dealRisks, gaps, riskLevel, voiceAll } from './deal';
import { Data, Deal, KEYS, LABELS } from './types';

export const fmt = (n: number): string => (n ? n.toLocaleString('en-US') : '–');
export const safeName = (s: string): string => s.replace(/[^\p{L}\p{N} _-]/gu, '') || 'deal';

export const dealMarkdown = (d: Data, deal: Deal): string => {
  const q = dealMed(d, deal.id);
  const section = (k: (typeof KEYS)[number]): string => {
    const it = q[k];
    return `\n### ${LABELS[k]} (${it?.score ?? 0}/3)\n${it?.text || 'Not established.'}\n` +
      (it?.evidence ?? []).filter(e => e.verified).map(e => `\n> "${e.quote}"${e.speaker ? ` (${e.speaker})` : ''}\n`).join('') +
      (it && it.gap && it.score < 3 ? `\nAsk next: ${it.gap}\n` : '');
  };
  return `# ${deal.name}\n\nQualification: ${dealHealth(d, deal.id)}% · Outcome: ${deal.outcome} · Calls: ${dealCalls(d, deal.id).length}\n\n## MEDDPICC\n` + KEYS.map(section).join('');
};
export const briefMarkdown = (deal: Deal): string => {
  const b = deal.brief;
  if (!b) return '';
  const list = (xs: readonly string[]): string => xs.map(x => '- ' + x).join('\n');
  return `# Call brief: ${deal.name}\n\nObjective: ${b.objective}\n\nOpen with: ${b.opening}\n\n## Ask\n${list(b.questions.map(q => q.ask + (q.why ? ` (${q.why})` : '')))}\n\n## Expect\n${list(b.objections.map(o => `${o.objection}\n  Response: ${o.response}`))}\n\n## Bring\n${list(b.proof)}\n\n## Watch for\n${list(b.watch)}\n`;
};
export const pipelineMarkdown = (d: Data, today: string, now: number): string =>
  `# Pipeline review, ${today}\n` + values(d.deals).filter(x => x.outcome === 'open').map(deal => {
    const r = dealRisks(d, deal.id, now), q = dealMed(d, deal.id), g = gaps(q);
    return `\n## ${deal.name}\n\nQualified: ${dealHealth(d, deal.id)}% · Value: ${fmt(deal.value)} · Status: ${riskLevel(r)[1]} · Calls: ${dealCalls(d, deal.id).length}\n` +
      (r.length ? '\nRisks:\n' + r.map(x => '- ' + x).join('\n') + '\n' : '') + (g.length ? '\nAsk next:\n' + g.map(k => '- ' + (q[k]?.gap || LABELS[k])).join('\n') + '\n' : '');
  }).join('');
const approved = (d: Data) => [...values(d.answers)].filter(a => a.state === 'approved').sort((a, b) => b.verbatims.length - a.verbatims.length);
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A publishable FAQ page: readable HTML plus schema.org FAQPage data, which search and answer engines read. */
export const faqHtml = (d: Data, company: string): string => {
  const qa = approved(d), title = `Frequently asked questions${company.trim() ? ' · ' + company.trim().split(/[.,\n]/)[0] : ''}`;
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(a => ({ '@type': 'Question', name: a.question, acceptedAnswer: { '@type': 'Answer', text: a.answer } })) }).replace(/</g, '\\u003c');
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${esc(title)}</title>\n<script type="application/ld+json">${ld}</script>\n</head>\n<body>\n<main>\n<h1>${esc(title)}</h1>\n${qa.map(a => `<section>\n<h2>${esc(a.question)}</h2>\n${a.answer.split(/\n{2,}/).map(p => `<p>${esc(p.trim())}</p>`).join('\n')}\n</section>`).join('\n')}\n</main>\n</body>\n</html>\n`;
};
export const faqMarkdown = (d: Data): string => '# FAQ from real buyer questions\n' + approved(d).map(a => `\n## ${a.question}\n\n${a.answer}\n`).join('');
export const trainingJson = (d: Data): string => JSON.stringify(approved(d).map(a => ({ question: a.question, variants: a.verbatims.map(v => v.quote), answer: a.answer, category: a.category, times_asked: a.verbatims.length })), null, 2);
export const voiceCsv = (d: Data): string => 'phrase,english,category,subcategory,deal,call\n' + voiceAll(d).map(v => [v.phrase, v.english, v.category, v.topic ?? '', d.deals[v.dealId]?.name ?? '', v.callTitle].map(x => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n');
export const dealNoteHtml = (d: Data, deal: Deal): string => {
  const esc = (s: string): string => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
  const q = dealMed(d, deal.id);
  return `<p><strong>MEDDPICC from Verbatim</strong> (${dealHealth(d, deal.id)}% qualified, ${dealCalls(d, deal.id).length} calls)</p><ul>` +
    KEYS.map(k => { const it = q[k]; return `<li><strong>${esc(LABELS[k])} ${it?.score ?? 0}/3:</strong> ${esc(it?.text || 'Not established')}${it && it.score < 3 && it.gap ? ` <em>Ask next: ${esc(it.gap)}</em>` : ''}</li>`; }).join('') + '</ul>';
};
