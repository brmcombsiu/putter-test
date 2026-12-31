'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openApp, plain } = require('./harness');

const wizard = (app) => plain(app.run('(() => { const s = trendSessions(); return allTimeStats(s, trendEntities(s)); })()')).find((r) => r.ent.short === 'Wizard');

test('each putter shows its 1st- and 2nd-putt %, overall and by distance', async () => {
  const app = openApp();
  // Wizard: every 1st putt from 20 ft, every 2nd putt except from 35 ft
  await app.fill((s) => (s.m === 2 ? [s.d === 20, s.d !== 35] : [0, 0]));
  await app.saveTest('T');
  const r = wizard(app);
  assert.deepEqual([r.firstPct, r.secondPct], [0.25, 0.75]);
  assert.deepEqual([20, 25, 30, 35].map((d) => [r.distPct[d].first, r.distPct[d].second]), [[1, 1], [0, 1], [0, 1], [0, 0]]);
  app.call('showView', 'trends');
  const card = app.el('allTimeCards').innerHTML.split('<details').find((x) => x.includes('Gateway Wizard'));
  assert.match(card, /1st putt <b>25%<\/b> · 2nd putt <b>75%<\/b>/);
  assert.match(card, /35 ft<\/span>0%<span>1st 0%<\/span><span>2nd 0%/);
});

test('each distance counts equally in 2nd-putt %, and one without putts is left out', async () => {
  const app = openApp();
  for (const c of [1, 2, 3]) await app.log(2, 20, c, 0, 1);
  await app.log(2, 25, 1, 1, 0);
  await app.saveTest('T');
  const r = wizard(app);
  assert.deepEqual([r.firstPct, r.secondPct], [0.5, 0.5]);
  assert.equal(r.distPct[30].second, null);
});
