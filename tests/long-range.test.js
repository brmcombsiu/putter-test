'use strict';
/* Outdoor tests from 30 and 35 ft only, and how they add up with indoor ones from 20 and 25 ft. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openApp, plain } = require('./harness');

const ranked = (app) => app.run('(() => { const s = trendSessions(); return allTimeStats(s, trendEntities(s)); })()');
const pick = (app) => app.call('leaguePick', ranked(app));
const trends = (app, id) => { app.call('showView', 'trends'); return app.el(id).innerHTML; };
const slots = (app) => Object.keys(app.state.entries);
const near = (s) => s.d <= 25;

async function run(app, range, name, outcome = () => [1, 1]) {
  app.call('setRange', range);
  await app.fill(outcome);
  await app.saveTest(name);
}

test('an outdoor test is only 30 and 35 ft, and the next test starts there too', async () => {
  for (const order of ['walk', 'station']) {
    const app = openApp();
    app.setting('order', order);
    app.call('setRange', 'long');
    assert.equal(app.state.sel.d, 30);
    for (let i = 0; i < 50; i++) await app.putt(1, 1); // auto-advance alone never leaves 30 and 35 ft
    assert.ok(app.state.finishedAt);
    assert.deepEqual([...new Set(Object.values(app.state.entries).map((e) => e.d))].sort(), [30, 35]);
    await app.saveTest('Park');
    const again = app.reopen();
    assert.equal(again.call('testRange'), 'long');
    assert.equal(again.state.sel.d, 30);
    assert.equal(again.state.sel.m, again.state.starts[30][0]);
    assert.deepEqual([again.state.history[0].n, again.state.history[0].slots], [50, 50]);
  }
});

test('switching from indoors to outdoors saves the indoor putts first, after asking', async () => {
  const app = openApp();
  app.call('setRange', 'short');
  assert.equal(app.asked.length, 0); // nothing logged: no question
  await app.log(0, 20, 1, 1, 1);
  app.answers.confirm = false;
  app.call('setRange', 'long');
  assert.equal(app.call('testRange'), 'short');
  assert.deepEqual(slots(app), ['0-20-1']);
  assert.equal(app.state.history.length, 0);
  app.answers.confirm = true;
  const id = app.state.testId;
  app.call('setRange', 'long');
  assert.match(app.asked.at(-1).text, /Switch to Outdoors[\s\S]*indoor test \(1\/50 pairs\) will be saved to Trends as PARTIAL/);
  assert.deepEqual(slots(app), []);
  assert.equal(app.state.sel.d, 30);
  const again = app.reopen().state;
  assert.deepEqual(again.history.map((h) => [h.id, h.n, h.slots, h.molds[0].nByDist[20]]), [[id, 1, 50, 1]]);
  assert.notEqual(again.testId, id);
  await app.press('undoBtn');
  assert.deepEqual(slots(app), []);
});

test('the Entry screen lights up the kind of test in use, and tapping the other one switches', async () => {
  const app = openApp();
  const button = (k) => app.run(`[...document.querySelectorAll('[data-range]')]`).find((b) => b.dataset.range === k); // Entry comes first
  const lit = () => ['short', 'long', 'full'].filter((k) => button(k).getAttribute('aria-checked') === 'true');
  assert.deepEqual([lit(), app.el('placeAll').hidden], [['full'], false]);
  for (const k of ['long', 'short']) {
    await app.run('document').fire('click', { target: { closest: (sel) => (sel === '[data-range]' ? button(k) : null) } });
    assert.deepEqual([app.call('testRange'), lit(), app.el('placeAll').hidden], [k, [k], true]);
  }
});

test('indoor and outdoor tests add up to the same score and pick as full tests', async () => {
  const skill = (s) => [s.m === 1 || near(s), s.c % 2 === 0];
  const split = openApp(), full = openApp();
  await run(split, 'short', 'Basement', skill);
  await run(split, 'long', 'Park', skill);
  await run(full, 'full', 'Full', skill);
  const key = (app) => plain(ranked(app)).map((r) => [r.ent.name, r.avg.toFixed(6), r.se.toFixed(6), r.firstPct.toFixed(6), r.missing]);
  assert.deepEqual(key(split), key(full));
  assert.equal(pick(split).only, undefined);
  assert.equal(pick(split).level, pick(full).level);
  assert.equal(pick(split).balance, null);
});

test('a winter of short putts does not lift the score or 1st-putt %', async () => {
  const app = openApp();
  const skill = (s) => [near(s), near(s)]; // everything up close, nothing from farther out
  for (let i = 0; i < 4; i++) await run(app, 'short', 'Basement ' + i, skill);
  await run(app, 'long', 'Park', skill);
  for (const r of ranked(app)) assert.deepEqual([r.avg, r.firstPct], [30, 0.5]);
  const extras = app.run('myTotals(trendSessions())').extras;
  assert.equal(extras.find((q) => q[0] === 'Distances evened out')[1], '50%');
});

test('Trends says to throw 30 and 35 ft next, and how many tests would even it out', async () => {
  const app = openApp();
  for (let i = 0; i < 3; i++) await run(app, 'short', 'Basement ' + i);
  assert.match(trends(app, 'leaguePick'), /150 pairs from 20 and 25 ft but none from 30 and 35 ft[\s\S]*outdoors, throw only 30 and 35 ft[\s\S]*About 3 tests of 5 rounds/);
  await run(app, 'long', 'Park');
  assert.match(trends(app, 'leaguePick'), /150 pairs from 20 and 25 ft but 50 from 30 and 35 ft[\s\S]*About 2 tests of 5 rounds/);
  await run(app, 'long', 'Park 2');
  await run(app, 'long', 'Park 3');
  assert.doesNotMatch(trends(app, 'leaguePick'), /even it out/);
  await run(app, 'long', 'Park 4');
  assert.match(trends(app, 'leaguePick'), /next time, throw only 20 and 25 ft[\s\S]*About 1 test of 5 rounds would/);
});

test('plenty of indoor putts and hardly any outdoor ones is still an early guess', async () => {
  const app = openApp();
  for (let i = 0; i < 3; i++) await run(app, 'short', 'Basement ' + i, (s) => [s.m === 0, 1]);
  app.call('setRange', 'long');
  for (let m = 0; m < 5; m++) for (const d of [30, 35]) await app.log(m, d, 1, m === 0, 1);
  await app.saveTest('Rained off');
  const q = pick(app);
  assert.deepEqual([q.only, q.level, q.pick.pairs], [undefined, 'early', 32]);
});

test('outdoor tests alone give a pick marked long range only', async () => {
  const app = openApp();
  await run(app, 'long', 'Park', (s) => [s.m === 3, 1]);
  assert.equal(pick(app).only, 'long');
  assert.match(trends(app, 'leaguePick'), /Judge[\s\S]*Clear pick, long range only/);
});

test('per-test figures keep all three kinds of test apart', async () => {
  const app = openApp();
  const skill = (s) => [near(s), near(s)];
  await run(app, 'full', 'Full', skill);
  await run(app, 'short', 'Basement', skill);
  await run(app, 'long', 'Park 1', skill);
  await run(app, 'long', 'Park 2', skill);
  for (const r of ranked(app)) assert.deepEqual([r.best, r.worst, r.scoreTests, r.perTestRange], [0, 0, 2, 'long']);
  const lines = app.run('byRange(trendSessions(), { vals: [1, 2, 3, 4] })');
  assert.deepEqual(plain(lines).map((l) => l.vals), [[1, null, null, null], [null, 2, null, null], [null, null, 3, 4]]);
  const before = app.run('myTotals(trendSessions())').extras.find((q) => q[0] === 'Latest vs before');
  assert.match(before[2], /long range tests only/);
  assert.match(trends(app, 'sessionList'), /30–35 ft only/);
  const pdf = [...Buffer.from(app.call('buildTrendsPDF', app.call('trendSessions'))).toString('latin1').matchAll(/\((.*)\) Tj/g)].map((m) => m[1]).join(' ');
  assert.match(pdf, /dotted = 30/);
  assert.doesNotMatch(pdf, /NaN|undefined|Infinity|null/);
});
