'use strict';
/* Runs the real index.html + trends-pdf.js + app.js in Node with no packages to install: a small stand-in for
   the page, a clock the test controls, and (see fake-github.js) a pretend GitHub.
   Nothing here touches the network. It checks logic, not layout or styling. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const STORE_KEY = 'putterTest.v1';
const BACKUP_KEY = 'putterTest.backup';
const START = Date.UTC(2026, 0, 15, 18, 0, 0);

/* ---------------- page ---------------- */

const camel = (s) => s.replace(/-(\w)/g, (_, ch) => ch.toUpperCase());

class FakeElement {
  constructor(tag = 'div', attrs = {}) {
    this.tagName = tag.toUpperCase();
    this.attrs = attrs;
    this.id = attrs.id || '';
    this.value = attrs.value || '';
    this.checked = 'checked' in attrs;
    this.hidden = 'hidden' in attrs;
    this.disabled = false;
    this.open = false;
    this.innerHTML = '';
    this.textContent = '';
    this.style = { setProperty() {}, removeProperty() {} };
    this.dataset = {};
    for (const [k, v] of Object.entries(attrs)) if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = v;
    this.classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
    const classes = this.classes;
    this.classList = {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      contains: (c) => classes.has(c),
      toggle(c, on = !classes.has(c)) { if (on) classes.add(c); else classes.delete(c); return on; },
    };
    this.listeners = {};
  }
  get className() { return [...this.classes].join(' '); }
  set className(v) { this.classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classes.add(c)); }
  get options() { // for a <select> the app filled in
    return [...this.innerHTML.matchAll(/<option value="([^"]*)"/g)].map((m) => ({ value: m[1] }));
  }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  fire(type, props = {}) {
    const ev = { type, target: this, preventDefault() {}, stopPropagation() {}, ...props };
    return Promise.all((this.listeners[type] || []).map((fn) => fn(ev)));
  }
  click() { return this.fire('click'); }
  matches(sel) {
    if (sel.startsWith('.')) return this.classes.has(sel.slice(1));
    const m = sel.match(/^(\w+)?(?:\[([\w-]+)\])?$/);
    return !!m && (!m[1] || m[1].toUpperCase() === this.tagName) && (!m[2] || m[2] in this.attrs);
  }
  closest(sel) { return this.matches(sel) ? this : null; }
  querySelector() { return new FakeElement(); }
  querySelectorAll() { return []; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
  appendChild(el) { return el; }
  append() {}
  remove() {}
  focus() {}
  blur() {}
  scrollIntoView() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  play() { return Promise.resolve(); }
  pause() {}
  canPlayType() { return ''; }
}

// Every element written in index.html, so app.js finds exactly the ids that really exist.
function parsePage(html) {
  const out = [];
  const body = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const [, tag, rest] of body.matchAll(/<([a-z][\w-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/gi)) {
    const attrs = {};
    for (const [, k, a, b] of rest.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) attrs[k] = a ?? b ?? '';
    out.push(new FakeElement(tag, attrs));
  }
  return out;
}

/* ---------------- clock ---------------- */

// Let pending promises (e.g. pretend GitHub calls) finish. Uses the real clock.
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

function makeClock(start) {
  let now = start, nextId = 1;
  const timers = new Map();
  const add = (fn, ms, every) => { timers.set(nextId, { at: now + Math.max(0, Number(ms) || 0), fn, every }); return nextId++; };
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(now); }
    static now() { return now; }
  }
  return {
    Date: FakeDate,
    now: () => now,
    setTimeout: (fn, ms) => add(fn, ms, 0),
    setInterval: (fn, ms) => add(fn, ms, Math.max(1, ms)),
    clear: (id) => { timers.delete(id); },
    async tick(ms) {
      const end = now + ms;
      await settle();
      for (;;) {
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!due) break;
        const [id, t] = due;
        now = Math.max(now, t.at);
        if (t.every) t.at = now + t.every; else timers.delete(id);
        t.fn();
        await settle();
      }
      now = end;
    },
  };
}

/* ---------------- app ---------------- */

const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/**
 * Start the app as if it had just been opened on a phone.
 *   saved   data already on the phone (object or raw string)
 *   backup  backup settings already on the phone
 *   github  a FakeGitHub, for anything that backs up
 *   source  other app.js text (used to make fixtures from old versions)
 */
