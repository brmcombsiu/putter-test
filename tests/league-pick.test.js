'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openApp } = require('./harness');

const pick = (app) => app.run('(() => { const s = trendSessions(); return leaguePick(allTimeStats(s, trendEntities(s))); })()');
const shown = (app) => { app.call('showView', 'trends'); return app.el('leaguePick').innerHTML; };

test('no pick until two putters have been thrown from every distance', async () => {
  const app = openApp();
  assert.equal(pick(app).pick, null);
  assert.match(shown(app), /No pick yet/);
  for (const d of [20, 25, 30, 35]) await app.log(0, d, 1, 1, 1);
  await app.log(1, 20, 1, 1, 1);
  await app.saveTest('partial');
  assert.equal(pick(app).pick, null);
  assert.match(shown(app), /only JK Aviar has been/);
});

test('a putter only thrown from short range is not picked', async () => {
  const app = openApp();
  for (const d of [20, 25, 30, 35]) { await app.log(0, d, 1, 1, 0); await app.log(1, d, 1, 0, 1); }
  await app.log(2, 20, 1, 1, 1);
  await app.saveTest('partial');
  const q = pick(app);
  assert.equal(q.pick.ent.short, 'JK Aviar');
  assert.equal(q.level, 'early');
  assert.ok(q.waiting.some((r) => r.ent.short === 'Wizard'));
  assert.match(shown(app), /Early guess/);
});

test('a big lead is a clear pick and equal putters are a close call', async () => {
  const clear = openApp();
  await clear.fill((s) => (s.m === 3 ? [1, 1] : [0, 1]));
  await clear.saveTest('T');
  assert.equal(pick(clear).pick.ent.short, 'Judge');
  assert.equal(pick(clear).level, 'clear');
  assert.match(shown(clear), /Dynamic Discs Judge[\s\S]*Clear pick/);

  const close = openApp();
  await close.fill((s) => [s.c % 2, 1]);
  await close.saveTest('T');
  assert.equal(pick(close).level, 'close');
  assert.equal(pick(close).close.length, 4);
});

test('a close rival that feels better is mentioned', async () => {
  const app = openApp();
  await app.fill((s) => [s.c % 2 || (s.m === 0 && s.d === 20), 1]);
  app.run('S').feel[0].conf = 3;
  app.run('S').feel[2].conf = 5;
  await app.saveTest('T');
  assert.equal(pick(app).pick.ent.short, 'JK Aviar');
  assert.match(shown(app), /Wizard feels better to you \(5\.0 vs 3\.0/);
});

test('a putter removed from the disc list is not picked', async () => {
  const app = openApp();
  await app.fill((s) => (s.m === 0 ? [1, 1] : s.m === 1 ? [1, 0] : [0, 0]));
  await app.saveTest('T');
  await app.tapRow('lineup', 'remove', { i: '0' });
  const q = pick(app);
  assert.equal(q.pick.ent.short, 'KC Aviar');
  assert.match(shown(app), /JK Aviar scored higher \(60\.0\) but isn't in your disc list/);
});

test('the current test only counts when it is included', async () => {
  const app = openApp();
  await app.fill((s) => (s.m === 1 ? [1, 1] : [0, 1]));
  assert.equal(pick(app).pick, null);
  app.setting('includeCurrent', true);
  assert.equal(pick(app).pick.ent.short, 'KC Aviar');
});
