'use strict';

/* =========================================================
   Putter Test — discs × 2 or 4 distances × 2, 3 or 5 rounds
   (default: 5 discs = 100 pairs). Data lives in localStorage.
   ========================================================= */

const APP_VERSION = '1.25.0'; // keep in step with CACHE in sw.js
const DEFAULT_MOLDS = [
  { name: 'JK Pro Aviar',        short: 'JK Aviar' },
  { name: 'KC Pro Aviar',        short: 'KC Aviar' },
  { name: 'Gateway Wizard',      short: 'Wizard' },
  { name: 'Dynamic Discs Judge', short: 'Judge' },
  { name: 'Discraft Focus',      short: 'Focus' },
];
const DISTS = [20, 25, 30, 35];
// Which distances a test covers: all four, or only the near or far half (a small room / outdoors).
const RANGES = {
  full: { dists: DISTS, name: 'full range', place: 'All four' },
  short: { dists: DISTS.filter((d) => d <= 25), name: 'short range', place: 'Indoors' },
  long: { dists: DISTS.filter((d) => d > 25), name: 'long range', place: 'Outdoors' },
};
for (const q of Object.values(RANGES)) {
  q.min = q.dists[0];
  q.max = q.dists[q.dists.length - 1];
  q.label = `${q.min}–${q.max} ft`;
  q.words = `${q.dists.join(' and ')} ft`; // for the two halves: "20 and 25 ft"
}
// Settings keep the shortest and longest distance (minDist is new in v1.22). Anything else = all four.
const rangeKey = (s) => Object.keys(RANGES).find((k) => s && RANGES[k].min === (Number(s.minDist) || DISTS[0]) && RANGES[k].max === Number(s.maxDist)) || 'full';
const CYCLES = [1, 2, 3, 4, 5];   // every possible round ("Cycle" in the CSV)
const FULL_ROUNDS = 5;             // full test: 5 rounds
const QUICK_ROUNDS = 3;            // quick test: 3 rounds
const ROUND_OPTIONS = [2, 3, 5];   // test lengths offered (rounds per distance)
const validRounds = (v) => (ROUND_OPTIONS.includes(Number(v)) ? Number(v) : FULL_ROUNDS);
const NORM_TOTAL = 60;             // trend scores are scaled to a full test's 60
const MIN_MOLDS = 2;
const MAX_MOLDS = 8;
const DIST_COLORS = ['#9dc8f7', '#519ced', '#2370cd', '#1757ac'];
// One color per disc in trend charts (8 slots, validated on the dark chart surface).
const PALETTE = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const OTHER_COLOR = '#8a919c';
const OUTCOME_LABEL = { 3: 'Both', 2: '1st Only', 1: '2nd Only', 0: 'Miss Both' };
const STORE_KEY = 'putterTest.v1';
const UNDO_LIMIT = 100;
// 2-second, 32×32 looping clips (solid green + silent audio track), WebM and MP4.
// It plays behind the session timer, so the timer turns green while it runs. Playing it is the
// backup way to keep the screen awake where the Wake Lock API isn't available.
const AWAKE_WEBM = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAhTEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggGETbuMU6uEHFO7a1Osggg97AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAwV0GNTGF2ZjYwLjE2LjEwMESJiECfYAAAAAAAFlSua0CmrgEAAAAAAAA414EBc8WI8iBNv3bIE7OcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QL68IA4ImwgSC6gSCagQKuAQAAAAAAAFzXgQJzxYiYrNeTomiFD5yBACK1nIN1bmSIgQCGhkFfT1BVU1aqg2MuoFa7hATEtACDgQLhkZ+BAbWIQOdwAAAAAABiZIEQY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2dA1nNzoGPAgGfImkWjh0VOQ09ERVJEh41MYXZmNjAuMTYuMTAwc3PWY8CLY8WI8iBNv3bIE7NnyKFFo4dFTkNPREVSRIeUTGF2YzYwLjMxLjEwMiBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAyLjAwMDAwMDAwMABzc9djwItjxYiYrNeTomiFD2fIokWjh0VOQ09ERVJEh5VMYXZjNjAuMzEuMTAyIGxpYm9wdXNnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAyLjAwODAwMDAwMAAfQ7Z1RdfngQCji4IAAIAIC+Y7I6tgo72BAACA0AIAnQEqIAAgAABHCIWFiIWEiAICAnWqA/gCCCEIPQD+/fVB/9NI8aR40j5i3/4rf8Vv+K3/8TiAo4qCABWACAissw7Go4qCACmACAissw7Go4qCAD2ACAissw7Go4qCAFGACAissw7Go4qCAGWACAissw7Go4qCAHmACAissw7Go4qCAI2ACAissw7Go4qCAKGACAissw7Go4qCALWACAissw7Go4qCAMmACAissw7Go5WBAMgAsQEAARAQABgAGFgv9AAIcACjioIA3YAICKyzDsajioIA8YAICKyzDsajioIBBYAICKyzDsajioIBGYAICKyzDsajioIBLYAICKyzDsajioIBQYAICKyzDsajioIBVYAICKyzDsajioIBaYAICKyzDsajioIBfYAICKyzDsajioIBkYAICKyzDsajlYEBkACxAQABEBAAGAAYWC/0AAhwAKOKggGlgAgIrLMOxqOKggG5gAgIrLMOxqOKggHNgAgIrLMOxqOKggHhgAgIrLMOxqOKggH1gAgIrLMOxqOKggIJgAgIrLMOxqOKggIdgAgIrLMOxqOKggIxgAgIrLMOxqOKggJFgAgIrLMOxqOKggJZgAgIrLMOxqOVgQJYALEBAAEQEAAYABhYL/QACHAAo4qCAm2ACAissw7Go4qCAoGACAissw7Go4qCApWACAissw7Go4qCAqmACAissw7Go4qCAr2ACAissw7Go4qCAtGACAissw7Go4qCAuWACAissw7Go4qCAvmACAissw7Go4qCAw2ACAissw7Go4qCAyGACAissw7Go5WBAyAAsQEAARAQABgAGFgv9AAIcACjioIDNYAICKyzDsajioIDSYAICKyzDsajioIDXYAICKyzDsajioIDcYAICKyzDsajioIDhYAICKyzDsajioIDmYAICKyzDsajioIDrYAICKyzDsajioIDwYAICKyzDsajioID1YAICKyzDsajioID6YAICKyzDsajlYED6ACxAQABEBAAGAAYWC/0AAhwAKOKggP9gAgIrLMOxqOKggQRgAgIrLMOxqOKggQlgAgIrLMOxqOKggQ5gAgIrLMOxqOKggRNgAgIrLMOxqOKggRhgAgIrLMOxqOKggR1gAgIrLMOxqOKggSJgAgIrLMOxqOKggSdgAgIrLMOxqOKggSxgAgIrLMOxqOVgQSwALEBAAEQEAAYABhYL/QACHAAo4qCBMWACAissw7Go4qCBNmACAissw7Go4qCBO2ACAissw7Go4qCBQGACAissw7Go4qCBRWACAissw7Go4qCBSmACAissw7Go4qCBT2ACAissw7Go4qCBVGACAissw7Go4qCBWWACAissw7Go4qCBXmACAissw7Go5WBBXgAsQEAARAQFGAAYWC/0AAhwACjioIFjYAICKyzDsajioIFoYAICKyzDsajioIFtYAICKyzDsajioIFyYAICKyzDsajioIF3YAICKyzDsajioIF8YAICKyzDsajioIGBYAICKyzDsajioIGGYAICKyzDsajioIGLYAICKyzDsajioIGQYAICKyzDsajlYEGQACxAQABEBAAGAAYWC/0AAhwAKOKggZVgAgIrLMOxqOKggZpgAgIrLMOxqOKggZ9gAgIrLMOxqOKggaRgAgIrLMOxqOKggalgAgIrLMOxqOKgga5gAgIrLMOxqOKggbNgAgIrLMOxqOKggbhgAgIrLMOxqOKggb1gAgIrLMOxqOKggcJgAgIrLMOxqOVgQcIALEBAAEQEAAYABhYL/QACHAAo4qCBx2ACAissw7Go4qCBzGACAissw7Go4qCB0WACAissw7Go4qCB1mACAissw7Go4qCB22ACAissw7Go4qCB4GACAissw7Go4qCB5WACAissw7Go4qCB6mACAissw7Go4qCB72ACAissw7GoJOhioIH0QAICKyzDsZ1ooQAzf5gHFO7a5G7j7OBALeK94EB8YICYPCBEA==';
const AWAKE_MP4 = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAcNbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAuJ0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAACAAAAAgAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAQAAABAAAAAAJabWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAUABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAACBW1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAcVzdGJsAAAAwXN0c2QAAAAAAAAAAQAAALFhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAACAAIABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAAN2F2Y0MBZAAK/+EAGWdkAAqscgRJbARAAAADAEAAAAMCg8SJYRgBAAdo6EODksiw/fj4AAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAA0MAAANDAAAABhzdHRzAAAAAAAAAAEAAAAKAAAIAAAAABRzdHNzAAAAAAAAAAEAAAABAAAAOGN0dHMAAAAAAAAABQAAAAEAABAAAAAAAQAAUAAAAAABAAAgAAAAAAMAAAAAAAAABAAACAAAAAAoc3RzYwAAAAAAAAACAAAAAQAAAAIAAAABAAAAAgAAAAEAAAABAAAAPHN0c3oAAAAAAAAAAAAAAAoAAALOAAAADQAAAA0AAAANAAAADQAAAA0AAAANAAAADQAAAA0AAAANAAAANHN0Y28AAAAAAAAACQAABz0AAAotAAAKTgAACmsAAAqIAAAKqQAACsYAAArjAAALBAAAA1V0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAACAAAAAAAAB9AAAAAAAAAAAAAAAAEBAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAEAAABAAAAAALNbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABWIgAAsERVxAAAAAAALWhkbHIAAAAAAAAAAHNvdW4AAAAAAAAAAAAAAABTb3VuZEhhbmRsZXIAAAACeG1pbmYAAAAQc21oZAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAACPHN0YmwAAAB+c3RzZAAAAAAAAAABAAAAbm1wNGEAAAAAAAAAAQAAAAAAAAAAAAEAEAAAAABWIgAAAAAANmVzZHMAAAAAA4CAgCUAAgAEgICAF0AVAAAAAAAfQAAAAwIFgICABROIVuUABoCAgAECAAAAFGJ0cnQAAAAAAAAfQAAAAwIAAAAgc3R0cwAAAAAAAAACAAAALAAABAAAAAABAAAARAAAAGRzdHNjAAAAAAAAAAcAAAABAAAAAQAAAAEAAAACAAAABQAAAAEAAAADAAAABAAAAAEAAAAFAAAABQAAAAEAAAAGAAAABAAAAAEAAAAIAAAABQAAAAEAAAAJAAAADQAAAAEAAADIc3RzegAAAAAAAAAAAAAALQAAABUAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAADRzdGNvAAAAAAAAAAkAAAoYAAAKOgAAClsAAAp4AAAKlQAACrYAAArTAAAK8AAACxEAAAAac2dwZAEAAAByb2xsAAAAAgAAAAH//wAAABxzYmdwAAAAAHJvbGwAAAABAAAALQAAAAEAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAAEEG1kYXQAAAKvBgX//6vcRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MSByZWY9MTYgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MzoweDEzMyBtZT11bWggc3VibWU9MTAgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0yNCBjaHJvbWFfbWU9MSB0cmVsbGlzPTIgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9OCBiX3B5cmFtaWQ9MiBiX2FkYXB0PTIgYl9iaWFzPTAgZGlyZWN0PTMgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj01IHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NjAgcmM9Y3JmIG1idHJlZT0xIGNyZj00MC4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAAF2WIgQACf/5tC8yxHk5JraWNHAkTu3+BAAAACUGaCS2If/8pYN4CAExhdmM2MC4zMS4xMDIAAjBADgAAAAlBnhCHEEv/kIEBGCAHARggBwEYIAcBGCAHARggBwAAAAkBnhgmiH//nYABGCAHARggBwEYIAcBGCAHAAAACQGeGEaIf/+dgQEYIAcBGCAHARggBwEYIAcAAAAJAZ4YZoh//52BARggBwEYIAcBGCAHARggBwEYIAcAAAAJAZ4YrUh//52BARggBwEYIAcBGCAHARggBwAAAAkBnhjNSH//nYEBGCAHARggBwEYIAcBGCAHAAAACQGeGO1If/+dgAEYIAcBGCAHARggBwEYIAcBGCAHAAAACQGeGQ1If/+dgAEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAc=';

const $ = (id) => document.getElementById(id);
const slotKey = (m, d, c) => `${m}-${d}-${c}`;
const pairPts = (e) => (e.p1 ? 2 : 0) + (e.p2 ? 1 : 0);
const pct = (num, den) => (den ? Math.round((num / den) * 100) + '%' : '–');
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
// Everything below depends on this test's rounds (2, 3 or 5) and distances (20–25, 30–35 or 20–35 ft).
const rounds = () => S.settings.rounds;
const cycles = () => CYCLES.slice(0, rounds());
const testRange = () => rangeKey(S.settings);
const testDists = () => RANGES[testRange()].dists;
const slotsPerMold = () => testDists().length * rounds();  // 20 full · 12 quick
const maxPerDist = () => rounds() * 3;               // 15 full · 9 quick
const maxTotal = () => maxPerDist() * testDists().length;  // 60 full · 36 quick
const firstMax = () => slotsPerMold();               // 1st putts per disc
const totalSlots = () => S.molds.length * slotsPerMold();
const FEEL_RATINGS = [
  { k: 'clean', label: 'Release', hint: 'Leaves your hand cleanly: no grip-lock, wobble or nose-up' },
  { k: 'grip', label: 'Grip & comfort', hint: 'Rim depth, plastic and feel suit your hand' },
  { k: 'flight', label: 'Flight', hint: 'Holds the line you aim at, no early fade or turn' },
  { k: 'conf', label: 'Confidence', hint: 'How much you trust it on a putt that matters' },
];
const RATING_WORDS = ['', 'Poor', 'Meh', 'OK', 'Good', 'Great'];
const FEEL_TAGS = [
  ['Comfortable', 1], ['Grippy', 1], ['Flies straight', 1], ['Sticks in chains', 1], ['Easy to aim', 1],
  ['Slick', 0], ['Wobbles', 0], ['Fades early', 0], ['Turns over', 0], ['Grip-locks', 0],
  ['Rim too deep', 0], ['Rim too shallow', 0], ['Too stiff', 0], ['Too floppy', 0], ['Spits out', 0],
];
const blankFeel = () => ({ clean: null, grip: null, flight: null, conf: null, matched: null, extraSpits: 0, notes: '', tags: [] });
const rating = (v) => { const x = Number(v); return x >= 1 && x <= 5 ? x : null; };
// Feel score: average of whichever ratings were given (1–5), or null.
function feelScore(f) {
  const vals = f ? FEEL_RATINGS.map((r) => f[r.k]).filter((v) => v) : [];
  return vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : null;
}
const cleanTags = (t) => (Array.isArray(t) ? t.map(String).filter((x) => FEEL_TAGS.some((ft) => ft[0] === x)) : []);
const autoShort = (name) => (name.length <= 10 ? name : name.split(/\s+/).pop().slice(0, 10));

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/* ---------------- rotation ---------------- */

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// For every distance, pick which disc leads off each round. Draws from a shuffled
// "bag" of all discs, so each disc leads once before any disc leads twice, and the
// same disc never leads two rounds in a row.
function randomStarts(n) {
  const out = {};
  for (const d of DISTS) {
    const list = [];
    while (list.length < CYCLES.length) {
      const bag = shuffle([...Array(n).keys()]);
      if (n > 1 && list.length && bag[0] === list[list.length - 1]) bag.push(bag.shift());
      list.push(...bag);
    }
    out[d] = list.slice(0, CYCLES.length);
  }
  return out;
}

// Throwing order for one round at one station: starts at the random lead-off
// disc, then follows the disc list.
function moldsAt(d, c) {
  const n = S.molds.length;
  const start = S.starts[d][c - 1] % n;
  return S.molds.map((_, i) => (start + i) % n);
}

function slotOrder() {
  const list = [];
  if (S.settings.order === 'walk') {
    for (const c of cycles()) for (const d of testDists()) for (const m of moldsAt(d, c)) list.push({ m, d, c });
  } else {
    for (const d of testDists()) for (const c of cycles()) for (const m of moldsAt(d, c)) list.push({ m, d, c });
  }
  return list;
}

function firstEmptyAt(d) {
  return slotOrder().find((s) => s.d === d && !S.entries[slotKey(s.m, s.d, s.c)]) || null;
}

function firstEmpty() {
  return slotOrder().find((s) => !S.entries[slotKey(s.m, s.d, s.c)]) || null;
}

function advance() {
  const list = slotOrder();
  const idx = list.findIndex((s) => s.m === S.sel.m && s.d === S.sel.d && s.c === S.sel.c);
  for (let i = 1; i <= list.length; i++) {
    const s = list[(idx + i) % list.length];
    if (!S.entries[slotKey(s.m, s.d, s.c)]) { S.sel = { ...s }; return true; }
  }
  return false;
}

/* ---------------- state ---------------- */

// history, settings and the disc list survive "New test"; everything else is per-test.
function defaultState(history = [], settings = null, molds = DEFAULT_MOLDS) {
  const starts = randomStarts(molds.length);
  const first = RANGES[rangeKey(settings)].min;
  return {
    version: 3,
    created: new Date().toISOString(),
    testId: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    molds: molds.map((m) => ({ name: m.name, short: m.short })),
    starts,
    entries: {},
    feel: molds.map(blankFeel),
    settings: settings || { autoAdvance: true, order: 'walk', defaultsV: 2, keepAwake: true, seenVersion: '', includeCurrent: false, autoMax: true, rounds: FULL_ROUNDS, minDist: 20, maxDist: 35, orient: 'landscape', hand: 'right' },
    sel: { m: starts[first][0], d: first, c: 1 },
    finishedAt: null, // time of the last putt once every slot is filled (stops the timer)
    pausedAt: null,   // when the clock was paused, while it is paused
    pauses: [],       // finished pauses of this test: [from, to]
    undo: [],
    history,
  };
}

function cleanEntry(e, n) {
  const m = Number(e.m), d = Number(e.d), c = Number(e.c);
  if (!(m >= 0 && m < n) || !DISTS.includes(d) || !CYCLES.includes(c)) return null;
  return {
    m, d, c,
    p1: !!e.p1, p2: !!e.p2,
    spit: !!e.spit, clean: !!e.clean,
    note: String(e.note || '').slice(0, 200),
    ts: Number(e.ts) || Date.now(),
  };
}

const roundMap = (o) => Object.fromEntries(CYCLES.map((c) => [c, num(o[c])]));

function cleanSession(h) {
  if (!h || typeof h !== 'object' || !Array.isArray(h.molds)) return null;
  const distMap = (o) => Object.fromEntries(DISTS.map((d) => [d, num(o && o[d])]));
  const molds = h.molds.map((m) => ({
    name: String(m.name || ''),
    short: String(m.short || ''),
    total: num(m.total), n: num(m.n), first: num(m.first), second: num(m.second),
    spits: num(m.spits), cleanTagged: num(m.cleanTagged),
    byDist: distMap(m.byDist), nByDist: distMap(m.nByDist), firstByDist: distMap(m.firstByDist),
    clean: rating(m.clean), grip: rating(m.grip), flight: rating(m.flight), conf: rating(m.conf),
    feel: m.feel === null || m.feel === undefined ? feelScore(m) : num(m.feel) || null,
    tags: cleanTags(m.tags),
    matched: m.matched === 'Y' || m.matched === 'N' ? m.matched : null,
    notes: String(m.notes || ''),
    rank: num(m.rank),
    byRound: m.byRound && typeof m.byRound === 'object' ? roundMap(m.byRound) : null,
    nByRound: m.nByRound && typeof m.nByRound === 'object' ? roundMap(m.nByRound) : null,
    madeByRound: m.madeByRound && typeof m.madeByRound === 'object' ? roundMap(m.madeByRound) : null,
  })).filter((m) => m.name);
  const x = h.x && typeof h.x === 'object'
    ? Object.fromEntries(['both', 'none', 'firstMiss', 'comeback', 'firstMade', 'followUp', 'bestStreak', 'pairs'].map((k) => [k, num(h.x[k])]))
    : null;
  return {
    id: String(h.id || Date.now().toString(36)),
    label: String(h.label || '').slice(0, 60),
    start: num(h.start, Date.now()),
    end: num(h.end, num(h.start, Date.now())),
    ...(num(h.paused) > 0 ? { paused: num(h.paused) } : {}), // ms the clock was paused between start and end
    n: num(h.n),
    rounds: num(h.rounds, FULL_ROUNDS),
    slots: num(h.slots, Math.max(molds.length * DISTS.length * num(h.rounds, FULL_ROUNDS), num(h.n))),
    molds,
    x,
    pairs: Array.isArray(h.pairs)
      ? h.pairs.filter((q) => Array.isArray(q) && q.length >= 5 && q.slice(0, 5).every((v) => Number.isFinite(Number(v)))
        && DISTS[Number(q[2])] !== undefined && Number(q[1]) >= 0 && Number(q[1]) < molds.length)
        .map((q) => q.slice(0, 5).map(Number))
      : null,
    ...(h.live ? { live: String(h.live) } : {}), // copy of a test still in progress on that phone
  };
}

function cleanMolds(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const molds = [];
  for (const m of raw) {
    const name = String((m && m.name) || '').trim().slice(0, 40);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    molds.push({ name, short: String(m.short || '').trim().slice(0, 10) || autoShort(name) });
  }
  return molds.length >= MIN_MOLDS && molds.length <= MAX_MOLDS ? molds : null;
}

function cleanStarts(raw, n) {
  if (!raw || typeof raw !== 'object') return null;
  for (const d of DISTS) {
    const a = raw[d];
    if (!Array.isArray(a) || a.length !== CYCLES.length || a.some((v) => !(Number(v) >= 0 && Number(v) < n))) return null;
  }
  return Object.fromEntries(DISTS.map((d) => [d, raw[d].map(Number)]));
}

