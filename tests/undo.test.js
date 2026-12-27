'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openApp } = require('./harness.js');

function openEditor(app, key) { app.call('openEdit', key); }

test('Undo removes the last pair and goes back to its slot', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(3, 30, 2, 1, 0);
  await app.press('undoBtn');
  assert.deepEqual(Object.keys(app.state.entries), ['0-20-1']);
  assert.deepEqual(app.state.sel, { m: 3, d: 30, c: 2 });
});

test('Undo restores a replaced pair exactly', async () => {
  const app = openApp();
  await app.select(0, 20, 1);
  await app.press('flagSpit');
  await app.putt(1, 0);
  const before = app.state.entries;
  await app.log(0, 20, 1, 0, 0);
  await app.press('undoBtn');
  assert.deepEqual(app.state.entries, before);
});

test('Undo reverses a spit-out change', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 0);
  await app.select(0, 20, 1);
  await app.press('flagSpit');
  assert.equal(app.state.entries['0-20-1'].spit, true);
  await app.press('undoBtn');
  assert.equal(app.state.entries['0-20-1'].spit, false);
});

test('Undo reverses a delete from the entry log', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 0);
  const before = app.state.entries;
  openEditor(app, '0-20-1');
  await app.press('eDelete');
  assert.deepEqual(app.state.entries, {});
  await app.press('undoBtn');
  assert.deepEqual(app.state.entries, before);
});

test('Undo reverses an edit that moved one pair on top of another', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(1, 25, 2, 0, 0);
  const before = app.state.entries;
  openEditor(app, '0-20-1');
  Object.assign(app.el('eMold'), { value: '1' });
  Object.assign(app.el('eDist'), { value: '25' });
  Object.assign(app.el('eCycle'), { value: '2' });
  await app.press('eSave');
  assert.deepEqual(Object.keys(app.state.entries), ['1-25-2']);
  assert.equal(app.state.entries['1-25-2'].p1, true);
  await app.press('undoBtn');
  assert.deepEqual(app.state.entries, before);
});

test('undoing everything returns to an empty test, and one more Undo is harmless', async () => {
  const app = openApp();
  for (let i = 0; i < 10; i++) await app.putt(i % 2, 1);
  for (let i = 0; i < 11; i++) await app.press('undoBtn');
  assert.deepEqual(app.state.entries, {});
  assert.deepEqual(app.state.undo, []);
});

test('Undo still works after closing and reopening the app', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(1, 20, 1, 1, 1);
  const again = app.reopen();
  assert.deepEqual(again.state.entries, app.state.entries);
  await again.press('undoBtn');
  assert.deepEqual(Object.keys(again.state.entries), ['0-20-1']);
});

test('Undo keeps the last 100 changes', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.select(0, 20, 1);
  for (let i = 0; i < 105; i++) await app.press('flagSpit');
  assert.equal(app.state.undo.length, 100);
});

test('Undo cannot reach into the previous test, or past a disc list change', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.saveTest('One');
  await app.press('undoBtn');
  assert.deepEqual(app.state.entries, {});
  await app.log(0, 20, 1, 1, 1);
  await app.tapRow('lineup', 'down', { i: '0' });
  await app.press('undoBtn');
  assert.deepEqual(Object.keys(app.state.entries), ['1-20-1']);
});

test('switching to fewer rounds drops the extra rounds only after asking', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(0, 20, 5, 1, 1);
  app.answers.confirm = false;
  app.call('setRounds', 3);
  assert.equal(app.state.settings.rounds, 5);
  assert.equal(Object.keys(app.state.entries).length, 2);
  app.answers.confirm = true;
  app.call('setRounds', 3);
  assert.deepEqual(Object.keys(app.state.entries), ['0-20-1']);
  await app.press('undoBtn');
  assert.deepEqual(Object.keys(app.state.entries), ['0-20-1']);
});

test('Undo never brings back a pair from a round the test no longer has', async () => {
  const app = openApp();
  await app.log(0, 20, 5, 1, 1);
  openEditor(app, '0-20-5');
  await app.press('eDelete');
  app.call('setRounds', 3);
  await app.press('undoBtn');
  assert.deepEqual(Object.keys(app.state.entries), []);
  assert.ok(app.state.sel.c <= 3);
});

test('switching to fewer rounds keeps newer Undo steps that still make sense', async () => {
  const app = openApp();
  await app.log(0, 20, 1, 1, 1);
  await app.log(0, 20, 5, 1, 1);
  openEditor(app, '0-20-5');
  await app.press('eDelete');
  await app.select(1, 25, 5); // round 5 is selected while a round 1 pair is deleted
  openEditor(app, '0-20-1');
  await app.press('eDelete');
  app.call('setRounds', 3);
  await app.press('undoBtn');
  assert.deepEqual(Object.keys(app.state.entries), ['0-20-1']);
  assert.ok(app.state.sel.c <= 3);
  await app.press('undoBtn');
  assert.deepEqual(Object.keys(app.state.entries), ['0-20-1']);
});
