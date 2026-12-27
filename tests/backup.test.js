'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openApp, fixture, settle } = require('./harness.js');
const { FakeGitHub } = require('./fake-github.js');

const MIN = 60 * 1000;

// Data with this many saved tests, plus pairs already logged in the current test.
function phoneData(tests, pairs = 0) {
  const base = fixture('v1.14.0.json');
  const [h] = base.history;
  base.history = Array.from({ length: tests }, (_, i) => ({ ...h, id: 'test' + i, label: 'Test ' + i, start: h.start + i, end: h.end + i }));
  base.entries = {};
  base.undo = [];
  const spots = [20, 25, 30, 35].flatMap((d) => [0, 1, 2, 3, 4].map((m) => [m, d]));
  for (const [m, d] of spots.slice(0, pairs)) base.entries[`${m}-${d}-1`] = { m, d, c: 1, p1: true, p2: true, spit: false, clean: false, note: '', ts: h.end + 1000 };
  return base;
}

const connect = async (app, github) => {
  app.el('bkRepo').value = github.repo;
  app.el('bkToken').value = github.token;
  await app.press('bkConnect');
  await settle();
};

/* ---------------- files ---------------- */

test('a JSON backup restores everything on another phone', async () => {
  const app = openApp({ saved: phoneData(3, 7) });
  const other = openApp();
  await other.importFile(app.call('backupData'));
  for (const k of ['entries', 'history', 'molds', 'starts', 'feel', 'testId']) assert.deepEqual(other.state[k], app.state[k], k);
  assert.deepEqual(other.stored.history, app.state.history);
});

test('declining an import, or importing the wrong file, changes nothing', async () => {
  const app = openApp({ saved: phoneData(1, 2) });
  const before = app.state;
  app.answers.confirm = false;
  await app.importFile(phoneData(4));
  app.answers.confirm = true;
  await app.importFile('not json');
  await app.importFile({ hello: 1 });
  assert.deepEqual(app.state, before);
  assert.equal(app.asked.filter((q) => q.kind === 'alert').length, 2);
});

/* ---------------- automatic backup ---------------- */

test('connecting a new repository backs up straight away', async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(2, 3), github });
  await connect(app, github);
  assert.deepEqual(github.data.history, app.state.history);
  assert.deepEqual(github.data.entries, app.state.entries);
});

test('text with accents and emoji survives the round trip', async () => {
  const github = new FakeGitHub();
  const data = phoneData(1, 1);
  data.entries['0-20-1'].note = 'Käse 🥏 “quoted”';
  const app = openApp({ saved: data, github });
  await connect(app, github);
  const fresh = openApp({ github });
  await connect(fresh, github);
  assert.equal(fresh.state.entries['0-20-1'].note, 'Käse 🥏 “quoted”');
});

test('the access token is never written to a backup or an export', async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(1, 1), github });
  await connect(app, github);
  assert.ok(github.commits.length > 0);
  for (const c of github.commits) assert.ok(!c.includes(github.token));
  assert.ok(!JSON.stringify(app.call('backupData')).includes(github.token));
  assert.ok(!JSON.stringify(app.stored).includes(github.token));
});

test('putts are backed up within a few minutes, in one go rather than one by one', async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(1, 1), github });
  await connect(app, github);
  await app.tick(10 * MIN);
  const before = github.commits.length;
  for (let i = 0; i < 5; i++) await app.putt(1, 1, 5000);
  assert.equal(github.commits.length, before);
  await app.tick(3 * MIN);
  assert.equal(github.commits.length, before + 1);
  assert.equal(Object.keys(github.data.entries).length, 6);
  await app.tick(30 * MIN);
  assert.equal(github.commits.length, before + 1, 'nothing changed, so nothing is sent');
});

test('leaving the app, or saving a test, backs up without waiting', async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(1, 1), github });
  await connect(app, github);
  await app.putt(1, 1, 1000);
  await app.leave();
  assert.equal(Object.keys(github.data.entries).length, 2);
  await app.saveTest('Done');
  await app.tick(1000);
  assert.equal(github.data.history.length, 2);
});

test('with no signal it catches up once back online', async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(1, 1), github });
  await connect(app, github);
  await app.signal(false);
  await app.putt(1, 1);
  await app.tick(10 * MIN);
  assert.equal(Object.keys(github.data.entries).length, 1);
  await app.signal(true);
  await app.tick(MIN);
  assert.equal(Object.keys(github.data.entries).length, 2);
});