// Accepts v1 (fixed 5 discs), v2 (+history) and v3 (+disc list, random starts) data.
function normalize(raw, keepUndo) {
  if (!raw || typeof raw !== 'object' || typeof raw.entries !== 'object') throw new Error('Not a Putter Test backup');
  const history = (Array.isArray(raw.history) ? raw.history : []).map(cleanSession).filter(Boolean)
    .sort((a, b) => a.start - b.start);
  const molds = cleanMolds(raw.molds) || DEFAULT_MOLDS;
  const out = defaultState(history, null, molds);
  const n = out.molds.length;
  if (raw.created) out.created = String(raw.created);
  if (raw.testId) out.testId = String(raw.testId);
  out.starts = cleanStarts(raw.starts, n) || out.starts;
  const maxRound = validRounds(raw.settings && raw.settings.rounds);
  const range = RANGES[rangeKey(raw.settings)];
  for (const e of Object.values(raw.entries || {})) {
    const ce = e && cleanEntry(e, n);
    if (ce && ce.c <= maxRound && range.dists.includes(ce.d)) out.entries[slotKey(ce.m, ce.d, ce.c)] = ce;
  }
  if (Array.isArray(raw.feel)) {
    raw.feel.slice(0, n).forEach((f, i) => {
      if (!f) return;
      out.feel[i] = {
        clean: rating(f.clean), grip: rating(f.grip), flight: rating(f.flight), conf: rating(f.conf),
        matched: f.matched === 'Y' || f.matched === 'N' ? f.matched : null,
        extraSpits: Math.max(0, num(f.extraSpits)),
        notes: String(f.notes || ''),
        tags: cleanTags(f.tags),
      };
    });
  }
  if (raw.settings) {
    out.settings.autoAdvance = raw.settings.autoAdvance !== false;
    out.settings.order = raw.settings.order === 'station' ? 'station' : 'walk';
    // v1.13 new defaults (auto-advance on, walk distances): applied once to older data,
    // after that the phone keeps whatever you choose
    if (num(raw.settings.defaultsV) < 2) { out.settings.autoAdvance = true; out.settings.order = 'walk'; }
    out.settings.defaultsV = 2;
    out.settings.keepAwake = raw.settings.keepAwake !== false; // on unless switched off (older 'wake' ignored)
    out.settings.seenVersion = String(raw.settings.seenVersion || '');
    out.settings.includeCurrent = raw.settings.includeCurrent === true;
    out.settings.autoMax = raw.settings.autoMax !== false;
    out.settings.rounds = maxRound;
    out.settings.minDist = range.min;
    out.settings.maxDist = range.max;
    out.settings.orient = ['landscape', 'portrait', 'any'].includes(raw.settings.orient) ? raw.settings.orient : 'landscape';
    out.settings.hand = raw.settings.hand === 'left' ? 'left' : 'right';
  }
  const s = raw.sel;
  if (s && Number(s.m) >= 0 && Number(s.m) < n && DISTS.includes(Number(s.d)) && CYCLES.includes(Number(s.c))) {
    out.sel = { m: Number(s.m), d: Number(s.d), c: Number(s.c) };
  }
  if (out.sel.c > out.settings.rounds) out.sel.c = 1;
  if (!range.dists.includes(out.sel.d)) out.sel.d = range.min;
  if (raw.finishedAt) out.finishedAt = num(raw.finishedAt) || null;
  if (raw.pausedAt) out.pausedAt = num(raw.pausedAt) || null;
  if (Array.isArray(raw.pauses)) {
    out.pauses = raw.pauses.filter(Array.isArray).map(([a, b]) => [num(a), num(b)]).filter(([a, b]) => a > 0 && b > a);
  }
  if (keepUndo && Array.isArray(raw.undo) && raw.version === 3) out.undo = raw.undo.slice(-UNDO_LIMIT);
  return out;
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return normalize(JSON.parse(raw), true);
  } catch (err) {
    console.warn('Could not load saved data', err);
  }
  return defaultState();
}

const STORAGE_OK = (() => {
  try {
    const t = STORE_KEY + '.probe';
    localStorage.setItem(t, '1');
    localStorage.removeItem(t);
    return true;
  } catch (_) {
    return false;
  }
})();

let S = load();
let saveWarned = false;

// Freeze the clock when the last slot is filled; unfreeze if a slot is emptied again.
function syncFinished() {
  const list = Object.values(S.entries);
  if (list.length >= totalSlots() && list.length) {
    if (!S.finishedAt) { S.finishedAt = Math.max(...list.map((e) => e.ts)); justFinished = true; }
  } else {
    S.finishedAt = null;
  }
  if (S.finishedAt || !list.length) endPause(); // no running clock left to pause
}

let justFinished = false;
function save() {
  syncFinished();
  const urgent = justFinished;
  justFinished = false;
  if (typeof backupSoon === 'function') backupSoon(urgent); // off-phone copy (if set up)
  store();
}

function store() {
  if (!STORAGE_OK) return; // banner explains; data stays in memory
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(S));
  } catch (err) {
    if (!saveWarned) { saveWarned = true; toast('⚠ Save failed — export a JSON backup now'); }
  }
}

/* Apply a set of slot changes as one undoable step. ops: [{key, next|null}] */
function commit(ops, label) {
  const changes = ops.map(({ key }) => ({ key, prev: S.entries[key] || null }));
  for (const { key, next } of ops) {
    if (next) S.entries[key] = next;
    else delete S.entries[key];
  }
  S.undo.push({ changes, sel: { ...S.sel }, label });
  if (S.undo.length > UNDO_LIMIT) S.undo.splice(0, S.undo.length - UNDO_LIMIT);
  save();
}

function undo() {
  const rec = S.undo.pop();
  if (!rec) { toast('Nothing to undo'); return; }
  for (const { key, prev } of [...rec.changes].reverse()) {
    if (prev) S.entries[key] = prev;
    else delete S.entries[key];
  }
  if (rec.sel) S.sel = { ...rec.sel };
  save();
  buzz(15);
  toast('Undid: ' + rec.label);
  renderAll();
}

/* ---------------- stats ---------------- */

function computeStats() {
  const stats = S.molds.map((mold, m) => ({
    m, mold,
    total: 0, n: 0, first: 0, second: 0, spitsLogged: 0, cleanLogged: 0,
    byDist: Object.fromEntries(DISTS.map((d) => [d, 0])),
    nByDist: Object.fromEntries(DISTS.map((d) => [d, 0])),
    firstByDist: Object.fromEntries(DISTS.map((d) => [d, 0])),
    byRound: Object.fromEntries(CYCLES.map((c) => [c, 0])),
    nByRound: Object.fromEntries(CYCLES.map((c) => [c, 0])),
    madeByRound: Object.fromEntries(CYCLES.map((c) => [c, 0])),
  }));
  for (const e of Object.values(S.entries)) {
    const s = stats[e.m];
    if (!s) continue;
    const p = pairPts(e);
    s.total += p; s.n += 1;
    s.byDist[e.d] += p; s.nByDist[e.d] += 1;
    if (e.p1) { s.first += 1; s.firstByDist[e.d] += 1; }
    if (e.p2) s.second += 1;
    s.byRound[e.c] += p; s.nByRound[e.c] += 1; s.madeByRound[e.c] += (e.p1 ? 1 : 0) + (e.p2 ? 1 : 0);
    if (e.spit) s.spitsLogged += 1;
    if (e.clean) s.cleanLogged += 1;
  }
  for (const s of stats) {
    const f = S.feel[s.m];
    s.spits = s.spitsLogged + (f.extraSpits || 0);
    s.cleanRating = f.clean;
    s.feel = feelScore(f);
    s.matched = f.matched;
  }
  const ranked = [...stats].sort((a, b) =>
    b.total - a.total ||
    b.first - a.first ||
    (b.feel || 0) - (a.feel || 0) ||
    a.spits - b.spits ||
    a.m - b.m);
  ranked.forEach((s, i) => { s.rank = i + 1; });
  return { stats, ranked };
}

/* ---------------- overall totals (all discs combined) ---------------- */

// Sum per-disc summary records (current-test stats or saved history records).
// 2nd-putt makes per distance are derived: points = 2 × 1st makes + 2nd makes.
function overallFrom(recs) {
  const t = { n: 0, first: 0, second: 0, pts: 0, spits: 0, byD: {} };
  DISTS.forEach((d) => { t.byD[d] = { n: 0, first: 0, second: 0 }; });
  for (const r of recs) {
    t.n += r.n; t.first += r.first; t.second += r.second; t.pts += r.total; t.spits += r.spits || 0;
    for (const d of DISTS) {
      t.byD[d].n += r.nByDist[d];
      t.byD[d].first += r.firstByDist[d];
      t.byD[d].second += r.byDist[d] - 2 * r.firstByDist[d];
    }
  }
  t.putts = t.n * 2;
  t.made = t.first + t.second;
  return t;
}

// Extras that need individual entries (current test only).
function entryExtras() {
  const list = Object.values(S.entries).sort((a, b) => a.ts - b.ts);
  let both = 0, none = 0, firstMiss = 0, comeback = 0, firstMade = 0, followUp = 0, run = 0, best = 0;
  for (const e of list) {
    if (e.p1 && e.p2) both++;
    if (!e.p1 && !e.p2) none++;
    if (e.p1) { firstMade++; if (e.p2) followUp++; } else { firstMiss++; if (e.p2) comeback++; }
    for (const made of [e.p1, e.p2]) { run = made ? run + 1 : 0; best = Math.max(best, run); }
  }
  return { pairs: list.length, both, none, firstMiss, comeback, firstMade, followUp, bestStreak: best, current: run };
}

