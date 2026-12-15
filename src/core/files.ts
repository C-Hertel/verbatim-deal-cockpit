/** What a transcript's file name says about the call. Pure. */
const stem = (name: string): string => name.replace(/\.[a-z0-9]{2,5}$/i, '');
/** "Sales_Call_Northline(26022026)" gives "2026-02-26". Understands ddmmyyyy and yyyy-mm-dd, with or without separators. */
export const dateFromFile = (name: string): string | null => {
  const s = stem(name), a = /(?<!\d)(\d{2})[._-]?(\d{2})[._-]?(20\d{2})(?!\d)/.exec(s), b = /(?<!\d)(20\d{2})[._-]?(\d{2})[._-]?(\d{2})(?!\d)/.exec(s);
  const [y, m, d] = b ? [b[1], b[2], b[3]] : a ? [a[3], a[2], a[1]] : ['', '', ''];
  return y && Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? `${y}-${m}-${d}` : null;
};
/** "Sales_Call_Northline(26022026)" gives "Northline": the name without call words, dates and brackets. */
export const dealFromFile = (name: string): string =>
  stem(name).replace(/\([^)]*\)/g, ' ').replace(/(?<!\d)\d{6,8}(?!\d)|20\d{2}[._-]\d{2}[._-]\d{2}/g, ' ').replace(/[_]+/g, ' ')
    .replace(/\b(sales|demo|discovery|intro|kunden|customer|call|calls|meeting|gespr[aä]ch|transcript|transkript|interview|recording|aufnahme|notes)\b/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '');
/** The text of a Word document's main part: one line per paragraph, tabs and line breaks kept. */
export const docxXmlToText = (xml: string): string => {
  const entity = (s: string): string => s.replace(/&(lt|gt|quot|apos|amp|#x?[0-9a-f]+);/gi, (_m, e: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as Record<string, string>)[e.toLowerCase()] ?? String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));
  return (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []).map(p => [...p.replace(/<w:tab\/>/g, '<w:t>\t</w:t>').replace(/<w:(br|cr)\s*\/>/g, '<w:t>\n</w:t>').matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => entity(m[1] ?? '')).join('')).join('\n');
};
/** Granola's answer for a meeting, reduced to the notes themselves: participants, the person's own notes and the summary, as plain lines. */
export const granolaNotes = (xml: string): string => {
  const un = (s: string): string => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const part = (tag: string): string => un(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? '').trim();
  const plain = (s: string): string => s.split('\n').map(l => l.replace(/^\s*#{1,6}\s*/, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^(\s*)[-*]\s+/, '$1- ').trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const own = part('private_notes'), summary = part('summary'), people = part('known_participants').replace(/\s*\([^)]*@[^)]*\)/g, '').replace(/\s*\(note creator\)/g, '');
  return [people ? 'Participants: ' + people.split('\n').map(x => x.trim()).filter(Boolean).join(', ') : '', own ? 'My notes\n' + plain(own) : '', summary ? plain(summary) : ''].filter(Boolean).join('\n\n');
};
