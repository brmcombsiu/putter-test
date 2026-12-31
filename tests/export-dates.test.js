'use strict';
process.env.TZ = 'America/New_York'; // before any date is made
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openApp } = require('./harness');

const dates = (app) => app.call('buildHistoryCSV').trim().split('\r\n').slice(1).map((row) => row.split(',')[1]);

// 9:30 pm in New York is already the next day in UTC, in winter and in summer.
for (const [day, now] of [['2026-12-29', Date.UTC(2026, 11, 30, 2, 30)], ['2026-07-04', Date.UTC(2026, 6, 5, 1, 30)]]) {
  test(`an evening test on ${day} is exported under that day`, async () => {
    const app = openApp({ now });
    const files = [];
    app.run('globalThis').shareOrDownload = (name) => files.push(name);
    await app.log(0, 20, 1, 1, 1);
    assert.deepEqual([...new Set(dates(app))], [day], 'current test');
    await app.saveTest('Evening');
    assert.deepEqual([...new Set(dates(app))], [day], 'saved test');
    app.call('exportHistoryCSV');
    assert.deepEqual(files, [`putter-all-tests-${day}.csv`]);
  });
}