const stat = (label, value, sub = '') => `<div class="stat"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;

function totalsCard(t, x, extraStats = '', dists = DISTS) {
  if (!t.n) return '<p class="fine">Nothing logged yet.</p>';
  return `
  <div class="totals">
    <div class="totals-hero">
      <b>${pct(t.made, t.putts)}</b>
      <span>of putts made</span>
      <small>${t.made} of ${t.putts} putts · ${t.n} pairs</small>
    </div>
    <div class="stat-grid">
      ${stat('1st putt', pct(t.first, t.n), `${t.first}/${t.n}`)}
      ${stat('2nd putt', pct(t.second, t.n), `${t.second}/${t.n}`)}
      ${stat('Points', pct(t.pts, t.n * 3), `${t.pts}/${t.n * 3}`)}
      ${x ? stat('Both made', pct(x.both, x.pairs), `${x.both} pairs`) : ''}
      ${x ? stat('Missed both', pct(x.none, x.pairs), `${x.none} pairs`) : ''}
      ${x ? stat('Comeback', pct(x.comeback, x.firstMiss), `2nd made after 1st miss · ${x.comeback}/${x.firstMiss}`) : ''}
      ${x ? stat('Longest streak', x.bestStreak, `made in a row${x.current !== undefined ? ` · now ${x.current}` : ''}`) : ''}
      ${stat('Spit-outs', t.spits)}
      ${extraStats}
    </div>
    <div class="card-splits">${dists.map((d) => {
      const b = t.byD[d];
      return `<div class="split"><span>${d} ft</span>${pct(b.first + b.second, b.n * 2)}<span>1st ${pct(b.first, b.n)}</span></div>`;
    }).join('')}</div>
    <p class="fine">Distance boxes: % of all putts made, then 1st-putt %.</p>
  </div>`;
}

/* ---------------- entry view ---------------- */

const draft = { spitKey: null, note: '', noteOpen: false }; // spitKey: empty slot armed with a spit-out

function selectedEntry() {
  return S.entries[slotKey(S.sel.m, S.sel.d, S.sel.c)] || null;
}

function logOutcome(p1, p2) {
  const { m, d, c } = S.sel;
  const key = slotKey(m, d, c);
  const prev = S.entries[key];
  const replaced = !!prev;
  // a logged pair keeps its own spit-out flag and note when its outcome is replaced
  const spit = prev ? prev.spit : draft.spitKey === key;
  const note = draft.note.trim() || (prev ? prev.note : '');
  const entry = { m, d, c, p1, p2, spit, clean: false, note, ts: Date.now() };
  const p = pairPts(entry);
  const label = `${S.molds[m].short} ${d}ft R${c} ${OUTCOME_LABEL[p]}`;
  endPause(entry.ts); // the next score restarts a paused clock
  commit([{ key, next: entry }], label);

  draft.spitKey = null; draft.note = ''; draft.noteOpen = false;
  $('noteInput').value = '';
  buzz(p ? 30 : [20, 40, 20]);

  let msg = label + (replaced ? ' — replaced' : '');
  const done = Object.keys(S.entries).length;
  const finished = done === totalSlots() && !replaced;
  if (finished) msg = `🏁 All ${totalSlots()} logged!`;
  if (S.settings.autoAdvance) advance();
  toast(msg);
  if (finished) showView('standings'); // the last putt goes straight to the results
  else renderAll();
}

// Spit-out button: on a logged pair it adds/removes the spit-out right away (undoable);
// on an empty slot it stays lit and is saved with the outcome you tap next.
function toggleSpit() {
  const { m, d, c } = S.sel;
  const key = slotKey(m, d, c);
  const cur = S.entries[key];
  if (cur) {
    const on = !cur.spit;
    commit([{ key, next: { ...cur, spit: on } }], `${S.molds[m].short} ${d}ft R${c} spit-out ${on ? 'added' : 'removed'}`);
    toast(`Spit-out ${on ? 'added to' : 'removed from'} ${S.molds[m].short} ${d} ft R${c}`);
    renderAll();
    if (currentView === 'feel') renderFeel();
  } else {
    draft.spitKey = draft.spitKey === key ? null : key;
    renderEntry();
  }
}

function renderEntry() {
  const { m, d, c } = S.sel;
  const entries = S.entries;
  const n = S.molds.length;

  // disc selector: one row up to 5 discs, two rows above that
  const cols = n <= 5 ? n : Math.ceil(n / 2);
  $('moldSel').style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  $('moldSel').innerHTML = S.molds.map((mo, i) => {
    let k = 0;
    for (const dd of testDists()) for (const cc of cycles()) if (entries[slotKey(i, dd, cc)]) k++;
    return `<button role="radio" aria-checked="${i === m}" data-m="${i}">${esc(mo.short)}<span class="sub">${k}/${firstMax()}</span></button>`;
  }).join('');

  $('distSel').style.gridTemplateColumns = `repeat(${testDists().length}, 1fr)`;
  $('distSel').innerHTML = testDists().map((dd) => {
    const k = cycles().filter((cc) => entries[slotKey(m, dd, cc)]).length;
    return `<button role="radio" aria-checked="${dd === d}" data-d="${dd}">${dd}<span class="sub">ft · ${k}/${rounds()}</span></button>`;
  }).join('');

  $('cycleSel').style.gridTemplateColumns = `repeat(${rounds()}, 1fr)`;
  $('cycleSel').innerHTML = cycles().map((cc) => {
    const e = entries[slotKey(m, d, cc)];
    return `<button role="radio" aria-checked="${cc === c}" data-c="${cc}" class="${e ? 'filled' : ''}">R${cc}<span class="sub">${e ? 'done' : '—'}</span></button>`;
  }).join('');

  const cur = selectedEntry();
  const moldTotal = Object.values(entries).filter((e) => e.m === m).reduce((a, e) => a + pairPts(e), 0);
  $('slotStatus').innerHTML = cur
    ? `<span class="warn">Logged: ${OUTCOME_LABEL[pairPts(cur)]}</span> · tap to replace · ${esc(S.molds[m].short)} ${moldTotal}/${maxTotal()}`
    : `<b>${esc(S.molds[m].name)}</b> · ${d} ft · Round ${c} · ${moldTotal}/${maxTotal()} pts`;
  $('stationOrder').innerHTML = `${d} ft, round ${c} order: ` +
    moldsAt(d, c).map((i) => (i === m ? `<b>${esc(S.molds[i].short)}</b>` : esc(S.molds[i].short))).join(' → ');

  // current station = the selected distance: its whole column is banded, its label is a solid tag
  $('slotGrid').style.setProperty('--dists', testDists().length);
  let html = '<div></div>' + testDists().map((dd) => `<div class="sg-head${dd === d ? ' cur-d' : ''}">${dd} ft</div>`).join('');
  S.molds.forEach((mo, i) => {
    html += `<div class="sg-name ${i === m ? 'cur' : ''}">${esc(mo.short)}</div>`;
    for (const dd of testDists()) {
      html += `<div class="sg-cells${dd === d ? ' cur-d' : ''}" style="grid-template-columns: repeat(${rounds()}, 1fr)">`;
      for (const cc of cycles()) {
        const e = entries[slotKey(i, dd, cc)];
        const isCur = i === m && dd === d && cc === c;
        html += `<button class="cell${isCur ? ' cur' : ''}${e && e.spit ? ' spit' : ''}" ${e ? `data-p="${pairPts(e)}"` : ''} data-m="${i}" data-d="${dd}" data-c="${cc}" aria-label="${esc(mo.short)} ${dd} ft round ${cc}${e ? ': ' + OUTCOME_LABEL[pairPts(e)] : ': empty'}"></button>`;
      }
      html += '</div>';
    }
  });
  // legend: each colour is the outcome button it stands for
  html += `<div class="sg-legend">${[3, 2, 1, 0].map((pp) => `<span><i style="background:var(--s${pp})"></i>${OUTCOME_LABEL[pp]}</span>`).join('')}` +
    `${Object.values(entries).some((e) => e.spit) ? '<span><i class="sp"></i>Spit-out</span>' : ''}</div>`;
  $('slotGrid').innerHTML = html;

  // test complete: offer to save it right here instead of the order line
  const complete = Object.keys(entries).length >= totalSlots();
  $('finishBtn').hidden = !complete;
  $('stationOrder').hidden = complete;

  $('flagSpit').setAttribute('aria-pressed', cur ? !!cur.spit : draft.spitKey === slotKey(m, d, c));
  $('flagSpit').textContent = cur && cur.spit ? 'Spit-out ✓' : 'Spit-out';
  $('flagNote').setAttribute('aria-pressed', draft.noteOpen || !!draft.note);
  $('noteInput').classList.toggle('hidden', !draft.noteOpen);

  $('undoBtn').disabled = S.undo.length === 0;
  $('autoAdv').checked = S.settings.autoAdvance;
  $('wakeLock').checked = S.settings.keepAwake;
  renderWakeStatus();
  renderRoundsSwitch();
  tickTimer();

  const done = Object.keys(entries).length;
  const t = overallFrom(computeStats().stats);
  $('entryStats').innerHTML = `<b>${done}/${totalSlots()}</b> pairs · ` +
    (t.n ? `<b>${pct(t.made, t.putts)}</b> made <small>(${t.made}/${t.putts})</small> · 1st <b>${pct(t.first, t.n)}</b>` : 'no putts logged yet');
  const pill = $('progressPill');
  pill.textContent = `${done} / ${totalSlots()}`;
  pill.classList.toggle('done', done === totalSlots());
}

/* ---------------- standings view ---------------- */

function renderStandings() {
  const { stats, ranked } = computeStats();
  $('standFinishBtn').hidden = Object.keys(S.entries).length < totalSlots();
  const start = firstScoreTs();
  const last = Math.max(0, ...Object.values(S.entries).map((e) => e.ts));
  const n = Object.keys(S.entries).length;
  const time = start ? stat(S.finishedAt ? 'Time (finished)' : S.pausedAt ? 'Time (paused)' : 'Time', fmtDuration(clockTime(start, S.finishedAt || Date.now())), n > 1 ? `${Math.round(clockTime(start, last) / 1000 / (n - 1))} s per pair` : '') : '';
  $('myTotals').innerHTML = totalsCard(overallFrom(stats), entryExtras(), time, testDists());

  $('leaderboard').innerHTML = ranked.map((s) => `
    <div class="card ${s.rank === 1 && s.n ? 'first' : ''}">
      <div class="rank">${s.rank}</div>
      <div class="card-name">${esc(s.mold.name)}</div>
      <div class="card-score">${s.total}<small>/${maxTotal()}</small></div>
      <div class="card-meta">1st-putt ${s.first}/${firstMax()} · ${pct(s.first, s.n)} · 2nd ${s.second} · Total ${pct(s.total, s.n * 3)}${s.n < firstMax() ? ` · <i>${s.n}/${firstMax()} logged, % of logged</i>` : ''}</div>
      <div class="card-splits">${testDists().map((d) => `<div class="split"><span>${d} ft</span>${s.byDist[d]}/${maxPerDist()}</div>`).join('')}</div>
    </div>`).join('');

  const est = ranked.filter((st) => st.n).map((st) => ({ name: st.mold.short, color: '#338ced', pairs: st.n, ...discEstimate(st) }));
  $('standSure').innerHTML = est.length >= 2
    ? `<h3 class="chart-title">Is the leader really better? <small>this test only</small></h3>${rankSureHtml(est)}<p class="fine">Based only on the putts in this test. One test is rarely enough. Trends pools all your saved tests.</p>`
    : '';

  $('distLegend').innerHTML = testDists().map((d) => `<span><i style="background:${DIST_COLORS[DISTS.indexOf(d)]}"></i>${d} ft</span>`).join('');
  $('chartTotal').innerHTML = stackedChart(ranked);
  $('chartFirst').innerHTML = firstPctChart(ranked);

  const head = ['Disc', ...testDists().map((d) => d + ' ft'), 'Total', 'Total %', `1st /${firstMax()}`, '1st %', '2nd', 'Spits', 'Feel'];
  $('standTable').innerHTML =
    `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>` +
    ranked.map((s) => `<tr>
      <td>${s.rank}. ${esc(s.mold.short)}</td>
      ${testDists().map((d) => `<td>${s.byDist[d]}</td>`).join('')}
      <td><b>${s.total}</b></td>
      <td>${pct(s.total, s.n * 3)}</td>
      <td>${s.first}</td>
      <td>${pct(s.first, s.n)}</td>
      <td>${s.second}</td>
      <td>${s.spits}</td>
      <td>${s.feel ? s.feel.toFixed(1) : '–'}</td>
    </tr>`).join('') + '</tbody>';
}

const CH = { w: 360, label: 66, right: 44, row: 30, bar: 20, top: 6, axis: 18 };

function stackedChart(ranked) {
  const plotW = CH.w - CH.label - CH.right;
  const x = (v) => (v / maxTotal()) * plotW;
  const h = CH.top + ranked.length * CH.row + CH.axis;
  let svg = `<svg viewBox="0 0 ${CH.w} ${h}" xmlns="http://www.w3.org/2000/svg">`;
  for (const t of [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxTotal())) {
    const gx = CH.label + x(t);
    svg += `<line class="grid" x1="${gx}" x2="${gx}" y1="${CH.top}" y2="${h - CH.axis}"/>`;
    svg += `<text class="muted" x="${gx}" y="${h - 4}" text-anchor="middle">${t}</text>`;
  }
  ranked.forEach((s, i) => {
    const y = CH.top + i * CH.row + (CH.row - CH.bar) / 2;
    svg += `<text x="${CH.label - 6}" y="${y + CH.bar / 2 + 4}" text-anchor="end">${esc(s.mold.short)}</text>`;
    let cx = CH.label;
    const segs = testDists().map((d) => ({ d, di: DISTS.indexOf(d), v: s.byDist[d] })).filter((g) => g.v > 0);
    segs.forEach((g, gi) => {
      const full = x(g.v);
      const w = gi < segs.length - 1 ? Math.max(full - 2, 1) : full; // 2px surface gap between segments
      svg += `<rect x="${cx}" y="${y}" width="${w}" height="${CH.bar}" rx="3" fill="${DIST_COLORS[g.di]}"/>`;
      cx += full;
    });
    svg += `<text x="${cx + 6}" y="${y + CH.bar / 2 + 4}">${s.total}</text>`;
    const tip = `<b>${esc(s.mold.name)}</b><br>${testDists().map((d) => `${d} ft: ${s.byDist[d]}/${maxPerDist()}`).join('<br>')}<br>Total: ${s.total}/${maxTotal()}`;
    svg += `<rect class="hit" x="0" y="${CH.top + i * CH.row}" width="${CH.w}" height="${CH.row}" data-tip="${esc(tip)}"/>`;
  });
  return svg + '</svg>';
}

function firstPctChart(ranked) {
  const plotW = CH.w - CH.label - CH.right - 30;
  const x = (v) => v * plotW;
  const h = CH.top + ranked.length * CH.row + CH.axis;
  let svg = `<svg viewBox="0 0 ${CH.w} ${h}" xmlns="http://www.w3.org/2000/svg">`;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const gx = CH.label + x(t);
    svg += `<line class="grid" x1="${gx}" x2="${gx}" y1="${CH.top}" y2="${h - CH.axis}"/>`;
    svg += `<text class="muted" x="${gx}" y="${h - 4}" text-anchor="middle">${t * 100}%</text>`;
  }
  ranked.forEach((s, i) => {
    const y = CH.top + i * CH.row + (CH.row - CH.bar) / 2;
    const v = s.n ? s.first / s.n : 0;
    svg += `<text x="${CH.label - 6}" y="${y + CH.bar / 2 + 4}" text-anchor="end">${esc(s.mold.short)}</text>`;
    if (v > 0) svg += `<rect x="${CH.label}" y="${y}" width="${x(v)}" height="${CH.bar}" rx="3" fill="#338ced"/>`;
    svg += `<text x="${CH.label + x(v) + 6}" y="${y + CH.bar / 2 + 4}">${pct(s.first, s.n)} <tspan class="muted">${s.first}/${s.n}</tspan></text>`;
    const tip = `<b>${esc(s.mold.name)}</b><br>1st-putt makes: ${s.first} of ${s.n} logged<br>` +
      testDists().map((d) => `${d} ft: ${s.firstByDist[d]}/${s.nByDist[d]}`).join('<br>');
    svg += `<rect class="hit" x="0" y="${CH.top + i * CH.row}" width="${CH.w}" height="${CH.row}" data-tip="${esc(tip)}"/>`;
  });
  return svg + '</svg>';
}

function setupChartTips() {
  const tip = $('chartTip');
  const show = (ev) => {
    const t = ev.target.closest('[data-tip]');
    if (!t) { tip.hidden = true; return; }
    tip.innerHTML = t.getAttribute('data-tip');
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    const left = Math.min(Math.max(8, ev.clientX - r.width / 2), window.innerWidth - r.width - 8);
    const top = ev.clientY - r.height - 14 < 8 ? ev.clientY + 18 : ev.clientY - r.height - 14;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  };
  for (const el of document.querySelectorAll('.chart')) {
    el.addEventListener('pointerdown', show);
    el.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse') show(ev); });
    // touch fires pointerleave on lift, so only a mouse hides on leave; taps elsewhere hide it
    el.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip.hidden = true; });
  }
  document.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
  document.addEventListener('pointerdown', (ev) => { if (!ev.target.closest('.chart')) tip.hidden = true; });
}

/* ---------------- history (longitudinal) ---------------- */

const fmtDate = (ts) => new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
const fmtShort = (ts) => new Date(ts).toLocaleDateString([], { month: 'numeric', day: 'numeric' });

// Snapshot of the current test in the same shape as a saved history record.
function summarizeCurrent(label) {
  const { stats } = computeStats();
  const ts = Object.values(S.entries).map((e) => e.ts);
  const start = ts.length ? Math.min(...ts) : Date.now();
  const end = S.finishedAt || (ts.length ? Math.max(...ts) : Date.now());
  const paused = pausedMs(start, end);
  return {
    id: S.testId,
    label,
    start,
    end,
    ...(paused ? { paused } : {}),
    n: ts.length,
    rounds: rounds(),
    slots: totalSlots(),
    molds: stats.map((st) => ({
      name: st.mold.name, short: st.mold.short,
      total: st.total, n: st.n, first: st.first, second: st.second,
      spits: st.spits, cleanTagged: st.cleanLogged,
      byDist: { ...st.byDist }, nByDist: { ...st.nByDist }, firstByDist: { ...st.firstByDist },
      clean: S.feel[st.m].clean, grip: S.feel[st.m].grip, flight: S.feel[st.m].flight, conf: S.feel[st.m].conf,
      feel: st.feel, tags: [...S.feel[st.m].tags],
      matched: st.matched, notes: S.feel[st.m].notes,
      rank: st.rank,
      byRound: { ...st.byRound }, nByRound: { ...st.nByRound }, madeByRound: { ...st.madeByRound },
    })),
    x: entryExtras(),
    pairs: packPairs(start),
  };
}

// Every pair in compact form, so later stats (time of day, momentum, …) can be worked out
// from saved tests: [seconds after the first putt, disc index, distance index, round, bits]
// bits: 1 = 1st putt made, 2 = 2nd putt made, 4 = spit-out.
function packPairs(start) {
  return Object.values(S.entries).sort((a, b) => a.ts - b.ts).map((e) => [
    Math.max(0, Math.round((e.ts - start) / 1000)), e.m, DISTS.indexOf(e.d), e.c,
    (e.p1 ? 1 : 0) | (e.p2 ? 2 : 0) | (e.spit ? 4 : 0)]);
}

function archiveCurrent(label) {
  const rec = summarizeCurrent(label);
  const i = S.history.findIndex((h) => h.id === rec.id);
  if (i >= 0) S.history[i] = rec;
  else S.history.push(rec);
  S.history.sort((a, b) => a.start - b.start);
}

function trendSessions() {
  const list = S.history.map((h) => ({ ...h }));
  if (S.settings.includeCurrent && Object.keys(S.entries).length && !S.history.some((h) => h.id === S.testId)) {
    list.push({ ...summarizeCurrent('Current test'), current: true });
  }
  return list;
}

// Every disc that appears in the current list or in any shown test, with a fixed
// color each: current discs first (in list order), then retired ones.
function trendEntities(sessions) {
  const ents = [];
  const add = (name, short) => {
    if (!ents.some((e) => e.name === name)) ents.push({ name, short: short || autoShort(name) });
  };
  S.molds.forEach((m) => add(m.name, m.short));
  sessions.forEach((h) => h.molds.forEach((r) => add(r.name, r.short)));
  ents.forEach((e, i) => { e.i = i; e.color = i < PALETTE.length ? PALETTE[i] : OTHER_COLOR; });
  return ents;
}

const shortFor = (name) => (S.molds.find((m) => m.name === name) || {}).short || autoShort(name);

function sessionMetric(rec, metric) {
  if (!rec || !rec.n) return null;
  if (metric === 'total') return (rec.total / (rec.n * 3)) * NORM_TOTAL; // scaled to a full test's 60
  if (metric === 'first') return (rec.first / rec.n) * 100;
  const d = Number(metric.slice(1));
  return rec.nByDist[d] ? (rec.byDist[d] / (rec.nByDist[d] * 3)) * 100 : null;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const sdev = (a) => {
  if (a.length < 2) return null;
  const m = mean(a);
  return Math.sqrt(a.reduce((x, v) => x + (v - m) ** 2, 0) / (a.length - 1));
};
// Round-by-round make counts for one saved test (null for tests saved before v1.7).
function roundRows(h) {
  if (!h.molds.some((r) => r.nByRound)) return null;
  return CYCLES.slice(0, h.rounds).map((c) => {
    let n = 0, made = 0, pts = 0;
    for (const r of h.molds) if (r.nByRound) { n += r.nByRound[c]; made += r.madeByRound[c]; pts += r.byRound[c]; }
    return { c, n, made, pts };
  });
}
// How much a disc's points % swings between rounds inside one test (SD, 0–1).
function discRoundSd(r) {
  if (!r || !r.nByRound) return null;
  const vals = CYCLES.filter((c) => r.nByRound[c] > 0).map((c) => r.byRound[c] / (r.nByRound[c] * 3));
  return sdev(vals);
}

// A test only counts for per-test stats (best, worst, swing, wins, places, trend) when at
// least half its slots were logged: a 4-pair partial test is too small to mean much.
const solidTest = (h) => h.n >= h.slots * 0.5;

// Which distances a saved test's putts came from: 'short' (20–25 ft only), 'long' (30–35 ft only)
// or 'full'. Without the hard putts scores look better, and without the easy ones worse, so whole
// tests are only compared with their own kind. Worked out from the putts themselves, so it also
// covers full tests that were saved after 25 ft.
function rangeOf(h) {
  const has = (k) => h.molds.some((r) => RANGES[k].dists.some((d) => r.nByDist[d] > 0));
  return has('short') === has('long') ? 'full' : has('short') ? 'short' : 'long';
}
const rangesIn = (tests) => Object.keys(RANGES).filter((k) => tests.some((h) => rangeOf(h) === k));
const mixedRanges = (tests) => rangesIn(tests).length > 1;
// Like with like: keep the kind there are most of (a tie keeps full tests, then short range).
function sameRange(tests) {
  return rangesIn(tests).map((k) => tests.filter((h) => rangeOf(h) === k)).reduce((a, q) => (q.length > a.length ? q : a), []);
}
// Most points a disc could score in a saved test.
const discMax = (h) => Math.min(DISTS.length, Math.max(1, Math.round(h.slots / (h.molds.length * h.rounds || 1)))) * h.rounds * 3;

// Standard normal CDF (for "how sure" figures).
function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

// Score out of 60 from pooled per-distance totals, each distance weighted equally (so a
// partial test that only reached 20 ft can't inflate it), plus its standard error.
// Variance per pair (points 0–3) uses smoothed 1st/2nd make rates.
function discEstimate(agg, dists = DISTS) {
  const ds = dists.filter((d) => agg.nByDist[d] > 0);
  if (!ds.length) return { score: null, se: null };
  let sum = 0, v = 0;
  for (const d of ds) {
    const n = agg.nByDist[d], pts = agg.byDist[d], f = agg.firstByDist[d], sec = pts - 2 * f;
    const pf = (f + 1) / (n + 2), ps = (sec + 1) / (n + 2);
    sum += pts / n;
    v += (4 * pf * (1 - pf) + ps * (1 - ps)) / n;
  }
  return { score: (sum / ds.length) * (NORM_TOTAL / 3), se: (Math.sqrt(v) / ds.length) * (NORM_TOTAL / 3), missing: dists.length - ds.length };
}

// How many evenly spread pairs these are worth. Each distance counts equally in the score, so the
// distance with the fewest putts limits how sure it can be: 100 pairs from 20 ft and 2 from 35 ft
// tell you little more than 4 of each.
function evenPairs(agg, dists = DISTS) {
  const ds = dists.filter((d) => agg.nByDist[d] > 0);
  return ds.length ? ds.length ** 2 / ds.reduce((a, d) => a + 1 / agg.nByDist[d], 0) : 0;
}
// 2nd-putt makes at one distance: points = 2 × 1st makes + 2nd makes.
const secondAt = (agg, d) => agg.byDist[d] - 2 * agg.firstByDist[d];
// 1st- and 2nd-putt % with each distance counting equally, like the score.
const evenRate = (agg, makes, dists) => mean(dists.filter((d) => agg.nByDist[d] > 0).map((d) => makes(d) / agg.nByDist[d]));
const evenFirst = (agg, dists = DISTS) => evenRate(agg, (d) => agg.firstByDist[d], dists);
const evenSecond = (agg, dists = DISTS) => evenRate(agg, (d) => secondAt(agg, d), dists);

// How sure we are that disc a is better than disc b, and roughly how many more full
// tests would make it 95% clear.
function sureness(a, b, pairsSoFar, perTest = slotsPerMold()) {
  const diff = a.score - b.score;
  const se = Math.sqrt(a.se ** 2 + b.se ** 2);
  if (!se) return null;
  const z = diff / se;
  const p = normCdf(z);
  let more = null;
  if (z > 0 && z < 1.645) {
    more = Math.ceil((pairsSoFar * ((1.645 / z) ** 2 - 1)) / perTest);
  }
  return { diff, p, z, more };
}

function sureText(q) {
  if (!q) return '';
  const sure = Math.round(q.p * 100);
  if (q.p >= 0.95) return `<b class="sure-yes">${sure}% sure</b> · a clear gap`;
  if (q.more !== null && q.more > 25) return `<b class="sure-no">${sure}% sure</b> · practically tied`;
  const moreTxt = q.more ? ` · about ${q.more} more full test${q.more === 1 ? '' : 's'} to be 95% sure` : '';
  return `<b class="${q.p >= 0.8 ? 'sure-mid' : 'sure-no'}">${sure}% sure</b>${q.p >= 0.8 ? ' · likely' : ' · too close to call'}${moreTxt}`;
}

function allTimeStats(sessions, ents) {
  const anySolid = sessions.some(solidTest);
  const counts = (h) => (anySolid ? solidTest(h) : true);
  const rows = ents.map((ent) => {
    const recs = sessions.map((h) => h.molds.find((x) => x.name === ent.name)).map((r) => (r && r.n ? r : null));
    const played = recs.filter(Boolean);
    const solidIdx = recs.map((r, i) => (r && counts(sessions[i]) ? i : -1)).filter((i) => i >= 0);
    const solid = solidIdx.map((i) => recs[i]);
    // score per test: short range, long range and full tests aren't mixed
    const solidTests = solidIdx.map((i) => sessions[i]);
    const alike = new Set(sameRange(solidTests));
    const scoreIdx = solidIdx.filter((i) => alike.has(sessions[i]));
    const scores = scoreIdx.map((i) => sessionMetric(recs[i], 'total'));
    const sum = (k) => played.reduce((a, r) => a + r[k], 0);
    const n = sum('n');
    const agg = { nByDist: {}, byDist: {}, firstByDist: {} };
    for (const d of DISTS) for (const k of Object.keys(agg)) agg[k][d] = played.reduce((a, r) => a + r[k][d], 0);
    const est = discEstimate(agg);
    // the same from 20 and 25 ft (or 30 and 35 ft) only, or null if it hasn't been thrown from both
    const half = (k) => {
      const ds = RANGES[k].dists, e = discEstimate(agg, ds);
      return e.score === null || e.missing ? null
        : { avg: e.score, se: e.se, pairs: ds.reduce((a, d) => a + agg.nByDist[d], 0), evenPairs: evenPairs(agg, ds), firstPct: evenFirst(agg, ds) };
    };
    let slope = null; // weighted least-squares slope of score over test number = points gained per test
    const pts = scoreIdx.map((i) => [i, sessionMetric(recs[i], 'total'), recs[i].n]);
    if (pts.length > 2) {
      const W = pts.reduce((a, q) => a + q[2], 0);
      const mx = pts.reduce((a, q) => a + q[0] * q[2], 0) / W;
      const my = pts.reduce((a, q) => a + q[1] * q[2], 0) / W;
      const den = pts.reduce((a, q) => a + q[2] * (q[0] - mx) ** 2, 0);
      slope = den ? pts.reduce((a, q) => a + q[2] * (q[0] - mx) * (q[1] - my), 0) / den : 0;
    }
    const last3 = scores.slice(-3);
    const distPct = Object.fromEntries(DISTS.map((d) => {
      const nd = agg.nByDist[d];
      return [d, { pts: nd ? agg.byDist[d] / (nd * 3) : null, first: nd ? agg.firstByDist[d] / nd : null, second: nd ? secondAt(agg, d) / nd : null, n: nd }];
    }));
    const feels = played.map((r) => r.feel).filter(Boolean);
    const roundSds = played.map(discRoundSd).filter((v) => v !== null);
    const places = [0, 0, 0, 0];
    solid.forEach((r) => { places[Math.min(Math.max(r.rank, 1), 4) - 1] += 1; });
    return {
      ent,
      tests: played.length,
      counted: solid.length,
      pairs: n,
      wins: solid.filter((r) => r.rank === 1).length,
      avgRank: solid.length ? solid.reduce((a, r) => a + r.rank, 0) / solid.length : null,
      avg: est.score, se: est.se, missing: est.missing,
      evenPairs: evenPairs(agg),
      short: half('short'), long: half('long'),
      mixed: mixedRanges(solidTests), // best, worst, swing and trend cover only one kind of test
      scoreTests: scores.length,
      perTestRange: scoreIdx.length ? rangeOf(sessions[scoreIdx[0]]) : 'full',
      testAvg: mean(scores), sd: sdev(scores), slope,
      best: scores.length ? Math.max(...scores) : null,
      worst: scores.length ? Math.min(...scores) : null,
      last3: last3.length ? mean(last3) : null,
      firstPct: evenFirst(agg), secondPct: evenSecond(agg),
      spits: sum('spits'),
      missed: n * 2 - sum('first') - sum('second'),
      feel: mean(feels),
      roundSd: mean(roundSds),
      places,
      scores,
      distPct,
    };
  }).filter((r) => r.tests > 0);
  // a disc not thrown from every distance yet can look too good, so it ranks below the ones that were
  const ranked = [...rows].sort((a, b) =>
    !!a.missing - !!b.missing ||
    (b.avg ?? -1) - (a.avg ?? -1) || (b.firstPct ?? -1) - (a.firstPct ?? -1) || b.wins - a.wins || a.ent.i - b.ent.i);
  ranked.forEach((r, i) => { r.rank = i + 1; });
  return ranked;
}

/* ---------------- time of day & other "when" stats ---------------- */

// Units of putting for "when" stats: one per pair for tests saved with v1.14+ (and the
// current test), otherwise one per distance at the test's middle time.
function puttUnits(sessions) {
  const units = [];
  for (const h of sessions) {
    if (h.pairs && h.pairs.length) {
      for (const q of h.pairs) {
        units.push({ ts: h.start + q[0] * 1000, d: DISTS[q[2]], putts: 2, made: (q[4] & 1) + ((q[4] >> 1) & 1), exact: true });
      }
    } else {
      const mid = (h.start + h.end) / 2;
      for (const d of DISTS) {
        const n = h.molds.reduce((a, r) => a + r.nByDist[d], 0);
        const made = h.molds.reduce((a, r) => a + r.byDist[d] - r.firstByDist[d], 0);
        if (n) units.push({ ts: mid, d, putts: n * 2, made, exact: false });
      }
    }
  }
  return units;
}

// Make % per group, adjusted for distance: if one group happened to putt more from 35 ft,
// it isn't penalised for it. diff = group vs everything else; z = how clear that is.
function adjCompare(units, keyOf, strataOf = (u) => u.d) {
  const byD = {};
  let P = 0, M = 0;
  for (const u of units) {
    const sk = strataOf(u);
    const b = byD[sk] || (byD[sk] = { putts: 0, made: 0 });
    b.putts += u.putts; b.made += u.made; P += u.putts; M += u.made;
  }
  if (!P) return { overall: null, groups: new Map() };
  const overall = M / P, q = overall * (1 - overall) || 0.01;
  const groups = new Map();
  for (const u of units) {
    const k = keyOf(u);
    if (k === null || k === undefined) continue;
    const g = groups.get(k) || { key: k, putts: 0, made: 0, exp: 0, days: new Set() };
    g.putts += u.putts; g.made += u.made; const st = byD[strataOf(u)];
    g.exp += u.putts * (st.made / st.putts);
    g.days.add(new Date(u.ts).toDateString());
    groups.set(k, g);
  }
  for (const g of groups.values()) {
    const resid = (g.made - g.exp) / g.putts;
    g.raw = g.made / g.putts;
    g.adj = Math.min(1, Math.max(0, overall + resid));
    g.ci = 1.96 * Math.sqrt(q / g.putts);
    const R = P - g.putts;
    if (R > 0) { g.diff = (resid * P) / R; g.z = g.diff / Math.sqrt(q * (1 / g.putts + 1 / R)); } else { g.diff = 0; g.z = 0; }
  }
  return { overall, groups };
}

const TOD_BLOCKS = [
  { key: 'm', name: 'Morning', hours: '5am–noon', from: 5, to: 12 },
  { key: 'a', name: 'Afternoon', hours: 'noon–5pm', from: 12, to: 17 },
  { key: 'e', name: 'Evening', hours: '5–9pm', from: 17, to: 21 },
  { key: 'n', name: 'Late night', hours: '9pm–5am', from: 21, to: 29 },
];
const todBlock = (hour) => TOD_BLOCKS.find((b) => (hour < 5 ? hour + 24 : hour) >= b.from && (hour < 5 ? hour + 24 : hour) < b.to);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hourLabel = (h) => (h === 0 ? '12a' : h < 12 ? h + 'a' : h === 12 ? '12p' : (h - 12) + 'p');
const signPct = (v) => `${v >= 0 ? '▲ +' : '▼ '}${Math.abs(Math.round(v * 100))}%`;
const MIN_GROUP_PUTTS = 40;

// Everything behind "When do you putt best?", shared by the Trends tab and the PDF.
function whenStats(sessions) {
  const units = puttUnits(sessions);
  if (!units.length) return null;
  const blocks = adjCompare(units, (u) => todBlock(new Date(u.ts).getHours()).key);
  const hours = adjCompare(units, (u) => new Date(u.ts).getHours());
  const dows = adjCompare(units, (u) => new Date(u.ts).getDay());

  const withData = TOD_BLOCKS.map((b) => ({ b, g: blocks.groups.get(b.key) })).filter((x) => x.g);
  const big = withData.filter((x) => x.g.putts >= MIN_GROUP_PUTTS);
  const pool = big.length >= 2 ? big : withData;
  const best = pool.length >= 2 ? pool.reduce((a, x) => (x.g.adj > a.g.adj ? x : a)) : null;
  let verdict;
  if (withData.length < 2) {
    const only = withData[0];
    verdict = `All your putts so far were in the <b>${only.b.name.toLowerCase()}</b> (${only.b.hours}). Putt at another time of day to compare.`;
  } else {
    const g = best.g, nm = best.b.name.toLowerCase();
    const head = `Best so far: <b>${best.b.name}</b> (${best.b.hours}): <b>${Math.round(g.adj * 100)}%</b> made, ${signPct(g.diff)} vs other times.`;
    if (g.days.size < 2) verdict = `${head}<br><span class="sure-no">Not proven:</span> that's from a single day, so it could just have been a good day. Putt in the ${nm} on another day to check.`;
    else if (g.putts < MIN_GROUP_PUTTS) verdict = `${head}<br><span class="sure-no">Not proven:</span> only ${g.putts} putts in the ${nm} so far.`;
    else if (g.z >= 2) verdict = `${head}<br><span class="sure-yes">A clear difference</span> (${g.putts} putts over ${g.days.size} days).`;
    else if (g.z >= 1.3) verdict = `${head}<br><span class="sure-mid">Leaning ${nm}</span>, but it could still be chance. Keep putting at different times.`;
    else verdict = `${head}<br><span class="sure-no">No real difference yet:</span> the gap is small enough to be chance.`;
  }
  const bestDow = [...dows.groups.values()].filter((g) => g.putts >= MIN_GROUP_PUTTS && g.days.size > 1).sort((a, b) => b.adj - a.adj)[0] || null;
  return {
    units, blocks, hours, dows, verdict,
    bestBlock: best && best.g.days.size > 1 ? best.b : null,
    bestDow: dows.groups.size > 1 ? bestDow : null,
  };
}

// Too little to trust: one day only, or few putts.
const thinGroup = (g) => g.days.size < 2 || g.putts < MIN_GROUP_PUTTS;

function renderWhen(sessions) {
  const w = whenStats(sessions);
  if (!w) {
    $('todVerdict').innerHTML = 'Nothing logged yet.';
    ['todBlocks', 'chartHours', 'dowBlocks'].forEach((id) => { $(id).innerHTML = ''; });
    return;
  }
  const { units, blocks, hours, dows, bestBlock, bestDow } = w;
  $('todVerdict').innerHTML = w.verdict;

  const box = (title, sub, g, isBest) => g
    ? `<div class="split tod${isBest ? ' best' : ''}${thinGroup(g) ? ' thin' : ''}"><span>${title}</span>${Math.round(g.adj * 100)}%<span>${g.putts} putts${g.putts >= MIN_GROUP_PUTTS && blocks.groups.size > 1 ? ' · ' + signPct(g.diff) : ''}</span>${sub ? `<span>${sub}</span>` : ''}</div>`
    : `<div class="split tod empty"><span>${title}</span>–<span>no putts</span>${sub ? `<span>${sub}</span>` : ''}</div>`;
  $('todBlocks').innerHTML = TOD_BLOCKS.map((b) => box(b.name, b.hours, blocks.groups.get(b.key), b === bestBlock)).join('');

  $('chartHours').innerHTML = hourChart(hours);

  $('dowBlocks').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((k) => {
    const g = dows.groups.get(k);
    return g ? `<div class="split tod${bestDow === g ? ' best' : ''}${thinGroup(g) ? ' thin' : ''}"><span>${DOW[k]}</span>${Math.round(g.adj * 100)}%<span>${g.putts}</span></div>`
      : `<div class="split tod empty"><span>${DOW[k]}</span>–<span>0</span></div>`;
  }).join('');
  $('todNote').innerHTML = `Percentages are adjusted for distance: a time when you happened to putt more from long range isn't marked down for it. ▲/▼ compare with all your other putts. Green = best time with putts on 2+ different days. Faded boxes and bars come from a single day or few putts, so they could be one good or bad day. On the hour chart, the dashed line is your average (${Math.round(blocks.overall * 100)}%) and the thin lines show each hour's likely range.${units.some((u) => !u.exact) ? ' Tests saved before v1.14 are counted at the middle of the test; newer ones putt by putt.' : ''}`;
}

