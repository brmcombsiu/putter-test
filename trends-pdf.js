'use strict';
/* =========================================================
   The Trends report as a PDF. Two parts:
   1. PdfPages: a small PDF writer (text, lines, shapes), so the app needs no library
      and works with no signal.
   2. buildTrendsPDF: lays out every Trends statistic. The numbers and verdicts come from
      app.js, the same functions the Trends tab uses, so the two always agree.
   ========================================================= */

/* ---------------- PDF writer ---------------- */

// Character widths (1/1000 of the font size) for codes 32–255 of the PDF's built-in fonts.
const HELV_WIDTHS = (
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 ' +
  '278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 ' +
  '667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 ' +
  '556 333 500 278 556 500 722 500 500 500 334 260 334 584 0 556 0 222 556 333 1000 556 556 333 1000 667 333 1000 ' +
  '0 611 0 0 222 222 333 333 350 556 1000 333 1000 500 333 944 0 500 667 278 333 556 556 556 556 260 556 333 737 ' +
  '370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 ' +
  '667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 ' +
  '556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 ' +
  '556 556 500 556 500 ').trim().split(' ').map(Number);
const HELV_BOLD_WIDTHS = (
  '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 ' +
  '333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 ' +
  '667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 ' +
  '611 389 556 333 611 556 778 556 556 500 389 280 389 584 0 556 0 278 556 500 1000 556 556 333 1000 667 333 1000 ' +
  '0 611 0 0 278 278 500 500 350 556 1000 333 1000 556 333 944 0 500 667 278 333 556 556 556 556 280 556 333 737 ' +
  '370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 ' +
  '722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 ' +
  '556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 ' +
  '611 611 556 611 556 ').trim().split(' ').map(Number);

// Characters 128–159 of the PDF's text encoding (Windows-1252); 160–255 match Unicode.
const CP1252_HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

