'use strict';
/* A pretend GitHub holding one repository, following the rules of the "contents" API the
   app uses: changing a file needs its current sha, and a wrong or missing one is refused. */

const crypto = require('node:crypto');

const FILE = 'putter-test-backup.json';

class FakeGitHub {
  constructor({ repo = 'me/putter-data', token = 'secret-token', data } = {}) {
    Object.assign(this, { repo, token, private: true, down: false, text: null, sha: null, requests: [], commits: [] });
    if (data) this.write(JSON.stringify(data, null, 1));
  }
  get data() { return this.text === null ? null : JSON.parse(this.text); }
  // Settings of a phone already connected to this repository.
  settings(extra = {}) { return { repo: this.repo, token: this.token, on: true, ...extra }; }
  write(text) {
    this.text = text;
    this.sha = crypto.createHash('sha1').update(text + this.commits.length).digest('hex');
    this.commits.push(text);
  }
  handle(url, opts = {}) {
    const method = opts.method || 'GET';
    this.requests.push({ method, url, body: opts.body });
    if (this.down) throw new TypeError('Failed to fetch');
    const send = (status, body) => ({
      ok: status >= 200 && status < 300, status,
      headers: { get: () => null },
      json: async () => JSON.parse(JSON.stringify(body)),
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const { pathname, hostname } = new URL(url);
    if (hostname !== 'api.github.com') throw new Error('unexpected host: ' + hostname);
    if (opts.headers.Authorization !== `Bearer ${this.token}`) return send(401, {});
    const base = `/repos/${this.repo}`;
    if (pathname === base) return send(200, { private: this.private });
    if (pathname !== `${base}/contents/${FILE}`) return send(404, {});
    if (method === 'GET') {
      if (this.text === null) return send(404, {});
      const bytes = Buffer.from(this.text);
      if (String(opts.headers.Accept).includes('raw')) return send(200, this.text);
      const big = bytes.length > 1024 * 1024; // GitHub leaves the content out above 1 MB
      return send(200, { sha: this.sha, size: bytes.length, content: big ? '' : bytes.toString('base64').replace(/(.{60})/g, '$1\n') });
    }
    if (method === 'PUT') {
      const body = JSON.parse(opts.body);
      if (this.text !== null && !body.sha) return send(422, {});
      if (this.text !== null && body.sha !== this.sha) return send(409, {});
      this.write(Buffer.from(body.content, 'base64').toString());
      return send(200, { content: { sha: this.sha } });
    }
    throw new Error('unexpected request: ' + method);
  }
}

module.exports = { FakeGitHub };
