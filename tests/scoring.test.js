'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openApp, plain } = require('./harness.js');

const stats = (app) => plain(app.call('computeStats'));

test('each outcome button scores 3, 2, 1 or 0', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(1, 20, 1, 1, 0);
  await app.log(2, 20, 1, 0, 1);
  await app.log(3, 20, 1, 0, 0);
  const s = stats(app).stats;
  assert.deepEqual(s.map((d) => d.total), [3, 2, 1, 0, 0]);
  assert.deepEqual(s.map((d) => d.n), [1, 1, 1, 1, 0]);
  assert.deepEqual(s.map((d) => d.first), [1, 1, 0, 0, 0]);
  assert.deepEqual(s.map((d) => d.second), [1, 0, 1, 0, 0]);
});

for (const [rounds, pairs, perDisc] of [[2, 40, 24], [3, 60, 36], [5, 100, 60]]) {
  test(`a perfect ${rounds}-round test is ${pairs} pairs and ${perDisc} points per disc`, async () => {
    const app = openApp();
    app.call('setRounds', rounds);
    await app.fill(() => [1, 1]);
    assert.equal(Object.keys(app.state.entries).length, pairs);
    for (const d of stats(app).stats) {
      assert.equal(d.total, perDisc);
      assert.deepEqual(d.byDist, { 20: rounds * 3, 25: rounds * 3, 30: rounds * 3, 35: rounds * 3 });
    }
  });
}

test('points are split by distance and by round', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(0, 20, 2, 1, 0);
  await app.log(0, 35, 2, 0, 1);
  const d = stats(app).stats[0];
  assert.deepEqual(d.byDist, { 20: 5, 25: 0, 30: 0, 35: 1 });
  assert.deepEqual(d.firstByDist, { 20: 2, 25: 0, 30: 0, 35: 0 });
  assert.deepEqual(d.byRound, { 1: 3, 2: 3, 3: 0, 4: 0, 5: 0 });
  assert.deepEqual(d.madeByRound, { 1: 2, 2: 2, 3: 0, 4: 0, 5: 0 });
});

test('ties are broken by 1st putts, then feel, then fewer spit-outs, then list order', async () => {
  const order = (app) => stats(app).ranked.map((d) => d.m);
  const app = openApp();
  // disc 0: 2 points from two 2nd putts; disc 1: 2 points from one 1st putt
  await app.log(0, 20, 1, 0, 1);
  await app.log(0, 25, 1, 0, 1);
  await app.log(1, 20, 1, 1, 0);
  await app.log(2, 20, 1, 1, 0);
  assert.deepEqual(order(app).slice(0, 3), [1, 2, 0]);
  await app.tapRow('feelList', 'spit', { m: '1', v: '1' });
  assert.deepEqual(order(app).slice(0, 3), [2, 1, 0], 'fewer spit-outs wins');
  await app.tapRow('feelList', 'conf', { m: '1', v: '4' });
  assert.deepEqual(order(app).slice(0, 3), [1, 2, 0], 'feel counts before spit-outs');
});

test('replacing an outcome rescores the pair and keeps its spit-out', async () => {
  const app = openApp();
  await app.select(0, 20, 1);
  await app.press('flagSpit');
  await app.putt(0, 0);
  await app.log(0, 20, 1, 1, 1);
  const d = stats(app).stats[0];
  assert.equal(d.n, 1);
  assert.equal(d.total, 3);
  assert.equal(d.spits, 1);
});

test('overall totals, comebacks and longest streak', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 0, 1); // miss, make
  await app.log(1, 20, 1, 1, 1); // make, make
  await app.log(2, 20, 1, 1, 0); // make, miss
  await app.log(3, 25, 1, 0, 0);
  const t = plain(app.run('overallFrom(computeStats().stats)'));
  assert.deepEqual([t.n, t.putts, t.made, t.first, t.second, t.pts], [4, 8, 4, 2, 2, 6]);
  assert.deepEqual(t.byD[20], { n: 3, first: 2, second: 2 });
  const x = plain(app.call('entryExtras'));
  assert.equal(x.bestStreak, 4);
  assert.equal(x.comeback, 1);
  assert.equal(x.both, 1);
  assert.equal(x.none, 1);
});

for (const order of ['walk', 'station']) {
  test(`auto-advance visits every slot exactly once (${order} order)`, async () => {
    const app = openApp();
    app.setting('order', order);
    for (let i = 0; i < 100; i++) await app.putt(1, 0);
    assert.equal(Object.keys(app.state.entries).length, 100);
    assert.equal(app.state.undo.length, 100);
  });
}

test('no disc leads twice at a distance before every disc has led, or twice in a row', () => {
  const app = openApp();
  for (let n = 2; n <= 8; n++) {
    for (let i = 0; i < 50; i++) {
      for (const list of Object.values(plain(app.call('randomStarts', n)))) {
        assert.equal(list.length, 5);
        const firstPass = list.slice(0, n);
        assert.equal(new Set(firstPass).size, firstPass.length);
        list.forEach((m, k) => { if (k) assert.notEqual(m, list[k - 1]); });
      }
    }
  }
});

