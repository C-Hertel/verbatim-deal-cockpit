/** Data protection rules as pure functions: what counts as a complete consent record, what may be processed, what is past retention, and the notice text. */
import { Call, Consent, Settings } from './types';

export const RECORDING = [['all-agreed', 'Everyone on the call agreed to the recording before it started'], ['notes', 'Nothing was recorded. This text is my own notes']] as const;
export const METHODS = [['spoken', 'Said yes at the start, on the recording'], ['written', 'Agreed in writing, by email or in the invite'], ['notice', 'The meeting tool showed a recording notice and nobody objected']] as const;

/** A consent record is complete when the recording basis is stated, the participants were informed, and no special-category data is in the text. */
export const consentValid = (c: Consent | null | undefined): c is Consent =>
  !!c && (c.recording === 'notes' || (c.recording === 'all-agreed' && METHODS.some(([k]) => k === c.method))) && c.informed === true && c.noSpecial === true;
/** The gate: with data protection mode on, a call without a complete consent record is neither stored nor analyzed. */
export const mayProcess = (s: Settings, c: Pick<Call, 'sample' | 'demo' | 'consent'>): boolean => !s.gdpr || c.sample || c.demo || consentValid(c.consent);
export const consentLine = (c: Consent): string => `recording=${c.recording}; method=${c.recording === 'notes' ? 'n/a' : c.method}; informed=yes; special-categories=none`;

const months = (from: string, to: string): number => { const a = new Date(from), b = new Date(to); return Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) ? 0 : (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0); };
export const expired = (s: Settings, c: Call, today: string): boolean => s.gdpr && s.retentionMonths > 0 && !c.demo && months(c.date, today) >= s.retentionMonths;
/** Calls that mention a person, for access and erasure requests. Whole-word match on every part of the name. */
export const mentions = (c: Call, name: string): boolean => {
  const parts = name.toLowerCase().split(/\s+/).filter(p => p.length > 1), hay = (c.title + '\n' + c.transcript + '\n' + JSON.stringify(c.analysis?.participants ?? [])).toLowerCase();
  return parts.length > 0 && parts.every(p => new RegExp(`(^|[^\\p{L}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(hay));
};

export const noticeText = (s: Settings, lang: 'en' | 'de'): string => {
  const who = s.controller.trim() || (lang === 'de' ? '[Firmenname und Anschrift]' : '[company name and address]'), mail = s.contact.trim() || (lang === 'de' ? '[E-Mail für Datenschutzanfragen]' : '[email for privacy requests]');
  const keep = s.retentionMonths > 0 ? String(s.retentionMonths) : lang === 'de' ? '[Anzahl]' : '[number]';
  return lang === 'de'
    ? [`Hinweis zur Aufzeichnung und Auswertung dieses Gesprächs`, ``,
      `Verantwortlich: ${who}. Kontakt für Datenschutzanfragen: ${mail}.`, ``,
      `Mit Ihrer Zustimmung zeichnen wir dieses Gespräch auf und erstellen daraus ein Transkript. Das Transkript wird mit einem KI-Dienst (Claude von Anthropic) ausgewertet. Die Auswertung fasst das Gespräch zusammen, ordnet Ihre Anforderungen und offenen Fragen${s.behavior ? ' und hält fest, welche Art der Kommunikation und welche Entscheidungskriterien Ihnen wichtig sind' : ''}. Jede Auswertung wird von einem Menschen geprüft. Es gibt keine automatisierte Entscheidung über Sie.`, ``,
      `Zweck: Nachbereitung des Gesprächs, Vorbereitung von Angeboten, Übergabe des Projekts an das umsetzende Team und Verbesserung unserer Antworten auf Kundenfragen.`,
      `Rechtsgrundlage: Ihre Einwilligung in die Aufzeichnung (Art. 6 Abs. 1 lit. a DSGVO) und unser berechtigtes Interesse an der Nachbereitung (Art. 6 Abs. 1 lit. f DSGVO).`,
      `Empfänger: unser Vertriebsteam sowie Anthropic als Auftragsverarbeiter. Dabei können Daten in die USA übermittelt werden; Grundlage sind die Standardvertragsklauseln der EU.`,
      `Speicherdauer: ${keep} Monate nach dem Gespräch, danach Löschung.`,
      `Ihre Rechte: Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch und Beschwerde bei einer Aufsichtsbehörde. Ihre Einwilligung können Sie jederzeit für die Zukunft widerrufen. Sagen Sie es im Gespräch oder schreiben Sie an ${mail}. Das Gespräch findet dann ohne Aufzeichnung statt.`].join('\n')
    : [`Notice on the recording and analysis of this call`, ``,
      `Controller: ${who}. Contact for privacy requests: ${mail}.`, ``,
      `With your agreement we record this call and create a transcript. The transcript is analyzed with an AI service (Claude by Anthropic). The analysis summarizes the call, sorts your requirements and open questions${s.behavior ? ', and notes which way of communicating and which decision criteria matter to you' : ''}. A person reviews every result. No automated decision is made about you.`, ``,
      `Purpose: following up on the call, preparing offers, handing the project over to the team that delivers it, and improving our answers to customer questions.`,
      `Legal basis: your consent to the recording (Art. 6(1)(a) GDPR) and our legitimate interest in following up (Art. 6(1)(f) GDPR).`,
      `Recipients: our sales team, and Anthropic as our processor. Data may be transferred to the United States under the EU standard contractual clauses.`,
      `Retention: ${keep} months after the call, then deletion.`,
      `Your rights: access, rectification, erasure, restriction, objection, and a complaint to a supervisory authority. You can withdraw your consent at any time for the future. Say so on the call or write to ${mail}. The call then continues without recording.`].join('\n');
};