// Bar per hour of the day (5am first), height = distance-adjusted make %, whisker = 95% range.
function hourChart(res) {
  const list = [...res.groups.values()].sort((a, b) => ((a.key + 19) % 24) - ((b.key + 19) % 24));
  if (!list.length) return '';
  const first = (list[0].key + 19) % 24, last = (list[list.length - 1].key + 19) % 24;
  const slots = [];
  for (let i = first; i <= last; i++) slots.push((i + 5) % 24);
  const W = 360, H = 180, L = 34, R = 8, T = 12, B = 34;
  const bw = (W - L - R) / slots.length;
  const yAt = (v) => T + (1 - v) * (H - T - B);
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    svg += `<line class="grid" x1="${L}" x2="${W - R}" y1="${yAt(t)}" y2="${yAt(t)}"/>`;
    svg += `<text class="muted" x="${L - 5}" y="${yAt(t) + 4}" text-anchor="end">${t * 100}%</text>`;
  }
  const every = Math.ceil(slots.length / 8);
  slots.forEach((h, i) => {
    const g = res.groups.get(h);
    const cx = L + i * bw + bw / 2, w = Math.max(3, Math.min(30, bw * 0.7));
    if ((i % every === 0) || g) {
      if (i % every === 0 || slots.length <= 8) svg += `<text class="muted" x="${cx}" y="${H - 18}" text-anchor="middle">${hourLabel(h)}</text>`;
    }
    if (!g) return;
    const op = g.days.size < 2 ? 0.4 : Math.min(1, 0.35 + 0.65 * (g.putts / 80));
    svg += `<rect x="${cx - w / 2}" y="${yAt(g.adj)}" width="${w}" height="${Math.max(1, yAt(0) - yAt(g.adj))}" rx="3" fill="#338ced" opacity="${op.toFixed(2)}"/>`;
    const lo = Math.max(0, g.adj - g.ci), hi = Math.min(1, g.adj + g.ci);
    svg += `<line x1="${cx}" x2="${cx}" y1="${yAt(hi)}" y2="${yAt(lo)}" stroke="#c3c8d0" stroke-width="1.5"/>`;
    svg += `<line x1="${cx - 3}" x2="${cx + 3}" y1="${yAt(hi)}" y2="${yAt(hi)}" stroke="#c3c8d0" stroke-width="1.5"/>`;
    if (slots.length <= 12) svg += `<text class="muted small" x="${cx}" y="${H - 5}" text-anchor="middle">${g.putts}</text>`;
    const tip = `<b>${hourLabel(h)}–${hourLabel((h + 1) % 24)}</b><br>${g.made} of ${g.putts} putts (${Math.round(g.raw * 100)}%)<br>Adjusted for distance: ${Math.round(g.adj * 100)}%<br>Likely range: ${Math.round(lo * 100)}–${Math.round(hi * 100)}%<br>${g.days.size} day${g.days.size === 1 ? '' : 's'}`;
    svg += `<rect class="hit" x="${L + i * bw}" y="0" width="${bw}" height="${H}" data-tip="${esc(tip)}"/>`;
  });
  const oy = yAt(res.overall);
  svg += `<line x1="${L}" x2="${W - R}" y1="${oy}" y2="${oy}" stroke="#f2f4f7" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.8"/>`;
  if (slots.length > 12) svg += `<text class="muted small" x="${L + (W - L - R) / 2}" y="${H - 4}" text-anchor="middle">hour of day</text>`;
  return svg + '</svg>';
}

// 1st-putt make % after your previous putt went in vs after a miss (same test, distance-adjusted).
function momentum(sessions) {
  const units = [];
  for (const h of sessions) {
    if (!h.pairs || h.pairs.length < 2) continue;
    for (let i = 1; i < h.pairs.length; i++) {
      const prev = h.pairs[i - 1][4], cur = h.pairs[i][4];
      const prevMade = (prev & 2) ? 1 : 0; // previous putt thrown = that pair's 2nd putt
      units.push({ ts: h.start + h.pairs[i][0] * 1000, d: DISTS[h.pairs[i][2]], putts: 1, made: cur & 1, after: prevMade, test: h.id });
    }
  }
  if (units.length < 30) return null;
  // compare within the same test and distance, so a good day doesn't look like momentum
  const r = adjCompare(units, (u) => u.after, (u) => u.test + '|' + u.d);
  const mk = r.groups.get(1), ms = r.groups.get(0);
  if (!mk || !ms) return null;
  return { mk, ms };
}

const f1 = (v) => (v === null || v === undefined ? '–' : v.toFixed(1));
const p0 = (v) => (v === null || v === undefined ? '–' : Math.round(v * 100) + '%');

// Leader vs every other disc: how sure is the gap?
const SURE_MIN_PAIRS = 10;
function rankSureHtml(list) {
  const ok = list.filter((r) => r.score !== null && r.se !== null);
  if (ok.length < 2) return '';
  if (ok.some((r) => r.pairs < SURE_MIN_PAIRS - 1e-9)) return `<p class="fine">Shows once every disc has at least ${SURE_MIN_PAIRS} pairs logged, spread over the distances.</p>`;
  const lead = ok[0];
  return `<ul class="sure-list">${ok.slice(1).map((r) => {
    const gap = lead.score - r.score;
    const q = sureness(lead, r, Math.min(lead.pairs, r.pairs), lead.perTest);
    return `<li><span><i class="chip" style="background:${lead.color}"></i>${esc(lead.name)} over <i class="chip" style="background:${r.color}"></i>${esc(r.name)} <small>${gap > 0.05 ? `by ${gap.toFixed(1)} pts` : 'level'}</small></span><span>${gap > 0.05 ? sureText(q) : '<b class="sure-no">dead even</b> so far'}</span></li>`;
  }).join('')}</ul>`;
}

// All-time scores only compare fairly between discs thrown from the same distances as the leader.
const distKey = (r) => DISTS.filter((d) => r.distPct[d].n).join();
const comparable = (ranked) => ranked.filter((r) => distKey(r) === distKey(ranked[0]));
// Which tests a disc's best, worst, swing and trend come from, when it has been in both kinds.
// Pairs one more test (at the current length) adds for a disc, from the distances its score covers.
const allTimePerTest = (r) => (DISTS.length - r.missing) * rounds();
const rangeNote = (r) => `from its ${r.scoreTests} ${RANGES[r.perTestRange].name} test${r.scoreTests === 1 ? '' : 's'}`;

// Which putter to throw at the next league night: the best all-time score among the discs
// in the current list that have been thrown from every distance (a disc only thrown from
// 20 ft would look too good). Until two discs have been, it falls back to 20 and 25 ft only,
// or to 30 and 35 ft only. Close rivals are the ones it isn't clearly better than.
function leaguePick(ranked) {
  const full = pickFrom(ranked), balance = distanceBalance(ranked);
  if (full.pick) return { ...full, balance };
  for (const only of ['short', 'long']) {
    const q = pickFrom(ranked.map((r) => ({ ...r, ...(r[only] || { avg: null }), missing: 0 })).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1)));
    if (q.pick) return { ...q, only, balance };
  }
  return { ...full, balance };
}

// Has one half of the distances been thrown a lot more than the other (a winter of 20 and 25 ft)?
// Says which half to throw next and how many tests of it would catch up, or null if they are
// within half a test of each other. Counts the discs in the current list only.
function distanceBalance(ranked) {
  const listed = ranked.filter((r) => S.molds.some((m) => m.name === r.ent.name));
  const count = (k) => listed.reduce((a, r) => a + RANGES[k].dists.reduce((b, d) => b + r.distPct[d].n, 0), 0);
  const short = count('short'), long = count('long');
  const tests = Math.round(Math.abs(short - long) / (S.molds.length * 2 * rounds()));
  if (!tests) return null;
  const next = short > long ? 'long' : 'short';
  return { next, tests, most: Math.max(short, long), least: Math.min(short, long) };
}

function balanceText({ next, tests, most, least }) {
  const other = next === 'long' ? 'short' : 'long';
  return `You have ${most} pairs from ${RANGES[other].words} but ${least || 'none'} from ${RANGES[next].words}. Each distance counts equally in the score, so ${
    next === 'long' ? 'when you can putt outdoors, throw only' : 'next time, throw only'} ${RANGES[next].words} (Settings → Distances). About ${tests} test${tests === 1 ? '' : 's'} of ${rounds()} rounds would even it out.`;
}

function pickFrom(ranked) {
  const listed = S.molds.map((m) => ranked.find((r) => r.ent.name === m.name) || { ent: { name: m.name, short: m.short }, pairs: 0, evenPairs: 0, avg: null });
  const isReady = (r) => r.avg !== null && !r.missing;
  const ready = ranked.filter((r) => listed.includes(r) && isReady(r));
  const waiting = listed.filter((r) => !isReady(r));
  if (ready.length < 2) return { pick: null, ready, waiting };
  const [pick, ...others] = ready;
  const est = (r) => ({ score: r.avg, se: r.se });
  const rivals = others.map((r) => ({ r, p: sureness(est(pick), est(r), Math.min(pick.evenPairs, r.evenPairs)).p }));
  const toughest = rivals.reduce((a, q) => (q.p < a.p ? q : a));
  const early = ready.some((r) => r.evenPairs < SURE_MIN_PAIRS - 1e-9);
  const level = early ? 'early' : toughest.p >= 0.95 ? 'clear' : toughest.p >= 0.8 ? 'likely' : 'close';
  const close = rivals.filter((q) => q.p < 0.8);
  // feel settles close calls, as on the Feel tab
  const feelsBetter = close.filter((q) => q.r.feel && pick.feel && q.r.feel > pick.feel).sort((a, b) => b.r.feel - a.r.feel)[0] || null;
  // a disc no longer in the list can still have the best score
  const retired = ranked.find((r) => !listed.includes(r) && isReady(r) && r.avg > pick.avg) || null;
  return { pick, ready, waiting, toughest, level, close, feelsBetter, retired };
}

const PICK_LEVELS = {
  clear: ['Clear pick', 'sure-yes'], likely: ['Likely your best', 'sure-mid'],
  close: ['Close call', 'sure-no'], early: ['Early guess', 'sure-no'],
};

// The league night pick in words, shared by the Trends tab and the PDF.
function leaguePickText(q) {
  const names = (list) => list.map((r) => esc(r.ent.short)).join(', ');
  if (!q.pick) {
    return { label: 'No pick yet', cls: '', notes: q.balance ? [balanceText(q.balance)] : [], why: `It needs at least two putters from your disc list thrown from the same distances: 20 and 25 ft, or 30 and 35 ft, or all four for a full pick. ${
      q.ready.length ? `So far only ${names(q.ready)} has been.` : 'Finish a test and save it to Trends to get one.'}` };
  }
  const { pick, toughest, level, close, feelsBetter } = q;
  const [name, cls] = PICK_LEVELS[level];
  const label = q.only ? `${name}, ${RANGES[q.only].name} only` : name;
  const sure = Math.round(toughest.p * 100);
  const rival = esc(toughest.r.ent.short);
  const why = {
    clear: `At least ${Math.min(sure, 99)}% sure it beats each of your other putters.`,
    likely: `${sure}% sure it beats ${rival}, its closest rival.`,
    close: `It has your best score, but ${names(close.map((c) => c.r))} could be just as good.`,
    early: 'It has your best score, but there are too few putts to trust it yet. Save another test to firm it up.',
  }[level];
  const notes = [];
  if (q.only === 'short') notes.push('Based on your putts from 20 and 25 ft. The best putter up close may not be the best from farther out, so putt from 30 and 35 ft too when you have the room.');
  if (q.only === 'long') notes.push('Based on your putts from 30 and 35 ft. The best putter from farther out may not be the best up close, so putt from 20 and 25 ft too.');
  if (feelsBetter && level !== 'early') notes.push(`${esc(feelsBetter.r.ent.short)} feels better to you (${feelsBetter.r.feel.toFixed(1)} vs ${pick.feel.toFixed(1)} out of 5), so it's a fair pick too.`);
  if (q.waiting.length) notes.push(`Not compared yet, needs putts from ${q.only ? RANGES[q.only].words : 'every distance'}: ${names(q.waiting)}.`);
  if (q.retired) notes.push(`${esc(q.retired.ent.short)} scored higher (${f1(q.retired.avg)}) but isn't in your disc list any more.`);
  if (q.balance) notes.push(balanceText(q.balance));
  return { label, cls, why, notes };
}

function leaguePickHtml(ranked) {
  const q = leaguePick(ranked);
  const { pick } = q;
  const { label, cls, why, notes } = leaguePickText(q);
  const small = notes.map((t) => `<p class="fine">${t}</p>`).join('');
  if (!pick) return `<p><b>${label}.</b> ${why}</p>${small}`;
  return `
    <div class="pick-name"><i class="chip" style="background:${pick.ent.color}"></i>${esc(pick.ent.name)}</div>
    <p><b class="${cls}">${label}.</b> ${why}</p>
    <div class="pick-stats">
      <div class="split"><span>Score</span>${f1(pick.avg)}<span>out of 60</span></div>
      <div class="split"><span>1st putts made</span>${p0(pick.firstPct)}<span>${pick.pairs} thrown</span></div>
      <div class="split"><span>Next best</span>${f1(q.ready[1].avg)}<span>${esc(q.ready[1].ent.short)}</span></div>
    </div>
    ${small}`;
}

/* ---------------- spit-outs ---------------- */

const SPIT_COLOR = '#9887ef'; // same purple as the Spit-out button
const per100 = (spits, pairs) => (pairs ? ((spits / pairs) * 100).toFixed(1) : '–');

// Chance of differences this big if every group really had the same spit-out rate
// (chi-square test on the counts). null = too few spit-outs to say anything.
function spitChance(groups) {
  const N = groups.reduce((a, g) => a + g.pairs, 0), X = groups.reduce((a, g) => a + g.spits, 0);
  if (groups.length < 2 || !X || groups.some((g) => (X * g.pairs) / N < 3)) return null;
  const chi = groups.reduce((a, g) => { const e = (X * g.pairs) / N; return a + (g.spits - e) ** 2 / e; }, 0);
  const k = groups.length - 1, v = 2 / (9 * k);
  return 1 - normCdf((Math.cbrt(chi / k) - (1 - v)) / Math.sqrt(v)); // Wilson–Hilferty
}

// Were the discs thrown from each distance in about the same proportions? If not, one can
// look worse just for being thrown from farther away, so its rate isn't a fair comparison.
const sameDistanceMix = (discs) => DISTS.every((d) => {
  const share = discs.map((q) => q.nByDist[d] / q.pairs);
  return Math.max(...share) - Math.min(...share) <= 0.05 + 1e-9;
});

// Spit-outs per disc, distance and test. Counts per disc and per test include the extras
// added on the Feel tab; those have no distance, so distances use tagged pairs only
// (stored with each test from v1.14 on).
function spitStats(sessions, ranked) {
  const discs = ranked.map((r) => ({ ent: r.ent, pairs: r.pairs, spits: r.spits, missed: r.missed, rate: r.spits / r.pairs, nByDist: Object.fromEntries(DISTS.map((d) => [d, r.distPct[d].n])) }))
    .sort((a, b) => a.rate - b.rate || b.pairs - a.pairs || a.ent.i - b.ent.i);
  const enough = discs.filter((q) => q.pairs >= SURE_MIN_PAIRS);
  const withPairs = sessions.filter((h) => h.pairs && h.pairs.length);
  const dists = DISTS.map((d, di) => {
    const list = withPairs.flatMap((h) => h.pairs.filter((q) => q[2] === di));
    return { d, pairs: list.length, spits: list.filter((q) => q[4] & 4).length };
  });
  const tests = sessions.map((h) => ({ h, pairs: h.n, spits: h.molds.reduce((a, r) => a + r.spits, 0) }));
  return {
    discs, dists, tests,
    fewest: enough.length > 1 ? enough.filter((q) => q.rate === enough[0].rate) : [],
    most: enough.length > 1 ? enough.filter((q) => q.rate === enough[enough.length - 1].rate) : [],
    chance: spitChance(enough),
    fair: !enough.length || sameDistanceMix(enough),
    skipped: sessions.length - withPairs.length,
  };
}

function spitVerdict(q) {
  const names = (list) => list.map((x) => esc(x.ent.short)).join(', ');
  const rate = (x) => `${per100(x.spits, x.pairs)} per 100 pairs`;
  if (!q.fewest.length) return `Comparing putters needs at least ${SURE_MIN_PAIRS} pairs with two of them.`;
  if (q.fewest[0].rate === q.most[0].rate) return 'Your putters spit out equally often so far.';
  const head = `Fewest: <b>${names(q.fewest)}</b> (${rate(q.fewest[0])}). Most: <b>${names(q.most)}</b> (${rate(q.most[0])}).<br>`;
  if (!q.fair) return head + '<span class="sure-no">Not a fair comparison yet:</span> some putters were thrown more from long range than others.';
  if (q.chance === null) return head + '<span class="sure-no">Too few spit-outs to tell yet:</span> the gap could easily be chance.';
  if (q.chance < 0.05) return head + '<span class="sure-yes">A real difference:</span> gaps this big between your putters are unlikely to be chance.';
  return head + '<span class="sure-no">No real difference yet:</span> the gaps are small enough to be chance.';
}

// Share of missed putts that were spit-outs (0–1), or null with no misses.
const spitShare = (spits, missed) => (missed ? Math.min(1, spits / missed) : null);

function renderSpits(sessions, ranked, all) {
  const q = spitStats(sessions, ranked);
  $('spitCharts').hidden = !all.spits;
  if (!all.spits) {
    $('spitVerdict').innerHTML = all.n
      ? 'No spit-outs logged yet. On the <b>Entry</b> screen, tap <b>Spit-out</b> before the outcome when a putt hits the chains or basket and comes back out.'
      : 'Nothing logged yet.';
    ['spitTotals', 'chartSpitDiscs', 'spitDists', 'chartSpitTests', 'spitNote'].forEach((id) => { $(id).innerHTML = ''; });
    return;
  }
  $('spitVerdict').innerHTML = spitVerdict(q);

  const missed = all.putts - all.made;
  $('spitTotals').innerHTML = stat('Spit-outs', all.spits, `in ${all.n} pairs`) +
    stat('Per 100 pairs', per100(all.spits, all.n), 'all putters') +
    stat('Share of misses', p0(spitShare(all.spits, missed)), `${all.spits} of ${missed} missed putts`);
  $('chartSpitDiscs').innerHTML = spitDiscChart(q.discs);
  $('spitDists').innerHTML = q.dists.map((x) => (x.pairs
    ? `<div class="split tod${x.pairs < SURE_MIN_PAIRS ? ' thin' : ''}"><span>${x.d} ft</span>${per100(x.spits, x.pairs)}<span>${x.spits} in ${x.pairs} pairs</span></div>`
    : `<div class="split tod empty"><span>${x.d} ft</span>–<span>no pairs</span></div>`)).join('');

  const vals = q.tests.map((t) => (t.pairs ? (t.spits / t.pairs) * 100 : null));
  const step = spitStep(vals);
  $('chartSpitTests').innerHTML = lineChart({
    labels: sessions.map(testLabel), series: [{ label: 'Per 100 pairs', color: SPIT_COLOR, vals }],
    yMax: step * 4, ticks: [0, 1, 2, 3, 4].map((i) => i * step),
    fmt: (v, axis) => (axis ? String(v) : v.toFixed(1)),
    tipHead: (i) => `${testTip(sessions[i])}<br>${q.tests[i].spits} in ${q.tests[i].pairs} pairs`,
  });
  $('spitNote').innerHTML = `Counts the pairs you tagged <b>Spit-out</b>, plus any extras you added on the Feel tab, so it's only as complete as your tagging. Extras have no distance, so the distance boxes leave them out.${
    q.skipped ? ` The distance boxes also leave out ${q.skipped} test${q.skipped === 1 ? '' : 's'} saved before v1.14, which didn't keep each pair.` : ''} Tagging a spit-out doesn't change a putter's score; it only breaks ties within a test.`;
}

// Axis step so that four steps cover the highest rate.
const spitStep = (vals) => [1, 2, 5, 10, 20, 25, 50].find((s) => s * 4 >= Math.max(...vals)) || Math.ceil(Math.max(...vals) / 4);

// One bar per disc, fewest spit-outs first.
function spitDiscChart(discs) {
  const W = 360, L = 66, R = 92, row = 30, bar = 18, T = 4;
  const H = T * 2 + discs.length * row;
  const top = Math.max(...discs.map((q) => q.rate));
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  discs.forEach((q, i) => {
    const y = T + i * row + (row - bar) / 2, w = (q.rate / top) * (W - L - R);
    svg += `<text x="${L - 6}" y="${y + bar / 2 + 4}" text-anchor="end">${esc(q.ent.short)}</text>`;
    svg += `<line class="grid" x1="${L}" x2="${L}" y1="${T + i * row}" y2="${T + (i + 1) * row}"/>`;
    if (w) svg += `<rect x="${L}" y="${y}" width="${w.toFixed(1)}" height="${bar}" rx="4" fill="${q.ent.color}"${q.pairs < SURE_MIN_PAIRS ? ' opacity="0.5"' : ''}/>`;
    svg += `<text x="${(L + w + 6).toFixed(1)}" y="${y + bar / 2 + 4}">${per100(q.spits, q.pairs)}<tspan class="muted"> (${q.spits} in ${q.pairs})</tspan></text>`;
    const tip = `<b>${esc(q.ent.name)}</b><br>${q.spits} spit-out${q.spits === 1 ? '' : 's'} in ${q.pairs} pairs<br>${q.missed ? `${Math.min(100, Math.round((q.spits / q.missed) * 100))}% of its ${q.missed} missed putts` : 'No missed putts'}`;
    svg += `<rect class="hit" x="0" y="${T + i * row}" width="${W}" height="${row}" data-tip="${esc(tip)}"/>`;
  });
  return svg + '</svg>';
}

