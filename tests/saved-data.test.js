'use strict';
/* Data saved by older versions must open in this one with nothing lost.
   fixtures/ holds what those versions really wrote, produced by running their own app.js
   from git: one finished 3-round test ("Garage") and three pairs of a second test. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openApp, fixture } = require('./harness.js');

for (const version of ['first-release', 'v1.8.0', 'v1.13.0', 'v1.14.0', 'v1.20.0', 'v1.21.0', 'v1.22.0']) {
  test(`data from ${version} opens with every score intact`, async () => {
    const old = fixture(version + '.json');
    const app = openApp({ saved: old });
    const now = app.state;
    assert.deepEqual(now.entries, old.entries);
    assert.deepEqual(now.starts, old.starts);
    assert.deepEqual(now.molds, old.molds);
    assert.deepEqual(now.sel, old.sel);
    assert.equal(now.testId, old.testId);
    assert.equal(now.settings.rounds, 3);
    assert.equal(now.settings.maxDist, 35);

    assert.equal(now.history.length, 1);
    const [h] = now.history;
    assert.equal(h.label, 'Garage');
    assert.deepEqual([h.n, h.rounds, h.slots], [60, 3, 60]);
    assert.deepEqual(h.molds.map((m) => m.total), [30, 23, 16, 18, 26]);
    h.molds.forEach((m, i) => {
      for (const k of ['name', 'rank', 'n', 'first', 'second', 'spits', 'byDist', 'nByDist', 'firstByDist', 'clean', 'notes']) {
        assert.deepEqual(m[k], old.history[0].molds[i][k], k);
      }
    });
    assert.equal(h.pairs ? h.pairs.length : null, ['v1.14.0', 'v1.20.0', 'v1.21.0', 'v1.22.0'].includes(version) ? 60 : null);

    for (const t of ['standings', 'trends', 'feel', 'settings', 'log']) app.call('showView', t);
    await app.press('undoBtn');
    assert.equal(Object.keys(app.state.entries).length, 2);
  });
}

test('data from v1.20.0 keeps its clock pauses', () => {
  const old = fixture('v1.20.0.json');
  const now = openApp({ saved: old }).state;
  assert.ok(old.pausedAt && old.pauses.length);
  assert.deepEqual([now.pausedAt, now.pauses], [old.pausedAt, old.pauses]);
});

test('opening old data a second time changes nothing more', () => {
  const once = openApp({ saved: fixture('first-release.json') });
  once.call('save');
  assert.deepEqual(once.reopen().state, once.state);
});

test('v1.13 defaults replace older choices once, then the choice sticks', () => {
  const old = fixture('v1.8.0.json');
  Object.assign(old.settings, { autoAdvance: false, order: 'station' });
  const app = openApp({ saved: old });
  assert.deepEqual([app.state.settings.autoAdvance, app.state.settings.order], [true, 'walk']);
  app.setting('autoAdvance', false);
  app.setting('order', 'station');
  app.call('save');
  const again = app.reopen().state.settings;
  assert.deepEqual([again.autoAdvance, again.order], [false, 'station']);
});

test('v1 data (no disc list, history or settings) opens with the default discs', () => {
  const app = openApp({ saved: {
    version: 1,
    entries: { '4-35-5': { m: 4, d: 35, c: 5, p1: true, p2: false, ts: 1766200000000 } },
    feel: [{ clean: 4, notes: 'smooth' }],
  } });
  const s = app.state;
  assert.equal(s.version, 3);
  assert.equal(s.molds.length, 5);
  assert.equal(s.settings.rounds, 5);
  assert.deepEqual(s.history, []);
  assert.deepEqual(s.entries['4-35-5'],
    { m: 4, d: 35, c: 5, p1: true, p2: false, spit: false, clean: false, note: '', ts: 1766200000000 });
  assert.equal(s.feel[0].clean, 4);
  assert.equal(s.feel[0].notes, 'smooth');
});

test('v2 data (saved tests, no disc list) keeps its saved tests in date order', () => {
  const saved = (id, start) => ({ id, label: id, start, end: start + 1, n: 20,
    molds: [{ name: 'JK Pro Aviar', total: 48, n: 20, first: 16, second: 16, byDist: { 20: 15 }, clean: 4 }] });
  const app = openApp({ saved: { version: 2, entries: {}, history: [saved('b', 2000), saved('a', 1000)] } });
  const { history } = app.state;
  assert.deepEqual(history.map((h) => h.id), ['a', 'b']);
  assert.equal(history[0].rounds, 5);
  assert.equal(history[0].molds[0].total, 48);
  assert.equal(history[0].molds[0].feel, 4);
  assert.equal(history[0].molds[0].byDist[35], 0);
});

test('damaged entries are skipped without losing the good ones', () => {
  const good = fixture('v1.14.0.json');
  good.entries['9-20-1'] = { m: 9, d: 20, c: 1, p1: true };
  good.entries['0-22-1'] = { m: 0, d: 22, c: 1, p1: true };
  good.entries.empty = null;
  good.history.push(null, { id: 'x' });
  const app = openApp({ saved: good });
  assert.deepEqual(Object.keys(app.state.entries), ['0-20-1', '1-20-1', '2-35-3']);
  assert.equal(app.state.history.length, 1);
});

test('unreadable saved data still lets the app open', () => {
  assert.deepEqual(openApp({ saved: '{oops' }).state.entries, {});
});