function openApp({ saved, backup, github, now = START, source, html } = {}) {
  const store = new Map();
  const put = (k, v) => { if (v !== undefined) store.set(k, typeof v === 'string' ? v : JSON.stringify(v)); };
  put(STORE_KEY, saved);
  put(BACKUP_KEY, backup);

  const clock = makeClock(now);
  const page = parsePage(html || fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  const byId = new Map(page.filter((e) => e.id).map((e) => [e.id, e]));
  const document = new FakeElement('document');
  Object.assign(document, {
    body: new FakeElement('body'),
    documentElement: new FakeElement('html'),
    visibilityState: 'visible',
    fullscreenElement: null,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new FakeElement(tag),
    querySelectorAll: (sel) => page.filter((e) => e.matches(sel)),
    querySelector: (sel) => page.find((e) => e.matches(sel)) || null,
  });
  const window = new FakeElement('window');
  Object.assign(window, { scrollTo() {}, scrollY: 0, innerWidth: 400, innerHeight: 800, isSecureContext: true });

  // Answers to pop-up questions. Tests change these; every question asked is kept in `asked`.
  const answers = { confirm: true, prompt: '' };
  const asked = [];
  const ask = (kind) => (text) => {
    asked.push({ kind, text });
    const a = answers[kind];
    return typeof a === 'function' ? a(text) : a;
  };

  const navigator = { onLine: true };
  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    document, window, navigator,
    screen: {},
    location: { protocol: 'https:', hostname: 'app.test', reload() {} },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    },
    Date: clock.Date,
    setTimeout: clock.setTimeout, clearTimeout: clock.clear,
    setInterval: clock.setInterval, clearInterval: clock.clear,
    requestAnimationFrame: (fn) => clock.setTimeout(fn, 16),
    confirm: ask('confirm'), prompt: ask('prompt'), alert: ask('alert'),
    fetch: async (url, opts) => {
      if (!github) throw new Error('unexpected network call: ' + url);
      return github.handle(String(url), opts);
    },
    FileReader: class { readAsText(f) { this.result = f.text; this.onload(); } },
    TextEncoder, TextDecoder, btoa, atob, URL, Blob, AbortController,
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'trends-pdf.js'), 'utf8'), context, { filename: 'trends-pdf.js' });
  vm.runInContext(source || fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'), context, { filename: 'app.js' });

  const run = (code) => vm.runInContext(code, context);
  const call = (fn, ...args) => run(fn)(...args);
  const el = (id) => {
    const e = byId.get(id);
    if (!e) throw new Error(`index.html has no element with id "${id}"`);
    return e;
  };
  const press = (id) => el(id).click();
  const outcome = (p1, p2) => page.find((e) => e.classes.has('out') && e.dataset.p1 === String(+p1) && e.dataset.p2 === String(+p2));

  const app = {
    run, call, el, press, answers, asked, navigator, clock,
    tick: clock.tick,
    get state() { return plain(run('S')); },
    get stored() { return JSON.parse(store.get(STORE_KEY)); },
    get backupSettings() { return JSON.parse(store.get(BACKUP_KEY) || '{}'); },
    setting(key, value) { run('S').settings[key] = value; },
    // Tap a cell in the slot grid.
    select(m, d, c) {
      const cell = { dataset: { m: String(m), d: String(d), c: String(c) } };
      return el('slotGrid').fire('click', { target: { closest: () => cell } });
    },
    // Tap an outcome button for the selected slot, 30 s after the previous one.
    async putt(p1, p2, waitMs = 30000) {
      await clock.tick(waitMs);
      await outcome(p1, p2).click();
    },
    async log(m, d, c, p1, p2, waitMs) {
      await app.select(m, d, c);
      await app.putt(p1, p2, waitMs);
    },
    // Fill every empty slot. outcomeFor(slot) returns [1st made, 2nd made].
    async fill(outcomeFor = () => [1, 1], waitMs = 30000) {
      for (const s of plain(call('slotOrder'))) {
        if (!run('S').entries[`${s.m}-${s.d}-${s.c}`]) await app.log(s.m, s.d, s.c, ...outcomeFor(s), waitMs);
      }
    },
    async saveTest(name) {
      answers.prompt = name;
      await press('newTestBtn');
    },
    tapRow(listId, act, data = {}) {
      const button = { dataset: { act, ...data }, closest: () => ({ dataset: data }) };
      return el(listId).fire('click', { target: { closest: () => button } });
    },
    importFile(data) {
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      return el('importFile').fire('change', { target: { files: [{ text }], value: '' } });
    },
    async leave() { // screen off, or another app opened
      document.visibilityState = 'hidden';
      await document.fire('visibilitychange');
      await settle();
    },
    async signal(on) {
      navigator.onLine = on;
      await window.fire(on ? 'online' : 'offline');
      await settle();
    },
    // Close the app and open it again with whatever it left on the phone.
    reopen(extra = {}) {
      return openApp({ saved: store.get(STORE_KEY), backup: store.get(BACKUP_KEY), github, now: clock.now() + 1000, ...extra });
    },
  };
  return app;
}

const fixture = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));

module.exports = { openApp, plain, fixture, settle, ROOT };
