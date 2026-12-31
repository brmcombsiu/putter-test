'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openApp, fixture } = require('./harness');

const makePdf = (app) => Buffer.from(app.call('buildTrendsPDF', app.call('trendSessions'))).toString('latin1');
// The text on the pages, in drawing order (the report writes text as plain strings).
const words = (pdf) => [...pdf.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
  .map((m) => m[1].replace(/\\(\d{3}|.)/g, (_, c) => (c.length === 3 ? String.fromCharCode(parseInt(c, 8)) : c))).join(' ');

// Every object must sit exactly where the file's index says, or some viewers refuse it.
function checkFile(pdf) {
  assert.match(pdf, /^%PDF-1\.4\n/);
  assert.match(pdf, /%%EOF\n$/);
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
  [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].forEach((m, i) => {
    assert.ok(pdf.startsWith(`${i + 1} 0 obj\n`, Number(m[1])), `object ${i + 1}`);
  });
  for (const m of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    assert.ok(pdf.startsWith('\nendstream', m.index + m[0].length + Number(m[1])), 'stream length');
  }
  assert.doesNotMatch(pdf, /NaN|undefined|Infinity|null/);
}

test('the report has every section and the same numbers as Trends', async () => {
  const app = openApp();
  await app.fill((s) => [s.m <= 1 || s.d === 20, s.m === 0]);
  await app.saveTest('League prep');
  const pdf = makePdf(app);
  checkFile(pdf);
  const text = words(pdf);
  for (const title of ['Putting report', 'Putter rankings', 'Best putter at each distance', 'Every putter in detail', 'Over time',
    'My putting', 'When do I putt best?', 'Spit-outs', 'Saved tests', 'League prep']) assert.ok(text.includes(title), title);
  const ranked = app.run('(() => { const s = trendSessions(); return allTimeStats(s, trendEntities(s)); })()');
  for (const r of ranked) {
    const pct = (v) => Math.round(v * 100) + '%';
    assert.ok(text.includes(`${r.ent.name} 1st putt ${pct(r.firstPct)} · 2nd putt ${pct(r.secondPct)}`) && text.includes(r.avg.toFixed(1)), r.ent.name);
  }
});

test('the button needs a test, and includes the current one only when ticked', async () => {
  const app = openApp();
  const made = [];
  app.run('globalThis').shareOrDownload = (name, data, type) => made.push([name, type]);
  await app.fill();
  await app.press('exportTrendsPdf');
  assert.equal(made.length, 0);
  assert.match(app.el('toast').textContent, /No saved tests/);
  app.setting('includeCurrent', true);
  await app.press('exportTrendsPdf');
  assert.deepEqual(made, [['putting-report-2026-01-15.pdf', 'application/pdf']]);
  assert.match(words(makePdf(app)), /Current test only/);
});

test('works for tests saved by older versions', () => {
  for (const f of ['first-release', 'v1.8.0', 'v1.13.0', 'v1.14.0']) checkFile(makePdf(openApp({ saved: fixture(f + '.json') })));
});

test('names the fonts cannot show are simplified, and brackets are safe', async () => {
  const app = openApp();
  await app.fill();
  await app.saveTest('Łódź (cold) 🥏 \\ café');
  const pdf = makePdf(app);
  checkFile(pdf);
  assert.ok(words(pdf).includes('?ódz (cold) \\ café'));
});

test('copes with a partial test, more discs than colours, and every putt missed', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 0, 0);
  await app.saveTest('One pair');
  checkFile(makePdf(app));
  await app.fill(() => [0, 0]);
  await app.saveTest('');
  const first = app.run('S').history[1];
  first.molds = Array.from({ length: 14 }, (_, i) => ({ ...first.molds[i % 5], name: `A very long putter name number ${i}`, short: `Putter ${i}`, rank: i + 1 }));
  checkFile(makePdf(app));
});