// Your all-time totals across every disc, shared by the Trends tab and the PDF.
// extras = [label, value, small print] for each figure that isn't a plain total.
function myTotals(sessions) {
  const all = overallFrom(sessions.flatMap((h) => h.molds));
  const perTest = sessions.map((h) => { const o = overallFrom(h.molds); return { h, v: o.putts ? o.made / o.putts : null }; }).filter((q) => q.v !== null);
  const extras = [];
  // short range tests look better than full ones and long range ones worse, so per-test figures compare one kind at a time
  const mixed = mixedRanges(perTest.map((q) => q.h));
  const kind = (h) => (mixed ? ` · ${RANGES[rangeOf(h)].name} tests only` : '');
  const alike = (list) => { const keep = new Set(sameRange(list.map((q) => q.h))); return list.filter((q) => keep.has(q.h)); };
  if (perTest.length) {
    const vals = perTest.map((q) => q.v);
    const solidT = perTest.filter((q) => solidTest(q.h));
    const bestT = alike(solidT.length ? solidT : perTest).reduce((a, q) => (q.v > a.v ? q : a));
    const last = perTest[perTest.length - 1];
    extras.push(['Tests', perTest.length, `${all.putts} putts total`]);
    extras.push(['Best test', p0(bestT.v), esc(bestT.h.label || fmtDate(bestT.h.start)) + (solidT.length && solidT.length < perTest.length ? ' · tests under half done skipped' : '') + kind(bestT.h)]);
    extras.push(['Latest test', p0(last.v), (last.h.current ? 'current, unsaved' : esc(last.h.label || fmtDate(last.h.start))) + (last.h.n < last.h.slots ? ` · ${last.h.n}/${last.h.slots} pairs` : '')]);
    const before = perTest.slice(0, -1).filter((q) => rangeOf(q.h) === rangeOf(last.h));
    if (before.length) {
      const o = overallFrom(before.flatMap((q) => q.h.molds));
      const prevAvg = o.made / o.putts;
      const lo = overallFrom(last.h.molds);
      const q = prevAvg * (1 - prevAvg) || 0.01;
      const z = (last.v - prevAvg) / Math.sqrt(q / lo.putts + q / o.putts);
      extras.push(['Latest vs before', signPct(last.v - prevAvg), `your earlier tests: ${p0(prevAvg)}${kind(last.h)}${Math.abs(z) < 2 ? ' · within normal ups and downs' : last.v > prevAvg ? ' · a real step up' : ' · a real dip'}`]);
    }
  }
  // consistency (you, all discs); "luck alone" = the swing you'd see with no real change at all
  const pAll = all.putts ? all.made / all.putts : 0.5;
  const luck = (putts) => Math.sqrt((pAll * (1 - pAll)) / putts);
  const solidPer = alike(perTest.filter((q) => solidTest(q.h)));
  const testSd = sdev(solidPer.map((q) => q.v));
  if (testSd !== null) {
    const lk = mean(solidPer.map((q) => luck(q.h.n * 2)));
    extras.push(['Test-to-test swing', `±${Math.round(testSd * 100)}%`, `how much your make % changes between tests · luck alone ±${Math.round(lk * 100)}%${kind(solidPer[0].h)}`]);
  }
  const rr = sessions.map(roundRows).filter(Boolean);
  const roundSd = mean(rr.map((rows) => sdev(rows.filter((q) => q.n >= 3).map((q) => q.made / (q.n * 2)))).filter((v) => v !== null));
  if (roundSd !== null) {
    const lk = mean(rr.flatMap((rows) => rows.filter((q) => q.n >= 3).map((q) => luck(q.n * 2))));
    extras.push(['Round-to-round swing', `±${Math.round(roundSd * 100)}%`, `within a test, averaged · luck alone ±${Math.round(lk * 100)}%`]);
  }
  if (rr.length) {
    const sumR = (pick) => rr.reduce((a, rows) => { const q = pick(rows); return { n: a.n + q.n, made: a.made + q.made }; }, { n: 0, made: 0 });
    const r1 = sumR((rows) => rows[0]), rl = sumR((rows) => rows[rows.length - 1]);
    if (r1.n && rl.n) {
      const a = r1.made / (r1.n * 2), b = rl.made / (rl.n * 2);
      const q = pAll * (1 - pAll) || 0.01;
      const z = (b - a) / Math.sqrt(q / (r1.n * 2) + q / (rl.n * 2));
      extras.push(['Warm-up / fatigue', signPct(b - a), `round 1 ${pct(r1.made, r1.n * 2)} → last round ${pct(rl.made, rl.n * 2)}${Math.abs(z) < 2 ? ' · could be chance' : b > a ? ' · you warm up' : ' · you tire'}`]);
    }
  }
  // distance drop-off: weighted least-squares slope of make % across all distances
  const dpts = DISTS.map((d) => ({ d, n: all.byD[d].n, v: all.byD[d].n ? (all.byD[d].first + all.byD[d].second) / (all.byD[d].n * 2) : null })).filter((q) => q.n);
  if (dpts.length >= 2) {
    const W = dpts.reduce((a, q) => a + q.n, 0);
    const mx = dpts.reduce((a, q) => a + q.d * q.n, 0) / W, my = dpts.reduce((a, q) => a + q.v * q.n, 0) / W;
    const den = dpts.reduce((a, q) => a + q.n * (q.d - mx) ** 2, 0);
    const slope = den ? dpts.reduce((a, q) => a + q.n * (q.d - mx) * (q.v - my), 0) / den : 0;
    extras.push(['Distance drop-off', `${Math.round(-slope * 5 * 100)}%`, 'make % lost per 5 ft (all distances)']);
    // the plain total leans towards wherever most putts were from
    const ns = dpts.map((q) => q.n);
    if (Math.max(...ns) > 1.1 * Math.min(...ns)) extras.push(['Distances evened out', p0(mean(dpts.map((q) => q.v))), `of putts made, if you'd putted equally often from ${dpts.map((q) => q.d).join(', ')} ft`]);
  }
  const mo = momentum(sessions);
  if (mo) {
    const z = mo.mk.diff !== undefined ? (mo.mk.adj - mo.ms.adj) / Math.sqrt((pAll * (1 - pAll) || 0.01) * (1 / mo.mk.putts + 1 / mo.ms.putts)) : 0;
    extras.push(['Momentum', `${Math.round(mo.mk.adj * 100)}% / ${Math.round(mo.ms.adj * 100)}%`, `1st putt after a make / after a miss${Math.abs(z) < 2 ? ' · could be chance' : mo.mk.adj > mo.ms.adj ? ' · makes carry over' : ' · you bounce back'}`]);
  }
  // pair extras from tests saved with v1.7+
  const xs = sessions.map((h) => h.x).filter((x) => x && x.pairs);
  const ax = xs.length ? xs.reduce((a, x) => {
    for (const k of ['pairs', 'both', 'none', 'firstMiss', 'comeback']) a[k] += x[k];
    a.bestStreak = Math.max(a.bestStreak, x.bestStreak);
    return a;
  }, { pairs: 0, both: 0, none: 0, firstMiss: 0, comeback: 0, bestStreak: 0 }) : null;
  return { all, ax, rr, extras };
}

// The best disc at one distance, by 'pts' or 'first', leaving out discs barely thrown from there.
function bestAt(ranked, d, key) {
  const enough = Math.min(5, Math.max(...ranked.map((x) => x.distPct[d].n)));
  return ranked.filter((r) => r.distPct[d][key] !== null && r.distPct[d].n >= enough)
    .sort((a, b) => b.distPct[d][key] - a.distPct[d][key])[0];
}

function renderTrends() {
  const sessions = trendSessions();
  $('incCurrent').checked = S.settings.includeCurrent;
  const saved = S.history.length;
  const pairs = sessions.reduce((a, h) => a + h.n, 0);
  $('trendSummary').textContent = sessions.length
    ? `${saved} saved test${saved === 1 ? '' : 's'}${sessions.some((h) => h.current) ? ' + current' : ''} · ${pairs} pairs (${pairs * 2} putts) · ${fmtDate(sessions[0].start)} – ${fmtDate(sessions[sessions.length - 1].end)}`
    : 'No tests yet. When a test is finished, tap "Save to Trends & start new" (Entry screen, or Settings → This test); each saved test adds a point to these trends.';

  const ents = trendEntities(sessions);
  const ranked = allTimeStats(sessions, ents);

  const { all, ax, rr, extras } = myTotals(sessions);
  $('myAllTime').innerHTML = sessions.length ? totalsCard(all, ax, extras.map((q) => stat(...q)).join('')) : '<p class="fine">Nothing logged yet.</p>';
  $('leaguePick').innerHTML = leaguePickHtml(ranked);
  const openCards = new Set([...document.querySelectorAll('.rank-card')].filter((el) => el.open).map((el) => el.dataset.name));
  $('allTimeCards').innerHTML = ranked.map((r) => {
    const trend = r.slope === null ? '' : ` · Trend ${r.slope >= 0 ? '▲ +' : '▼ '}${Math.abs(r.slope).toFixed(1)}/test`;
    const range = r.se !== null ? `likely ${Math.max(0, r.avg - 1.96 * r.se).toFixed(0)}–${Math.min(NORM_TOTAL, r.avg + 1.96 * r.se).toFixed(0)}` : '';
    return `
    <details class="card rank-card ${r.rank === 1 ? 'first' : ''}" data-name="${esc(r.ent.name)}"${openCards.has(r.ent.name) ? ' open' : ''}>
      <summary>
      <div class="rank">${r.rank}</div>
      <div class="card-name"><i class="chip" style="background:${r.ent.color}"></i>${esc(r.ent.name)}</div>
      <div class="card-score">${f1(r.avg)}<small>/60</small></div>
      <div class="card-meta">1st putt <b>${p0(r.firstPct)}</b> · 2nd putt <b>${p0(r.secondPct)}</b><br>${r.wins} win${r.wins === 1 ? '' : 's'} in ${r.tests} test${r.tests === 1 ? '' : 's'}</div>
      </summary>
      <div class="card-meta wide">${r.pairs} pairs · avg place ${f1(r.avgRank)}</div>
      <div class="card-meta wide">Score ${range}${r.missing ? ` · <i>no putts at ${r.missing} distance${r.missing === 1 ? '' : 's'} yet</i>` : ''}</div>
      <div class="card-meta wide">Best ${f1(r.best)} · Worst ${f1(r.worst)} · Last 3 ${f1(r.last3)}${trend}${r.mixed ? ` · <i>${rangeNote(r)}</i>` : ''}</div>
      <div class="card-meta wide">Consistency: ${r.sd === null ? 'needs 2+ tests' : `±${f1(r.sd)} pts between tests`}${r.roundSd !== null ? ` · ±${Math.round(r.roundSd * 100)}% between rounds` : ''}${r.feel ? ` · Feel ${r.feel.toFixed(1)}/5` : ''}</div>
      <div class="card-meta wide">Spit-outs ${r.spits}${r.spits ? ` · ${per100(r.spits, r.pairs)} per 100 pairs` : ''}</div>
      <div class="card-splits">${DISTS.map((d) => `<div class="split"><span>${d} ft</span>${p0(r.distPct[d].pts)}<span>1st ${p0(r.distPct[d].first)}</span><span>2nd ${p0(r.distPct[d].second)}</span></div>`).join('')}</div>
      <p class="fine">Distance boxes: % of points, then 1st-putt and 2nd-putt %.</p>
    </details>`;
  }).join('');

  $('rankSure').innerHTML = rankSureHtml(comparable(ranked).map((r) => ({ name: r.ent.short, color: r.ent.color, score: r.avg, se: r.se, pairs: r.evenPairs, perTest: allTimePerTest(r) })));
  renderSpits(sessions, ranked, all);
  renderWhen(sessions);

  $('bestByDist').innerHTML = ranked.length ? DISTS.map((d) => {
    const bp = bestAt(ranked, d, 'pts'), bf = bestAt(ranked, d, 'first');
    return `<div class="split"><span>${d} ft</span>${bp ? esc(bp.ent.short) + ' ' + p0(bp.distPct[d].pts) : '–'}<span>1st: ${bf ? esc(bf.ent.short) + ' ' + p0(bf.distPct[d].first) : '–'}</span></div>`;
  }).join('') : '<p class="fine">Nothing logged yet.</p>';

  const metric = $('trendMetric').value;
  const shown = metric === 'me'
    ? [{ name: '__me', short: 'All discs (you)', color: '#f2f4f7' }]
    : ents.filter((e) => ranked.some((r) => r.ent === e));
  $('trendLegend').innerHTML = shown.map((e) => `<span><i style="background:${e.color}"></i>${esc(e.short)}</span>`).join('') +
    (splitsRange(metric) && mixedRanges(sessions) ? `<span>${rangeLegend(sessions)}</span>` : '');
  $('chartTrend').innerHTML = sessions.length ? trendChart(sessions, shown, metric) : '<p class="fine">Nothing to chart yet.</p>';

  const need = (msg) => `<p class="fine">${msg}</p>`;
  $('chartDistTrend').innerHTML = sessions.length ? distTrendChart(sessions) : need('Nothing to chart yet.');
  $('distTrendLegend').innerHTML = sessions.length ? `<span><i style="background:#f2f4f7"></i>All distances</span>` +
    DISTS.map((d, i) => `<span><i style="background:${DIST_COLORS[i]}"></i>${d} ft</span>`).join('') + (mixedRanges(sessions) ? `<span>${rangeLegend(sessions)}</span>` : '') : '';
  $('chartRounds').innerHTML = rr.length ? roundChart(rr) : need('Shows once you save a test with this version (round-by-round results are saved from v1.7 on).');
  $('chartConsistency').innerHTML = ranked.length ? consistencyChart(ranked) : need('Nothing to chart yet.');
  $('chartHeat').innerHTML = ranked.length ? heatChart(ranked) : need('Nothing to chart yet.');
  $('chartPlaces').innerHTML = ranked.length ? placesChart(ranked) : need('Nothing to chart yet.');
  $('placesLegend').innerHTML = ranked.length ? PLACE_COLORS.map((c, i) => `<span><i style="background:${c}"></i>${PLACE_LABELS[i]}</span>`).join('') : '';

  $('sessionList').innerHTML = [...S.history].reverse().map((h) => {
    const order = [...h.molds].sort((a, b) => a.rank - b.rank);
    const w = order[0];
    const sn = (r) => esc(r.short || shortFor(r.name));
    return `<li><details class="session">
      <summary>
        <span class="log-main">${esc(h.label || fmtDate(h.start))}</span>
        <span class="log-sub">${fmtDate(h.start)} · ${h.n}/${h.slots}${h.n < h.slots ? ' (partial)' : ''} · You ${(() => { const o = overallFrom(h.molds); return pct(o.made, o.putts); })()} made · Winner ${w ? sn(w) + ' ' + w.total + '/' + discMax(h) : '–'}${rangeOf(h) !== 'full' ? ` · ${RANGES[rangeOf(h)].label} only` : ''}${h.rounds !== FULL_ROUNDS ? ` · ${h.rounds} rounds` : ''}${h.end > h.start ? ' · ' + fmtDuration(testTime(h)) : ''}</span>
      </summary>
      <table class="stand-table">
        <thead><tr><th>Disc</th>${DISTS.map((d) => `<th>${d}</th>`).join('')}<th>Total</th><th>1st</th><th>Feel</th></tr></thead>
        <tbody>${order.map((r) => `<tr><td>${r.rank}. ${sn(r)}</td>${DISTS.map((d) => `<td>${r.nByDist[d] ? r.byDist[d] : '–'}</td>`).join('')}<td><b>${r.total}</b></td><td>${r.first}/${r.n}</td><td>${r.feel ? r.feel.toFixed(1) : '–'}</td></tr>`).join('')}</tbody>
      </table>
      <div class="dlg-actions">
        <button class="btn" data-act="rename" data-id="${esc(h.id)}">Rename</button>
        <span class="spacer"></span>
        <button class="btn danger" data-act="delete" data-id="${esc(h.id)}">Delete test</button>
      </div>
    </details></li>`;
  }).join('') || '<li class="fine">No saved tests yet.</li>';
}

function trendValue(h, ent, metric) {
  if (metric === 'me') {
    const o = overallFrom(h.molds);
    return o.putts ? (o.made / o.putts) * 100 : null;
  }
  return sessionMetric(h.molds.find((x) => x.name === ent.name), metric);
}

// Metrics over all distances jump between short range, long range and full tests, so each kind
// gets its own line. A single distance stays one line.
const splitsRange = (metric) => ['total', 'first', 'me'].includes(metric);
const RANGE_LINES = { full: ['solid'], short: ['dashed', '5 4'], long: ['dotted', '1 5'] };
const rangeLegend = (sessions) => 'Lines: ' + rangesIn(sessions).map((k) => `${RANGE_LINES[k][0]} = ${k === 'full' ? 'full tests' : `${RANGES[k].label} only`}`).join(' · ');
function byRange(sessions, series) {
  if (!mixedRanges(sessions)) return [series];
  return rangesIn(sessions).map((k) => ({
    ...series, join: true, dash: RANGE_LINES[k][1],
    vals: series.vals.map((v, i) => (rangeOf(sessions[i]) === k ? v : null)),
  }));
}

// Shared line chart: one point per saved test, any number of series.
// join: connect a series' points across the tests it has no value for.
function lineChart({ labels, series, yMax, ticks, fmt, tipHead }) {
  const W = 360, H = 210, L = 34, R = 12, T = 10, B = 28;
  const n = labels.length;
  const xAt = (i) => (n === 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (n - 1));
  const yAt = (v) => T + (1 - v / yMax) * (H - T - B);
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  for (const t of ticks) {
    svg += `<line class="grid" x1="${L}" x2="${W - R}" y1="${yAt(t)}" y2="${yAt(t)}"/>`;
    svg += `<text class="muted" x="${L - 5}" y="${yAt(t) + 4}" text-anchor="end">${fmt(t, true)}</text>`;
  }
  const every = Math.ceil(n / 6);
  labels.forEach((lab, i) => {
    if (i % every === 0 || i === n - 1) {
      const anchor = n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle';
      svg += `<text class="muted" x="${xAt(i)}" y="${H - 8}" text-anchor="${anchor}">${lab}</text>`;
    }
  });
  for (const se of series) {
    const pts = se.vals.map((v, i) => (v === null || v === undefined ? null : [xAt(i), yAt(Math.min(v, yMax))]));
    let d = '';
    pts.forEach((q, i) => { if (q) d += `${d && (se.join || pts[i - 1]) ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)}`; });
    if (d) svg += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2}"${se.dash ? ` stroke-dasharray="${se.dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
    for (const q of pts) if (q) svg += `<circle cx="${q[0]}" cy="${q[1]}" r="${se.r || 4}" fill="${se.color}" stroke="#1c1f24" stroke-width="2"/>`;
  }
  const colW = n === 1 ? W - L - R : (W - L - R) / (n - 1);
  labels.forEach((_, i) => {
    const vals = series.map((se) => ({ se, v: se.vals[i] })).filter((x) => x.v !== null && x.v !== undefined);
    if (!vals.length) return;
    const tip = tipHead(i) + '<br>' + vals.map((x) => `<i class="chip" style="background:${x.se.color}"></i>${esc(x.se.label)}: ${fmt(x.v)}`).join('<br>');
    svg += `<rect class="hit" x="${xAt(i) - colW / 2}" y="0" width="${colW}" height="${H}" data-tip="${esc(tip)}"/>`;
  });
  return svg + '</svg>';
}

const testLabel = (h) => (h.current ? 'Now' : fmtShort(h.start));
const testTip = (h) => `<b>${esc(h.label || fmtDate(h.start))}</b>${h.n < h.slots ? ` <small>(${h.n}/${h.slots})</small>` : ''}${rangeOf(h) !== 'full' ? ` <small>${RANGES[rangeOf(h)].label} only</small>` : ''}`;
const pctFmt = (v, axis) => (axis ? v + '%' : Math.round(v) + '%');

function trendChart(sessions, ents, metric) {
  const isPts = metric === 'total';
  const series = ents.flatMap((ent) => {
    const line = { label: ent.short, color: ent.color, vals: sessions.map((h) => trendValue(h, ent, metric)) };
    return splitsRange(metric) ? byRange(sessions, line) : [{ ...line, join: mixedRanges(sessions) }]; // a distance skips the tests without it
  });
  return lineChart({
    labels: sessions.map(testLabel), series,
    yMax: isPts ? NORM_TOTAL : 100, ticks: isPts ? [0, 15, 30, 45, 60] : [0, 25, 50, 75, 100],
    fmt: isPts ? (v, axis) => (axis ? String(v) : v.toFixed(1)) : pctFmt,
    tipHead: (i) => testTip(sessions[i]),
  });
}

// Your make % per test: overall plus one line per distance.
function distTrendChart(sessions) {
  const o = sessions.map((h) => overallFrom(h.molds));
  const series = DISTS.map((d, di) => ({
    label: `${d} ft`, color: DIST_COLORS[di], width: 1.5, r: 3, join: mixedRanges(sessions),
    vals: o.map((t) => (t.byD[d].n ? ((t.byD[d].first + t.byD[d].second) / (t.byD[d].n * 2)) * 100 : null)),
  }));
  series.push(...byRange(sessions, { label: 'All distances', color: '#f2f4f7', width: 3, r: 4.5, vals: o.map((t) => (t.putts ? (t.made / t.putts) * 100 : null)) }));
  return lineChart({ labels: sessions.map(testLabel), series, yMax: 100, ticks: [0, 25, 50, 75, 100], fmt: pctFmt, tipHead: (i) => testTip(sessions[i]) });
}

// All-time makes by round number.
const roundTotals = (rr) => CYCLES.map((c) => {
  let n = 0, made = 0;
  rr.forEach((rows) => { const q = rows[c - 1]; if (q) { n += q.n; made += q.made; } });
  return { c, n, made, v: n ? made / (n * 2) : null };
}).filter((q) => q.n);

// All-time make % by round number: do you warm up, or tire?
function roundChart(rr) {
  const tot = roundTotals(rr);
  const W = 360, H = 170, L = 34, R = 8, T = 18, B = 34;
  const bw = (W - L - R) / tot.length;
  const yAt = (v) => T + (1 - v) * (H - T - B);
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    svg += `<line class="grid" x1="${L}" x2="${W - R}" y1="${yAt(t)}" y2="${yAt(t)}"/>`;
    svg += `<text class="muted" x="${L - 5}" y="${yAt(t) + 4}" text-anchor="end">${t * 100}%</text>`;
  }
  tot.forEach((q, i) => {
    const x = L + i * bw + bw * 0.18, w = bw * 0.64;
    svg += `<rect x="${x}" y="${yAt(q.v)}" width="${w}" height="${yAt(0) - yAt(q.v)}" rx="4" fill="#338ced"/>`;
    svg += `<text x="${x + w / 2}" y="${yAt(q.v) - 5}" text-anchor="middle">${Math.round(q.v * 100)}%</text>`;
    svg += `<text class="muted" x="${x + w / 2}" y="${H - 18}" text-anchor="middle">Round ${q.c}</text>`;
    svg += `<text class="muted small" x="${x + w / 2}" y="${H - 5}" text-anchor="middle">${q.n * 2} putts</text>`;
    svg += `<rect class="hit" x="${L + i * bw}" y="0" width="${bw}" height="${H}" data-tip="${esc(`<b>Round ${q.c}</b><br>${q.made} of ${q.n * 2} putts made (${Math.round(q.v * 100)}%)`)}"/>`;
  });
  return svg + '</svg>';
}

// The dot: the all-time score, or the average of the tests its range comes from if there are two kinds.
const steadyMid = (r) => (r.mixed ? r.testAvg : r.avg);

// Range plot: worst→best test (line), typical range ±1 SD (band), average (dot).
function consistencyChart(ranked) {
  const W = 360, L = 66, R = 56, row = 30, T = 6, A = 18;
  const H = T + ranked.length * row + A;
  const x = (v) => L + (Math.max(0, Math.min(NORM_TOTAL, v)) / NORM_TOTAL) * (W - L - R);
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  for (const t of [0, 15, 30, 45, 60]) {
    svg += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - A}"/>`;
    svg += `<text class="muted" x="${x(t)}" y="${H - 4}" text-anchor="middle">${t}</text>`;
  }
  ranked.forEach((r, i) => {
    const cy = T + i * row + row / 2;
    const c = r.ent.color;
    svg += `<text x="${L - 6}" y="${cy + 4}" text-anchor="end">${esc(r.ent.short)}</text>`;
    const mid = steadyMid(r);
    if (r.sd !== null) {
      svg += `<line x1="${x(r.worst)}" x2="${x(r.best)}" y1="${cy}" y2="${cy}" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>`;
      svg += `<rect x="${x(mid - r.sd)}" y="${cy - 6}" width="${Math.max(2, x(mid + r.sd) - x(mid - r.sd))}" height="12" rx="4" fill="${c}" opacity="0.35"/>`;
    }
    svg += `<circle cx="${x(mid)}" cy="${cy}" r="5.5" fill="${c}" stroke="#1c1f24" stroke-width="2"/>`;
    svg += `<text x="${W - R + 6}" y="${cy + 4}">${r.sd !== null ? `±${f1(r.sd)}` : '<tspan class="muted">1 test</tspan>'}</text>`;
    const tip = `<b>${esc(r.ent.name)}</b> · ${r.counted} test${r.counted === 1 ? '' : 's'} counted<br>Score ${f1(r.avg)}<br>${r.mixed ? `Below: ${rangeNote(r)}<br>` : ''}` +
      (r.sd !== null ? `Best ${f1(r.best)} · Worst ${f1(r.worst)}<br>Typical range ${f1(mid - r.sd)}–${f1(mid + r.sd)}` : 'Needs 2+ tests for a range');
    svg += `<rect class="hit" x="0" y="${T + i * row}" width="${W}" height="${row}" data-tip="${esc(tip)}"/>`;
  });
  return svg + '</svg>';
}

