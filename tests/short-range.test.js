'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openApp } = require('./harness');

const pick = (app) => app.run('(() => { const s = trendSessions(); return leaguePick(allTimeStats(s, trendEntities(s))); })()');
const ranked = (app) => app.run('(() => { const s = trendSessions(); return allTimeStats(s, trendEntities(s)); })()');
const trends = (app, id) => { app.call('showView', 'trends'); return app.el(id).innerHTML; };
const slots = (app) => Object.keys(app.state.entries);

// One saved 25 ft test. Disc 3 makes everything, the others only their 2nd putts.
async function basement(app, name = 'Basement', outcome = (s) => [s.m === 3, 1]) {
  app.call('setRange', 'short');
  await app.fill(outcome);
  await app.saveTest(name);
}

test('a 25 ft test is complete after 20 and 25 ft, in both orders', async () => {
  for (const order of ['walk', 'station']) {
    const app = openApp();
    app.setting('order', order);
    app.call('setRange', 'short');
    assert.deepEqual([...new Set(app.call('slotOrder').map((s) => s.d))], [20, 25]);
    for (let i = 0; i < 49; i++) await app.putt(1, 1); // auto-advance alone never leaves 25 ft
    assert.equal(app.state.finishedAt, null);
    await app.putt(1, 1);
    assert.ok(app.state.finishedAt);
    assert.equal(slots(app).length, 50);
    assert.equal(app.el('finishBtn').hidden, false);
    assert.equal(app.call('computeStats').ranked[0].total, 30);
    assert.equal(app.call('maxTotal'), 30);
  }
});

test('the choice is kept for the next test and after closing the app', async () => {
  const app = openApp();
  await basement(app);
  const again = app.reopen();
  assert.equal(again.state.settings.maxDist, 25);
  assert.equal(again.call('totalSlots'), 50);
  const [saved] = again.state.history;
  assert.deepEqual([saved.n, saved.slots], [50, 50]);
});

test('switching to 25 ft saves a test with 35 ft putts first, after asking, and Undo never brings them back', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(0, 35, 1, 1, 1);
  app.answers.confirm = false;
  app.call('setRange', 'short');
  assert.equal(app.state.settings.maxDist, 35);
  assert.equal(slots(app).length, 2);
  app.answers.confirm = true;
  app.call('setRange', 'short');
  assert.match(app.asked.at(-1).text, /current test \(2\/100 pairs\) will be saved to Trends as PARTIAL/);
  assert.deepEqual(slots(app), []);
  assert.deepEqual(app.state.history.map((h) => h.n), [2]);
  assert.ok(app.state.sel.d <= 25);
  await app.press('undoBtn');
  assert.deepEqual(slots(app), []);
});

test('switching to 25 ft with only 20 and 25 ft putts keeps the test going', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  app.call('setRange', 'short');
  assert.equal(app.asked.length, 0);
  assert.deepEqual([slots(app), app.state.history.length], [['0-20-1'], 0]);
});

test('switching back to 35 ft reopens a finished test at 30 ft', async () => {
  const app = openApp();
  app.call('setRange', 'short');
  await app.fill();
  app.call('setRange', 'full');
  assert.equal(app.state.finishedAt, null);
  assert.equal(app.state.sel.d, 30);
  assert.equal(slots(app).length, 50);
});

test('basement tests alone give a pick marked short range only', async () => {
  const app = openApp();
  await basement(app);
  const q = pick(app);
  assert.equal(q.only, 'short');
  assert.equal(q.pick.ent.short, 'Judge');
  assert.equal(q.pick.avg, 60);
  assert.equal(q.pick.pairs, 10);
  assert.match(trends(app, 'leaguePick'), /Clear pick, short range only[\s\S]*20 and 25 ft/);
});

test('a full test saved after 25 ft counts as short range too', async () => {
  const app = openApp();
  for (const d of [20, 25]) for (let m = 0; m < 5; m++) for (let c = 1; c <= 5; c++) await app.log(m, d, c, m === 1, 1);
  await app.saveTest('Stopped early');
  assert.equal(pick(app).only, 'short');
  assert.equal(pick(app).pick.ent.short, 'KC Aviar');
});

