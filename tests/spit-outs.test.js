'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openApp, plain } = require('./harness');

const spits = (app) => plain(app.run('(() => { const s = trendSessions(); return spitStats(s, allTimeStats(s, trendEntities(s))); })()'));
const shown = (app, id) => { app.call('showView', 'trends'); return app.el(id).innerHTML; };
const disc = (q, short) => q.discs.find((x) => x.ent.short === short);

// Fill a test, tapping Spit-out first wherever isSpit(slot) says so.
async function fillWithSpits(app, isSpit, outcome = () => [0, 1]) {
  for (const s of plain(app.call('slotOrder'))) {
    await app.select(s.m, s.d, s.c);
    if (isSpit(s)) await app.press('flagSpit');
    await app.putt(...outcome(s));
  }
}

test('no spit-outs: says how to log one and hides the charts', async () => {
  const app = openApp();
  assert.match(shown(app, 'spitVerdict'), /Nothing logged yet/);
  await app.fill();
  await app.saveTest('T');
  assert.match(shown(app, 'spitVerdict'), /No spit-outs logged yet/);
  assert.equal(app.el('spitCharts').hidden, true);
});

test('counts spit-outs by putter, distance and test', async () => {
  const app = openApp();
  await fillWithSpits(app, (s) => s.d === 35 && s.m === 2);
  await app.saveTest('A');
  await fillWithSpits(app, (s) => s.m === 0 && s.c === 1);
  await app.saveTest('B');
  const q = spits(app);
  assert.deepEqual([disc(q, 'Wizard').spits, disc(q, 'JK Aviar').spits, disc(q, 'Judge').spits], [5, 4, 0]);
  assert.equal(disc(q, 'Wizard').pairs, 40);
  assert.deepEqual(q.dists.map((x) => x.spits), [1, 1, 1, 6]);
  assert.deepEqual(q.tests.map((t) => t.spits), [5, 4]);
  assert.deepEqual(q.fewest.map((x) => x.ent.short), ['KC Aviar', 'Judge', 'Focus']);
  assert.equal(app.el('spitCharts').hidden, false);
  assert.match(shown(app, 'spitTotals'), /9 of 200 missed putts/);
  assert.match(shown(app, 'allTimeCards'), /Spit-outs 5 · 12\.5 per 100 pairs/);
});

test('extras from the Feel tab count for the putter but not for a distance', async () => {
  const app = openApp();
  await fillWithSpits(app, (s) => s.m === 1 && s.d === 20 && s.c === 1);
  app.run('S').feel[1].extraSpits = 2;
  await app.saveTest('T');
  const q = spits(app);
  assert.equal(disc(q, 'KC Aviar').spits, 3);
  assert.equal(q.dists.reduce((a, x) => a + x.spits, 0), 1);
});

test('only calls a difference real when it is unlikely to be chance', async () => {
  const few = openApp();
  await fillWithSpits(few, (s) => s.m === 0 && s.c === 1);
  await few.saveTest('T');
  assert.match(shown(few, 'spitVerdict'), /Too few spit-outs/);

  const even = openApp();
  await fillWithSpits(even, (s) => s.c === 1 || (s.m === 0 && s.d === 20 && s.c === 2));
  await even.saveTest('T');
  assert.match(shown(even, 'spitVerdict'), /No real difference yet/);

  const real = openApp();
  await fillWithSpits(real, (s) => s.m === 0);
  await real.saveTest('T');
  assert.match(shown(real, 'spitVerdict'), /Most: <b>JK Aviar<\/b>[\s\S]*A real difference/);
});

test('no verdict when putters were thrown from different distances', async () => {
  // same rate at each distance (none at 20 ft, all at 35 ft), but only JK Aviar went to 35 ft much
  const app = openApp();
  for (let t = 0; t < 3; t++) {
    for (const c of [1, 2, 3, 4, 5]) for (const m of [0, 1]) {
      await app.select(m, m === 0 ? 35 : 20, c);
      if (m === 0) await app.press('flagSpit');
      await app.putt(0, 1);
    }
    await app.saveTest('partial');
  }
  assert.ok(spits(app).chance < 0.05);
  assert.match(shown(app, 'spitVerdict'), /Not a fair comparison yet/);
  assert.doesNotMatch(shown(app, 'spitVerdict'), /real difference/i);
});

test('tests saved before v1.14 count for putters and are left out by distance', async () => {
  const app = openApp();
  await fillWithSpits(app, (s) => s.m === 0 && s.c === 1);
  await app.saveTest('Old');
  app.run('S').history[0].pairs = null;
  const q = spits(app);
  assert.equal(disc(q, 'JK Aviar').spits, 4);
  assert.equal(q.skipped, 1);
  assert.deepEqual(q.dists.map((x) => x.pairs), [0, 0, 0, 0]);
  assert.match(shown(app, 'spitNote'), /leave out 1 test saved before v1\.14/);
});