// Heat map: all-time points % for every disc at every distance.
function heatChart(ranked) {
  const cols = [...DISTS.map((d) => ({ key: d, label: `${d} ft` })), { key: 'all', label: 'All' }];
  const val = (r, k) => {
    if (k !== 'all') return r.distPct[k].pts;
    const v = DISTS.map((d) => r.distPct[d].pts).filter((q) => q !== null);
    return r.avg !== null ? r.avg / NORM_TOTAL : mean(v);
  };
  const all = ranked.flatMap((r) => cols.map((c) => val(r, c.key))).filter((v) => v !== null);
  const lo = Math.min(...all), hi = Math.max(...all);
  const W = 360, L = 66, row = 30, T = 20, gap = 3;
  const cw = (W - L) / cols.length;
  const H = T + ranked.length * row;
  const mix = (t) => { // dark navy → light blue
    const a = [0x1e, 0x2f, 0x45], b = [0x9d, 0xc8, 0xf7];
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  };
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  cols.forEach((c, j) => { svg += `<text class="muted" x="${L + j * cw + cw / 2}" y="13" text-anchor="middle">${c.label}</text>`; });
  ranked.forEach((r, i) => {
    const y = T + i * row;
    svg += `<text x="${L - 6}" y="${y + row / 2 + 4}" text-anchor="end">${esc(r.ent.short)}</text>`;
    cols.forEach((c, j) => {
      const v = val(r, c.key);
      const x = L + j * cw;
      if (v === null) { svg += `<text class="muted" x="${x + cw / 2}" y="${y + row / 2 + 4}" text-anchor="middle">–</text>`; return; }
      const t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
      svg += `<rect x="${x + gap / 2}" y="${y + gap / 2}" width="${cw - gap}" height="${row - gap}" rx="4" fill="${mix(t)}"/>`;
      svg += `<text x="${x + cw / 2}" y="${y + row / 2 + 4}" text-anchor="middle" fill="${t > 0.55 ? '#0b1220' : '#f2f4f7'}" font-weight="600">${Math.round(v * 100)}%</text>`;
      const first = c.key === 'all' ? r.firstPct : r.distPct[c.key].first;
      svg += `<rect class="hit" x="${x}" y="${y}" width="${cw}" height="${row}" data-tip="${esc(`<b>${esc(r.ent.name)}</b> · ${c.label}<br>Points ${Math.round(v * 100)}%<br>1st putt ${p0(first)}`)}"/>`;
    });
  });
  return svg + '</svg>';
}

const PLACE_COLORS = ['#9dc8f7', '#519ced', '#2370cd', '#3d4654'];
const PLACE_LABELS = ['1st', '2nd', '3rd', '4th or lower'];

// Stacked bars: how often each disc finished 1st, 2nd, 3rd, lower.
function placesChart(ranked) {
  const most = Math.max(...ranked.map((r) => r.places.reduce((x, y) => x + y, 0)), 1);
  const W = 360, L = 66, R = 62, row = 30, bar = 20, T = 6, A = 18;
  const H = T + ranked.length * row + A;
  const x = (v) => (v / most) * (W - L - R);
  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  const step = Math.max(1, Math.ceil(most / 5));
  for (let t = 0; t <= most; t += step) {
    svg += `<line class="grid" x1="${L + x(t)}" x2="${L + x(t)}" y1="${T}" y2="${H - A}"/>`;
    svg += `<text class="muted" x="${L + x(t)}" y="${H - 4}" text-anchor="middle">${t}</text>`;
  }
  ranked.forEach((r, i) => {
    const y = T + i * row + (row - bar) / 2;
    svg += `<text x="${L - 6}" y="${y + bar / 2 + 4}" text-anchor="end">${esc(r.ent.short)}</text>`;
    let cx = L;
    const segs = r.places.map((v, k) => ({ v, k })).filter((g) => g.v);
    segs.forEach((g, gi) => {
      const full = x(g.v);
      svg += `<rect x="${cx}" y="${y}" width="${gi < segs.length - 1 ? Math.max(full - 2, 1) : full}" height="${bar}" rx="3" fill="${PLACE_COLORS[g.k]}"/>`;
      cx += full;
    });
    svg += `<text x="${cx + 6}" y="${y + bar / 2 + 4}">${r.wins}<tspan class="muted"> win${r.wins === 1 ? '' : 's'}</tspan></text>`;
    const tip = `<b>${esc(r.ent.name)}</b> · ${r.counted} test${r.counted === 1 ? '' : 's'} counted<br>` + r.places.map((v, k) => `${PLACE_LABELS[k]}: ${v}`).join('<br>');
    svg += `<rect class="hit" x="0" y="${T + i * row}" width="${W}" height="${row}" data-tip="${esc(tip)}"/>`;
  });
  return svg + '</svg>';
}

function setupTrends() {
  $('exportTrendsPdf').addEventListener('click', exportTrendsPDF);
  $('trendMetric').addEventListener('change', renderTrends);
  $('incCurrent').addEventListener('change', (ev) => { S.settings.includeCurrent = ev.target.checked; save(); renderTrends(); });
  $('sessionList').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const i = S.history.findIndex((h) => h.id === b.dataset.id);
    if (i < 0) return;
    const h = S.history[i];
    if (b.dataset.act === 'rename') {
      const name = prompt('Name this test:', h.label || fmtDate(h.start));
      if (name === null) return;
      h.label = name.trim().slice(0, 60);
    } else {
      if (!confirm(`Delete "${h.label || fmtDate(h.start)}" from history? This can't be undone.`)) return;
      S.history.splice(i, 1);
      noteDeleted([h]);
      toast('Test removed from history');
    }
    save();
    renderTrends();
  });
}

/* ---------------- feel view ---------------- */

// Points % on what's been logged, so a half-finished test still compares fairly.
const scorePct = (st) => (st.n ? st.total / (st.n * 3) : null);
const ratingPills = (act, val) => [1, 2, 3, 4, 5].map((v) =>
  `<button data-act="${act}" data-v="${v}" aria-pressed="${val === v}"><b>${v}</b><small>${RATING_WORDS[v]}</small></button>`).join('');

// Plain-language verdict: do the numbers and the feel agree, and does feel matter here?
function feelVerdict(ranked) {
  const played = ranked.filter((st) => st.n);
  const rated = ranked.filter((st) => st.feel);
  if (!played.length && !rated.length) {
    return 'Throw a few rounds first, then rate each disc below. Numbers pick the winner; feel decides when the numbers are close.';
  }
  if (!rated.length) return 'No discs rated yet. Rate each one below: it takes 10 seconds per disc.';
  const byFeel = [...rated].sort((a, b) => b.feel - a.feel);
  const fTop = byFeel[0];
  if (!played.length) return `<b>${esc(fTop.mold.name)}</b> feels best so far (${fTop.feel.toFixed(1)}/5). Log some putts to see if the numbers agree.`;
  const a = played[0];
  if (a === fTop) return `✓ <b>${esc(a.mold.name)}</b> leads on score <i>and</i> feels best (${a.feel.toFixed(1)}/5). Easy pick.`;
  // gap in points, scaled to this test's full length; ~8% (5 of 60) is within normal test-to-test variation
  const fGap = Math.max(0, Math.round((scorePct(a) - (scorePct(fTop) || 0)) * maxTotal()));
  if (fTop.n && fGap <= maxTotal() * 0.08) {
    return `⚖ Close call: <b>${esc(a.mold.name)}</b> leads by only ${fGap} of ${maxTotal()} pts, which is within normal variation. ` +
      `<b>${esc(fTop.mold.name)}</b> feels better (${fTop.feel.toFixed(1)} vs ${a.feel ? a.feel.toFixed(1) : 'unrated'}), so it's a fair pick too.`;
  }
  return `📊 <b>${esc(a.mold.name)}</b> leads on score. <b>${esc(fTop.mold.name)}</b> feels best (${fTop.feel.toFixed(1)}/5) but trails by ${fGap} of ${maxTotal()} pts: trust the numbers, or test again to see if it closes the gap.`;
}

function pastFeel(name) {
  return [...S.history].reverse().map((h) => ({ h, r: h.molds.find((x) => x.name === name) }))
    .filter((q) => q.r && (q.r.feel || q.r.notes || (q.r.tags && q.r.tags.length))).slice(0, 4);
}

function renderFeel() {
  const { stats, ranked } = computeStats();
  $('feelVerdict').innerHTML = feelVerdict(ranked);
  $('feelCompare').innerHTML = `<thead><tr><th>Disc</th><th>Score</th><th>1st %</th><th>Feel</th><th>Spits</th></tr></thead><tbody>` +
    ranked.map((st) => `<tr>
      <td>${st.rank}. ${esc(st.mold.short)}</td>
      <td>${st.n ? `${st.total}<small class="muted">/${st.n * 3}</small>` : '–'}</td>
      <td>${pct(st.first, st.n)}</td>
      <td>${st.feel ? `<span class="feel-bar"><i style="width:${(st.feel / 5) * 100}%"></i></span>${st.feel.toFixed(1)}` : '<span class="muted">–</span>'}</td>
      <td>${st.spits}</td></tr>`).join('') + '</tbody>';

  $('feelList').innerHTML = stats.map((st) => {
    const f = S.feel[st.m];
    const past = pastFeel(st.mold.name);
    const done = FEEL_RATINGS.filter((r) => f[r.k]).length;
    return `
    <details class="feel-card" data-m="${st.m}" style="--disc:${PALETTE[st.m] || OTHER_COLOR}" ${done < FEEL_RATINGS.length ? 'open' : ''}>
      <summary>
        <span class="feel-title"><i class="feel-dot"></i>${esc(st.mold.name)}</span>
        <span class="feel-sum">${st.feel ? `Feel <b>${st.feel.toFixed(1)}</b>/5` : '<i>not rated</i>'} · #${st.rank} on score${st.n ? ` (${st.total}/${st.n * 3})` : ''}</span>
      </summary>
      <div class="feel-body">
      <div class="feel-group-label">Ratings <small>${done}/${FEEL_RATINGS.length} done</small></div>
      ${FEEL_RATINGS.map((r) => `
      <div class="feel-q">
        <div class="feel-q-head"><b>${r.label}</b><small>${r.hint}</small></div>
        <div class="rate">${ratingPills(r.k, f[r.k])}</div>
      </div>`).join('')}
      <div class="feel-group-label">Details</div>
      <div class="feel-q">
        <div class="feel-q-head"><b>Quick tags</b><small>Tap any that fit</small></div>
        <div class="tags">${FEEL_TAGS.map(([t, good]) => `<button data-act="tag" data-v="${esc(t)}" class="${good ? 'good' : 'bad'}" aria-pressed="${f.tags.includes(t)}">${esc(t)}</button>`).join('')}</div>
      </div>
      <div class="feel-q feel-inline">
        <div class="feel-q-head"><b>Your 2 copies match?</b><small>Same weight, plastic and wear. If not, this disc's numbers are less reliable.</small></div>
        <div class="pills">${[['Y', 'Yes'], ['N', 'No']].map(([v, l]) => `<button data-act="matched" data-v="${v}" aria-pressed="${f.matched === v}">${l}</button>`).join('')}</div>
      </div>
      <div class="feel-q feel-inline">
        <div class="feel-q-head"><b>Spit-outs: ${st.spits}</b><small>${st.spitsLogged} tagged on Entry. Add any you forgot to tag.</small></div>
        <div class="stepper pills">
          <button data-act="spit" data-v="-1" aria-label="Fewer extra spit-outs">−</button>
          <b>+${f.extraSpits}</b>
          <button data-act="spit" data-v="1" aria-label="More extra spit-outs">+</button>
        </div>
      </div>
      <div class="feel-q">
      <div class="feel-q-head"><b>Notes</b></div>
      <textarea data-act="notes" placeholder="Notes: anything you'd want to remember next time (e.g. 'great at 20, floats past the pole at 35')">${esc(f.notes)}</textarea>
      </div>
      ${past.length ? `<div class="feel-past"><b>Earlier tests</b>${past.map(({ h, r }) => `
        <div class="feel-past-row"><span>${esc(h.label || fmtDate(h.start))} · score ${r.total}/${discMax(h)}${r.feel ? ` · feel ${r.feel.toFixed(1)}` : ''}</span>
        ${r.tags && r.tags.length ? `<small>${r.tags.map(esc).join(' · ')}</small>` : ''}${r.notes ? `<small>“${esc(r.notes)}”</small>` : ''}</div>`).join('')}</div>` : ''}
      </div>
    </details>`;
  }).join('');
}

function setupFeel() {
  const list = $('feelList');
  list.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const card = b.closest('.feel-card');
    const m = Number(card.dataset.m);
    const f = S.feel[m];
    const v = b.dataset.v;
    const act = b.dataset.act;
    if (FEEL_RATINGS.some((r) => r.k === act)) f[act] = f[act] === Number(v) ? null : Number(v);
    if (act === 'matched') f.matched = f.matched === v ? null : v;
    if (act === 'spit') f.extraSpits = Math.max(0, f.extraSpits + Number(v));
    if (act === 'tag') f.tags = f.tags.includes(v) ? f.tags.filter((t) => t !== v) : [...f.tags, v];
    save();
    const open = [...list.querySelectorAll('.feel-card')].map((c) => c.open);
    const y = window.scrollY;
    renderFeel();
    list.querySelectorAll('.feel-card').forEach((c, i) => { c.open = open[i]; });
    window.scrollTo(0, y);
  });
  let t;
  list.addEventListener('input', (ev) => {
    if (ev.target.dataset.act !== 'notes') return;
    const m = Number(ev.target.closest('.feel-card').dataset.m);
    S.feel[m].notes = ev.target.value;
    clearTimeout(t);
    t = setTimeout(save, 300);
  });
}

/* ---------------- quick (3 rounds) / full (5 rounds) ---------------- */

// Make the test smaller: delete the pairs in slots it no longer has (asks first).
// gone(slot) says which; back = where the selection goes instead. False = cancelled.
function dropSlots(gone, back, question, where) {
  const extra = Object.values(S.entries).filter(gone);
  if (extra.length && !confirm(`${question}\n\n${extra.length} pair${extra.length === 1 ? '' : 's'} already logged ${where} will be deleted.`)) {
    renderRoundsSwitch();
    return false;
  }
  for (const e of extra) delete S.entries[slotKey(e.m, e.d, e.c)];
  if (extra.length) S.undo = []; // those slots no longer exist
  // forget undo steps up to the last one that touched a dropped slot, so Undo can't bring its pairs back
  const goneKey = (key) => { const [m, d, c] = key.split('-').map(Number); return gone({ m, d, c }); };
  const last = S.undo.findLastIndex((u) => u.changes.some(({ key }) => goneKey(key)));
  S.undo = S.undo.slice(last + 1).map((u) => (u.sel && gone(u.sel) ? { ...u, sel: { ...u.sel, ...back } } : u));
  return true;
}

// Distances of the test: 'short' (20 and 25 ft, indoors), 'long' (30 and 35 ft, outdoors) or 'full'.
// Used by the switch on the Entry screen and by Settings. If this test has pairs from distances
// the new one lacks, it is saved to Trends (asks first) and a new test starts: nothing is deleted.
function setRange(k) {
  if (k === testRange()) return;
  const { dists, min, max, place } = RANGES[k];
  const outside = (s) => !dists.includes(s.d);
  const saving = Object.values(S.entries).some(outside);
  if (saving) {
    const n = Object.keys(S.entries).length;
    if (!confirm(`Switch to ${place} (${RANGES[k].words})?\n\nYour ${{ short: 'indoor', long: 'outdoor', full: 'current' }[testRange()]} test (${n}/${totalSlots()} pairs) will be saved to Trends${n < totalSlots() ? ' as PARTIAL' : ''}, and a new one starts.`)) return;
    archiveCurrent(fmtDate(firstScoreTs()));
  } else {
    dropSlots(outside, { d: min }); // nothing to delete, but Undo must not bring back pairs from those distances
  }
  S.settings.minDist = min;
  S.settings.maxDist = max;
  if (saving) S = defaultState(S.history, S.settings, S.molds);
  else if (!dists.includes(S.sel.d) || selectedEntry()) S.sel = firstEmpty() || { ...S.sel, d: dists.includes(S.sel.d) ? S.sel.d : min };
  draft.spitKey = null; // it belonged to the slot selected before
  save();
  renderAll();
  if (currentView !== 'settings') renderSettings();
  if (saving) backupSoon(true);
  toast(`${saving ? 'Saved to Trends · ' : ''}${place}: ${testDists().join(', ')} ft · ${totalSlots()} pairs`);
}

function setRounds(r) {
  if (r === rounds()) return;
  if (r < rounds() && !dropSlots((s) => s.c > r, { c: 1 }, `Switch to ${r} rounds?`, `in rounds ${r + 1}–${rounds()}`)) return;
  S.settings.rounds = r;
  if (S.sel.c > r) S.sel = firstEmptyAt(S.sel.d) || firstEmpty() || { ...S.sel, c: 1 };
  save();
  renderAll();
  toast(`${r} rounds · ${totalSlots()} pairs`);
}

function renderRoundsSwitch() {
  document.querySelectorAll('[data-rounds]').forEach((b) => {
    b.setAttribute('aria-checked', Number(b.dataset.rounds) === rounds());
  });
  document.querySelectorAll('.rounds-count').forEach((el) => {
    const r = Number(el.dataset.for);
    el.textContent = `${S.molds.length * testDists().length * r} pairs`;
  });
  document.querySelectorAll('[data-range]').forEach((b) => {
    b.setAttribute('aria-checked', b.dataset.range === testRange());
  });
  $('placeAll').hidden = testRange() !== 'full'; // on the Entry screen only while it's the one in use
}

function setupRounds() {
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-rounds]');
    if (b) setRounds(Number(b.dataset.rounds));
    const range = ev.target.closest('[data-range]');
    if (range) setRange(range.dataset.range);
  });
}

/* ---------------- session timer ---------------- */

function fmtDuration(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
}

// Counts up from the first score of the current test.
function firstScoreTs() {
  let t = Infinity;
  for (const e of Object.values(S.entries)) if (e.ts < t) t = e.ts;
  return t === Infinity ? null : t;
}

// Milliseconds the clock was paused between two moments. Pauses are kept as real times, so the
// total stays right when the first or last score is deleted, undone or replaced.
function pausedMs(from, to) {
  const all = S.pausedAt ? [...S.pauses, [S.pausedAt, Infinity]] : S.pauses;
  let sum = 0, at = from; // pauses merged from another phone can overlap: count each moment once
  for (const [a, b] of [...all].sort((x, y) => x[0] - y[0])) {
    const start = Math.max(a, at), end = Math.min(b, to);
    if (end > start) { sum += end - start; at = end; }
  }
  return sum;
}
const clockTime = (from, to) => to - from - pausedMs(from, to);
const testTime = (h) => h.end - h.start - (h.paused || 0); // for a saved test

function endPause(now = Date.now()) {
  if (!S.pausedAt) return;
  if (now > S.pausedAt) S.pauses.push([S.pausedAt, now]);
  S.pausedAt = null;
}

// Tap the clock: pause it, or start it again.
function togglePause() {
  if (!firstScoreTs()) { toast('The clock starts with your first score'); return; }
  if (S.finishedAt) { toast('Test finished: the clock has stopped'); return; }
  if (S.pausedAt) endPause();
  else S.pausedAt = Date.now();
  save();
  buzz(15);
  toast(S.pausedAt ? 'Clock paused. Your next score restarts it' : 'Clock running');
  tickTimer();
  if (currentView === 'standings') renderStandings();
}

function tickTimer() {
  const start = firstScoreTs();
  const el = $('timerText');
  const done = !!(start && S.finishedAt);
  const paused = !!(start && S.pausedAt);
  el.textContent = start ? (done ? '🏁 ' : '') + fmtDuration(clockTime(start, S.finishedAt || Date.now())) : '0:00';
  $('sessionTimer').classList.toggle('idle', !start);
  $('sessionTimer').classList.toggle('done', done);
  $('sessionTimer').classList.toggle('paused', paused);
  $('sessionTimer').classList.toggle('long', !!start && clockTime(start, S.finishedAt || Date.now()) >= 3600000); // h:mm:ss
  $('sessionTimer').setAttribute('aria-label', paused ? 'Clock paused. Tap to restart it' : 'Session clock. Tap to pause it');
}

/* ---------------- settings: disc list ---------------- */

function entryCount(m) {
  return Object.values(S.entries).filter((e) => e.m === m).length;
}

function renderSettings() {
  const n = S.molds.length;
  $('lineup').innerHTML = S.molds.map((mo, i) => `
    <li class="lineup-row" data-i="${i}">
      <span class="lineup-num">${i + 1}</span>
      <span class="lineup-name">${esc(mo.name)}<small>Button: ${esc(mo.short)} · ${entryCount(i)} logged</small></span>
      <button class="icon-btn" data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(mo.name)} up">▲</button>
      <button class="icon-btn" data-act="down" ${i === n - 1 ? 'disabled' : ''} aria-label="Move ${esc(mo.name)} down">▼</button>
      <button class="icon-btn" data-act="rename" aria-label="Rename ${esc(mo.name)}">✎</button>
      <button class="icon-btn danger" data-act="remove" ${n <= MIN_MOLDS ? 'disabled' : ''} aria-label="Remove ${esc(mo.name)}">✕</button>
    </li>`).join('');
  $('addDiscForm').querySelector('button').disabled = n >= MAX_MOLDS;
  $('lineupNote').textContent =
    `${n} discs × ${testDists().length} distances × ${rounds()} rounds = ${n * slotsPerMold()} pairs. ${MIN_MOLDS}–${MAX_MOLDS} discs. ` +
    'List order sets the throwing order after each round\'s random lead-off disc. Changes apply to this test and carry over to new ones. Saved tests in Trends keep their own discs.';
  $('openLogBtn').textContent = `Open entry log (${Object.keys(S.entries).length} logged) ›`;
}

// newMolds: the new list; from[i] = old index of new disc i, or -1 for a new disc.
function applyLineup(newMolds, from) {
  const toNew = S.molds.map((_, oi) => from.indexOf(oi));
  const entries = {};
  for (const e of Object.values(S.entries)) {
    const nm = toNew[e.m];
    if (nm >= 0) entries[slotKey(nm, e.d, e.c)] = { ...e, m: nm };
  }
  S.feel = from.map((oi) => (oi >= 0 ? S.feel[oi] : blankFeel()));
  S.molds = newMolds;
  S.entries = entries;
  S.undo = []; // slot numbers changed, so old undo steps no longer apply
  S.starts = randomStarts(newMolds.length);
  const keep = toNew[S.sel.m];
  if (keep >= 0) S.sel = { ...S.sel, m: keep };
  else S.sel = firstEmpty() || { m: 0, d: testDists()[0], c: 1 };
  save();
  renderSettings();
  renderEntry();
}

function setupSettings() {
  $('addDiscForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const name = $('addName').value.trim().slice(0, 40);
    const short = $('addShort').value.trim().slice(0, 10) || autoShort(name);
    if (!name) return;
    if (S.molds.length >= MAX_MOLDS) { toast(`Max ${MAX_MOLDS} discs`); return; }
    if (S.molds.some((m) => m.name.toLowerCase() === name.toLowerCase())) { toast(`${name} is already in the list`); return; }
    applyLineup([...S.molds, { name, short }], [...S.molds.map((_, i) => i), -1]);
    $('addName').value = '';
    $('addShort').value = '';
    toast(`Added ${name} (+${slotsPerMold()} slots)`);
  });

  $('lineup').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const i = Number(b.closest('.lineup-row').dataset.i);
    const mo = S.molds[i];
    const idx = S.molds.map((_, k) => k);
    if (b.dataset.act === 'up' || b.dataset.act === 'down') {
      const j = b.dataset.act === 'up' ? i - 1 : i + 1;
      [idx[i], idx[j]] = [idx[j], idx[i]];
      applyLineup(idx.map((k) => S.molds[k]), idx);
    } else if (b.dataset.act === 'remove') {
      const k = entryCount(i);
      const msg = k
        ? `Remove ${mo.name} from this test?\n\nIts ${k} logged pair${k === 1 ? '' : 's'} in the CURRENT test will be deleted. Saved tests in Trends are not affected.`
        : `Remove ${mo.name}?`;
      if (!confirm(msg)) return;
      idx.splice(i, 1);
      applyLineup(idx.map((q) => S.molds[q]), idx);
      toast(`Removed ${mo.name}`);
    } else if (b.dataset.act === 'rename') {
      const name = prompt('Disc name:', mo.name);
      if (name === null || !name.trim()) return;
      const clean = name.trim().slice(0, 40);
      if (S.molds.some((m, k) => k !== i && m.name.toLowerCase() === clean.toLowerCase())) { toast(`${clean} is already in the list`); return; }
      const short = prompt('Button label (10 characters max):', clean === mo.name ? mo.short : autoShort(clean));
      if (short === null) return;
      // carry the new name into saved history so Trends keeps treating it as the same disc
      for (const h of S.history) for (const r of h.molds) if (r.name === mo.name) { r.name = clean; r.short = short.trim().slice(0, 10) || autoShort(clean); }
      S.molds[i] = { name: clean, short: short.trim().slice(0, 10) || autoShort(clean) };
      save();
      renderSettings();
      renderEntry();
      toast('Renamed');
    }
  });

  $('reshuffleBtn').addEventListener('click', () => {
    S.starts = randomStarts(S.molds.length);
    const next = firstEmptyAt(S.sel.d) || firstEmpty();
    if (next) S.sel = { ...next };
    save();
    renderEntry();
    toast('Starting discs reshuffled');
  });

  $('openLogBtn').addEventListener('click', () => showView('log'));
  $('logBackBtn').addEventListener('click', () => showView('settings'));
}