test('a pick from all four distances is used as soon as there is one', async () => {
  const app = openApp();
  await app.fill((s) => [s.m === 0, 1]);
  await app.saveTest('Full');
  await basement(app);
  const q = pick(app);
  assert.ok(!q.only);
  assert.equal(q.pick.ent.short, 'JK Aviar');
});

test('per-test figures never mix short range and full tests', async () => {
  const app = openApp();
  // same skill throughout: everything goes in up close, nothing from 30 and 35 ft
  const skill = (s) => [s.d <= 25, s.d <= 25];
  await app.fill(skill);
  await app.saveTest('Full 1');
  await basement(app, 'Short', skill);
  app.call('setRange', 'full');
  await app.fill(skill);
  await app.saveTest('Full 2');
  for (const r of ranked(app)) {
    assert.equal(r.avg, 30);
    assert.deepEqual([r.best, r.worst, r.sd, r.scoreTests, r.counted], [30, 30, 0, 2, 3]);
  }
  const extras = app.run('myTotals(trendSessions())').extras;
  const value = (label) => extras.find((q) => q[0] === label);
  assert.equal(value('Best test')[1], '50%');
  assert.match(value('Test-to-test swing')[1], /±0%/);
  assert.match(value('Latest vs before')[2], /50% · full range tests only/);
  // the chart draws the short range test on its own dashed line
  const lines = app.run("byRange(trendSessions(), { vals: [1, 2, 3] })");
  assert.deepEqual([...lines[0].vals], [1, null, 3]);
  assert.deepEqual([...lines[1].vals], [null, 2, null]);
  app.el('trendMetric').value = 'total';
  assert.match(trends(app, 'trendLegend'), /solid = full tests · dashed = 20–25 ft only/);
  app.el('trendMetric').value = 'd20';
  assert.doesNotMatch(trends(app, 'trendLegend'), /dashed/);
});

test('a disc only thrown up close ranks below discs thrown from everywhere', async () => {
  const app = openApp();
  await app.fill((s) => [s.m !== 4 && s.d === 20, 1]);
  await app.saveTest('Full');
  await app.tapRow('lineup', 'remove', { i: '4' });
  app.el('addName').value = 'New Putter';
  await app.el('addDiscForm').fire('submit');
  await basement(app, 'Basement', () => [1, 1]);
  const list = ranked(app);
  assert.equal(list.at(-1).ent.name, 'New Putter');
  assert.doesNotMatch(trends(app, 'rankSure'), /New Putter|New Putt/);
});

test('the PDF and the summary CSV cope with short range tests', async () => {
  const app = openApp();
  await basement(app);
  // the words on the pages, without the drawing commands between them
  const pdf = () => [...Buffer.from(app.call('buildTrendsPDF', app.call('trendSessions'))).toString('latin1').matchAll(/\((.*)\) Tj/g)].map((m) => m[1]).join(' ');
  assert.match(pdf(), /Clear pick, short range only/);
  assert.doesNotMatch(pdf(), /NaN|undefined|Infinity|null/);
  assert.match(app.call('buildHistoryCSV'), /Dynamic Discs Judge,1,30,15,15,,,10,100,/); // 30 and 35 ft blank, not 0
  app.call('setRange', 'full');
  await app.fill();
  await app.saveTest('Full');
  assert.match(pdf(), /dashed = 20/);
  assert.doesNotMatch(pdf(), /NaN|undefined|Infinity|null/);
});

test('pairs from 30 ft on another phone in the same test are not slipped into a 25 ft test', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  const other = app.reopen();
  await other.log(0, 30, 1, 1, 1);
  app.call('setRange', 'short');
  assert.equal(app.call('mergeRemote', other.stored), 1); // reported as a clash, so backup asks
  assert.deepEqual(slots(app), ['0-20-1']);
});