test('a failed backup is reported, keeps the data, and is retried on reopening', async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(1, 1), github });
  await connect(app, github);
  github.down = true;
  await app.putt(1, 1);
  await app.tick(10 * MIN);
  assert.ok(app.backupSettings.err);
  github.down = false;
  const again = app.reopen();
  assert.equal(Object.keys(again.state.entries).length, 2);
  await again.tick(MIN);
  assert.equal(Object.keys(github.data.entries).length, 2);
  assert.equal(again.backupSettings.err, '');
});

test('a wrong token is reported and leaves the backup alone', async () => {
  const github = new FakeGitHub({ data: phoneData(2) });
  const app = openApp({ saved: phoneData(3), github });
  app.el('bkRepo').value = github.repo;
  app.el('bkToken').value = 'wrong';
  await app.press('bkConnect');
  await settle();
  assert.match(app.backupSettings.err, /token/);
  assert.equal(github.commits.length, 1);
});

test('a public repository is refused unless you agree', async () => {
  const github = new FakeGitHub();
  github.private = false;
  const app = openApp({ saved: phoneData(1), github });
  app.answers.confirm = false;
  await connect(app, github);
  assert.equal(github.commits.length, 0);
});

/* ---------------- protecting a better backup ---------------- */

test('a new phone is offered the backup and loads it', async () => {
  const data = phoneData(4, 5);
  const github = new FakeGitHub({ data });
  const app = openApp({ github });
  await connect(app, github);
  assert.equal(app.state.history.length, 4);
  assert.deepEqual(app.state.entries, data.entries);
});

for (const [what, tests, pairs] of [['saved tests', 4, 0], ['only an unfinished first test', 0, 12]]) {
  test(`an empty phone never replaces a backup with ${what} by itself`, async () => {
    const github = new FakeGitHub({ data: phoneData(tests, pairs) });
    const app = openApp({ github });
    app.answers.confirm = false;
    await connect(app, github);
    await app.leave();
    await app.tick(30 * MIN);
    assert.equal(github.data.history.length, tests);
    assert.equal(Object.keys(github.data.entries).length, pairs);
  });
}

test('a phone known to have fewer saved tests never replaces the backup by itself', async () => {
  const github = new FakeGitHub({ data: phoneData(4) });
  const app = openApp({ saved: phoneData(1), github });
  app.answers.confirm = false; // "load the backup?" → no
  await connect(app, github);
  await app.putt(1, 1);
  await app.tick(30 * MIN);
  await app.leave();
  assert.equal(github.data.history.length, 4);
});

test('Erase everything leaves the backup alone', async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(3, 2), github });
  await connect(app, github);
  app.answers.prompt = 'ERASE';
  await app.press('eraseBtn');
  assert.deepEqual(app.state.history, []);
  await app.putt(1, 1);
  await app.tick(30 * MIN);
  assert.equal(github.data.history.length, 3);
});

test('Restore brings back the backup, and does nothing when declined', async () => {
  const github = new FakeGitHub({ data: phoneData(4, 5) });
  const app = openApp({ saved: phoneData(1, 1), backup: github.settings(), github });
  app.answers.confirm = false;
  await app.press('bkRestore');
  assert.equal(app.state.history.length, 1);
  app.answers.confirm = true;
  await app.press('bkRestore');
  assert.equal(app.state.history.length, 4);
  assert.equal(Object.keys(app.state.entries).length, 5);
  assert.equal(app.stored.history.length, 4);
});

test('Restore reads a backup larger than 1 MB', async () => {
  const data = phoneData(300);
  assert.ok(JSON.stringify(data, null, 1).length > 1024 * 1024);
  const github = new FakeGitHub({ data });
  const app = openApp({ backup: github.settings(), github });
  await app.press('bkRestore');
  assert.equal(app.state.history.length, 300);
});

test('a fuller backup written by another phone is not overwritten', {
  todo: 'known bug: the app only remembers how many saved tests it last saw in the backup',
}, async () => {
  const github = new FakeGitHub();
  const app = openApp({ saved: phoneData(2), github });
  await connect(app, github);
  github.write(JSON.stringify(phoneData(5))); // the other phone backs up
  await app.putt(1, 1);
  await app.tick(30 * MIN);
  assert.equal(github.data.history.length, 5);
});

test('connecting does not overwrite a backup that has more of the current test', {
  todo: 'known gap: with equal numbers of saved tests, the logged pairs are not compared',
}, async () => {
  const github = new FakeGitHub({ data: phoneData(2, 20) });
  const app = openApp({ saved: phoneData(2, 1), github });
  app.answers.confirm = false; // decline anything offered
  await connect(app, github);
  await app.tick(30 * MIN);
  assert.equal(Object.keys(github.data.entries).length, 20);
});