/* ---------------- log view ---------------- */

function renderLog() {
  const prevM = $('fMold').value;
  fillSelect($('fMold'), S.molds.map((m, i) => [i, m.name]), 'All discs');
  if ([...$('fMold').options].some((o) => o.value === prevM)) $('fMold').value = prevM;
  const fm = $('fMold').value, fd = $('fDist').value, order = $('fOrder').value;
  const list = Object.values(S.entries)
    .filter((e) => (fm === '' || e.m === Number(fm)) && (fd === '' || e.d === Number(fd)));
  if (order === 'recent') list.sort((a, b) => b.ts - a.ts);
  else list.sort((a, b) => a.m - b.m || a.d - b.d || a.c - b.c);

  $('logCount').textContent = `${list.length} entr${list.length === 1 ? 'y' : 'ies'} shown · ${Object.keys(S.entries).length}/${totalSlots()} logged`;
  $('logList').innerHTML = list.map((e) => {
    const p = pairPts(e);
    const bits = [`1st ${e.p1 ? '✓' : '✗'}`, `2nd ${e.p2 ? '✓' : '✗'}`];
    if (e.spit) bits.push('Spit-out');
    if (e.note) bits.push('“' + esc(e.note) + '”');
    bits.push(new Date(e.ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    return `<li><button class="log-item" data-key="${slotKey(e.m, e.d, e.c)}">
      <span class="log-pts" data-p="${p}">${p}</span>
      <span class="log-main">${esc(S.molds[e.m].short)} · ${e.d} ft · R${e.c}</span>
      <span class="log-edit">Edit</span>
      <span class="log-sub">${bits.join(' · ')}</span>
    </button></li>`;
  }).join('') || '<li class="fine">No entries yet.</li>';
}

let editingKey = null;

function openEdit(key) {
  const e = S.entries[key];
  if (!e) return;
  editingKey = key;
  fillSelect($('eMold'), S.molds.map((m, i) => [i, m.name]));
  fillSelect($('eCycle'), cycles().map((c) => [c, 'Round ' + c]));
  $('eMold').value = e.m;
  $('eDist').value = e.d;
  $('eCycle').value = e.c;
  $('eP1').checked = e.p1;
  $('eP2').checked = e.p2;
  $('eSpit').checked = e.spit;
  $('eNote').value = e.note;
  $('editDlg').showModal();
}

function saveEdit() {
  const old = S.entries[editingKey];
  if (!old) { $('editDlg').close(); return; }
  const next = {
    ...old,
    m: Number($('eMold').value), d: Number($('eDist').value), c: Number($('eCycle').value),
    p1: $('eP1').checked, p2: $('eP2').checked,
    spit: $('eSpit').checked,
    note: $('eNote').value.trim(),
  };
  const newKey = slotKey(next.m, next.d, next.c);
  const label = `edit ${S.molds[next.m].short} ${next.d}ft R${next.c}`;
  if (newKey !== editingKey) {
    if (S.entries[newKey] && !confirm(`${S.molds[next.m].short} ${next.d} ft round ${next.c} already has an entry. Overwrite it?`)) return;
    commit([{ key: editingKey, next: null }, { key: newKey, next }], label);
  } else {
    commit([{ key: newKey, next }], label);
  }
  $('editDlg').close();
  toast('Saved ' + label.replace('edit ', ''));
  renderAll();
}

function deleteEdit() {
  const e = S.entries[editingKey];
  if (!e) return;
  if (!confirm(`Delete ${S.molds[e.m].short} ${e.d} ft round ${e.c}?`)) return;
  commit([{ key: editingKey, next: null }], `delete ${S.molds[e.m].short} ${e.d}ft R${e.c}`);
  $('editDlg').close();
  toast('Deleted (Undo available on Entry)');
  renderAll();
}

/* ---------------- export / import ---------------- */

// YYYY-MM-DD on the phone's own calendar. toISOString() would give the UTC day, which is already tomorrow on a US evening.
function isoDay(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function csvCell(v) {
  const s = String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const toCSV = (rows) => '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

function buildCSV() {
  const rows = [['Cycle', 'Putter Mold', 'Distance (ft)', '1st Putt', '2nd Putt', 'Pair Points', 'Notes']];
  const list = Object.values(S.entries).sort((a, b) => a.m - b.m || a.d - b.d || a.c - b.c);
  for (const e of list) {
    const notes = [e.spit && 'Spit-out', e.clean && 'Clean release', e.note].filter(Boolean).join('; ');
    rows.push([e.c, S.molds[e.m].name, e.d, e.p1 ? 1 : 0, e.p2 ? 1 : 0, pairPts(e), notes]);
  }
  return toCSV(rows);
}

function buildHistoryCSV() {
  const rows = [['Test', 'Date', 'Pairs Logged', 'Putter Mold', 'Rank', 'Total', ...DISTS.map((d) => `${d} ft`),
    '1st Putt Makes', '1st Putt %', '2nd Putt Makes', 'Pairs', 'Spit-outs', 'Feel Score (1-5)', 'Release (1-5)', 'Grip (1-5)', 'Flight (1-5)', 'Confidence (1-5)', 'Feel Tags', 'Matched Pair', 'Feel Notes']];
  const list = [...S.history];
  if (Object.keys(S.entries).length && !list.some((h) => h.id === S.testId)) list.push(summarizeCurrent('Current test (not saved yet)'));
  for (const h of list) {
    for (const r of [...h.molds].sort((a, b) => a.rank - b.rank)) {
      rows.push([h.label || fmtDate(h.start), isoDay(h.start), h.n, r.name, r.rank, r.total,
        ...DISTS.map((d) => (r.nByDist[d] ? r.byDist[d] : '')), r.first, r.n ? Math.round((r.first / r.n) * 100) : '', r.second, r.n,
        r.spits, r.feel ? r.feel.toFixed(1) : '', r.clean || '', r.grip || '', r.flight || '', r.conf || '',
        (r.tags || []).join('; '), r.matched || '', r.notes]);
    }
  }
  return toCSV(rows);
}

function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function shareOrDownload(filename, text, type) {
  // Android: the share sheet lets you send straight to Drive, Gmail, Sheets, etc.
  try {
    const file = new File([text], filename, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  download(filename, text, type);
  toast('Saved ' + filename + ' to Downloads');
}

function exportCSV() {
  if (!Object.keys(S.entries).length) { toast(S.history.length ? 'No putts in the current test. For saved tests, use All tests: summary' : 'No putts to export yet'); return; }
  shareOrDownload(`putter-current-test-${isoDay()}.csv`, buildCSV(), 'text/csv');
}

function exportHistoryCSV() {
  if (!S.history.length && !Object.keys(S.entries).length) { toast('No tests to export yet'); return; }
  shareOrDownload(`putter-all-tests-${isoDay()}.csv`, buildHistoryCSV(), 'text/csv');
}

function exportTrendsPDF() {
  const sessions = trendSessions();
  if (!sessions.length) { toast('No saved tests to export yet'); return; }
  shareOrDownload(`putting-report-${isoDay()}.pdf`, buildTrendsPDF(sessions), 'application/pdf');
}

function backupData() {
  const { undo: _u, ...data } = S;
  data.exported = new Date().toISOString();
  data.appVersion = APP_VERSION;
  return data;
}

function exportJSON() {
  const data = backupData();
  shareOrDownload(`putter-test-backup-${isoDay()}.json`, JSON.stringify(data, null, 2), 'application/json');
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const next = normalize(JSON.parse(reader.result), false);
      const n = Object.keys(next.entries).length;
      if (!confirm(`Replace ALL current data (${Object.keys(S.entries).length} entries, ${S.history.length} saved tests) with this backup (${n} entries, ${next.history.length} saved tests)?`)) return;
      next.settings = { ...next.settings, keepAwake: S.settings.keepAwake, seenVersion: S.settings.seenVersion };
      S = next;
      save();
      renderAll();
      toast(`Imported ${n} entries`);
    } catch (err) {
      alert('Import failed: ' + err.message);
    }
  };
  reader.readAsText(file);
}

/* ---------------- automatic backup to a private GitHub repository ---------------- */

// Settings (incl. the access token) live in their own localStorage key, so they are
// never inside the backup file or a JSON export.
const BK_KEY = 'putterTest.backup';
const BK_FILE = 'putter-test-backup.json';
const BK_GAP = 2 * 60 * 1000;   // at most one automatic backup every 2 minutes while logging
const BK_QUIET = 20 * 1000;     // ...and only after 20 s without changes
const bk = {
  // sha: the version of the backup file this phone last wrote or loaded (null = never)
  // phone: random id, so a phone can tell its own backups from another phone's
  // gone: saved tests deleted on this phone { versionId: 1 }, so merging doesn't bring them back
  // clash: the backup version whose current test disagrees with this phone's
  cfg: { repo: '', token: '', on: true, sha: null, last: 0, err: '', remoteTests: 0, paused: '', phone: '', gone: {}, clash: '' },
  timer: null, busy: false, dirty: false,
};
try { Object.assign(bk.cfg, JSON.parse(localStorage.getItem(BK_KEY) || '{}')); } catch (_) { /* keep defaults */ }
const bkReady = () => !!(bk.cfg.repo && bk.cfg.token);
const saveBk = () => { try { localStorage.setItem(BK_KEY, JSON.stringify(bk.cfg)); } catch (_) { /* storage off */ } };
if (!bk.cfg.phone) { bk.cfg.phone = Math.random().toString(36).slice(2, 12); if (bkReady()) saveBk(); }
function noteDeleted(tests) {
  for (const h of tests) bk.cfg.gone[versionId(h)] = 1;
  saveBk();
}
function fingerprint(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
// Fingerprint of the data worth backing up (ignores which slot is selected and the undo list).
function dataHash() {
  const { undo: _u, sel: _s, ...d } = S;
  const str = JSON.stringify(d);
  return fingerprint(str) + ':' + str.length;
}
const hasData = (st) => Object.keys(st.entries || {}).length > 0 || (st.history || []).length > 0;

function ghFetch(path, opts = {}) {
  return fetch(`https://api.github.com/repos/${bk.cfg.repo}${path}`, {
    ...opts,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${bk.cfg.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.headers || {}),
    },
  });
}

function ghError(status, what) {
  if (status === 401) return 'GitHub rejected the token (expired or mistyped). Make a new one and connect again.';
  if (status === 403) return `The token isn't allowed to ${what}. It needs Contents: Read and write on this repository.`;
  if (status === 404) return 'Repository not found. Check the name, and that the token was given access to it.';
  return `GitHub error ${status}. Will try again later.`;
}

function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (ch) => ch.charCodeAt(0)));

// Read the backup file: { data, sha } or null if there's none yet.
async function readRemote() {
  const res = await ghFetch(`/contents/${BK_FILE}`);
  if (res.status === 404) {
    const repo = await ghFetch('');
    if (!repo.ok) throw new Error(ghError(repo.status, 'read this repository'));
    return null;
  }
  if (!res.ok) throw new Error(ghError(res.status, 'read this repository'));
  const meta = await res.json();
  let text = meta.content ? fromB64(meta.content) : '';
  if (!text && meta.size) { // over 1 MB: fetch the raw file
    const raw = await ghFetch(`/contents/${BK_FILE}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
    if (!raw.ok) throw new Error(ghError(raw.status, 'read this repository'));
    text = await raw.text();
  }
  let data = null;
  try { data = JSON.parse(text); } catch (_) { /* handled below */ }
  if (!data || typeof data.entries !== 'object' || !data.entries) {
    throw new Error(`GitHub has a backup file this app can't read. Delete or rename ${BK_FILE} in the repository to start a fresh one.`);
  }
  return { data, sha: meta.sha };
}

/* Merging: used when the backup file holds something this phone hasn't seen (another phone
   has backed up since). Whatever is missing here is added to this phone, and then the
   combined data is written, so neither phone's putts are dropped. */

// Is every pair of saved test a also in b? (Tests saved before v1.14 only have totals.)
const hasPairs = (h) => !!(h.pairs && h.pairs.length);
const testSlots = (h, usePairs) => (usePairs
  ? h.pairs.map((q) => `${q[1]}-${q[2]}-${q[3]}-${q[4] & 3}`)
  : h.molds.map((m, i) => `${i}:${m.total}:${m.n}:${m.first}`));
// Two phones can hold different versions of one test: the second is stored as "id~fingerprint".
const root = (id) => id.split('~')[0];
const versionId = (h) => `${root(h.id)}~${fingerprint(testSlots(h, hasPairs(h)).join())}`;
function within(a, b) {
  const usePairs = hasPairs(a) && hasPairs(b);
  const set = new Set(testSlots(b, usePairs));
  return testSlots(a, usePairs).every((v) => set.has(v));
}

function summarizeState(st, label) {
  const mine = S;
  S = st;
  try { return summarizeCurrent(label); } finally { S = mine; }
}

// Add one test from the backup to this phone's saved tests. from = phone that wrote the backup.
// Returns true if anything was added.
function mergeTest(rec, from) {
  if (rec.live === bk.cfg.phone) return false;       // a copy of this phone's own test: ours is the real one
  if (bk.cfg.gone[versionId(rec)]) return false;    // deleted here on purpose
  const sameTest = S.history.filter((h) => root(h.id) === root(rec.id));
  if (root(rec.id) === root(S.testId) && within(rec, summarizeCurrent(''))) return false;
  if (sameTest.some((h) => within(rec, h) && (rec.live || !h.live))) return false;
  if (rec.live && rec.live !== from && sameTest.length) return false; // second-hand copy, maybe outdated
  // a newer version of a test that was still in progress takes the place of the earlier copy
  const old = sameTest.find((h) => h.live && h.live === from)
    || (!rec.live && sameTest.find((h) => h.live && (h.id === rec.id || within(h, rec))));
  if (old) S.history.splice(S.history.indexOf(old), 1);
  const taken = rec.id === S.testId || S.history.some((h) => h.id === rec.id);
  S.history.push(taken ? { ...rec, id: versionId(rec) } : rec);
  S.history.sort((a, b) => a.start - b.start);
  return true;
}

// Add everything in the backup that this phone doesn't have. Returns how many pairs of the
// current test can't be combined (same slot, different result), or 0.
function mergeRemote(data) {
  const from = String(data.phone || '?');
  const theirs = normalize(data, false);
  const list = Object.values(theirs.entries);
  if (!data.testId && list.length) theirs.testId = 't' + Math.min(...list.map((e) => e.ts));
  let tests = 0, pairs = 0, clash = 0;
  for (const rec of theirs.history) if (mergeTest(rec, from)) tests++;
  if (list.length && theirs.testId !== S.testId) {
    // the other phone is in the middle of a different test: keep it as a partial saved test
    const rec = summarizeState(theirs, `${fmtDate(Math.min(...list.map((e) => e.ts)))} (other phone)`);
    if (mergeTest({ ...rec, live: from }, from)) tests++;
  } else if (list.length) {
    // both phones are in the same test (one loaded the other's backup): fill in the gaps
    const sameDiscs = theirs.molds.length === S.molds.length && theirs.molds.every((m, i) => m.name === S.molds[i].name);
    for (const e of list) {
      const key = slotKey(e.m, e.d, e.c);
      const mine = S.entries[key];
      if (!sameDiscs || e.c > rounds() || !testDists().includes(e.d) || (mine && (mine.p1 !== e.p1 || mine.p2 !== e.p2))) clash++;
      else if (!mine) { S.entries[key] = e; pairs++; }
      else { mine.spit = mine.spit || e.spit; mine.note = mine.note || e.note; }
    }
    if (sameDiscs) {
      for (const [a, b] of theirs.pauses) if (!S.pauses.some((p) => p[0] === a && p[1] === b)) S.pauses.push([a, b]);
      theirs.feel.forEach((f, i) => {
        for (const k of Object.keys(f)) {
          const v = S.feel[i][k];
          if (!v || (Array.isArray(v) && !v.length)) S.feel[i][k] = f[k];
        }
      });
    }
  }
  syncFinished();
  justFinished = false; // the last putt wasn't tapped here
  store();
  renderAll();
  if (tests || pairs) {
    toast(`Added from your other phone: ${[tests && `${tests} test${tests === 1 ? '' : 's'}`, pairs && `${pairs} pair${pairs === 1 ? '' : 's'}`].filter(Boolean).join(', ')}`);
  }
  return clash;
}

// Reason not to back up automatically, or ''.
function fewerTests() {
  return hasData(S) && S.history.length < bk.cfg.remoteTests
    ? `This phone has fewer saved tests (${S.history.length}) than the backup (${bk.cfg.remoteTests}).` : '';
}

function pauseBackup(why, clash = '') {
  if (!bk.cfg.paused) toast('⏸ Automatic backup paused');
  bk.cfg.paused = why;
  bk.cfg.clash = clash;
  saveBk();
  renderBackup();
  return false;
}

function backupSoon(urgent) {
  if (!bkReady() || !bk.cfg.on) return;
  bk.dirty = true;
  clearTimeout(bk.timer);
  const why = fewerTests();
  if (why) { pauseBackup(why); return; } // say so straight away, not at the next backup
  const wait = urgent ? 0 : Math.max(BK_QUIET, bk.cfg.last + BK_GAP - Date.now());
  bk.timer = setTimeout(() => backupNow(false), wait);
}

// Write the backup. GitHub refuses the write if the file isn't the version this phone last
// saw; then whatever is new in it is merged into this phone first. Automatic runs also
// refuse to replace a backup that has more saved tests.
async function backupNow(manual) {
  if (!bkReady()) return false;
  if (!manual && !bk.cfg.on) return false;
  if (!navigator.onLine) { bk.cfg.err = ''; renderBackup('offline'); return false; }
  if (!manual) {
    if (!hasData(S)) { bk.dirty = false; renderBackup(); return false; } // never replace a backup with nothing
    const why = fewerTests();
    if (why) return pauseBackup(why);
  }
  if (!manual && dataHash() === bk.cfg.hash && !bk.cfg.err) { bk.dirty = false; renderBackup(); return true; } // nothing new
  if (bk.busy) { bk.dirty = true; return false; }
  bk.busy = true;
  bk.dirty = false;
  renderBackup('saving');
  try {
    let res, hash, tests;
    for (let tries = 0; ; tries++) {
      hash = dataHash();
      tests = S.history.length;
      res = await ghFetch(`/contents/${BK_FILE}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: `Backup: ${Object.keys(S.entries).length}/${totalSlots()} pairs, ${tests} saved test${tests === 1 ? '' : 's'}`,
          content: toB64(JSON.stringify({ ...backupData(), phone: bk.cfg.phone }, null, 1)),
          ...(bk.cfg.sha ? { sha: bk.cfg.sha } : {}),
        }),
      });
      const outdated = res.status === 409 || res.status === 422 || (res.status === 404 && bk.cfg.sha);
      if (!outdated || tries === 3) break;
      const remote = await readRemote();
      if (!remote) { bk.cfg.sha = null; continue; } // the file was deleted: write a new one
      // written by this phone, but the reply got lost (weak signal): nothing new in there
      const own = remote.data.phone === bk.cfg.phone && bk.cfg.sha;
      if (own) {
        bk.cfg.remoteTests = (remote.data.history || []).length;
        const why = fewerTests();
        if (!manual && why) { bk.cfg.sha = remote.sha; return pauseBackup(why); }
      } else {
        const clash = mergeRemote(remote.data);
        if (clash && !(manual && bk.cfg.clash === remote.sha)) {
          return pauseBackup(`${clash} pair${clash === 1 ? '' : 's'} in this test ${clash === 1 ? 'is' : 'are'} different on your other phone.`, remote.sha);
        }
      }
      bk.cfg.sha = remote.sha;
    }
    if (!res.ok) throw new Error(ghError(res.status, 'save to this repository'));
    bk.cfg.sha = (await res.json()).content.sha;
    bk.cfg.last = Date.now();
    bk.cfg.err = '';
    bk.cfg.paused = '';
    bk.cfg.clash = '';
    bk.cfg.remoteTests = tests;
    bk.cfg.hash = hash;
    saveBk();
    return true;
  } catch (err) {
    bk.dirty = true;
    const first = !bk.cfg.err;
    bk.cfg.err = err.message.startsWith('GitHub') || err.message.startsWith('The token') || err.message.startsWith('Repository')
      ? err.message : 'Couldn\u2019t reach GitHub. Will try again when there\u2019s signal.';
    saveBk();
    if (first) toast('⚠ Backup failed: see Settings');
    return false;
  } finally {
    bk.busy = false;
    renderBackup();
    if (bk.dirty && !bk.cfg.err) backupSoon(false);
  }
}

// "Back up now" in Settings and "Resume" on the Entry screen.
async function resumeBackup() {
  if (!navigator.onLine) { toast('No signal: try again when you\u2019re online'); return; }
  if (bk.busy) { toast('Backing up now, try again in a moment'); return; }
  if (!hasData(S) && !confirm('This phone has no data. Replace the backup with an empty one?')) return;
  if (bk.cfg.paused) {
    const next = bk.cfg.clash
      ? 'Resume and keep this phone\u2019s version of this test in the backup?'
      : bk.cfg.sha
        ? 'Resume and make the backup match this phone? Tests you deleted here are removed from the backup too.'
        : 'Resume and combine them? The backup\u2019s tests are added to this phone, and this phone\u2019s to the backup.';
    if (!confirm(`Automatic backup is paused.\n${bk.cfg.paused}\n\n${next}\n\nOlder versions stay in the repository's history on GitHub. To load the backup onto this phone instead, use Settings → Restore from backup.`)) return;
  }
  if (await backupNow(true)) toast('Backed up ✓');
}

function applyRemote(data) {
  const next = normalize(data, false);
  next.settings = { ...next.settings, keepAwake: S.settings.keepAwake, seenVersion: S.settings.seenVersion,
    autoMax: S.settings.autoMax, orient: S.settings.orient, hand: S.settings.hand };
  // nothing logged in it yet: make it this phone's own test, not one shared with the other phone
  if (!Object.keys(next.entries).length) next.testId = defaultState().testId;
  S = next;
  for (const h of S.history) { delete bk.cfg.gone[versionId(h)]; if (h.live === bk.cfg.phone) delete h.live; }
  bk.cfg.clash = '';
  bk.cfg.hash = dataHash(); // identical to the backup: no need to write it straight back
  bk.cfg.last = Date.parse(data.exported) || Date.now();
  saveBk();
  save();
  renderAll();
}

const describe = (d) => `${Object.keys(d.entries || {}).length} entries in the current test, ${(d.history || []).length} saved test${(d.history || []).length === 1 ? '' : 's'}`;

async function connectBackup() {
  const repo = $('bkRepo').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '');
  const token = $('bkToken').value.trim() || bk.cfg.token;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { alert('Enter the repository as owner/name, e.g. yourname/putter-data'); return; }
  if (!token) { alert('Paste your GitHub token first.'); return; }
  Object.assign(bk.cfg, { repo, token, sha: null, err: '', paused: '', on: true, remoteTests: 0, hash: '', gone: {}, clash: '' });
  saveBk();
  renderBackup('saving');
  try {
    const info = await ghFetch('');
    if (!info.ok) throw new Error(ghError(info.status, 'read this repository'));
    const meta = await info.json();
    if (!meta.private && !confirm(`${repo} is PUBLIC: anyone could see your putting data. Use it anyway?\n\n(Better: make it private on GitHub.)`)) {
      bk.cfg.token = ''; saveBk(); renderBackup(); return;
    }
    const remote = await readRemote();
    if (remote) {
      // sha stays empty unless the backup is loaded, so the first backup merges instead of replacing
      bk.cfg.remoteTests = (remote.data.history || []).length;
      const when = remote.data.exported ? new Date(remote.data.exported).toLocaleString() : 'unknown date';
      if (hasData(remote.data) && (!hasData(S) || bk.cfg.remoteTests > S.history.length)) {
        if (confirm(`Found a backup from ${when}\n(${describe(remote.data)}).\n\nLoad it onto this phone? This replaces what's on the phone now (${describe(S)}).`)) {
          bk.cfg.sha = remote.sha;
          applyRemote(remote.data);
          toast('Backup loaded ✓');
        }
      }
    }
    saveBk();
    $('bkToken').value = '';
    const ok = await backupNow(false); // same safety checks as any automatic backup
    toast(ok || !hasData(S) ? 'Automatic backup is on ✓' : 'Connected · see the status above');
  } catch (err) {
    bk.cfg.err = err.message.startsWith('GitHub') || err.message.startsWith('The token') || err.message.startsWith('Repository')
      ? err.message : 'Couldn\u2019t reach GitHub. Check your signal and try again.';
    saveBk();
  }
  renderBackup();
}

async function restoreBackup() {
  if (!bkReady()) return;
  renderBackup('saving');
  try {
    const remote = await readRemote();
    if (!remote) { alert('There is no backup in that repository yet.'); return; }
    const when = remote.data.exported ? new Date(remote.data.exported).toLocaleString() : 'unknown date';
    if (!confirm(`Replace everything on this phone (${describe(S)}) with the backup from ${when} (${describe(remote.data)})?`)) return;
    bk.cfg.sha = remote.sha;
    bk.cfg.remoteTests = (remote.data.history || []).length;
    bk.cfg.paused = '';
    saveBk();
    applyRemote(remote.data);
    toast('Backup restored ✓');
  } catch (err) {
    alert('Restore failed: ' + err.message);
  } finally {
    renderBackup();
  }
}

function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(ts).toLocaleDateString();
}

function renderBackup(state) {
  const el = $('bkStatus');
  if (!el) return;
  const ready = bkReady();
  $('bkConnected').hidden = !ready;
  $('bkSetup').open = !ready ? $('bkSetup').open : false;
  $('bkRepo').value = $('bkRepo').value || bk.cfg.repo;
  $('bkOn').checked = bk.cfg.on;
  let cls = '', msg;
  if (!ready) { msg = 'Not set up. Your data is only on this phone.'; cls = 'warn'; }
  else if (state === 'saving' || bk.busy) msg = `⏳ Saving to ${esc(bk.cfg.repo)}…`;
  else if (bk.cfg.err) { msg = `⚠ ${esc(bk.cfg.err)}`; cls = 'bad'; }
  else if (bk.cfg.paused) { msg = `⏸ Paused. ${esc(bk.cfg.paused)} Tap <b>Back up now</b> to resume, or <b>Restore from backup</b> to load the backup onto this phone instead.`; cls = 'warn'; }
  else if (!bk.cfg.on) { msg = `Automatic backup is off. Last backup ${bk.cfg.last ? ago(bk.cfg.last) : 'never'}.`; cls = 'warn'; }
  else if (!hasData(S) && !bk.cfg.last) msg = `✓ Connected to <b>${esc(bk.cfg.repo)}</b>. Backups start after your first putt.`;
  else if (state === 'offline' || (!navigator.onLine && bk.dirty)) msg = `No signal: will back up when you're online. Last backup ${bk.cfg.last ? ago(bk.cfg.last) : 'never'}.`;
  else msg = `✓ Backed up ${bk.cfg.last ? ago(bk.cfg.last) : '—'} to <b>${esc(bk.cfg.repo)}</b>${bk.dirty ? ' · newer changes will follow shortly' : ''}`;
  el.innerHTML = msg;
  el.className = 'bk-status ' + cls;
  // the same news on the Entry screen, where the putts are logged
  $('bkPause').hidden = !(ready && bk.cfg.on && bk.cfg.paused);
  $('bkPauseWhy').textContent = bk.cfg.paused;
  if (typeof updateStorageNote === 'function' && ready !== bk.wasReady) { bk.wasReady = ready; updateStorageNote(); }
}

function setupBackup() {
  $('bkConnect').addEventListener('click', connectBackup);
  $('bkNow').addEventListener('click', resumeBackup);
  $('bkResume').addEventListener('click', resumeBackup);
  $('bkRestore').addEventListener('click', restoreBackup);
  $('bkOn').addEventListener('change', (ev) => { bk.cfg.on = ev.target.checked; saveBk(); if (bk.cfg.on) backupSoon(true); renderBackup(); });
  $('bkForget').addEventListener('click', () => {
    if (!confirm('Disconnect automatic backup? The token is removed from this phone. Your backup stays on GitHub.')) return;
    Object.assign(bk.cfg, { token: '', sha: null, err: '', paused: '', last: 0, remoteTests: 0, hash: '', clash: '' });
    saveBk();
    renderBackup();
  });
  window.addEventListener('online', () => { if (bk.dirty || bk.cfg.err) { bk.cfg.err = ''; backupSoon(true); } renderBackup(); });
  window.addEventListener('offline', () => renderBackup());
  // leaving the app (screen off, switching apps): save straight away
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && bk.dirty) backupNow(false); });
  setInterval(() => { if (currentView === 'settings') renderBackup(); }, 30000);
  renderBackup();
  // changes made while offline or before a crash: catch up on launch
  if (bkReady() && bk.cfg.on && hasData(S)) setTimeout(() => { bk.dirty = true; backupNow(false); }, 3000);
}

