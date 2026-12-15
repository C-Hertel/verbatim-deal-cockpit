/** A small PDF writer: A4 pages of headings, paragraphs, quotes and list items in Helvetica. Pure: blocks in, file text out. The file is plain ASCII, so it can be saved as a string. */
export type Block = { readonly kind: 'title' | 'meta' | 'h' | 'p' | 'li' | 'quote'; readonly text: string };

/* Helvetica advance widths for ASCII 32 to 126, in thousandths of the font size. */
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
/** Characters the built-in fonts cannot show are replaced by their closest plain form. */
export const latin = (s: string): string => s.replace(/[‘’‚]/g, "'").replace(/[“”„]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/ /g, ' ').replace(/[^\x20-\x7E\xA1-\xFF\u20AC\n]/g, '?');
const width = (s: string, size: number, bold: boolean): number => ([...s].reduce((n, c) => n + (W[c.charCodeAt(0) - 32] ?? 556), 0) / 1000) * size * (bold ? 1.07 : 1);
const wrap = (text: string, size: number, bold: boolean, max: number): readonly string[] =>
  latin(text).split('\n').flatMap(par => par.split(/\s+/).filter(Boolean).reduce<string[]>((lines, word) => {
    const last = lines[lines.length - 1] ?? '', next = last ? last + ' ' + word : word;
    return last && width(next, size, bold) > max ? [...lines, word] : [...lines.slice(0, -1), next];
  }, ['']));
const esc = (s: string): string => [...s].map(c => { const n = c.charCodeAt(0); return c === '(' || c === ')' || c === '\\' ? '\\' + c : c === '\u20AC' ? '\\200' : n > 126 ? '\\' + n.toString(8).padStart(3, '0') : c; }).join('');

const PAGE = { w: 595, h: 842, left: 64, right: 64, top: 72, bottom: 64 } as const;
const STYLE = { title: { size: 22, lead: 28, font: 'F2', before: 0, indent: 0 }, meta: { size: 9, lead: 13, font: 'F1', before: 4, indent: 0 }, h: { size: 11, lead: 15, font: 'F2', before: 22, indent: 0 }, p: { size: 10, lead: 14.5, font: 'F1', before: 6, indent: 0 }, li: { size: 10, lead: 14.5, font: 'F1', before: 5, indent: 12 }, quote: { size: 10, lead: 14.5, font: 'F3', before: 5, indent: 14 } } as const;
interface Cursor { readonly pages: readonly string[][]; readonly y: number }

/** Lays the blocks out top to bottom and starts a new page when one is full. A heading is never left alone at the foot of a page. */
const layout = (blocks: readonly Block[]): readonly string[][] =>
  blocks.reduce<Cursor>((cur, b, i) => {
    const st = STYLE[b.kind], maxW = PAGE.w - PAGE.left - PAGE.right - st.indent, lines = wrap(b.text, st.size, st.font === 'F2', maxW);
    const need = st.before + lines.length * st.lead + (b.kind === 'h' ? 40 : 0);
    const fresh = cur.y - need < PAGE.bottom && cur.y < PAGE.h - PAGE.top;
    const pages = fresh ? [...cur.pages, []] : cur.pages, top = fresh ? PAGE.h - PAGE.top : cur.y - (i === 0 ? 0 : st.before);
    const x = PAGE.left + st.indent, ops: string[] = [];
    if (b.kind === 'h') ops.push(`0.2 w 0.75 G ${PAGE.left} ${(top + 4).toFixed(1)} m ${PAGE.w - PAGE.right} ${(top + 4).toFixed(1)} l S 0 G`);
    if (b.kind === 'quote') ops.push(`1.2 w 0.6 G ${PAGE.left + 4} ${(top - 2).toFixed(1)} m ${PAGE.left + 4} ${(top - lines.length * st.lead + 3).toFixed(1)} l S 0 G`);
    if (b.kind === 'li') ops.push(`BT /F1 ${st.size} Tf ${PAGE.left} ${(top - st.lead + 4).toFixed(1)} Td (\\267) Tj ET`);
    lines.forEach((l, k) => ops.push(`BT /${st.font} ${st.size} Tf ${b.kind === 'meta' || b.kind === 'quote' ? '0.35 g' : '0 g'} ${x} ${(top - (k + 1) * st.lead + 4).toFixed(1)} Td (${esc(l)}) Tj ET`));
    const page = [...(pages[pages.length - 1] ?? []), ...ops];
    return { pages: [...pages.slice(0, -1), page], y: top - lines.length * st.lead };
  }, { pages: [[]], y: PAGE.h - PAGE.top }).pages;

export const pdf = (blocks: readonly Block[], footer: string): string => {
  const pages = layout(blocks), n = pages.length;
  const streams = pages.map((ops, i) => [...ops, `BT /F1 8 Tf 0.45 g ${PAGE.left} 36 Td (${esc(latin(footer))}) Tj ET`, `BT /F1 8 Tf 0.45 g ${PAGE.w - PAGE.right - 40} 36 Td (${i + 1} / ${n}) Tj ET`].join('\n'));
  const font = (name: string): string => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  /* Objects: 1 catalog, 2 page tree, 3 to 5 fonts, then a page and its content for every page. */
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${n} /Kids [${pages.map((_p, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`, font('Helvetica'), font('Helvetica-Bold'), font('Helvetica-Oblique'),
    ...streams.flatMap((s, i) => [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${7 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`])];
  const body = objects.reduce<{ readonly text: string; readonly at: readonly number[] }>((acc, o, i) => ({ at: [...acc.at, acc.text.length], text: acc.text + `${i + 1} 0 obj\n${o}\nendobj\n` }), { text: '%PDF-1.4\n', at: [] });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${body.at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}`;
  return `${body.text}${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${body.text.length}\n%%EOF\n`;
};