test('the clock stops on the last putt and restarts after Undo', async () => {
  const app = openApp();
  app.call('setRounds', 2);
  await app.fill();
  assert.equal(app.state.finishedAt, app.clock.now());
  await app.press('undoBtn');
  assert.equal(app.state.finishedAt, null);
});

test('saving a test keeps its scores, ranks and every pair', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.select(1, 35, 2);
  await app.press('flagSpit');
  await app.putt(1, 0);
  await app.saveTest('League night');
  const { history, entries, undo } = app.state;
  assert.deepEqual(entries, {});
  assert.deepEqual(undo, []);
  assert.equal(history.length, 1);
  const [h] = history;
  assert.equal(h.label, 'League night');
  assert.deepEqual([h.n, h.rounds, h.slots], [2, 5, 100]);
  assert.deepEqual(h.molds.map((m) => m.total), [3, 2, 0, 0, 0]);
  assert.deepEqual(h.molds.map((m) => m.rank), [1, 2, 3, 4, 5]);
  assert.deepEqual(h.pairs, [[0, 0, 0, 1, 3], [30, 1, 3, 2, 5]]);
});

test('starting over adds nothing to saved tests; cancelling changes nothing', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  app.answers.confirm = false;
  await app.press('discardBtn');
  await app.saveTest(null);
  assert.equal(Object.keys(app.state.entries).length, 1);
  app.answers.confirm = true;
  await app.press('discardBtn');
  assert.deepEqual(app.state.entries, {});
  assert.deepEqual(app.state.history, []);
});

test('tests of different lengths are scaled to the same 60 points', async () => {
  const app = openApp();
  for (const r of [2, 5]) {
    app.call('setRounds', r);
    await app.fill(() => [1, 0]);
    await app.saveTest(`${r} rounds`);
  }
  const rows = plain(app.run('allTimeStats(trendSessions(), trendEntities(trendSessions()))'));
  assert.equal(rows.length, 5);
  for (const r of rows) {
    assert.ok(r.scores.every((s) => Math.abs(s - 40) < 1e-9));
    assert.ok(Math.abs(r.avg - 40) < 1e-9);
  }
});

test('changing the disc list moves scores with their disc', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(1, 20, 1, 1, 0);
  await app.log(2, 20, 1, 0, 1);
  await app.tapRow('lineup', 'down', { i: '0' });
  let s = stats(app).stats;
  assert.deepEqual(s.slice(0, 3).map((d) => [d.mold.short, d.total]), [['KC Aviar', 2], ['JK Aviar', 3], ['Wizard', 1]]);
  await app.tapRow('lineup', 'remove', { i: '0' });
  s = stats(app).stats;
  assert.deepEqual(s.map((d) => [d.mold.short, d.total]), [['JK Aviar', 3], ['Wizard', 1], ['Judge', 0], ['Focus', 0]]);
});

test('every tab draws without an error, empty and with data', async () => {
  const app = openApp();
  const tabs = ['entry', 'standings', 'trends', 'feel', 'settings', 'log'];
  for (const t of tabs) app.call('showView', t);
  app.call('setRounds', 2);
  for (let i = 0; i < 3; i++) {
    await app.fill((s) => [(s.m + i) % 2, s.c % 2]);
    await app.saveTest('T' + i);
  }
  await app.log(0, 20, 1, 1, 1);
  for (const t of tabs) app.call('showView', t);
});

test('the CSV export has one correct row per pair', async () => {
  const app = openApp();
  await app.select(0, 25, 2);
  await app.press('flagSpit');
  await app.el('noteInput').fire('input', { target: { value: 'wind, "gusty"' } });
  await app.putt(1, 0);
  const rows = app.call('buildCSV').replace('\ufeff', '').trim().split('\r\n');
  assert.deepEqual(rows, [
    'Cycle,Putter Mold,Distance (ft),1st Putt,2nd Putt,Pair Points,Notes',
    '2,JK Pro Aviar,25,1,0,2,"Spit-out; wind, ""gusty"""',
  ]);
});

test('the current-test CSV leaves out saved tests; the all-tests CSV has both', async () => {
  const app = openApp();
  await app.fill(() => [1, 0]);
  await app.saveTest('League night');
  await app.log(0, 20, 1, 1, 1);
  const rows = (name) => app.call(name).replace('\ufeff', '').trim().split('\r\n').slice(1);
  assert.equal(rows('buildCSV').length, 1);
  const all = rows('buildHistoryCSV');
  assert.equal(all.filter((r) => r.startsWith('League night,')).length, 5);
  assert.equal(all.filter((r) => r.startsWith('Current test (not saved yet),')).length, 5);
});