/* ---------------- resets ---------------- */

// Reset 1: save this test to history (Trends), then start fresh. Disc list is kept.
function newTest() {
  const n = Object.keys(S.entries).length;
  if (n === 0) {
    if (!confirm('Nothing logged in this test yet. Clear feel notes and start over?')) return;
  } else {
    const ts = Object.values(S.entries).map((e) => e.ts);
    const label = prompt(
      `Save this test to Trends and start a new one?\n\n${n}/${totalSlots()} pairs logged` +
      (n < totalSlots() ? ' — it will be saved as PARTIAL.' : '.') +
      '\nAll-time stats are kept.\n\nName this test (optional):',
      fmtDate(Math.min(...ts)));
    if (label === null) { toast('Cancelled'); return; }
    archiveCurrent(label.trim().slice(0, 60));
  }
  S = defaultState(S.history, S.settings, S.molds);
  save();
  renderAll();
  backupSoon(true);
  toast(n ? `Saved to Trends · new test starts with ${S.molds[S.sel.m].short} at ${S.sel.d} ft` : 'Fresh test ready');
}

// Start over: clear this test WITHOUT adding it to Trends. History, settings and discs are kept.
function discardTest() {
  const n = Object.keys(S.entries).length;
  if (!confirm(n
    ? `Start over without saving?\n\nThe ${n} pair${n === 1 ? '' : 's'} logged in this test and its feel notes will be deleted and NOT added to Trends.\nYour ${S.history.length} saved test${S.history.length === 1 ? '' : 's'} in Trends stay.`
    : 'Nothing logged yet. Clear feel notes and reshuffle the starting discs?')) return;
  S = defaultState(S.history, S.settings, S.molds);
  save();
  renderAll();
  toast(n ? `Test cleared (not saved) · starts with ${S.molds[S.sel.m].short} at ${S.sel.d} ft` : 'Fresh test ready');
}

function renderTestInfo() {
  const el = $('testInfo');
  if (!el) return;
  const n = Object.keys(S.entries).length;
  const start = firstScoreTs();
  const saved = `${S.history.length} saved test${S.history.length === 1 ? '' : 's'} in Trends`;
  el.innerHTML = n
    ? `<b>${n}/${totalSlots()}</b> pairs logged · ${rounds()} rounds${S.finishedAt ? ' · <span class="ok">🏁 complete</span>' : ''}<br><small>Started ${new Date(start).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${saved}</small>`
    : `Nothing logged yet · ${rounds()} rounds, ${totalSlots()} pairs<br><small>${saved}</small>`;
}

// Reset 2: wipe everything, all-time history included. Disc list and settings are kept.
function eraseAll() {
  const answer = prompt(
    `This erases EVERYTHING: the current test AND all ${S.history.length} saved tests in Trends.\n` +
    'Export a JSON backup first if you might want them back.\n\nType ERASE to confirm:');
  if (!answer || answer.trim().toUpperCase() !== 'ERASE') { toast('Erase cancelled'); return; }
  noteDeleted(S.history);
  S = defaultState([], S.settings, S.molds);
  save();
  renderAll();
  toast('All data and history erased');
}

/* ---------------- keep screen awake ---------------- */

// Method 1: Screen Wake Lock API (needs a secure page, e.g. the installed app).
// Method 2: play the tiny looping video in the top bar, which keeps the screen
// on in browsers/views where method 1 isn't offered (e.g. a file opened from Downloads).
const awake = { sentinel: null, method: 'off' };

function renderWakeStatus() {
  const el = $('wakeStatus');
  if (!el) return;
  const msg = {
    off: '',
    api: '✓ On: the screen stays awake while the app is open.',
    video: '⚠ Backup method only: your phone may still sleep (details below).',
    tap: 'Tap anywhere to switch it on.',
    failed: '⚠ Not available here (details below).',
  }[awake.method] || '';
  const help = $('wakeHelp');
  if (help) {
    help.innerHTML = ('wakeLock' in navigator && window.isSecureContext)
      ? '✓ This page can use Chrome\'s keep-awake. With the box above ticked, the screen stays on while the app is open (the timer turns green).'
      : '⚠ Chrome only allows its reliable keep-awake for an app opened from a secure web address, not a file opened from Downloads. ' +
        'Here the app falls back to a trick (a tiny silent video behind the timer), which some phones ignore.<br><br>' +
        '<b>Reliable fixes:</b> (1) open the app from a web address, e.g. free GitHub Pages hosting (see the README in the project zip), and add it to your home screen; ' +
        'or (2) raise your phone\'s <b>Settings → Display → Screen timeout</b> (e.g. 10 minutes) for the session.';
  }
  el.textContent = msg;
  el.classList.toggle('bad', awake.method === 'failed' || awake.method === 'tap' || awake.method === 'video');
  $('sessionTimer').classList.toggle('awake', awake.method === 'api' || awake.method === 'video');
}

function stopVideo() {
  const v = $('awakeVideo');
  v.pause();
  v.hidden = true;
}

function startVideo() {
  const v = $('awakeVideo');
  if (!v.getAttribute('src')) v.setAttribute('src', v.canPlayType('video/webm; codecs="vp8, opus"') ? AWAKE_WEBM : AWAKE_MP4);
  v.muted = true;
  v.hidden = false;
  const p = v.play();
  if (p && p.then) {
    p.then(() => { awake.method = 'video'; renderWakeStatus(); })
      .catch((err) => {
        awake.method = err && err.name === 'NotAllowedError' ? 'tap' : 'failed';
        if (awake.method === 'failed') stopVideo();
        renderWakeStatus();
      });
  }
}

async function applyWakeLock() {
  if (!S.settings.keepAwake) {
    if (awake.sentinel) { try { await awake.sentinel.release(); } catch (_) { /* already released */ } }
    awake.sentinel = null;
    stopVideo();
    awake.method = 'off';
    renderWakeStatus();
    return;
  }
  if (document.visibilityState !== 'visible') return;
  if ('wakeLock' in navigator) {
    try {
      if (!awake.sentinel) {
        const sentinel = await navigator.wakeLock.request('screen');
        sentinel.addEventListener('release', () => { if (awake.sentinel === sentinel) awake.sentinel = null; });
        awake.sentinel = sentinel;
      }
      stopVideo();
      awake.method = 'api';
      renderWakeStatus();
      return;
    } catch (err) {
      console.warn('Wake lock request failed, using video fallback', err);
    }
  }
  startVideo();
}

function wakeNeedsRefresh() {
  if (!S.settings.keepAwake) return false;
  if (awake.method === 'api') return !awake.sentinel;
  if (awake.method === 'video') return $('awakeVideo').paused;
  return awake.method !== 'failed';
}

/* ---------------- maximize / full screen ---------------- */

// Maximized = header and tab bar hidden (CSS). We also ask the browser for real
// full screen, which needs a tap, so on auto-start it happens on the first tap.
const fs = { pending: false, entered: false };

// Rotation can only be locked while in full screen (or in the installed app).
function lockOrientation() {
  const o = screen.orientation;
  if (!o || !o.lock || S.settings.orient === 'any') return;
  o.lock(S.settings.orient).catch(() => { /* not allowed here: ignore */ });
}

function requestFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement) { fs.pending = false; lockOrientation(); return; }
  if (!el.requestFullscreen) { fs.pending = false; return; }
  el.requestFullscreen({ navigationUI: 'hide' })
    .then(() => { fs.pending = false; lockOrientation(); })
    .catch(() => { fs.pending = true; }); // not allowed without a tap yet: retry on next tap
}

function setMaximized(on) {
  document.body.classList.toggle('maximized', on);
  $('chartTip').hidden = true;
  if (on) requestFullscreen();
  else {
    fs.pending = false;
    if (screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch (_) { /* ignore */ } }
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
}

function setupMaximize() {
  $('maxBtn').addEventListener('click', () => setMaximized(true));
  $('restoreBtn').addEventListener('click', () => setMaximized(false));
  $('autoMax').checked = S.settings.autoMax;
  $('autoMax').addEventListener('change', (ev) => { S.settings.autoMax = ev.target.checked; save(); });
  // The phone drops full screen when the screen turns off or you switch apps. Stay
  // maximized and go back to full screen (and re-lock rotation) on the next tap.
  // Chrome only allows entering full screen from a tap, so it can't happen by itself.
  const rearm = () => {
    if (document.body.classList.contains('maximized') && !document.fullscreenElement) fs.pending = true;
  };
  document.addEventListener('fullscreenchange', rearm);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rearm(); });
  // a touch only counts as a user action when the finger lifts (pointerup), which still
  // comes before the button's click, so full screen returns on the same tap
  document.addEventListener('pointerup', (ev) => {
    if (ev.target.closest && ev.target.closest('#restoreBtn')) return;
    if (fs.pending && document.body.classList.contains('maximized')) requestFullscreen();
  }, { passive: true });

  $('orientSel').value = S.settings.orient;
  $('orientSel').addEventListener('change', (ev) => {
    S.settings.orient = ev.target.value;
    save();
    if (document.fullscreenElement) {
      if (S.settings.orient === 'any') { try { screen.orientation.unlock(); } catch (_) { /* ignore */ } } else lockOrientation();
    }
  });
  $('handSel').value = S.settings.hand;
  applyHand();
  $('handSel').addEventListener('change', (ev) => { S.settings.hand = ev.target.value; save(); applyHand(); });
  if (S.settings.autoMax) setMaximized(true);
}

/* ---------------- about / version ---------------- */

function openAbout() {
  $('chartTip').hidden = true;
  const d = $('aboutDlg');
  if (!d.open) d.showModal();
  d.querySelector('.about-body').scrollTop = 0;
}

function setupAbout() {
  $('aboutVer').textContent = 'v' + APP_VERSION;
  $('aboutVer2').textContent = 'v' + APP_VERSION;
  $('appVersion').textContent = 'v' + APP_VERSION;
  $('aboutBtn').addEventListener('click', openAbout);
  $('aboutBtn2').addEventListener('click', openAbout);
  $('aboutClose').addEventListener('click', () => $('aboutDlg').close());
  const seen = S.settings.seenVersion;
  if (seen !== APP_VERSION) {
    const fresh = !Object.keys(S.entries).length && !S.history.length;
    S.settings.seenVersion = APP_VERSION;
    save();
    if (fresh && !seen) openAbout(); // first time ever: show how it works
    else setTimeout(() => toast(`Updated to v${APP_VERSION} · see ⓘ About for what's new`), 600);
  }
}

function applyHand() {
  document.body.classList.toggle('hand-left', S.settings.hand === 'left');
}

/* ---------------- misc ---------------- */

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

function buzz(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

async function updateStorageNote() {
  if (!STORAGE_OK) {
    $('storageBanner').hidden = false;
    $('storageNote').textContent = 'This browser view cannot save data. Entries are kept only while this page stays open. Export JSON before closing, and Import JSON to continue.';
    return;
  }
  let msg = bkReady() ? 'Data is saved on this phone and backed up automatically (see Automatic backup). ' : 'Data is saved on this phone only (localStorage). ';
  try {
    if (navigator.storage && navigator.storage.persist) {
      const persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
      msg += persisted ? 'Storage is marked persistent. ' : 'Storage may be cleared if the phone runs low on space. ';
    }
  } catch (_) { /* ignore */ }
  if (!bkReady()) msg += 'Turn on Automatic backup, or export a JSON backup after each session.';
  $('storageNote').textContent = msg;
}

let currentView = 'entry';
function showView(name) {
  currentView = name;
  const tabName = name === 'log' ? 'settings' : name;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === tabName));
  $('chartTip').hidden = true;
  if (name === 'feel') renderFeel();
  renderAll();
  window.scrollTo(0, 0);
}

function renderAll() {
  fillDists();
  renderEntry();
  if (currentView === 'standings') renderStandings();
  if (currentView === 'trends') renderTrends();
  if (currentView === 'settings') { renderSettings(); renderBackup(); renderTestInfo(); }
  if (currentView === 'log') renderLog();
}

function fillSelect(el, items, withAll) {
  el.innerHTML = (withAll ? `<option value="">${withAll}</option>` : '') +
    items.map(([v, label]) => `<option value="${v}">${esc(label)}</option>`).join('');
}

// The log's distance lists offer only the distances this test has.
function fillDists() {
  const items = testDists().map((d) => [d, d + ' ft']);
  const chosen = $('fDist').value;
  fillSelect($('fDist'), items, 'All ft');
  $('fDist').value = items.some(([d]) => String(d) === chosen) ? chosen : '';
  fillSelect($('eDist'), items);
}

/* ---------------- wiring ---------------- */

function init() {
  syncFinished();
  fillDists();

  $('moldSel').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-m]'); if (!b) return;
    S.sel.m = Number(b.dataset.m); save(); renderEntry();
  });
  $('distSel').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-d]'); if (!b) return;
    const d = Number(b.dataset.d);
    const next = firstEmptyAt(d);
    S.sel = next ? { ...next } : { ...S.sel, d };
    save(); renderEntry();
  });
  $('cycleSel').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-c]'); if (!b) return;
    S.sel.c = Number(b.dataset.c); save(); renderEntry();
  });
  $('slotGrid').addEventListener('click', (ev) => {
    const b = ev.target.closest('.cell'); if (!b) return;
    S.sel = { m: Number(b.dataset.m), d: Number(b.dataset.d), c: Number(b.dataset.c) };
    save(); renderEntry();
  });

  document.querySelectorAll('.out').forEach((b) => {
    b.addEventListener('click', () => {
      b.classList.add('flash');
      setTimeout(() => b.classList.remove('flash'), 180);
      logOutcome(b.dataset.p1 === '1', b.dataset.p2 === '1');
    });
  });

  $('flagSpit').addEventListener('click', toggleSpit);
  $('flagNote').addEventListener('click', () => {
    draft.noteOpen = !draft.noteOpen;
    renderEntry();
    if (draft.noteOpen) $('noteInput').focus();
  });
  $('noteInput').addEventListener('input', (ev) => { draft.note = ev.target.value; });
  $('noteInput').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.target.blur(); });

  $('undoBtn').addEventListener('click', undo);
  $('sessionTimer').addEventListener('click', togglePause);
  $('autoAdv').addEventListener('change', (ev) => { S.settings.autoAdvance = ev.target.checked; save(); });

  $('wakeLock').addEventListener('change', (ev) => { S.settings.keepAwake = ev.target.checked; save(); applyWakeLock(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') applyWakeLock(); });
  // any tap re-arms the keep-awake if the phone dropped it (e.g. after switching apps)
  document.addEventListener('pointerdown', () => { if (wakeNeedsRefresh()) applyWakeLock(); }, { passive: true });

  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));

  for (const id of ['fMold', 'fDist', 'fOrder']) $(id).addEventListener('change', renderLog);
  $('logList').addEventListener('click', (ev) => {
    const b = ev.target.closest('.log-item'); if (b) openEdit(b.dataset.key);
  });
  $('eSave').addEventListener('click', saveEdit);
  $('eCancel').addEventListener('click', () => $('editDlg').close());
  $('eDelete').addEventListener('click', deleteEdit);

  $('advOrder').value = S.settings.order;
  $('advOrder').addEventListener('change', (ev) => { S.settings.order = ev.target.value; save(); toast('Rotation updated'); });

  $('csvBtn').addEventListener('click', exportCSV);
  $('jsonBtn').addEventListener('click', exportJSON);
  $('historyCsvBtn').addEventListener('click', exportHistoryCSV);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (ev) => {
    const f = ev.target.files[0];
    if (f) importJSON(f);
    ev.target.value = '';
  });
  $('newTestBtn').addEventListener('click', newTest);
  $('finishBtn').addEventListener('click', newTest);
  $('standFinishBtn').addEventListener('click', () => {
    newTest();
    if (!Object.keys(S.entries).length) showView('entry'); // saved, not cancelled: ready for the next test
  });
  $('discardBtn').addEventListener('click', discardTest);
  $('eraseBtn').addEventListener('click', eraseAll);

  setupFeel();
  setupTrends();
  setupSettings();
  setupChartTips();
  setupMaximize();
  setupRounds();
  setupAbout();
  setupBackup();
  setInterval(tickTimer, 250);
  renderAll();
  applyWakeLock();
  updateStorageNote();

  const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && secure && !document.documentElement.hasAttribute('data-standalone-file')) {
    setupUpdates();
  } else {
    $('updateBtn').hidden = true;
  }
}

/* ---------------- app updates ---------------- */

// The installed app runs from the phone's offline copy. A new version is fetched in the
// background; as soon as it has taken over, reload once so it shows right away instead of
// on the next full restart. (Every tap is already saved, so reloading loses nothing.)
let swReg = null;
function setupUpdates() {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    save();
    location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then((reg) => { swReg = reg; reg.update().catch(() => {}); })
    .catch((err) => console.warn('SW registration failed', err));
  // check again whenever the app comes back to the screen (Android keeps it in memory)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && swReg && navigator.onLine) swReg.update().catch(() => {});
  });
  $('updateBtn').addEventListener('click', checkForUpdate);
}

async function checkForUpdate() {
  if (!navigator.onLine) { toast('No signal: connect to check for updates'); return; }
  const btn = $('updateBtn');
  btn.disabled = true; btn.textContent = 'Checking…';
  try {
    const res = await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' });
    const live = ((await res.text()).match(/CACHE = 'putter-test-([^']+)'/) || [])[1];
    if (live && live !== APP_VERSION) {
      toast(`Updating to v${live}…`);
      if (swReg) await swReg.update().catch(() => {});
      // if the new version hasn't taken over within a few seconds, clear the offline copy and reload
      setTimeout(async () => {
        save();
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('putter-test-')).map((k) => caches.delete(k)));
        location.reload();
      }, 4000);
    } else {
      toast(`You have the latest version (v${APP_VERSION})`);
      btn.disabled = false; btn.textContent = 'Check for updates';
    }
  } catch (err) {
    toast('Could not check: ' + (err.message || 'network error'));
    btn.disabled = false; btn.textContent = 'Check for updates';
  }
}

init();
