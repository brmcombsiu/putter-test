'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openApp } = require('./harness.js');

const view = (app) => app.run('currentView');

test('the last putt opens Standings, with the save button showing', async () => {
  const app = openApp();
  const slots = app.call('slotOrder').length;
  await app.fill((s) => [s.m % 2, 1]);
  assert.equal(Object.keys(app.state.entries).length, slots);
  assert.equal(view(app), 'standings');
  assert.equal(app.el('standFinishBtn').hidden, false);
});

test('Standings waits for the last putt, and has no save button before it', async () => {
  const app = openApp();
  await app.fill();
  await app.press('undoBtn');
  app.call('showView', 'standings');
  assert.equal(app.el('standFinishBtn').hidden, true);
  app.call('showView', 'entry');
  await app.log(0, 20, 1, 0, 0); // replacing a pair is not the last putt
  assert.equal(view(app), 'entry');
  await app.fill();
  assert.equal(view(app), 'standings');
});

test('correcting a pair in a finished test stays on Entry', async () => {
  const app = openApp();
  await app.fill();
  app.call('showView', 'entry');
  await app.log(0, 20, 1, 0, 1);
  assert.equal(view(app), 'entry');
});

test('saving from Standings adds the test to Trends and opens Entry for the next one', async () => {
  const app = openApp();
  await app.fill();
  app.answers.prompt = 'Finished';
  await app.press('standFinishBtn');
  assert.equal(app.state.history.length, 1);
  assert.deepEqual(app.state.entries, {});
  assert.equal(view(app), 'entry');
});

test('cancelling the save on Standings changes nothing', async () => {
  const app = openApp();
  await app.fill();
  const before = app.state.entries;
  app.answers.prompt = null;
  await app.press('standFinishBtn');
  assert.deepEqual(app.state.entries, before);
  assert.equal(app.state.history.length, 0);
  assert.equal(view(app), 'standings');
});
