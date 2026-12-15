import { build } from 'esbuild';
const test = process.argv.includes('--test'), demo = process.argv.includes('--demo'), share = process.argv.includes('--share'), out = demo ? 'demo' : share ? 'share' : 'app';
await build(test
  ? { entryPoints: ['test/core.test.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'test/out/core.test.js', external: ['node:*'] }
  : { entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2022', outfile: `${out}/app.js`, legalComments: 'none', define: { __DEMO__: String(demo), __SHARE__: String(share) } });

if (demo || share) {
  /* The builds that leave the owner's account are the same page set in an openly licensed typeface. */
  const { readFileSync, writeFileSync } = await import('node:fs');
  const html = readFileSync('app/index.html', 'utf8')
    .replace('@font-face{font-family:"Borna";src:url("fonts/Borna-regular.woff2")', '@font-face{font-family:"Inter";src:url("fonts/Inter-400.woff2")')
    .replace('@font-face{font-family:"Borna";src:url("fonts/Borna-medium.woff2")', '@font-face{font-family:"Inter";src:url("fonts/Inter-500.woff2")')
    .replace('--font:"Borna",', '--font:"Inter",').replace('palette and typeface (Borna).', 'palette. This public build is set in Inter (SIL Open Font License).').replace(/<title>[^<]*<\/title>/, demo ? '<title>Verbatim demo</title>' : '<title>Verbatim</title>');
  if (html.includes('Borna')) throw new Error('The demo page still references the licensed typeface.');
  writeFileSync(`${out}/index.html`, html);
}
