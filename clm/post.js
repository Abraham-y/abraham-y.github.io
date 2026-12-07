/* Charts and interactive figures for the CLM post. Plain SVG, no libraries.
   Every number is copied from the project's result files; data.js holds the recorded battle,
   the FireRed stills and one Atari state text. */
(function () {
  'use strict';
  const D = window.CLM_DATA;
  const S1 = 'var(--s1)', S2 = 'var(--s2)', S3 = 'var(--s3)', MUTED = 'var(--mark-muted)';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f2 = v => v.toFixed(2), f3 = v => v.toFixed(3);
  const fx = v => (Math.round(v * 1000) % 10 ? v.toFixed(3) : v.toFixed(2));
  const tw = (s, px) => String(s).length * (px || 12) * 0.56;          // rough text width
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const num = v => Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1);
  const minus = s => String(s).replace('-', '−');

  /* ---------- plumbing ---------- */
  const charts = [];
  function mount(id, draw, table) {
    const el = $(id);
    if (!el) return;
    charts.push({ el, draw });
    if (table) {
      const d = document.createElement('details');
      d.className = 'tbl';
      d.innerHTML = '<summary>Data table</summary><div class="tw"><table><thead><tr>' + table.head.map(h => '<th>' + esc(h) + '</th>').join('') +
        '</tr></thead><tbody>' + table.rows.map(r => '<tr>' + r.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
      el.insertAdjacentElement('afterend', d);
    }
  }
  function renderAll() {
    charts.forEach(c => { c.el.innerHTML = c.draw(Math.max(260, Math.floor(c.el.getBoundingClientRect().width))); });
  }
  function legend(id, items) {
    const el = $(id);
    if (el) el.innerHTML = items.map(i => '<span><i' + (i.dot ? ' class="dot"' : '') + ' style="background:' + i.color + '"></i>' + esc(i.name) + '</span>').join('');
  }
  const svg = (w, h, body) => '<svg width="' + w + '" height="' + Math.ceil(h) + '" viewBox="0 0 ' + w + ' ' + Math.ceil(h) + '" role="img">' + body + '</svg>';
  const tip = t => ' data-tip="' + esc(t) + '"';
  function barR(x, y, len, h) {                 // grows right from x; rounded data end, square baseline
    const r = Math.min(4, len, h / 2);
    return 'M' + x + ',' + y + 'h' + (len - r) + 'a' + r + ',' + r + ' 0 0 1 ' + r + ',' + r + 'v' + (h - 2 * r) + 'a' + r + ',' + r + ' 0 0 1 ' + (-r) + ',' + r + 'h' + (-(len - r)) + 'z';
  }
  function barL(x, y, len, h) {                 // grows left from x
    const r = Math.min(4, len, h / 2);
    return 'M' + x + ',' + y + 'h' + (-(len - r)) + 'a' + r + ',' + r + ' 0 0 0 ' + (-r) + ',' + r + 'v' + (h - 2 * r) + 'a' + r + ',' + r + ' 0 0 0 ' + r + ',' + r + 'h' + (len - r) + 'z';
  }
  function wrap(label, maxW) {                  // at most two lines
    if (tw(label) <= maxW) return [label];
    const words = label.split(' ');
    let a = '', i = 0;
    while (i < words.length && tw((a + ' ' + words[i]).trim()) <= maxW) { a = (a + ' ' + words[i]).trim(); i++; }
    if (!a) { a = words[0]; i = 1; }
    return [a, words.slice(i).join(' ')];
  }
  function labelCol(rows, w, share) {
    return Math.min(Math.max.apply(null, rows.map(r => tw(r.label))) + 14, Math.floor(w * (share || 0.4)));
  }
  function rowLabel(r, x, yMid, maxW) {
    const lines = wrap(r.label, maxW - 12);
    return lines.map((t, i) => '<text class="lab" text-anchor="end" x="' + (x - 10) + '" y="' + (yMid + 4 + (i - (lines.length - 1) / 2) * 14) + '">' + esc(t) + '</text>').join('');
  }

  /* ---------- horizontal bars (grouped) ---------- */
  function hbar(w, o) {
    const n = o.series.length, bh = o.barH || 14, gap = 2, rg = o.rowGap || 16;
    const labW = labelCol(o.rows, w, o.share), x0 = labW, x1 = w - 46, pw = x1 - x0;
    let y = 4, s = '';
    o.rows.forEach(r => {
      const gh = n * bh + (n - 1) * gap;
      s += rowLabel(r, x0, y + gh / 2, labW);
      r.vals.forEach((v, i) => {
        if (v == null) return;
        const len = Math.max(v / o.max * pw, 0), yy = y + i * (bh + gap), col = r.colors ? r.colors[i] : o.series[i].color;
        const t = tip(r.label + (n > 1 ? ' · ' + o.series[i].name : '') + ': ' + o.fmt(v) + (r.notes && r.notes[i] ? '\n' + r.notes[i] : ''));
        if (len >= 1) s += '<path d="' + barR(x0, yy, len, bh) + '" fill="' + col + '"' + t + '/>';
        else s += '<rect x="' + x0 + '" y="' + yy + '" width="2" height="' + bh + '" fill="' + col + '"' + t + '/>';
        s += '<text class="v" x="' + (x0 + Math.max(len, 2) + 6) + '" y="' + (yy + bh / 2 + 4) + '">' + o.fmt(v) + '</text>';
      });
      y += gh + rg;
    });
    const h = y - rg + 4;
    return svg(w, h, '<line class="axis" x1="' + x0 + '" x2="' + x0 + '" y1="0" y2="' + h + '"/>' + s);
  }

  /* ---------- dumbbell: two values per row on a shared axis ---------- */
  function dumbbell(w, o) {
    const rowH = o.rowH || 28, rightW = o.rightW == null ? 92 : o.rightW;
    const labW = labelCol(o.rows, w, o.share), x0 = labW + 6, x1 = w - rightW - 8, lo = o.domain[0], hi = o.domain[1];
    const X = v => x0 + (Math.min(Math.max(v, lo), hi) - lo) / (hi - lo) * (x1 - x0);
    const top = o.refs ? 18 : 4, H = top + o.rows.length * rowH;
    let s = '';
    o.ticks.forEach(t => {
      s += '<line class="grid" x1="' + X(t) + '" x2="' + X(t) + '" y1="' + top + '" y2="' + H + '"/>';
      s += '<text class="ax" text-anchor="middle" x="' + X(t) + '" y="' + (H + 15) + '">' + minus(o.tickFmt ? o.tickFmt(t) : t) + '</text>';
    });
    (o.refs || []).forEach(r => {
      s += '<line class="ref" x1="' + X(r.v) + '" x2="' + X(r.v) + '" y1="' + (top - 2) + '" y2="' + H + '"/>';
      s += '<text class="ax" text-anchor="middle" x="' + X(r.v) + '" y="10">' + esc(r.label) + '</text>';
    });
    o.rows.forEach((r, i) => {
      const y = top + i * rowH + rowH / 2, a = r.a, b = r.b;
      s += rowLabel(r, labW, y, labW);
      s += '<line x1="' + X(a) + '" x2="' + X(b) + '" y1="' + y + '" y2="' + y + '" stroke="' + MUTED + '" stroke-width="2" stroke-linecap="round"/>';
      (r.as || []).forEach(v => { s += '<circle cx="' + X(v) + '" cy="' + (y - 6) + '" r="2.5" fill="' + o.colors[0] + '" opacity=".55"/>'; });
      (r.bs || []).forEach(v => { s += '<circle cx="' + X(v) + '" cy="' + (y + 6) + '" r="2.5" fill="' + o.colors[1] + '" opacity=".55"/>'; });
      s += '<circle cx="' + X(a) + '" cy="' + y + '" r="5" fill="' + o.colors[0] + '" stroke="var(--card)" stroke-width="2"/>';
      s += '<circle cx="' + X(b) + '" cy="' + y + '" r="5" fill="' + o.colors[1] + '" stroke="var(--card)" stroke-width="2"/>';
      if (rightW) s += '<text class="v" x="' + (w - rightW) + '" y="' + (y + 4) + '">' + minus(o.fmt(a)) + (o.sep || ' → ') + minus(o.fmt(b)) + '</text>';
      s += '<rect x="0" y="' + (y - rowH / 2) + '" width="' + w + '" height="' + rowH + '" fill="transparent"' +
        tip(r.label + '\n' + o.names[0] + ': ' + o.fmt(a) + '\n' + o.names[1] + ': ' + o.fmt(b) + (r.note ? '\n' + r.note : '')) + '/>';
    });
    return svg(w, H + 22, s);
  }

  /* ---------- lines and points ---------- */
  function line(w, o) {
    const h = o.h || 250, L = o.L == null ? 38 : o.L, R = o.R == null ? 14 : o.R, T = 12, B = 22 + (o.xlabel ? 18 : 0);
    const fx = o.xlog ? Math.log10 : (v => v), fy = o.ylog ? Math.log10 : (v => v);
    const X = v => L + (fx(v) - fx(o.xdom[0])) / (fx(o.xdom[1]) - fx(o.xdom[0])) * (w - L - R);
    const Y = v => T + (1 - (fy(v) - fy(o.ydom[0])) / (fy(o.ydom[1]) - fy(o.ydom[0]))) * (h - T - B);
    const xf = o.xfmt || (v => v >= 1000 ? (v / 1000) + 'k' : v), yf = o.yfmt || f2;
    let s = '';
    o.yticks.forEach(t => {
      s += '<line class="grid" x1="' + L + '" x2="' + (w - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/>';
      s += '<text class="ax" text-anchor="end" x="' + (L - 6) + '" y="' + (Y(t) + 4) + '">' + yf(t) + '</text>';
    });
    o.xticks.forEach(t => { s += '<text class="ax" text-anchor="middle" x="' + X(t) + '" y="' + (h - B + 15) + '">' + xf(t) + '</text>'; });
    if (o.xlabel) s += '<text class="ax" text-anchor="middle" x="' + (L + (w - L - R) / 2) + '" y="' + (h - 3) + '">' + esc(o.xlabel) + '</text>';
    (o.refs || []).forEach(r => {
      s += '<line class="ref" x1="' + L + '" x2="' + (w - R) + '" y1="' + Y(r.y) + '" y2="' + Y(r.y) + '"/>';
      s += '<text class="ax halo" x="' + (L + 6) + '" y="' + (Y(r.y) - 5) + '">' + esc(r.label) + '</text>';
    });
    const ends = [];
    o.series.forEach(sr => {
      if (sr.fit) {                              // least-squares line in the plotted (log) space
        const xs = sr.pts.map(p => fx(p[0])), ys = sr.pts.map(p => fy(p[1])), mx = mean(xs), my = mean(ys);
        const b = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) * (x - mx), 0);
        const inv = o.ylog ? (v => Math.pow(10, v)) : (v => v), at = x => inv(my + b * (fx(x) - mx));
        s += '<line x1="' + X(o.xdom[0]) + '" x2="' + X(o.xdom[1]) + '" y1="' + Y(at(o.xdom[0])) + '" y2="' + Y(at(o.xdom[1])) + '" stroke="' + sr.color + '" stroke-width="1" opacity=".45"/>';
        sr.slope = b;
      }
      const lp = sr.linePts || sr.pts;
      if (!sr.noLine) s += '<polyline fill="none" stroke="' + sr.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + lp.map(p => X(p[0]) + ',' + Y(p[1])).join(' ') + '"/>';
      sr.pts.forEach(p => {
        if (p[3]) s += '<line x1="' + X(p[3][0]) + '" x2="' + X(p[3][1]) + '" y1="' + Y(p[1]) + '" y2="' + Y(p[1]) + '" stroke="' + sr.color + '" stroke-width="2" stroke-linecap="round" opacity=".5"/>';
        s += '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="4.5" fill="' + sr.color + '" stroke="var(--card)" stroke-width="2"/>';
      });
      const last = lp[lp.length - 1];
      if (sr.end) ends.push({ y: Y(last[1]), x: X(last[0]), t: sr.end });
    });
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
    ends.forEach(e => { s += '<text class="lab" x="' + (e.x + 9) + '" y="' + (e.y + 4) + '">' + esc(e.t) + '</text>'; });
    o.series.forEach(sr => sr.pts.forEach(p => {
      if (p[4]) s += '<text class="lab" text-anchor="' + (p[5] || 'start') + '" x="' + (X(p[0]) + (p[5] === 'end' ? -9 : 9)) + '" y="' + (Y(p[1]) + (p[6] || 4)) + '">' + esc(p[4]) + '</text>';
      s += '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="12" fill="transparent"' + tip(p[2] || (sr.name + ': ' + yf(p[1]))) + '/>';
    }));
    return svg(w, h, s);
  }

  /* ---------- bars diverging from zero ---------- */
  function diverge(w, o) {
    const rowH = 26, rightW = w < 420 ? 0 : 112, labW = labelCol(o.rows, w, 0.34), pad = 44, top = rightW ? 18 : 4;
    const x0 = labW + pad, x1 = w - rightW - pad, mid = (x0 + x1) / 2, half = (x1 - x0) / 2, H = top + o.rows.length * rowH;
    let s = rightW ? '<text class="ax" x="' + (w - rightW + 4) + '" y="10">mean scores</text>' : '';
    [-1, -0.5, 0.5, 1].forEach(t => {
      s += '<line class="grid" x1="' + (mid + t * half) + '" x2="' + (mid + t * half) + '" y1="' + (top - 4) + '" y2="' + H + '"/>';
      s += '<text class="ax" text-anchor="middle" x="' + (mid + t * half) + '" y="' + (H + 15) + '">' + minus((t > 0 ? '+' : '') + t) + '</text>';
    });
    s += '<text class="ax" text-anchor="middle" x="' + mid + '" y="' + (H + 15) + '">0</text>';
    o.rows.forEach((r, i) => {
      const y = top + i * rowH, bh = 14, len = Math.abs(r.v) * half, pos = r.v >= 0;
      s += rowLabel(r, labW, y + bh / 2, labW);
      if (len >= 1) s += '<path d="' + (pos ? barR(mid, y, len, bh) : barL(mid, y, len, bh)) + '" fill="' + (pos ? S1 : S2) + '"/>';
      s += '<text class="v" text-anchor="' + (pos ? 'start' : 'end') + '" x="' + (mid + (pos ? len + 6 : -len - 6)) + '" y="' + (y + bh / 2 + 4) + '">' + minus((pos ? '+' : '') + r.v.toFixed(2)) + '</text>';
      if (rightW) s += '<text class="sub" x="' + (w - rightW + 4) + '" y="' + (y + bh / 2 + 4) + '">' + esc(r.right) + '</text>';
      s += '<rect x="0" y="' + (y - 5) + '" width="' + w + '" height="' + rowH + '" fill="transparent"' + tip(r.tip) + '/>';
    });
    s += '<line class="axis" x1="' + mid + '" x2="' + mid + '" y1="' + (top - 4) + '" y2="' + H + '"/>';
    return svg(w, H + 22, s);
  }

  /* ---------- tooltip ---------- */
  const tipEl = $('tip');
  function showTip(e) {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tipEl.style.opacity = 0; return; }
    tipEl.textContent = t.getAttribute('data-tip');
    tipEl.style.opacity = 1;
    const r = tipEl.getBoundingClientRect(), x = Math.min(e.clientX + 14, window.innerWidth - r.width - 8), y = e.clientY - r.height - 12;
    tipEl.style.left = Math.max(8, x) + 'px';
    tipEl.style.top = (y < 8 ? e.clientY + 16 : y) + 'px';
  }
  document.addEventListener('pointermove', showTip);
  document.addEventListener('pointerdown', showTip);
  document.addEventListener('scroll', () => { tipEl.style.opacity = 0; }, { passive: true });

  /* =====================================================================
     Figures
     ===================================================================== */

  /* --- battle explorer --- */
  (function explorer() {
    const root = $('explorer'), steps = D.walk.steps, cols = [['finetuned', 'CLM, fine-tuned', S1], ['zeroshot', 'CLM, zero-shot', S2], ['jev', 'Jev', S3]];
    let i = 0;
    const lastActive = (k, side) => { for (let j = k - 1; j >= 0; j--) if (steps[j][side].name) return steps[j][side].name; return 'Its Pokémon'; };
    const mon = (who, m, k, side) => m.name
      ? '<div class="mon"><div class="who">' + who + '</div><b>' + esc(m.name) + '</b><span class="ty">' + esc(m.types) + ' · L' + m.level +
        '</span><div class="hp"><div class="trk"><i style="width:' + m.hp + '%"></i></div>' + m.hp + '%</div></div>'
      : '<div class="mon"><div class="who">' + who + '</div><b>' + esc(lastActive(k, side)) + ' fainted</b><span class="ty">choosing a replacement</span>' +
        '<div class="hp"><div class="trk"><i style="width:0%"></i></div>0%</div></div>';
    function draw() {
      const s = steps[i], names = Object.keys(s.options);
      const order = names.map((n, k) => k).sort((a, b) => Math.max.apply(null, cols.map(c => s.scores[c[0]][b])) - Math.max.apply(null, cols.map(c => s.scores[c[0]][a])));
      const played = names.indexOf(s.chosen);
      let shown = order.slice(0, 6);
      if (shown.indexOf(played) < 0) shown[5] = played;
      const tops = cols.map(c => s.scores[c[0]].indexOf(Math.max.apply(null, s.scores[c[0]])));
      let g = '<div class="hd">' + names.length + ' legal options</div>' + cols.map(c => '<div class="hd"><i style="background:' + c[2] + '"></i>' + c[1] + '</div>').join('');
      shown.forEach(k => {
        g += '<div class="nm' + (k === played ? ' pick' : '') + '"' + tip(s.options[names[k]]) + '>' + esc(names[k]) + '</div>';
        cols.forEach((c, ci) => {
          const v = s.scores[c[0]][k];
          g += '<div class="bar' + (tops[ci] === k ? ' top' : '') + '"><div class="trk"><i style="width:' + (v * 100).toFixed(1) + '%;background:' + c[2] + '"></i></div><span>' + f2(v) + '</span></div>';
        });
      });
      root.innerHTML = '<div class="xp-top"><button type="button" id="xp-prev"' + (i === 0 ? ' disabled' : '') + '>← Back</button>' +
        '<input type="range" id="xp-range" min="0" max="' + (steps.length - 1) + '" value="' + i + '" aria-label="Decision">' +
        '<button type="button" id="xp-next"' + (i === steps.length - 1 ? ' disabled' : '') + '>Next →</button>' +
        '<span class="xp-turn">decision ' + (i + 1) + ' of ' + steps.length + ' · turn ' + s.turn + '</span></div>' +
        '<div class="battle">' + mon('CLM', s.me, i, 'me') + '<div class="vs">vs</div>' + mon('Heuristic bot', s.opp, i, 'opp') + '</div>' +
        '<div class="opts">' + g + '</div>' +
        '<div class="stat-line">' + (s.me.name ? '' : "CLM's Pokémon has just fainted, so every option here is a switch. ") +
        (names.length > shown.length ? (names.length - shown.length) + ' lower-scored options not shown. ' : '') + 'Hover or tap an option to read its text.</div>' +
        '<details class="raw"><summary>The state text all three players read</summary><pre>' + esc(s.state) + '</pre></details>';
      $('xp-prev').onclick = () => { i--; draw(); };
      $('xp-next').onclick = () => { i++; draw(); };
      $('xp-range').oninput = e => { i = +e.target.value; draw(); $('xp-range').focus(); };
    }
    draw();
  })();

  /* --- Showdown headline --- */
  const HEAD = [
    { label: 'CLM, fine-tuned', vals: [0.675, 0.600], notes: ['270 of 400 games', '240 of 400 games'] },
    { label: 'DeepSeek V4.1 Flash', vals: [0.665, 0.58], notes: ['7,378 of 11,100 games', '58 of 100 games'] },
    { label: 'Jev', vals: [0.62, 0.53], notes: ['247 of 400 games', '53 of 100 games'] },
    { label: 'Qwen3.8-27B', vals: [0.59, 0.39], notes: ['590 of 1,000 games', '39 of 100 games'] },
    { label: 'CLM, zero-shot', vals: [0, 0], notes: ['0 of 100 games', '0 of 100 games'] }];
  const HINTS = [{ name: 'With hints', color: S1 }, { name: 'Without hints', color: S2 }];
  legend('lg-head', HINTS);
  mount('ch-head', w => hbar(w, { rows: HEAD, series: HINTS, max: 0.8, fmt: fx }),
    { head: ['Player', 'With hints', 'Games', 'Without hints', 'Games'], rows: HEAD.map(r => [r.label, f3(r.vals[0]), r.notes[0], f3(r.vals[1]), r.notes[1]]) });

  /* --- generalisation: [human decisions trained on, wins, games], one-step CLM without hints --- */
  const GEN = [{ name: 'Gen 9, the training format', end: 'Gen 9', color: S1, raw: [[10033, 71, 200], [50003, 91, 200], [192227, 103, 200]] },
    { name: 'Gen 8, never trained on', end: 'Gen 8', color: S2, raw: [[10033, 27, 200], [50003, 46, 200], [192227, 57, 200]] },
    { name: 'Against Foul Play, never seen', end: 'Foul Play', color: S3, raw: [[10033, 4, 100], [50003, 10, 100], [192227, 13, 100]] }];
  GEN.forEach(s => { s.pts = s.raw.map(p => [p[0], p[1] / p[2], s.name + '\n' + p[0].toLocaleString('en-US') + ' decisions: ' + p[1] + ' of ' + p[2] + ' games = ' + f3(p[1] / p[2])]); });
  legend('lg-gen', GEN.map(s => ({ name: s.name, color: s.color })));
  mount('ch-gen', w => line(w, { series: GEN.map(s => Object.assign({}, s, { end: w > 340 ? s.end : null })), xlog: true, xdom: [8000, 240000], ydom: [0, 0.6],
    xticks: [10033, 50003, 192227], xfmt: v => Math.round(v / 1000) + 'k', yticks: [0, 0.2, 0.4, 0.6], yfmt: v => v.toFixed(1), h: 250, R: w > 340 ? 70 : 14, xlabel: 'human decisions trained on' }),
    { head: ['Test', 'Decisions trained on', 'Wins', 'Games', 'Win rate'], rows: [].concat.apply([], GEN.map(s => s.raw.map(p => [s.name, p[0].toLocaleString('en-US'), p[1], p[2], f3(p[1] / p[2])]))) });

  /* --- speed against strength, with the Pareto frontier: [name, ms, wins, games, kind, label, anchor, dy] --- */
  const PAR = {
    h: [['CLM best: human strategy head + DeepSeek move head', 61, 270, 400, 'clm', 'CLM best', 'start', -9],
      ['CLM two-stage, Jev + Qwen data', 61, 269, 400, 'clm'],
      ['CLM one step, original options', 172, 509, 800, 'clm'],
      ['Jev (API from a laptop; 261 ms from the GPU machine)', 101, 247, 400, 'llm', 'Jev', 'end', 17],
      ['Qwen3.8-27B (FP8, server time)', 427, 590, 1000, 'llm', 'Qwen3.8-27B', 'start', 4],
      ['DeepSeek V4.1 Flash, no reasoning', 1110, 7378, 11100, 'llm', 'DeepSeek', 'start', 16],
      ['DeepSeek V4.1 Flash, low reasoning', 15900, 55, 100, 'llm', 'DeepSeek, reasoning', 'end', 18]],
    p: [['CLM best: two-stage, human data', 58, 240, 400, 'clm', 'CLM best', 'start', -9],
      ['CLM, DeepSeek-taught', 57, 227, 400, 'clm'],
      ['CLM one step, human data', 159, 103, 200, 'clm', 'CLM one step', 'start', 16],
      ['Jev (API from a laptop; 261 ms from the GPU machine)', 101, 53, 100, 'llm', 'Jev', 'start', -8],
      ['Qwen3.8-27B (FP8, server time)', 427, 39, 100, 'llm', 'Qwen3.8-27B', 'start', 4],
      ['DeepSeek V4.1 Flash, no reasoning', 1110, 58, 100, 'llm', 'DeepSeek', 'start', 4]] };
  const ms = v => v >= 1000 ? (v / 1000).toFixed(1) + ' s' : v + ' ms';
  function pareto(w, pts) {
    const h = 260, L = 38, R = 14, T = 12, B = 40, lx0 = Math.log10(30), lx1 = Math.log10(30000), y0 = 0.3, y1 = 0.8;
    const X = v => L + (Math.log10(v) - lx0) / (lx1 - lx0) * (w - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (h - T - B);
    let s = '';
    [0.3, 0.4, 0.5, 0.6, 0.7, 0.8].forEach(t => {
      s += '<line class="grid" x1="' + L + '" x2="' + (w - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/>';
      s += '<text class="ax" text-anchor="end" x="' + (L - 6) + '" y="' + (Y(t) + 4) + '">' + t.toFixed(1) + '</text>';
    });
    [[50, '50 ms'], [300, '0.3 s'], [3000, '3 s'], [30000, '30 s']].forEach(t => {
      s += '<text class="ax" text-anchor="' + (t[0] === 30000 ? 'end' : 'middle') + '" x="' + X(t[0]) + '" y="' + (h - B + 15) + '">' + t[1] + '</text>'; });
    s += '<text class="ax" text-anchor="middle" x="' + (L + (w - L - R) / 2) + '" y="' + (h - 5) + '">median time per decision (log scale)</text>';
    // frontier: by increasing time, keep each player that beats every faster one
    let best = -1, dpath = '', lastY = 0;
    pts.slice().sort((a, b) => a[1] - b[1]).forEach(q => { const r = q[2] / q[3]; if (r > best) { dpath += (best < 0 ? 'M' + X(q[1]) + ' ' + Y(r) : ' H' + X(q[1]) + ' V' + Y(r)); best = r; lastY = Y(r); } });
    s += '<path d="' + dpath + ' H' + (w - R) + '" fill="none" stroke="var(--fg-3)" stroke-width="1.5"/>';
    s += '<text class="ax halo" text-anchor="end" x="' + (w - R - 2) + '" y="' + (lastY - 6) + '">Pareto frontier</text>';
    pts.forEach(q => {
      const cx = X(q[1]), cy = Y(q[2] / q[3]), col = q[4] === 'clm' ? S1 : S2;
      s += q[4] === 'clm' ? '<circle cx="' + cx + '" cy="' + cy + '" r="5" fill="' + col + '" stroke="var(--card)" stroke-width="2"/>'
        : '<rect x="' + (cx - 4.5) + '" y="' + (cy - 4.5) + '" width="9" height="9" transform="rotate(45 ' + cx + ' ' + cy + ')" fill="' + col + '" stroke="var(--card)" stroke-width="2"/>';
    });
    pts.forEach(q => {
      const cx = X(q[1]), cy = Y(q[2] / q[3]);
      if (q[5]) s += '<text class="lab halo" text-anchor="' + q[6] + '" x="' + (cx + (q[6] === 'end' ? -9 : 9)) + '" y="' + (cy + q[7]) + '">' + esc(q[5]) + '</text>';
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="12" fill="transparent"' + tip(q[0] + '\n' + q[2].toLocaleString('en-US') + ' of ' + q[3].toLocaleString('en-US') + ' games = ' + f3(q[2] / q[3]) + '\n' + ms(q[1]) + ' per decision') + '/>';
    });
    return svg(w, h, s);
  }
  $('lg-pareto').innerHTML = '<span><i class="dot" style="background:' + S1 + '"></i>CLM, fine-tuned (circles)</span><span><i style="background:' + S2 + ';transform:rotate(45deg) scale(.8)"></i>LLM players (diamonds)</span>' +
    '<span><i style="background:var(--fg-3);height:2px;width:18px;vertical-align:3px"></i>Pareto frontier: no other player is both faster and stronger</span>';
  const parTable = k => PAR[k].map(q => [q[0], ms(q[1]), q[2].toLocaleString('en-US') + ' of ' + q[3].toLocaleString('en-US'), f3(q[2] / q[3])]);
  mount('ch-par-h', w => pareto(w, PAR.h), { head: ['Player, with hints', 'Time per decision', 'Wins', 'Win rate'], rows: parTable('h') });
  mount('ch-par-p', w => pareto(w, PAR.p), { head: ['Player, without hints', 'Time per decision', 'Wins', 'Win rate'], rows: parTable('p') });

  /* --- win rate against training battles (wins, games) --- */
  const DATA = [
    { name: "DeepSeek's wins, with hints", end: 'DeepSeek data', color: S1, raw: [[100, 115, 200], [100, 108, 200], [300, 117, 200], [300, 120, 200], [1000, 127, 200], [3000, 133, 200], [4292, 277, 400], [10000, 142, 200], [12234, 1754, 2600]] },
    { name: 'Human ladder wins, no hints', end: 'human data', color: S2, raw: [[100, 53, 200], [100, 68, 200], [300, 86, 200], [300, 91, 200], [1000, 98, 200], [3000, 119, 200], [6122, 238, 400], [10000, 135, 200], [22772, 122, 200]] }];
  DATA.forEach(s => {
    s.pts = s.raw.map(p => [p[0], p[1] / p[2], s.name + '\n' + p[0].toLocaleString('en-US') + ' battles: ' + p[1].toLocaleString('en-US') + ' of ' + p[2].toLocaleString('en-US') + ' = ' + f3(p[1] / p[2])]);
    const by = {};
    s.raw.forEach(p => { (by[p[0]] = by[p[0]] || []).push(p[1] / p[2]); });
    s.linePts = Object.keys(by).map(Number).sort((a, b) => a - b).map(x => [x, mean(by[x])]);
  });
  legend('lg-data', DATA.map(s => ({ name: s.name, color: s.color })));
  mount('ch-data', w => line(w, { series: DATA.map(s => Object.assign({}, s, { end: w > 520 ? s.end : null })), xlog: true, xdom: [80, 30000], ydom: [0.2, 0.8],
    xticks: [100, 300, 1000, 3000, 10000], yticks: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], yfmt: v => v.toFixed(1), h: 290, R: w > 520 ? 104 : 14,
    xlabel: 'winning battles trained on', refs: [{ y: 0.665, label: 'DeepSeek itself, with hints: 0.665' }] }),
    { head: ['Teacher', 'Training battles', 'Wins', 'Games', 'Win rate'], rows: [].concat.apply([], DATA.map(s => s.raw.map(p => [s.name, p[0].toLocaleString('en-US'), p[1], p[2], f3(p[1] / p[2])]))) });

  /* --- what moved the win rate --- */
  const MOVED = [
    { label: 'Cross-entropy in place of InfoNCE', a: 0.29, b: 0.48, note: 'no hints, three seeds each' },
    { label: 'Hints in the text', a: 0.49, b: 0.57, note: 'same recipe' },
    { label: 'Legal worse moves as negatives', a: 0.571, b: 0.636, note: 'with hints, four seeds; the gain came from no longer counting close calls as wrong' },
    { label: 'DeepSeek as the teacher in place of Jev and Qwen', a: 0.571, b: 0.625, note: 'with hints; 8,300 decisions against 9,800; not significant on its own' },
    { label: 'Choosing a strategy first, then a move', a: 0.636, b: 0.67, note: 'with hints; 509 of 800 games before, 269 of 400 after' },
    { label: 'The same strategy step for Jev', a: 0.62, b: 0.43, note: '247 of 400 games before, 85 of 200 after' },
    { label: 'DeepSeek decides the closest 20% of moves', a: 0.665, b: 0.706, note: 'CLM alone won 665 of 1,000 games, with DeepSeek 706; p ≈ 0.05' },
    { label: 'Impossible actions as negatives', a: 0.53, b: 0.44, note: 'CLM stopped using Terastallization' }];
  /* --- server time per decision, ms: [with hints, without hints] --- */
  const LAT = [{ label: 'Option texts written fresh each turn', vals: [166, 153] }, { label: 'Every action embedded in advance', vals: [56, 52] },
    { label: 'Strategy first, every move embedded in advance', vals: [56, 53] }];
  legend('lg-lat', [{ name: 'With hints', color: S1 }, { name: 'Without hints', color: S2 }]);
  mount('ch-lat', w => hbar(w, { rows: LAT, series: [{ name: 'With hints', color: S1 }, { name: 'Without hints', color: S2 }], max: 190, fmt: v => v + ' ms', share: 0.44, rowGap: 18 }),
    { head: ['CLM player', 'With hints', 'Without hints'], rows: LAT.map(r => [r.label, r.vals[0] + ' ms', r.vals[1] + ' ms']) });
  legend('lg-moved', [{ name: 'Before', color: MUTED, dot: true }, { name: 'After', color: S1, dot: true }]);
  mount('ch-moved', w => dumbbell(w, { rows: MOVED, names: ['Before', 'After'], colors: [MUTED, S1], domain: [0.2, 0.8], ticks: [0.2, 0.4, 0.6, 0.8],
    tickFmt: v => v.toFixed(1), fmt: fx, share: 0.42, rowH: 34, rightW: 112 }),
    { head: ['Change', 'Before', 'After', 'Note'], rows: MOVED.map(r => [r.label, r.a, r.b, r.note]) });

  const LOSS = [['Cross-entropy over own options', 0.53, 1.33, 1.13], ['InfoNCE, own options + backward term', 0.40, 2.30, 2.40],
    ['InfoNCE, batch negatives, forward only', 0.31, 1.10, 1.50], ["InfoNCE, CLM's own loss", 0.26, 2.07, 2.03]];
  mount('ch-loss-a', w => hbar(w, { rows: LOSS.map(r => ({ label: r[0], vals: [r[1]] })), series: [{ name: 'Showdown win rate', color: S1 }], max: 0.7, fmt: f2, share: 0.5, rowGap: 18 }));
  mount('ch-loss-b', w => hbar(w, { rows: LOSS.map(r => ({ label: r[0], vals: [(r[2] + r[3]) / 2], notes: ['two seeds: ' + r[2] + ' and ' + r[3]] })), series: [{ name: 'FireRed rooms', color: S1 }], max: 3, fmt: f2, share: 0.5, rowGap: 18 }),
    { head: ['Loss', 'Showdown win rate', 'FireRed rooms, seed 1', 'FireRed rooms, seed 2'], rows: LOSS.map(r => [r[0], f2(r[1]), f2(r[2]), f2(r[3])]) });

  /* --- FireRed --- */
  const ROOMS = { lorelei: 'Lorelei', bruno: 'Bruno', agatha: 'Agatha', lance: 'Lance', champion: 'the Champion' };
  $('shots').innerHTML = D.firered.map(f => '<figure><img loading="lazy" width="960" height="640" src="' + f.img + '" alt="FireRed battle against ' + ROOMS[f.room] + ', turn ' + f.turn + '">' +
    '<figcaption>Against ' + ROOMS[f.room] + ', turn ' + f.turn + ': <b>' + esc(f.choice) + '</b> ' + f2(f.top[0][1]) + (f.top[1][1] >= 0.01 ? ', then ' + esc(f.top[1][0]) + ' ' + f2(f.top[1][1]) : '') + '</figcaption></figure>').join('');

  const FR = [['CLM, co-trained with the Showdown family', 3.67, S1], ['Qwen3.8-27B', 3.47, S2], ['Jev', 3.27, S2], ['CLM, FireRed practice data only', 2.90, S1],
    ['CLM, single trainer battles only', 2.05, S1], ['CLM, zero-shot', 0.90, S1]];
  legend('lg-rooms', [{ name: 'CLM', color: S1 }, { name: 'LLMs', color: S2 }]);
  mount('ch-rooms', w => hbar(w, { rows: FR.map(r => ({ label: r[0], vals: [r[1]], colors: [r[2]] })), series: [{ name: 'Rooms cleared', color: S1 }], max: 5, fmt: f2, share: 0.5, rowGap: 14 }),
    { head: ['Player', 'Rooms cleared of 5'], rows: FR.map(r => [r[0], f2(r[1])]) });

  const SEARCH = [{ label: 'CLM, fine-tuned', vals: [0.675, 49 / 400], notes: ['', '49 of 400 games'] }, { label: 'DeepSeek V4.1 Flash', vals: [0.665, 123 / 998], notes: ['7,378 of 11,100 games', '123 of 998 games'] }];
  const OPP = [{ name: 'Against the heuristic bot', color: S1 }, { name: 'Against Foul Play (search)', color: S2 }];
  legend('lg-search', OPP);
  mount('ch-search', w => hbar(w, { rows: SEARCH, series: OPP, max: 0.8, fmt: v => v < 0.2 ? f2(v) : fx(v), rowGap: 22 }),
    { head: ['Player', 'Against the heuristic bot', 'Against Foul Play'], rows: SEARCH.map(r => [r.label, f3(r.vals[0]), f3(r.vals[1])]) });

  /* --- families --- */
  const FAM = [['Pokémon Gen 4', [93, 94, 90], [121, 103, 106], 200], ['Pokémon Gen 7', [94, 97, 89], [101, 97, 110], 200], ['Battle Factory', [99, 88, 107], [122, 106, 106], 200],
    ['GoToLocal', [54, 62, 47], [71, 69, 72], 100], ['PickupLoc', [31, 28, 29], [48, 53, 50], 100], ['GoTo', [33, 31, 27], [41, 43, 41], 100], ['SynthLoc', [28, 34, 31], [42, 41, 40], 100]]
    .map(r => ({ label: r[0], as: r[1].map(v => v / r[3]), bs: r[2].map(v => v / r[3]), a: mean(r[1]) / r[3], b: mean(r[2]) / r[3],
      note: 'wins of ' + r[3] + ' by seed: ' + r[1].join(', ') + ' against ' + r[2].join(', ') }));
  const FS = [{ name: 'Specialist (one game)', color: S2, dot: true }, { name: 'Family model', color: S1, dot: true }];
  legend('lg-fam', FS);
  mount('ch-fam', w => dumbbell(w, { rows: FAM, names: ['Specialist', 'Family'], colors: [S2, S1], domain: [0.2, 0.8], ticks: [0.2, 0.4, 0.6, 0.8], tickFmt: v => v.toFixed(1), fmt: f2, rowH: 32, rightW: w < 380 ? 0 : 92, sep: ' vs ' }),
    { head: ['Target', 'Specialist (mean)', 'Family (mean)', 'By seed'], rows: FAM.map(r => [r.label, f3(r.a), f3(r.b), r.note]) });

  const EQ = [['Pokémon Gen 4', 0.58, 0.55, '3,000 battles each'], ['Pokémon Gen 7', 0.495, 0.51, '3,000 battles each'], ['GoToLocal', 0.78, 0.71, '4,800 episodes each'],
    ['PickupLoc', 0.75, 0.50, '4,800 episodes each'], ['GoTo', 0.53, 0.42, '4,800 episodes each'], ['SynthLoc', 0.455, 0.41, '4,800 episodes each']]
    .map(r => ({ label: r[0], a: r[1], b: r[2], note: r[3] }));
  legend('lg-eq', [{ name: "Specialist, given the family's total", color: S2, dot: true }, { name: 'Family model', color: S1, dot: true }]);
  mount('ch-eq', w => dumbbell(w, { rows: EQ, names: ['Specialist', 'Family'], colors: [S2, S1], domain: [0.2, 0.8], ticks: [0.2, 0.4, 0.6, 0.8], tickFmt: v => v.toFixed(1), fmt: f2, rowH: 32, rightW: w < 380 ? 0 : 92, sep: ' vs ' }),
    { head: ['Target', "Specialist with the family's total", 'Family', 'Data'], rows: EQ.map(r => [r.label, f3(r.a), f3(r.b), r.note]) });

  const MEM = [['GoToRedBallGrey', 79, 82, 78], ['GoToRedBall', 75, 85, 84], ['GoToObj', 93, 99, 98], ['GoToLocal', 71, 81, 82], ['PickupLoc', 48, 62, 69], ['PutNextLocal', 10, 20, 16],
    ['OpenRedDoor', 98, 98, 98], ['GoToDoor', 73, 75, 76], ['OpenDoor', 73, 69, 70], ['UnlockLocal', 63, 68, 68], ['UnlockPickup', 60, 82, 74], ['KeyCorridorS3R1', 0, 100, 100],
    ['KeyCorridorS3R2', 23, 71, 75], ['GoTo', 41, 45, 42], ['SynthLoc', 42, 47, 48], ['BossLevel', 19, 23, 23]]
    .map(r => ({ label: r[0], a: r[1] / 100, b: (r[2] + r[3]) / 200, bs: [r[2] / 100, r[3] / 100], note: 'memory seeds: ' + r[2] + ' and ' + r[3] + ' of 100' }))
    .sort((x, y) => (y.b - y.a) - (x.b - x.a));
  legend('lg-mem', [{ name: 'Current view only', color: MUTED, dot: true }, { name: 'With a memory paragraph (mean of two seeds)', color: S1, dot: true }]);
  mount('ch-mem', w => dumbbell(w, { rows: MEM, names: ['No memory', 'Memory'], colors: [MUTED, S1], domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], tickFmt: v => v, fmt: f2, rowH: 24, rightW: w < 380 ? 0 : 92 }),
    { head: ['Level', 'No memory', 'Memory (mean)', 'Seeds'], rows: MEM.map(r => [r.label, f2(r.a), f3(r.b), r.note]) });

  /* --- token-level head --- */
  const TOK = [{ label: 'BabyAI', vals: [0.711, 0.528], notes: ['+18.3 points, p < 10⁻⁸⁰', ''] }, { label: 'MiniGrid', vals: [0.703, 0.590], notes: ['+11.3 points, p < 10⁻⁸⁰', ''] },
    { label: 'Pokémon, with hints', vals: [0.708, 0.678], notes: ['+3.0 points, corrected p = 0.051', ''] }, { label: 'Pokémon, plain text', vals: [0.658, 0.606], notes: ['+5.1 points, p ≈ 0.003; exploratory', ''] }];
  const HEADS = [{ name: 'Token-level head', color: S2 }, { name: 'CLM (one vector)', color: S1 }];   // CLM stays blue on every chart
  legend('lg-tok', HEADS);
  mount('ch-tok', w => hbar(w, { rows: TOK, series: HEADS, max: 0.85, fmt: f3, rowGap: 18 }),
    { head: ['Task', 'Token-level head', 'CLM', 'Difference'], rows: TOK.map(r => [r.label, f3(r.vals[0]), f3(r.vals[1]), r.notes[0]]) });
  const SKILL = [{ label: 'Add up numbers', vals: [0.905, 0.736], chance: 0.50 }, { label: 'Match options to state facts', vals: [0.644, 0.567], chance: 0.36 },
    { label: 'Recall one stated fact', vals: [0.244, 0.897], chance: 0.25 }, { label: 'Chain two facts', vals: [0.229, 0.179], chance: 0.22 }];
  SKILL.forEach(r => { r.notes = ['chance ' + f2(r.chance), 'chance ' + f2(r.chance)]; });
  legend('lg-skill', HEADS);
  mount('ch-skill', w => hbar(w, { rows: SKILL, series: HEADS, max: 1.05, fmt: f3, rowGap: 20, share: 0.46 }),
    { head: ['Skill test', 'Token-level head', 'CLM', 'Chance'], rows: SKILL.map(r => [r.label, f3(r.vals[0]), f3(r.vals[1]), f2(r.chance)]) });

  /* --- scaling --- */
  const SC = {
    pkm: { x: [30, 100, 300, 1000, 3000], tok: [0.502, 0.452, 0.419, 0.376, 0.344], clm: [0.592, 0.53, 0.461, 0.433, 0.406], xdom: [22, 4200], ydom: [0.3, 0.65], yt: [0.3, 0.4, 0.5, 0.6], xt: [30, 100, 300, 1000, 3000] },
    baby: { x: [160, 480, 1600, 4800], tok: [0.231, 0.178, 0.138, 0.122], clm: [0.246, 0.225, 0.193, 0.17], xdom: [120, 6500], ydom: [0.1, 0.3], yt: [0.1, 0.15, 0.2, 0.3], xt: [160, 480, 1600, 4800] },
    mini: { x: [200, 600, 2000], tok: [0.091, 0.058, 0.046], clm: [0.177, 0.133, 0.077], xdom: [150, 2700], ydom: [0.04, 0.2], yt: [0.05, 0.1, 0.2], xt: [200, 600, 2000] } };
  legend('lg-scale', [{ name: 'CLM (one vector)', color: S1 }, { name: 'Token-level head', color: S2 }, { name: 'Thin line: power-law fit', color: MUTED }]);
  [['ch-sc-pkm', 'pkm', 'battles'], ['ch-sc-baby', 'baby', 'episodes'], ['ch-sc-mini', 'mini', 'episodes']].forEach(c => {
    const g = SC[c[1]], mk = (name, ys, color) => ({ name, color, fit: true, pts: g.x.map((x, i) => [x, ys[i], name + '\n' + x.toLocaleString('en-US') + ' ' + c[2] + ': error ' + f3(ys[i])]) });
    mount(c[0], w => line(w, { series: [mk('CLM', g.clm, S1), mk('Token-level head', g.tok, S2)], xlog: true, ylog: true, xdom: g.xdom, ydom: g.ydom, xticks: g.xt, yticks: g.yt, h: 220, L: 36 }),
      { head: ['Training ' + c[2], 'CLM error', 'Token-level error'], rows: g.x.map((x, i) => [x.toLocaleString('en-US'), f3(g.clm[i]), f3(g.tok[i])]) });
  });
  const LAY = [[1, 0.394], [2, 0.381], [4, 0.375], [8, 0.368], [16, 0.374], [36, 0.367]];
  mount('ch-layers', w => line(w, { series: [{ name: 'CLM', color: S1, pts: LAY.map(p => [p[0], p[1], p[0] + ' layer' + (p[0] > 1 ? 's' : '') + ' read: error ' + f3(p[1])]) }], xlog: true, xdom: [0.85, 44], ydom: [0.3, 0.45],
    xticks: [1, 2, 4, 8, 16, 36], yticks: [0.3, 0.35, 0.4, 0.45], h: 220, xlabel: 'encoder layers read (log scale)' }),
    { head: ['Layers read', 'Error'], rows: LAY.map(p => [p[0], f3(p[1])]) });
  const DEP = { plain: [[2, 0.398], [3, 0.407], [4, 0.409], [6, 0.409], [8, 0.411], [12, 0.607], [16, 0.657]], res: [[4, 0.41], [8, 0.404], [16, 0.405]] };
  legend('lg-depth', [{ name: 'Plain stack', color: S2 }, { name: 'With residual connections', color: S1 }]);
  mount('ch-depth', w => line(w, { series: [{ name: 'Plain stack', color: S2, pts: DEP.plain.map(p => [p[0], p[1], 'Plain, ' + p[0] + ' layers: error ' + f3(p[1])]) },
    { name: 'Residual', color: S1, pts: DEP.res.map(p => [p[0], p[1], 'Residual, ' + p[0] + ' layers: error ' + f3(p[1])]) }], xdom: [1, 17], ydom: [0.3, 0.7],
    xticks: [2, 4, 6, 8, 12, 16], yticks: [0.3, 0.4, 0.5, 0.6, 0.7], yfmt: v => v.toFixed(1), h: 220, xlabel: 'layers in the head' }),
    { head: ['Head depth', 'Plain', 'Residual'], rows: DEP.plain.map(p => { const r = DEP.res.filter(q => q[0] === p[0])[0]; return [p[0], f3(p[1]), r ? f3(r[1]) : 'n/a']; }) });

  /* --- Atari: [game, name, random, teacher] and per test [delta, mean first arm, mean second arm] --- */
  const GAMES = [['Pong', 'Pong', -20.5, 20.9], ['Breakout', 'Breakout', 1.43, 801.8], ['SpaceInvaders', 'Space Invaders', 206.33, 40417], ['Asteroids', 'Asteroids', 818, 13177], ['Freeway', 'Freeway', 0, 34],
    ['Boxing', 'Boxing', 1.47, 100], ['Seaquest', 'Seaquest', 77.33, 1840], ['MsPacman', 'Ms. Pac-Man', 270.33, 3979], ['Tennis', 'Tennis', -23.97, 20.8], ['Bowling', 'Bowling', 22.77, 49]];
  const TESTS = {
    dagger: { btn: 'One DAgger round', arms: ['after DAgger', 'before'], stat: 'Mean δ <b>+0.38</b> · ahead in <b>8 of 10</b> games · <b>p = 0.014</b>',
      cap: 'The model after one DAgger round against the model it started from (400 teacher episodes per game). The only significant result of the three.',
      per: { Pong: [0.207, -19.667, -20.867], Breakout: [0.043, 49, 41], SpaceInvaders: [-0.043, 309.5, 326.667], Asteroids: [1, 376.333, 144], Freeway: [-0.096, 22.733, 23.167], Boxing: [0.857, 2.533, -12.533],
        Seaquest: [0.177, 233.333, 214.667], MsPacman: [0.307, 1759.333, 1273.667], Tennis: [0.549, -17.767, -19.8], Bowling: [0.8, 71.9, 0] } },
    family: { btn: 'Family against specialist', arms: ['family', 'specialist'], stat: 'Mean δ <b>+0.29</b> · ahead in <b>9 of 10</b> games · <b>p = 0.08</b> after correcting for three data sizes',
      cap: 'One model trained on all ten games against ten per-game models, 400 teacher episodes per game. Ahead at every data size we tried (10, 100 and 400 episodes) and never significantly. Ahead here is by δ, which compares episodes by rank. In two of those nine games, Space Invaders and Ms. Pac-Man, the family model\'s mean score is still lower.',
      per: { Pong: [0.033, -20.8, -20.867], Breakout: [-0.08, 36.367, 41], SpaceInvaders: [0.006, 314.5, 326.667], Asteroids: [0.833, 353.333, 144], Freeway: [0.003, 23.233, 23.167], Boxing: [0.611, 1.7, -12.533],
        Seaquest: [0.149, 234, 214.667], MsPacman: [0.047, 1151.667, 1273.667], Tennis: [0.333, -18.667, -19.8], Bowling: [1, 103.033, 0] } },
    sampled: { btn: 'Sampling against top choice', arms: ['sampled', 'top choice'], stat: 'Mean δ <b>+0.10</b> · ahead in <b>5 of 10</b> games · <b>p = 0.63</b>',
      cap: 'Sampling an action from the scores, against always taking the highest. It rescues games where a head collapsed onto one action (Asteroids, Bowling) and costs points where the top choice was already good (Breakout).',
      per: { Pong: [0.547, -19.833, -20.867], Breakout: [-0.817, 13.233, 41], SpaceInvaders: [-0.334, 210.667, 326.667], Asteroids: [1, 1756.667, 144], Freeway: [-0.522, 21.067, 23.167], Boxing: [0.793, -1.733, -12.533],
        Seaquest: [0.183, 232.667, 214.667], MsPacman: [-0.024, 1175, 1273.667], Tennis: [-0.779, -21.567, -19.8], Bowling: [1, 27.333, 0] } } };

  const dg = TESTS.dagger.per;
  $('gallery').innerHTML = GAMES.map(g => '<figure><img loading="lazy" width="320" height="420" src="img/atari/' + g[0] + '.png" alt="' + g[1] + ' screen">' +
    '<figcaption><b>' + g[1] + '</b><span class="sc">CLM ' + minus(num(dg[g[0]][2])) + ' → ' + minus(num(dg[g[0]][1])) + '</span><span class="sc">teacher ' + minus(num(g[3])) + '</span></figcaption></figure>').join('');

  const at = D.atariText;
  $('reads').innerHTML = '<img loading="lazy" width="320" height="420" src="img/atari/Pong.png" alt="Pong screen"><pre>' + esc(at.state).replace(/^(Atari Pong\.)/, '<b>$1</b>') +
    '\n\n<b>Options</b>\n' + Object.keys(at.options).map(k => '- ' + esc(at.options[k])).join('\n') + '</pre>';

  const NORM = GAMES.map(g => { const n = v => (v - g[2]) / (g[3] - g[2]); return { label: g[1], a: n(dg[g[0]][2]), b: n(dg[g[0]][1]),
    note: 'scores: ' + num(dg[g[0]][2]) + ' → ' + num(dg[g[0]][1]) + '; random ' + num(g[2]) + ', teacher ' + num(g[3]) }; });
  legend('lg-norm', [{ name: 'CLM, 400 teacher episodes', color: MUTED, dot: true }, { name: 'After one DAgger round', color: S1, dot: true }]);
  mount('ch-norm', w => dumbbell(w, { rows: NORM, names: ['CLM', 'After DAgger'], colors: [MUTED, S1], domain: [-1, 2], ticks: [-1, -0.5, 0.5, 1.5, 2], refs: [{ v: 0, label: 'random' }, { v: 1, label: 'teacher' }],
    fmt: f2, rowH: 26, rightW: w < 380 ? 0 : 104 }),
    { head: ['Game', 'CLM', 'After DAgger', 'Raw scores'], rows: NORM.map(r => [r.label, f3(r.a), f3(r.b), r.note]) });

  let test = 'dagger';
  const seg = $('seg-atari');
  seg.innerHTML = Object.keys(TESTS).map(k => '<button type="button" data-k="' + k + '">' + TESTS[k].btn + '</button>').join('');
  function setTest(k) {
    test = k;
    seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
    $('atari-stat').innerHTML = TESTS[k].stat;
    $('atari-cap').textContent = TESTS[k].cap;
    legend('lg-delta', [{ name: TESTS[k].arms[0] + ' ahead', color: S1 }, { name: TESTS[k].arms[1] + ' ahead', color: S2 }]);
    renderAll();
  }
  seg.addEventListener('click', e => { if (e.target.dataset.k) setTest(e.target.dataset.k); });
  mount('ch-delta', w => {
    const t = TESTS[test];
    return diverge(w, { rows: GAMES.map(g => { const p = t.per[g[0]]; return { label: g[1], v: p[0], right: minus(num(p[1])) + ' vs ' + minus(num(p[2])),
      tip: g[1] + ': δ ' + (p[0] >= 0 ? '+' : '') + p[0].toFixed(2) + '\nmean score, ' + t.arms[0] + ': ' + num(p[1]) + '\nmean score, ' + t.arms[1] + ': ' + num(p[2]) }; }).sort((a, b) => b.v - a.v) });
  });

  setTest('dagger');

  /* --- looping clips play only while they are on screen, and not at all when the reader asked for less motion --- */
  const clips = document.querySelectorAll('video.loop');
  if (clips.length && 'IntersectionObserver' in window && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { const p = e.target.play(); if (p && p.catch) p.catch(() => {}); } else e.target.pause();
    }), { threshold: 0.4 });
    clips.forEach(v => io.observe(v));
  }

  /* --- open or close every technical-details block --- */
  const allBtn = $('open-all');
  if (allBtn) allBtn.addEventListener('click', () => {
    const open = allBtn.dataset.open !== '1';
    document.querySelectorAll('details.more').forEach(x => { x.open = open; });
    allBtn.dataset.open = open ? '1' : '';
    allBtn.textContent = open ? 'Close all technical details' : 'Open all technical details';
  });
  let timer;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(renderAll, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(renderAll);
})();
