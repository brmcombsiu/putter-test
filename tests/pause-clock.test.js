'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openApp } = require('./harness.js');

const MIN = 60000;
const shown = (app) => { app.call('tickTimer'); return app.el('timerText').textContent; };
const looksPaused = (app) => { app.call('tickTimer'); return app.el('sessionTimer').classList.contains('paused'); };

test('tapping the clock pauses it, tapping again restarts it', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.tick(MIN);
  await app.press('sessionTimer');
  assert.equal(looksPaused(app), true);
  await app.tick(10 * MIN);
  assert.equal(shown(app), '1:00');
  await app.press('sessionTimer');
  assert.equal(looksPaused(app), false);
  await app.tick(MIN);
  assert.equal(shown(app), '2:00');
});

test('the next score restarts a paused clock', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.tick(MIN);
  await app.press('sessionTimer');
  await app.log(1, 20, 1, 0, 1, 5 * MIN);
  assert.equal(looksPaused(app), false);
  assert.equal(shown(app), '1:00');
  await app.tick(MIN);
  assert.equal(shown(app), '2:00');
});

test('choosing a slot, a spit-out or Undo leaves the clock paused', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(1, 20, 1, 1, 1);
  await app.press('sessionTimer');
  await app.select(0, 20, 1);
  await app.press('flagSpit');
  await app.press('undoBtn');
  assert.equal(looksPaused(app), true);
});

test('there is nothing to pause before the first score or after the last', async () => {
  const app = openApp();
  await app.press('sessionTimer');
  assert.equal(app.state.pausedAt, null);
  app.call('setRounds', 2);
  await app.fill();
  await app.press('sessionTimer');
  assert.equal(app.state.pausedAt, null);
});

test('undoing the only score ends the pause, so the next clock starts running from 0:00', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.press('sessionTimer');
  await app.press('undoBtn');
  assert.equal(app.state.pausedAt, null);
  await app.log(0, 20, 1, 1, 1, 5 * MIN);
  await app.tick(MIN);
  assert.equal(shown(app), '1:00');
});

test('a pause survives closing the app', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.tick(MIN);
  await app.press('sessionTimer');
  const again = app.reopen();
  await again.tick(20 * MIN);
  assert.equal(looksPaused(again), true);
  assert.equal(shown(again), '1:00');
  await again.log(1, 20, 1, 1, 1, 0);
  const third = again.reopen();
  await third.tick(MIN - 1000);
  assert.equal(shown(third), '2:00');
});

test('deleting the first score keeps only the pauses after the new start', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.press('sessionTimer');
  await app.log(1, 20, 1, 1, 1, 5 * MIN); // ends the pause; becomes the first score below
  await app.tick(MIN);
  app.run("delete S.entries['0-20-1']; save()");
  assert.equal(shown(app), '1:00');
});

test('a saved test leaves paused time out of how long it took', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.press('sessionTimer');
  await app.log(1, 20, 1, 1, 1, 5 * MIN);
  await app.log(2, 20, 1, 1, 1, 2 * MIN);
  await app.press('sessionTimer'); // still paused when saved: after the last score, so not counted
  await app.tick(MIN);
  await app.saveTest('Break');
  const h = app.reopen().state.history[0];
  assert.equal(h.end - h.start, 7 * MIN);
  assert.equal(h.paused, 5 * MIN);
  app.call('showView', 'trends');
  assert.match(app.el('sessionList').innerHTML, / · 2:00</);
  assert.equal(app.state.pausedAt, null);
  assert.deepEqual(app.state.pauses, []);
});

test('pauses from another phone in the same test are merged and never counted twice', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  const other = app.reopen(); // same test on a second phone
  await app.press('sessionTimer');
  await app.log(1, 20, 1, 1, 1, 5 * MIN);
  await app.tick(MIN);
  app.call('mergeRemote', { ...app.state, phone: 'other' }); // its own pause again: nothing changes
  assert.equal(app.state.pauses.length, 1);
  assert.equal(shown(app), '1:00');

  other.call('mergeRemote', { ...app.state, phone: 'first' });
  assert.deepEqual(other.state.pauses, app.state.pauses);
  const [[from, to]] = app.state.pauses;
  other.call('mergeRemote', { ...app.state, phone: 'first', pauses: [[from + MIN, to]] }); // overlaps
  assert.equal(other.call('pausedMs', from, to), 5 * MIN);
});