// Only what the built-in fonts can show: accents outside Western Europe are simplified,
// emoji and symbols are dropped, and letters from other alphabets become "?".
function pdfSafe(text) {
  let out = '';
  for (const ch of String(text).replace(/[\u202f\u2009\u00a0]/g, ' ').replace(/−/g, '-').replace(/→/g, 'to')) {
    const known = (c) => (c >= ' ' && c <= '~') || (c >= '\u00a0' && c <= '\u00ff') || (c > '\u009f' && CP1252_HIGH.includes(c));
    if (known(ch)) { out += ch; continue; }
    const plainer = ch.normalize('NFKD').replace(/\p{M}/gu, '');
    if (plainer && [...plainer].every(known)) out += plainer;
    else if (/\p{L}/u.test(ch)) out += '?';
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

const pdfCode = (ch) => { const i = CP1252_HIGH.indexOf(ch); return i >= 0 ? 128 + i : ch.charCodeAt(0); };
const pdfNum = (v) => String(Math.round(v * 100) / 100);

function pdfTextWidth(text, size, bold) {
  const widths = bold ? HELV_BOLD_WIDTHS : HELV_WIDTHS;
  let w = 0;
  for (const ch of text) w += widths[pdfCode(ch) - 32] || 0;
  return (w * size) / 1000;
}

// Shorten text to fit a width, ending in "…".
function pdfFit(text, width, size, bold) {
  let t = pdfSafe(text);
  if (pdfTextWidth(t, size, bold) <= width) return t;
  while (t && pdfTextWidth(t + '…', size, bold) > width) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// Blend from colour a (t = 0) to colour b (t = 1).
const mixHex = (a, b, t) => {
  const p = hexRgb(a), q = hexRgb(b);
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

// US Letter pages. Positions are in points from the top left; text y is the baseline.
class PdfPages {
  constructor() { this.W = 612; this.H = 792; this.pages = []; }
  addPage() { this.ops = []; this.pages.push(this.ops); }
  y(v) { return pdfNum(this.H - v); }
  color(hex, stroke) { return hexRgb(hex).map((v) => pdfNum(v / 255)).join(' ') + (stroke ? ' RG' : ' rg'); }

  // r = corner radius: a number, or [top left, top right, bottom right, bottom left]
  rect(x, y, w, h, { fill, stroke, width = 0.75, r = 0 } = {}) {
    if (w <= 0 || h <= 0) return;
    const c = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.min(v, w / 2, h / 2));
    const k = 0.4477; // 1 - the usual circle constant
    const p = (px, py) => `${pdfNum(px)} ${this.y(py)}`;
    const R = x + w, B = y + h;
    let d = `${p(x + c[0], y)} m ${p(R - c[1], y)} l `;
    if (c[1]) d += `${p(R - c[1] * k, y)} ${p(R, y + c[1] * k)} ${p(R, y + c[1])} c `;
    d += `${p(R, B - c[2])} l `;
    if (c[2]) d += `${p(R, B - c[2] * k)} ${p(R - c[2] * k, B)} ${p(R - c[2], B)} c `;
    d += `${p(x + c[3], B)} l `;
    if (c[3]) d += `${p(x + c[3] * k, B)} ${p(x, B - c[3] * k)} ${p(x, B - c[3])} c `;
    d += `${p(x, y + c[0])} l `;
    if (c[0]) d += `${p(x, y + c[0] * k)} ${p(x + c[0] * k, y)} ${p(x + c[0], y)} c `;
    this.ops.push([fill && this.color(fill), stroke && `${this.color(stroke, true)} ${pdfNum(width)} w`, d + 'h', fill && stroke ? 'B' : fill ? 'f' : 'S'].filter(Boolean).join(' '));
  }
  circle(cx, cy, r, opts) { this.rect(cx - r, cy - r, r * 2, r * 2, { ...opts, r }); }
  // points = [[x, y], …]
  line(points, color, width = 0.75, dash = '') {
    if (points.length < 2) return;
    this.ops.push(`${this.color(color, true)} ${pdfNum(width)} w 1 J 1 j [${dash}] 0 d ${points.map(([x, y], i) => `${pdfNum(x)} ${this.y(y)} ${i ? 'l' : 'm'}`).join(' ')} S [] 0 d`);
  }
  // Returns the text's width. align: 'left', 'center' or 'right' of x.
  text(x, y, str, { size = 9, bold = false, color = '#14181f', align = 'left', max = Infinity } = {}) {
    const t = pdfFit(str, max, size, bold);
    const w = pdfTextWidth(t, size, bold);
    if (!t) return 0;
    const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const body = [...t].map((ch) => {
      const c = pdfCode(ch);
      return c > 126 ? '\\' + c.toString(8) : '()\\'.includes(ch) ? '\\' + ch : ch;
    }).join('');
    this.ops.push(`BT ${this.color(color)} /${bold ? 'B' : 'R'} ${pdfNum(size)} Tf ${pdfNum(left)} ${this.y(y)} Td (${body}) Tj ET`);
    return w;
  }

  // The finished file. Everything written is plain ASCII, so string length = byte offset.
  build({ title }) {
    const objs = [];
    const add = (s) => objs.push(s);
    const kids = this.pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
    const utf16 = [...pdfSafe(title)].map((ch) => ch.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    add('<< /Type /Catalog /Pages 2 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> >>');
    add(`<< /Type /Pages /Count ${this.pages.length} /Kids [${kids}] >>`);
    const font = (name) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
    add(`<< /Font << /R ${font('Helvetica')} /B ${font('Helvetica-Bold')} >> >>`);
    add(`<< /Title <feff${utf16}> /Creator (Putter Test) >>`);
    this.pages.forEach((ops, i) => {
      const body = ops.join('\n');
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.W} ${this.H}] /Resources 3 0 R /Contents ${6 + i * 2} 0 R >>`);
      add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    });
    let out = '%PDF-1.4\n';
    const at = objs.map((o, i) => { const pos = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return pos; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return new TextEncoder().encode(out);
  }
}

/* ---------------- report ---------------- */

const RP = {
  ink: '#14181f', muted: '#5b6573', line: '#dde2e8', soft: '#f3f5f8', white: '#ffffff',
  navy: '#12233a', sky: '#9dc8f7', accent: '#2370cd', good: '#0b7a3b', goodSoft: '#e4f5ea',
  dists: ['#6aaef0', '#2f83dd', '#1a5aa8', '#0f2f5c'],     // 20 → 35 ft, readable on white
  places: ['#1757ac', '#519ced', '#a9cdf5', '#d3d9e0'],
  heat: ['#e6f0fc', '#1757ac'],
};

// The report is shared with other people, so the app's "you" becomes "I" or "my".
const inFirstPerson = (s) => String(s)
  .replace(/\bto you\b/g, 'to me').replace(/\byour\b/g, 'my').replace(/\bYour\b/g, 'My').replace(/\byou\b/g, 'I');
const signedPct = (s) => String(s).replace(/▲ \+0%|▼ 0%/g, '0%').replace(/▲ /g, '').replace(/▼ /g, '-');

// App text (with <b>, <span>, <br>) → lines of [{ t, bold }] words that fit the width.
function wrapRich(html, width, size) {
  const lines = [[]];
  let bold = 0, x = 0;
  const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  for (const part of signedPct(inFirstPerson(html)).split(/(<[^>]*>)/)) {
    if (/^<br/.test(part)) { lines.push([]); x = 0; continue; }
    if (/^<(b|span)\b/.test(part)) { bold++; continue; }
    if (/^<\/(b|span)>/.test(part)) { bold--; continue; }
    if (part.startsWith('<')) continue;
    // keep the spaces between words so bold and normal text join up
    for (const word of unescape(part).split(/( +)/)) {
      const blank = /^ +$/.test(word);
      let t = blank ? ' ' : pdfSafe(word);
      if (!t || (blank && !x)) continue;
      const w = pdfTextWidth(t, size, bold > 0);
      if (!blank && x && x + w > width) { lines.push([]); x = 0; }
      if (w > width) t = pdfFit(t, width, size, bold > 0);
      lines[lines.length - 1].push({ t, bold: bold > 0, w });
      x += w;
    }
  }
  return lines;
}

function buildTrendsPDF(sessions) {
  const doc = new PdfPages();
  const M = 42, CW = doc.W - 2 * M, BOTTOM = doc.H - 48;
  let y = 0;

  const ranked = allTimeStats(sessions, trendEntities(sessions));
  const { all, ax, rr, extras } = myTotals(sessions);
  const dates = [...new Set([fmtDate(sessions[0].start), fmtDate(sessions[sessions.length - 1].end)])].join(' – ');
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  /* ----- building blocks ----- */

  const newPage = () => { doc.addPage(); y = 44; };
  const need = (h) => { if (y + h > BOTTOM) newPage(); };
  // `keep` = height of what must stay on the same page as the heading
  const section = (title, keep) => {
    if (y > 60) y += 14;
    need(26 + keep);
    doc.rect(M, y, 18, 3, { fill: RP.accent });
    doc.text(M, y + 19, title, { size: 15, bold: true });
    y += 30;
  };
  const subhead = (title, note, keep, x = M) => {
    need(16 + keep);
    const w = doc.text(x, y + 9, title, { size: 10, bold: true });
    if (note) doc.text(x + w + 6, y + 9, note, { size: 8, color: RP.muted });
    y += 16;
  };
  const drawLines = (lines, x, top, size, color) => {
    lines.forEach((words, i) => {
      let cx = x;
      for (const q of words) { if (q.t !== ' ') doc.text(cx, top + size + i * size * 1.38, q.t, { size, bold: q.bold, color }); cx += q.w; }
    });
    return lines.length * size * 1.38;
  };
  const para = (html, { size = 9, color = RP.ink } = {}) => {
    const lines = wrapRich(html, CW, size);
    need(lines.length * size * 1.38);
    y += drawLines(lines, M, y, size, color) + 6;
  };
  const small = (html) => para(html, { size: 7.5, color: RP.muted });

  // Boxes with a label, a big value and small print.
  const tiles = (list, cols, valueSize = 15) => {
    const gap = 8, w = (CW - gap * (cols - 1)) / cols;
    for (let i = 0; i < list.length; i += cols) {
      const row = list.slice(i, i + cols).map((q) => ({ ...q, lines: q.sub ? wrapRich(q.sub, w - 18, 7.5) : [] }));
      const h = 23 + valueSize + Math.max(...row.map((q) => q.lines.length)) * 10.4;
      need(h);
      row.forEach((q, j) => {
        const x = M + j * (w + gap);
        doc.rect(x, y, w, h, { fill: q.best ? RP.goodSoft : RP.soft, r: 5 });
        if (q.best) doc.rect(x, y, w, h, { stroke: RP.good, r: 5 });
        doc.text(x + 9, y + 14, q.label, { size: 8, color: RP.muted, max: w - 18 });
        doc.text(x + 9, y + 17 + valueSize, q.value, { size: valueSize, bold: true, color: q.faded ? RP.muted : RP.ink, max: w - 18 });
        drawLines(q.lines, x + 9, y + 20 + valueSize, 7.5, RP.muted);
      });
      y += h + gap;
    }
  };

  // Coloured squares with names. Returns the height used.
  const legend = (items, x, top, width) => {
    let cx = x, cy = top;
    for (const q of items) {
      const w = 11 + pdfTextWidth(pdfSafe(q.label), 8, false);
      if (cx > x && cx + w > x + width) { cx = x; cy += 12; }
      doc.rect(cx, cy + 1, 7, 7, { fill: q.color, r: 1.5 });
      doc.text(cx + 11, cy + 7.5, q.label, { size: 8, color: RP.muted });
      cx += w + 12;
    }
    return cy - top + 15;
  };

  // cols: { label, w, align }. Cells are text, or { t, bold, color, chip }.
  const table = (cols, rows, rowH = 18) => {
    const scale = CW / cols.reduce((a, c) => a + c.w, 0);
    const head = () => {
      let x = M;
      for (const c of cols) {
        const w = c.w * scale, right = c.align !== 'left';
        c.label.split('\n').forEach((t, i, a) => doc.text(right ? x + w - 4 : x + 4, y + 20 - (a.length - 1 - i) * 9, t, { size: 7.5, color: RP.muted, align: right ? 'right' : 'left' }));
        x += w;
      }
      y += 25;
      doc.line([[M, y], [M + CW, y]], RP.muted, 0.75);
    };
    need(25 + rowH);
    head();
    for (const row of rows) {
      if (y + rowH > BOTTOM) { newPage(); head(); }
      let x = M;
      row.forEach((cell, i) => {
        const w = cols[i].w * scale, right = cols[i].align !== 'left';
        const q = typeof cell === 'object' ? cell : { t: String(cell) };
        const pad = q.chip ? 12 : 0;
        if (q.chip) doc.rect(x + 4, y + rowH / 2 - 3.5, 7, 7, { fill: q.chip, r: 1.5 });
        doc.text(right ? x + w - 4 : x + 4 + pad, y + rowH / 2 + 3, q.t, { size: 8.5, bold: q.bold, color: q.color, align: right ? 'right' : 'left', max: w - 8 - pad });
        x += w;
      });
      y += rowH;
      doc.line([[M, y], [M + CW, y]], RP.line, 0.5);
    }
    y += 8;
  };

  /* ----- charts, each drawn in the box x, top, w, h ----- */

  const axisY = (x, top, w, h, ticks, max, fmt) => {
    const yAt = (v) => top + (1 - v / max) * h;
    for (const t of ticks) {
      doc.line([[x + 26, yAt(t)], [x + w, yAt(t)]], t ? RP.line : RP.muted, 0.5);
      doc.text(x + 22, yAt(t) + 2.5, fmt(t), { size: 7, color: RP.muted, align: 'right' });
    }
    return yAt;
  };

  // One point per test. series: { color, vals, width }
  const lines = (x, top, w, h, series, { max = 100, ticks = [0, 25, 50, 75, 100], fmt = (v) => v + '%' } = {}) => {
    const n = sessions.length, plotH = h - 14;
    const yAt = axisY(x, top, w, plotH, ticks, max, fmt);
    const L = x + 34, R = x + w - 8;
    const xAt = (i) => (n === 1 ? (L + R) / 2 : L + (i * (R - L)) / (n - 1));
    const every = Math.max(1, Math.ceil(n / Math.floor((R - L) / 34)));
    for (let i = 0; i < n; i += every) doc.text(xAt(i), top + h - 2, testLabel(sessions[i]), { size: 7, color: RP.muted, align: 'center' });
    const dot = Math.min(2.6, Math.max(0, (R - L) / n / 4));
    for (const se of series) {
      let run = [];
      const flush = () => { doc.line(run, se.color, se.width || 1.5, se.dash); run = []; };
      se.vals.forEach((v, i) => { if (v === null || v === undefined) { if (!se.join) flush(); } else run.push([xAt(i), yAt(Math.min(v, max))]); });
      flush();
      se.vals.forEach((v, i) => {
        const alone = (se.vals[i - 1] ?? null) === null && (se.vals[i + 1] ?? null) === null;
        if ((v ?? null) !== null && (dot > 2.2 || alone || se.join)) doc.circle(xAt(i), yAt(Math.min(v, max)), Math.max(dot, 1.6), { fill: se.color, stroke: RP.white });
      });
    }
  };

  // Upright bars of make %. bars: { label, sub, v (0–1), faded, lo, hi }
  const columns = (x, top, w, h, bars, avg) => {
    const plotH = h - 24;
    const yAt = axisY(x, top, w, plotH, [0, 0.25, 0.5, 0.75, 1], 1, (v) => v * 100 + '%');
    const slot = (w - 30) / bars.length, bw = Math.min(26, slot * 0.6);
    const every = Math.ceil(20 / slot);
    bars.forEach((q, i) => {
      const cx = x + 30 + slot * (i + 0.5);
      if (i % every === 0) doc.text(cx, top + h - 13, q.label, { size: 7.5, color: RP.muted, align: 'center' });
      if (q.v === null) return;
      doc.rect(cx - bw / 2, yAt(q.v), bw, yAt(0) - yAt(q.v), { fill: q.faded ? '#b5d2f3' : '#338ced', r: [3, 3, 0, 0] });
      if (q.hi !== undefined) {
        doc.line([[cx, yAt(q.hi)], [cx, yAt(q.lo)]], RP.muted, 0.75);
        doc.line([[cx - 2.5, yAt(q.hi)], [cx + 2.5, yAt(q.hi)]], RP.muted, 0.75);
        doc.line([[cx - 2.5, yAt(q.lo)], [cx + 2.5, yAt(q.lo)]], RP.muted, 0.75);
      } else doc.text(cx, yAt(q.v) - 4, p0(q.v), { size: 8, bold: true, align: 'center' });
      if (slot > 18) doc.text(cx, top + h - 3, q.sub, { size: 6.5, color: RP.muted, align: 'center' });
    });
    if (avg !== undefined) doc.line([[x + 26, yAt(avg)], [x + w, yAt(avg)]], RP.ink, 1, '4 3');
  };

  const nameAt = (r, x, cy, width) => {
    doc.rect(x, cy - 3.5, 7, 7, { fill: r.ent.color, r: 1.5 });
    doc.text(x + 12, cy + 3, r.ent.short, { size: 8.5, max: width - 14 });
  };

  /* ----- page 1: headline, pick, rankings ----- */

  doc.addPage();
  doc.rect(0, 0, doc.W, 104, { fill: RP.navy });
  doc.text(M, 50, 'Putting report', { size: 28, bold: true, color: RP.white });
  doc.text(M, 70, `${sessions[0].current ? 'Current test only' : plural(S.history.length, 'saved test') + (sessions.some((h) => h.current) ? ' + the current one' : '')}  ·  ${dates}`, { size: 10.5, color: RP.sky });
  doc.text(M, 85, `${ranked.length} putters  ·  ${plural(all.n, 'pair')} (${all.putts} putts) from ${DISTS.filter((d) => all.byD[d].n).join(', ')} ft`, { size: 10.5, color: RP.sky });
  // a basket: band, chains, tray, pole
  const bx = doc.W - M - 32;
  doc.line([[bx, 18], [bx, 92]], RP.sky, 2.5);
  for (const k of [-1, -0.5, 0.5, 1]) doc.line([[bx + 24 * k, 28], [bx + 13 * k, 48], [bx + 3 * k, 62]], RP.sky, 0.9);
  doc.rect(bx - 27, 22, 54, 7, { fill: RP.sky, r: 2 });
  doc.rect(bx - 27, 63, 54, 13, { stroke: RP.sky, width: 1.5, r: 2 });
  for (let k = -18; k <= 18; k += 9) doc.line([[bx + k, 63], [bx + k, 76]], RP.sky, 0.75);
  y = 122;

  const q = leaguePick(ranked);
  const pickText = leaguePickText(q);
  {
    const textW = q.pick ? 300 : CW - 40;
    const why = wrapRich(`<b>${pickText.label}.</b> ${pickText.why}`, textW, 9.5);
    const notes = pickText.notes.map((t) => wrapRich(t, textW, 8));
    const body = why.length * 13.1 + notes.reduce((a, l) => a + l.length * 11 + 3, 0);
    const h = Math.max((q.pick ? 54 : 34) + body, q.pick ? 72 : 0) + 8;
    const color = q.pick ? q.pick.ent.color : RP.muted;
    doc.rect(M, y, CW, h, { fill: RP.soft, r: 6 });
    doc.rect(M, y, 6, h, { fill: color, r: [6, 0, 0, 6] });
    doc.text(M + 20, y + 19, 'MY PICK FOR LEAGUE NIGHT', { size: 8, bold: true, color: RP.muted });
    let ty = y + 28;
    if (q.pick) { doc.text(M + 20, y + 43, q.pick.ent.name, { size: 20, bold: true, max: 300 }); ty = y + 50; }
    ty += drawLines(why, M + 20, ty, 9.5, RP.ink);
    for (const l of notes) ty += 3 + drawLines(l, M + 20, ty + 3, 8, RP.muted);
    if (q.pick) {
      [['Score', f1(q.pick.avg), 'out of 60'], ['1st putts', p0(q.pick.firstPct), `${q.pick.pairs} thrown`], ['Next best', f1(q.ready[1].avg), q.ready[1].ent.short]].forEach(([a, b, c], i) => {
        const cx = M + 362 + i * 62, cy = y + h / 2;
        doc.text(cx, cy - 18, a, { size: 8, color: RP.muted, align: 'center' });
        doc.text(cx, cy + 3, b, { size: 18, bold: true, align: 'center' });
        doc.text(cx, cy + 17, c, { size: 8, color: RP.muted, align: 'center', max: 60 });
      });
    }
    y += h + 10;
  }
  tiles([
    { label: 'Putts made', value: p0(all.made / all.putts), sub: `${all.made} of ${all.putts}` },
    { label: '1st putts made', value: p0(all.first / all.n), sub: `${all.first} of ${all.n}` },
    { label: '2nd putts made', value: p0(all.second / all.n), sub: `${all.second} of ${all.n}` },
    { label: 'Points', value: p0(all.pts / (all.n * 3)), sub: `${all.pts} of ${all.n * 3}` },
  ], 4, 20);

  section('Putter rankings', 60);
  for (const r of ranked) {
    need(42);
    const cy = y + 20;
    doc.text(M + 9, cy + 5, String(r.rank), { size: 14, bold: true, color: r.rank === 1 ? RP.accent : RP.muted, align: 'center' });
    doc.rect(M + 26, cy - 13.5, 8, 8, { fill: r.ent.color, r: 2 });
    doc.text(M + 39, cy - 6, r.ent.name, { size: 10, bold: true, max: 170 });
    doc.text(M + 39, cy + 5, `1st putt ${p0(r.firstPct)} · 2nd putt ${p0(r.secondPct)}`, { size: 8.5, bold: true, max: 170 });
    doc.text(M + 39, cy + 15, `${plural(r.wins, 'win')} in ${plural(r.tests, 'test')}${r.missing ? ` · no putts at ${plural(r.missing, 'distance')}` : ''}`, { size: 8, color: RP.muted, max: 170 });
    const bar = M + 216, bw = 256, at = (v) => bar + (Math.max(0, Math.min(NORM_TOTAL, v)) / NORM_TOTAL) * bw;
    doc.rect(bar, cy - 6, bw, 12, { fill: RP.soft, r: [0, 3, 3, 0] });
    if (r.avg !== null) {
      doc.rect(bar, cy - 6, at(r.avg) - bar, 12, { fill: r.ent.color, r: [0, 3, 3, 0] });
      const lo = at(r.avg - 1.96 * r.se), hi = at(r.avg + 1.96 * r.se);
      doc.line([[lo, cy], [hi, cy]], RP.ink, 1);
      for (const e of [lo, hi]) doc.line([[e, cy - 3], [e, cy + 3]], RP.ink, 1);
    }
    doc.text(M + CW, cy + 5, f1(r.avg), { size: 14, bold: true, align: 'right' });
    y += 40;
    doc.line([[M, y], [M + CW, y]], RP.line, 0.5);
  }
  y += 6;
  small('All-time score out of 60: a pair scores 2 for the 1st putt and 1 for the 2nd, and each distance counts equally. The thin black line is the range the true score probably sits in (95%).');

  section('Best putter at each distance', 60);
  tiles(DISTS.map((d) => {
    const bp = bestAt(ranked, d, 'pts'), bf = bestAt(ranked, d, 'first');
    return {
      label: `${d} ft`, value: bp ? bp.ent.short : '–',
      sub: bp ? `${p0(bp.distPct[d].pts)} of points<br>1st putts: ${esc(bf.ent.short)} ${p0(bf.distPct[d].first)}` : 'No putts yet',
    };
  }), 4);

  /* ----- comparing putters ----- */

  if (y > 300) newPage(); // with many putters, page 2 has only just started
  section('Every putter in detail', 60);
  const chip = (r) => ({ t: r.ent.short, chip: r.ent.color, bold: true });
  table([
    { label: 'Putter', w: 86, align: 'left' }, { label: 'Pairs', w: 32 }, { label: 'Avg\nplace', w: 32 }, { label: 'Likely\nscore', w: 42 },
    { label: 'Best\ntest', w: 34 }, { label: 'Worst\ntest', w: 34 }, { label: 'Last 3\ntests', w: 36 }, { label: 'Trend\nper test', w: 40 },
    { label: 'Swing,\ntests', w: 38 }, { label: 'Swing,\nrounds', w: 40 }, { label: 'Feel\n(1–5)', w: 32 }, { label: 'Spit-\nouts', w: 30 }, { label: 'Per 100\npairs', w: 40 },
  ], ranked.map((r) => [
    chip(r), r.pairs, f1(r.avgRank),
    r.se !== null ? `${Math.max(0, r.avg - 1.96 * r.se).toFixed(0)}–${Math.min(NORM_TOTAL, r.avg + 1.96 * r.se).toFixed(0)}` : '–',
    f1(r.best), f1(r.worst), f1(r.last3), r.slope === null ? '–' : `${r.slope > -0.05 ? '+' : '-'}${Math.abs(r.slope).toFixed(1)}`,
    r.sd === null ? '–' : `±${f1(r.sd)}`, r.roundSd === null ? '–' : `±${Math.round(r.roundSd * 100)}%`, f1(r.feel), r.spits, per100(r.spits, r.pairs),
  ]));
  small('Swing = how much the score varies between tests (points) and between rounds in a test (%); lower is steadier. Trend = points gained or lost per test, from 3 tests on. Best, worst, places, swing and trend use tests at least half finished.' + (ranked.some((r) => r.mixed) ? ` Short range (${RANGES.short.label} only), long range (${RANGES.long.label} only) and full tests aren't mixed: best, worst, last 3, swing between tests and trend use whichever kind the putter has more of.` : ''));

  if (ranked.length > 1) {
    const rowsH = ranked.length * 19 + 14;
    need(16 + rowsH);
    y += 6;
    const top = y, half = (CW - 24) / 2;
    const cols = [...DISTS, 'all'], L = 74, gap = 12, cw = (CW - L - 2 * gap) / 3 / cols.length;
    // three maps in a row, sharing the putter names on the left
    const heat = (k, title, note, val) => {
      const x = M + L + k * (cw * cols.length + gap);
      y = top;
      subhead(title, note, rowsH, x);
      cols.forEach((c, j) => doc.text(x + cw * (j + 0.5), y + 8, c === 'all' ? 'All' : `${c} ft`, { size: 7.5, color: RP.muted, align: 'center' }));
      const vals = ranked.flatMap((r) => cols.map((c) => val(r, c))).filter((v) => v !== null);
      const lo = Math.min(...vals), hi = Math.max(...vals);
      ranked.forEach((r, i) => {
        const cy = y + 13 + i * 19;
        if (!k) nameAt(r, M, cy + 9, L);
        cols.forEach((c, j) => {
          const v = val(r, c), t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
          if (v !== null) doc.rect(x + cw * j + 1, cy + 1, cw - 2, 17, { fill: mixHex(...RP.heat, t), r: 3 });
          doc.text(x + cw * (j + 0.5), cy + 12.5, p0(v), { size: 8.5, bold: true, align: 'center', color: v === null ? RP.muted : t > 0.7 ? RP.white : RP.ink });
        });
      });
    };
    heat(0, 'Points', '% by distance', (r, c) => (c === 'all' ? (r.avg === null ? null : r.avg / NORM_TOTAL) : r.distPct[c].pts));
    heat(1, '1st putts', '% made by distance', (r, c) => (c === 'all' ? r.firstPct : r.distPct[c].first));
    heat(2, '2nd putts', '% made by distance', (r, c) => (c === 'all' ? r.secondPct : r.distPct[c].second));
    y += rowsH + 14;

    const sure = comparable(ranked).filter((r) => r.avg !== null && r.se !== null);
    if (sure.length > 1) {
      const lead = sure[0], ready = sure.every((r) => r.evenPairs >= SURE_MIN_PAIRS - 1e-9);
      subhead('Is the leader really better?', '', 40);
      if (!ready) para(`Shows once every putter has at least ${SURE_MIN_PAIRS} pairs logged, spread over the distances.`, { color: RP.muted });
      else {
        for (const r of sure.slice(1)) {
          need(18);
          const gap = lead.avg - r.avg;
          const verdict = gap > 0.05 ? sureText(sureness({ score: lead.avg, se: lead.se }, { score: r.avg, se: r.se }, Math.min(lead.evenPairs, r.evenPairs), allTimePerTest(lead))) : '<b>dead even</b> so far';
          nameAt(lead, M + 4, y + 9, 76);
          doc.text(M + 82, y + 12, 'over', { size: 8, color: RP.muted });
          nameAt(r, M + 104, y + 9, 76);
          doc.text(M + 222, y + 12, gap > 0.05 ? `by ${gap.toFixed(1)} pts` : 'level', { size: 8.5, color: RP.muted, align: 'right' });
          drawLines(wrapRich(verdict, CW - 234, 8.5), M + 234, y + 3, 8.5, RP.ink);
          y += 18;
          doc.line([[M, y], [M + CW, y]], RP.line, 0.5);
        }
        y += 6;
        small('How sure it is that the top putter is truly better, not just luckier so far. 95% or more is a clear gap.');
      }
    }

    // steadiness and finishing places, side by side
    const chartH = ranked.length * 20 + 16;
    need(34 + chartH);
    y += 4;
    const top2 = y;
    subhead('How steady is each putter?', 'score per test', chartH);
    const sL = M + 78, sW = half - 78 - 30, sx = (v) => sL + (Math.max(0, Math.min(NORM_TOTAL, v)) / NORM_TOTAL) * sW;
    const ct = y + 2;
    for (const t of [0, 15, 30, 45, 60]) {
      doc.line([[sx(t), ct], [sx(t), ct + ranked.length * 20]], RP.line, 0.5);
      doc.text(sx(t), ct + ranked.length * 20 + 10, String(t), { size: 7, color: RP.muted, align: 'center' });
    }
    ranked.forEach((r, i) => {
      const cy = ct + i * 20 + 10, mid = steadyMid(r);
      nameAt(r, M, cy, 76);
      if (r.sd !== null) {
        doc.rect(sx(mid - r.sd), cy - 5, Math.max(2, sx(mid + r.sd) - sx(mid - r.sd)), 10, { fill: mixHex(r.ent.color, RP.white, 0.65), r: 3 });
        doc.line([[sx(r.worst), cy], [sx(r.best), cy]], r.ent.color, 1.25);
      }
      if (mid !== null) doc.circle(sx(mid), cy, 4, { fill: r.ent.color, stroke: RP.white, width: 1 });
      doc.text(M + half, cy + 3, r.sd !== null ? `±${f1(r.sd)}` : '1 test', { size: 8, color: RP.muted, align: 'right' });
    });
    y = top2;
    const px = M + half + 24;
    subhead('Finishing places', 'tests at each place', chartH, px);
    const most = Math.max(...ranked.map((r) => r.places.reduce((a, b) => a + b, 0)), 1);
    ranked.forEach((r, i) => {
      const cy = ct + i * 20 + 10;
      nameAt(r, px, cy, 76);
      let cx = px + 78;
      r.places.forEach((v, k) => {
        if (!v) return;
        const w = (v / most) * (half - 78);
        doc.rect(cx, cy - 6, Math.max(1, w - 1.5), 12, { fill: RP.places[k], r: 2 });
        if (w > 12) doc.text(cx + (w - 1.5) / 2, cy + 3, String(v), { size: 7.5, bold: true, color: k < 2 ? RP.white : RP.ink, align: 'center' });
        cx += w;
      });
    });
    legend(PLACE_LABELS.map((label, k) => ({ label, color: RP.places[k] })), px, ct + ranked.length * 20 + 4, half);
    y = ct + chartH + 8;
    small('Steadiness: dot = average, band = typical range (±1 standard deviation), line = worst to best test.');
  }

  /* ----- over time ----- */

  const discSeries = (metric, width) => ranked.flatMap((r) => {
    const line = { color: r.ent.color, width, vals: sessions.map((h) => trendValue(h, r.ent, metric)) };
    return splitsRange(metric) ? byRange(sessions, line) : [{ ...line, join: mixedRanges(sessions) }];
  });
  section('Over time', 270);
  y += legend(ranked.map((r) => ({ label: r.ent.short, color: r.ent.color })), M, y, CW);
  subhead('Score per test', 'out of 60', 200);
  lines(M, y + 2, CW, 200, discSeries('total'), { max: NORM_TOTAL, ticks: [0, 15, 30, 45, 60], fmt: String });
  y += 218;
  const minis = [['1st putts made', '% made', 'first'], ...DISTS.map((d) => [`${d} ft`, '% of points', 'd' + d]), ['All putters together', '% of putts made', 'me']];
  for (let i = 0; i < minis.length; i += 3) {
    need(160);
    const top = y, w = (CW - 32) / 3;
    minis.slice(i, i + 3).forEach(([title, note, metric], j) => {
      y = top;
      const x = M + j * (w + 16);
      subhead(title, note, 130, x);
      lines(x, y + 2, w, 126, metric === 'me' ? byRange(sessions, { color: RP.ink, vals: sessions.map((h) => trendValue(h, null, 'me')) }) : discSeries(metric, 1.1));
    });
    y = top + 160;
  }
  if (mixedRanges(sessions)) small(`${rangeLegend(sessions)}. Tests from different distances aren't equally hard, so compare each kind only with itself.`);

  /* ----- my putting ----- */

  section('My putting', 200);
  tiles([
    ...DISTS.map((d) => {
      const b = all.byD[d];
      return { label: `${d} ft`, value: b.n ? p0((b.first + b.second) / (b.n * 2)) : '–', sub: b.n ? `of putts made<br>1st putts ${p0(b.first / b.n)}` : 'No putts yet' };
    }),
    ...(ax ? [
      { label: 'Both made', value: pct(ax.both, ax.pairs), sub: `${ax.both} of ${plural(ax.pairs, 'pair')}` },
      { label: 'Missed both', value: pct(ax.none, ax.pairs), sub: `${ax.none} of ${plural(ax.pairs, 'pair')}` },
      { label: 'Comeback', value: pct(ax.comeback, ax.firstMiss), sub: `2nd made after a 1st miss · ${ax.comeback}/${ax.firstMiss}` },
      { label: 'Longest streak', value: String(ax.bestStreak), sub: 'made in a row' },
    ] : []),
    ...extras.map(([label, value, sub]) => ({ label, value: signedPct(value), sub })),
  ], 4);
  small('Swing = typical up-and-down; smaller means more consistent. "Luck alone" is the swing that would show even if nothing changed.');

  {
    const rounds5 = roundTotals(rr), left = rounds5.length ? CW * 0.6 : CW;
    y += 6;
    need(216);
    const top = y;
    subhead('Make % per test', 'all putters', 200);
    const o = sessions.map((h) => overallFrom(h.molds));
    y += legend([{ label: 'All distances', color: RP.ink }, ...DISTS.map((d, i) => ({ label: `${d} ft`, color: RP.dists[i] }))], M, y, left);
    lines(M, y + 2, left, 168, [
      ...DISTS.map((d, i) => ({ color: RP.dists[i], width: 1, join: mixedRanges(sessions), vals: o.map((t) => (t.byD[d].n ? ((t.byD[d].first + t.byD[d].second) / (t.byD[d].n * 2)) * 100 : null)) })),
      ...byRange(sessions, { color: RP.ink, width: 2.25, vals: o.map((t) => (t.putts ? (t.made / t.putts) * 100 : null)) }),
    ]);
    const end = y + 178;
    if (rounds5.length) {
      y = top;
      subhead('Make % by round', 'warming up or tiring?', 200, M + left + 20);
      columns(M + left + 20, y + 17, CW - left - 20, 178, rounds5.map((r) => ({ label: `R${r.c}`, sub: `${r.n * 2} putts`, v: r.v })));
    }
    y = end;
  }

  /* ----- when ----- */

  const w = whenStats(sessions);
  section('When do I putt best?', 190);
  para(w.verdict);
  const whenTile = (label, hours, g, best) => ({
    label, best, faded: !g || thinGroup(g), value: g ? p0(g.adj) : '–',
    sub: g ? `${g.putts} putts${hours && g.putts >= MIN_GROUP_PUTTS && w.blocks.groups.size > 1 ? ` · ${signPct(g.diff)}` : ''}${hours ? `<br>${hours}` : ''}` : `no putts${hours ? `<br>${hours}` : ''}`,
  });
  tiles(TOD_BLOCKS.map((b) => whenTile(b.name, b.hours, w.blocks.groups.get(b.key), b === w.bestBlock)), 4);
  tiles([1, 2, 3, 4, 5, 6, 0].map((k) => whenTile(DOW[k], '', w.dows.groups.get(k), !!w.bestDow && w.bestDow.key === k)), 7);
  {
    // every hour from the first putted in to the last, with the day starting at 5am
    const pos = [...w.hours.groups.keys()].map((h) => (h + 19) % 24);
    const hours = [];
    for (let i = Math.min(...pos); i <= Math.max(...pos); i++) hours.push((i + 5) % 24);
    subhead('Make % by hour', `adjusted for distance · dashed line = average (${p0(w.hours.overall)})`, 130);
    columns(M, y + 2, CW, 126, hours.map((h) => {
      const g = w.hours.groups.get(h);
      return g ? { label: hourLabel(h), sub: String(g.putts), v: g.adj, faded: thinGroup(g), lo: Math.max(0, g.adj - g.ci), hi: Math.min(1, g.adj + g.ci) } : { label: hourLabel(h), v: null };
    }), w.hours.overall);
    y += 136;
  }
  small(`Percentages are adjusted for distance, so a time with more long putts isn't marked down for it. Green = best time with putts on 2+ days. Grey numbers and pale bars come from a single day or few putts. Thin lines show each hour's likely range, and the small numbers count putts.${w.units.some((u) => !u.exact) ? ' Tests saved before v1.14 are counted at the middle of the test.' : ''}`);

  /* ----- spit-outs ----- */

  const sp = spitStats(sessions, ranked);
  section('Spit-outs', all.spits ? 150 : 20);
  if (!all.spits) para('No spit-outs logged.', { color: RP.muted });
  else {
    const missed = all.putts - all.made;
    para(spitVerdict(sp));
    tiles([
      { label: 'Spit-outs', value: String(all.spits), sub: `in ${plural(all.n, 'pair')}` },
      { label: 'Per 100 pairs', value: per100(all.spits, all.n), sub: 'all putters' },
      { label: 'Share of misses', value: p0(spitShare(all.spits, missed)), sub: `${all.spits} of ${missed} missed putts` },
    ], 3);
    tiles(sp.dists.map((x) => ({ label: `${x.d} ft, per 100 pairs`, value: per100(x.spits, x.pairs), faded: x.pairs < SURE_MIN_PAIRS, sub: x.pairs ? `${x.spits} in ${plural(x.pairs, 'pair')}` : 'no pairs' })), 4);
    const half = (CW - 24) / 2, h = Math.max(sp.discs.length * 20, 100);
    need(h + 26);
    const top = y;
    subhead('By putter', 'per 100 pairs, fewest first', h);
    const max = Math.max(...sp.discs.map((x) => x.rate));
    sp.discs.forEach((x, i) => {
      const cy = y + i * 20 + 10, bw = (x.rate / max) * (half - 78 - 88);
      nameAt(x, M, cy, 76);
      doc.line([[M + 78, cy - 10], [M + 78, cy + 10]], RP.muted, 0.5);
      doc.rect(M + 78, cy - 6, bw, 12, { fill: x.pairs < SURE_MIN_PAIRS ? mixHex(x.ent.color, RP.white, 0.5) : x.ent.color, r: [0, 3, 3, 0] });
      const tw = doc.text(M + 84 + bw, cy + 3, per100(x.spits, x.pairs), { size: 8.5, bold: true });
      doc.text(M + 88 + bw + tw, cy + 3, `(${x.spits} in ${x.pairs})`, { size: 8, color: RP.muted });
    });
    y = top;
    subhead('Over time', 'per 100 pairs, all putters', h, M + half + 24);
    const vals = sp.tests.map((t) => (t.pairs ? (t.spits / t.pairs) * 100 : null)), step = spitStep(vals);
    lines(M + half + 24, y + 2, half, 98, [{ color: SPIT_COLOR, vals }], { max: step * 4, ticks: [0, 1, 2, 3, 4].map((i) => i * step), fmt: String });
    y += h + 10;
    small(`Counts pairs tagged as a spit-out plus extras added afterwards. Extras have no distance, so the distance boxes leave them out.${sp.skipped ? ` The distance boxes also leave out ${plural(sp.skipped, 'test')} saved before v1.14.` : ''}`);
  }

  /* ----- every test, two to a row, newest first ----- */

  const tests = [...sessions].reverse();
  const half = (CW - 24) / 2;
  const testH = (h) => 44 + h.molds.length * 14;
  section(sessions.some((h) => h.current) ? 'Every test' : 'Saved tests', testH(tests[0]));
  for (let i = 0; i < tests.length; i += 2) {
    const pair = tests.slice(i, i + 2), h = Math.max(...pair.map(testH));
    need(h);
    pair.forEach((t, j) => {
      const x = M + j * (half + 24), o = overallFrom(t.molds);
      doc.text(x, y + 10, t.label || fmtDate(t.start), { size: 10, bold: true, max: half });
      doc.text(x, y + 21, [fmtDate(t.start), `${pct(o.made, o.putts)} made`, `${t.n}/${t.slots} pairs${t.n < t.slots ? (t.current ? ' so far' : ' (partial)') : ''}`,
        rangeOf(t) !== 'full' && `${RANGES[rangeOf(t)].label} only`, t.rounds !== FULL_ROUNDS && plural(t.rounds, 'round'), t.end > t.start && fmtDuration(testTime(t))].filter(Boolean).join(' · '), { size: 7.5, color: RP.muted, max: half });
      const at = [...DISTS.map((_, k) => 106 + k * 24), 203, 231, half];
      [...DISTS.map((d) => `${d} ft`), 'Total', '1st', 'Feel'].forEach((c, k) => doc.text(x + at[k], y + 33, c, { size: 7, color: RP.muted, align: 'right' }));
      [...t.molds].sort((a, b) => a.rank - b.rank).forEach((r, n) => {
        const ry = y + 37 + n * 14;
        doc.line([[x, ry], [x + half, ry]], RP.line, 0.5);
        const color = (ranked.find((e) => e.ent.name === r.name) || { ent: { color: RP.muted } }).ent.color;
        doc.rect(x, ry + 4, 6, 6, { fill: color, r: 1 });
        doc.text(x + 10, ry + 10, `${r.rank}. ${r.short || shortFor(r.name)}`, { size: 8, max: 76 });
        [...DISTS.map((d) => (r.nByDist[d] ? r.byDist[d] : '–')), r.total, `${r.first}/${r.n}`, r.feel ? r.feel.toFixed(1) : '–'].forEach((v, k) => doc.text(x + at[k], ry + 10, String(v), { size: 8, bold: k === 4, align: 'right' }));
      });
    });
    y += h + 8;
  }
  small('Points at each distance and in total (a full test is 60 per putter), 1st putts made, and feel rating out of 5.');

  doc.pages.forEach((ops, i) => {
    doc.ops = ops;
    doc.text(M, doc.H - 26, `Putter Test  ·  made ${fmtDate(Date.now())}`, { size: 7.5, color: RP.muted });
    doc.text(doc.W - M, doc.H - 26, `Page ${i + 1} of ${doc.pages.length}`, { size: 7.5, color: RP.muted, align: 'right' });
  });
  return doc.build({ title: `Putting report, ${dates}` });
}
