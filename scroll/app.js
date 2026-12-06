/* Safety Scroll: a vertical feed of AI safety papers.
   Data: data/index.json (list) + data/p/<id>.json (one card per paper, see SCHEMA.md). */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const feed = $('#feed');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TOPICS = [
    ['all', 'All'], ['alignment', 'Alignment'], ['interpretability', 'Interpretability'],
    ['security', 'Security'], ['evals', 'Evals'], ['saved', 'Saved'],
  ];
  const TNAME = Object.fromEntries(TOPICS);

  const store = {
    get(k, d) { try { const v = localStorage.getItem('ss:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('ss:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  const S = {
    index: [], list: [], filter: 'all',
    saved: new Set(store.get('saved', [])),
    cards: new Map(), loading: new Map(), reels: new Map(),
    current: null, playing: false,
    rate: store.get('rate', 1.05), voiceURI: store.get('voice', null), autonext: store.get('autonext', true),
    voices: [], voice: null, speechOK: 'speechSynthesis' in window,
  };

  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg>',
    doc: '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;stroke:currentColor;stroke-width:1.9;stroke-linejoin:round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>',
    save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4.2-6 4.2z"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8"/><path d="M5 12v7.5h14V12"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M6 13l6 6 6-6"/></svg>',
    ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>',
    code: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso) {
    const [y, m, d] = (iso || '').split('-').map(Number);
    if (!y) return '';
    const age = (Date.now() - Date.UTC(y, m - 1, d)) / 864e5;
    if (age >= 75) return `${MONTHS[m - 1]} ${y}`;
    return y === new Date().getFullYear() ? `${MONTHS[m - 1]} ${d}` : `${MONTHS[m - 1]} ${d}, ${y}`;
  }
  const fmtNum = (v) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v * 10) / 10) : String(+v.toFixed(2)));
  function byline(p) {
    const a = (p.authors || []).filter((x) => x !== 'et al.');
    const etal = (p.authors || []).includes('et al.') || a.length > 3;
    let s = a.slice(0, 3).join(', ') + (etal ? ' et al.' : '');
    if (p.orgs && p.orgs.length) s += `, ${p.orgs.slice(0, 2).join(' and ')}`;
    return s;
  }
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1800);
  }

  // ------------------------------------------------------------------ boot
  async function init() {
    renderChips();
    bindGlobal();
    initVoices();
    try {
      const r = await fetch('data/index.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      S.index = (await r.json()).papers || [];
    } catch {
      feed.innerHTML = empty('The papers did not load', 'Check your connection, then reload the page.');
      return;
    }
    const want = decodeURIComponent(location.hash.slice(1));
    applyFilter('all', want);
    if (!store.get('hinted', false)) setTimeout(() => { $('#hint').hidden = false; }, 900);
    document.fonts && document.fonts.ready.then(() => S.reels.forEach(fitReel));
  }

  function renderChips() {
    $('#chips').innerHTML = TOPICS.map(([k, label]) =>
      `<button class="chip" data-filter="${k}" aria-pressed="${k === S.filter}"${k !== 'all' && k !== 'saved' ? ` style="--c:var(--t-${k})"` : ''}>${k !== 'all' && k !== 'saved' ? '<i style="color:var(--c)"></i>' : ''}${label}</button>`).join('');
  }

  function empty(title, body) {
    return `<div class="empty"><div><h2>${esc(title)}</h2><p>${esc(body)}</p></div></div>`;
  }

  // ------------------------------------------------------------------ feed
  let io;
  function applyFilter(f, focusId) {
    pause();
    S.filter = f;
    $$('#chips .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === f)));
    S.list = S.index.filter((p) => f === 'all' || (f === 'saved' ? S.saved.has(p.id) : p.topic === f));
    S.reels.clear(); S.current = null;
    if (!S.list.length) {
      feed.innerHTML = f === 'saved'
        ? empty('Nothing saved yet', 'Tap the bookmark under a paper to keep it here.')
        : empty('No papers here yet', 'New papers are added every day. Try another topic.');
      return;
    }
    feed.innerHTML = S.list.map(reelHTML).join('');
    io && io.disconnect();
    io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setCurrent(e.target.dataset.id)),
      { root: feed, threshold: 0.6 });
    $$('.reel', feed).forEach((el) => io.observe(el));
    const idx = Math.max(0, S.list.findIndex((p) => p.id === focusId));
    feed.scrollTop = 0;
    if (idx > 0) feed.children[idx].scrollIntoView({ behavior: 'auto' });
    setCurrent(S.list[idx].id);
  }

  function reelHTML(p) {
    return `<section class="reel" data-id="${esc(p.id)}" aria-label="${esc(p.title)}">
      <div class="stage"><div class="progress">${'<span></span>'.repeat(p.n || 7)}</div><div class="skeleton"></div><div class="caption" hidden></div></div>
      <div class="meta">
        <h2>${esc(p.title)}</h2>
        <p class="by">${esc(byline(p))}</p>
        <div class="actions">
          <button class="pill" data-act="play" aria-label="Play this paper">${ICON.play}<span>Play</span></button>
          <button class="pill ghost" data-act="paper">${ICON.doc}<span>Paper</span></button>
          <span class="spacer"></span>
          <button class="act" data-act="save" aria-pressed="${S.saved.has(p.id)}" aria-label="Save">${ICON.save}</button>
          <button class="act" data-act="share" aria-label="Share">${ICON.share}</button>
        </div>
      </div>
    </section>`;
  }

  function setCurrent(id) {
    if (S.current === id) return;
    S.current = id;
    history.replaceState(null, '', '#' + id);
    const i = S.list.findIndex((p) => p.id === id);
    [i, i + 1, i + 2, i - 1].forEach((j) => S.list[j] && loadCard(S.list[j].id));
    if (S.playing && (!P.reel || P.reel.id !== id)) play(id, 0);
  }

  function loadCard(id) {
    if (S.cards.has(id)) { mount(id); return Promise.resolve(S.cards.get(id)); }
    if (S.loading.has(id)) return S.loading.get(id);
    const pr = fetch(`data/p/${encodeURIComponent(id)}.json`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((c) => { S.cards.set(id, c); mount(id); return c; })
      .catch(() => {
        const el = reelEl(id);
        const sk = el && $('.skeleton', el);
        if (sk) sk.outerHTML = '<div class="deck"><article class="slide"><h3>This paper did not load.</h3><p class="note">Scroll on, or reload the page to try again.</p></article></div>';
      })
      .finally(() => S.loading.delete(id));
    S.loading.set(id, pr);
    return pr;
  }

  const reelEl = (id) => feed.querySelector(`.reel[data-id="${CSS.escape(id)}"]`);

  function mount(id) {
    if (S.reels.has(id)) return;
    const el = reelEl(id), c = S.cards.get(id);
    if (!el || !c) return;
    const stage = $('.stage', el);
    const n = c.slides.length;
    stage.innerHTML = `<div class="progress">${'<span></span>'.repeat(n)}</div>
      <div class="deck" tabindex="-1" aria-roledescription="carousel" aria-label="Explainer slides">${c.slides.map((s, i) => slideHTML(s, i, c)).join('')}</div>
      <div class="caption" hidden aria-hidden="true"></div>`;
    const R = { id, el, card: c, stage, deck: $('.deck', stage), prog: $$('.progress span', stage), cap: $('.caption', stage), i: 0, prog_at: 0 };
    S.reels.set(id, R);
    R.deck.addEventListener('scroll', () => onDeckScroll(R), { passive: true });
    if (store.get('swiped', false)) document.body.classList.add('swiped');
    R.deck.addEventListener('click', (e) => onDeckClick(R, e));
    $$('.eq', R.deck).forEach(renderTex);
    markSlide(R, 0);
    requestAnimationFrame(() => fitReel(R));
  }

  // ------------------------------------------------------------------ slides
  const li = (items) => (items || []).map((x) => `<li>${esc(x)}</li>`).join('');
  const note = (s) => (s.note ? `<p class="note">${esc(s.note)}</p>` : '');

  function slideHTML(s, i, c) {
    const t = s.type;
    let h = '';
    switch (t) {
      case 'cover': {
        const fresh = (Date.now() - Date.parse(c.date)) / 864e5 < 10;
        h = `<div class="tag"><i></i><span>${esc(TNAME[c.topic] || c.topic)}</span><time datetime="${esc(c.date)}">${fmtDate(c.date)}${fresh ? ', new' : ''}</time><span class="swipe" aria-hidden="true">Swipe ${ICON.chev}</span></div>
          <div class="grow"><p class="headline">${esc(s.headline)}</p>${s.sub ? `<p class="sub">${esc(s.sub)}</p>` : ''}</div>
          ${s.stat ? `<div class="stat"><b>${esc(s.stat.value)}</b><span>${esc(s.stat.label)}</span></div>` : ''}`;
        break;
      }
      case 'bullets':
        h = `<h3>${esc(s.title)}</h3><div class="grow"><ul class="list">${li(s.items)}</ul></div>${note(s)}`; break;
      case 'catch':
        h = `<h3>${esc(s.title || 'The catch')}</h3><div class="grow"><ul class="list">${li(s.items)}</ul></div>`; break;
      case 'takeaways':
        h = `<h3>${esc(s.title || 'Takeaways')}</h3><div class="grow"><ul class="list">${li(s.items)}</ul></div>
          <div class="end"><button class="pill" data-act="paper">${ICON.doc}Open the paper</button><button class="pill ghost" data-act="next">Next paper</button></div>`;
        break;
      case 'compare':
        h = `<h3>${esc(s.title)}</h3><div class="cmp">
            <div class="l"><b>${esc(s.left?.label)}</b><ul>${li(s.left?.items)}</ul></div>
            <div class="r"><b>${esc(s.right?.label)}</b><ul>${li(s.right?.items)}</ul></div></div>
          ${s.verdict ? `<p class="verdict">${esc(s.verdict)}</p>` : ''}`;
        break;
      case 'steps':
        h = `<h3>${esc(s.title)}</h3><ol class="steps">${(s.steps || []).map((x) => `<li><div><b>${esc(x.title)}</b><span>${esc(x.text)}</span></div></li>`).join('')}</ol>`;
        break;
      case 'stat':
        h = `<h3>${esc(s.title)}</h3><div class="grow"><div class="big">${esc(s.value)}</div><p class="label">${esc(s.label)}</p></div>${note(s)}`;
        break;
      case 'bars': {
        const vals = (s.items || []).map((x) => +x.value || 0);
        const max = s.max || Math.max(...vals, 0) || 1;
        const unit = s.unit || '';
        h = `<h3>${esc(s.title)}</h3><div class="bars">${(s.items || []).map((x) => {
          const pct = Math.max(1.5, Math.min(100, (100 * (+x.value || 0)) / max));
          return `<div class="bar${x.hi ? ' hi' : ''}"><span class="lab">${esc(x.label)}</span><span class="val">${esc(fmtNum(+x.value || 0))}${esc(unit)}</span><div class="trk"><div class="fill" style="--w:${pct.toFixed(1)}%"></div></div></div>`;
        }).join('')}</div>${note(s)}`;
        break;
      }
      case 'flow':
        h = `<h3>${esc(s.title)}</h3><div class="flow">${(s.nodes || []).map((nd, k) =>
          (k ? `<div class="arrow" aria-hidden="true">${ICON.down}</div>` : '') + `<div class="node ${esc(nd.kind || 'neutral')}">${esc(nd.label)}</div>`).join('')}</div>${note(s)}`;
        break;
      case 'figure':
        h = `<h3>${esc(s.title)}</h3><div class="fig"><img src="${esc(s.src)}" alt="${esc(s.caption)}" loading="lazy" referrerpolicy="no-referrer" decoding="async"></div>
          <figcaption>${esc(s.caption)}${s.credit ? ` ${esc(s.credit)}` : ''}</figcaption>`;
        break;
      case 'quote':
        h = `<blockquote>${esc(s.quote)}</blockquote><cite>${esc(s.who || 'from the paper')}</cite>`; break;
      case 'example':
        h = `<h3>${esc(s.title)}</h3><div class="chat">${(s.turns || []).map((tu) =>
          `<div class="turn ${esc(tu.role)}"><small>${tu.role === 'user' ? 'User' : tu.role === 'model' ? 'Model' : 'Model, thinking'}</small>${esc(tu.text)}</div>`).join('')}</div>
          ${s.paraphrase ? '<p class="para">Paraphrased from the paper</p>' : ''}${note(s)}`;
        break;
      case 'equation':
        h = `<h3>${esc(s.title)}</h3><div class="eq" data-tex="${esc(s.tex)}">${esc(s.tex)}</div>
          ${s.glossary ? `<dl>${s.glossary.map((g) => `<dt class="gt" data-tex="${esc(g.sym)}">${esc(g.sym)}</dt><dd>${esc(g.meaning)}</dd>`).join('')}</dl>` : ''}`;
        break;
      default:
        h = `<h3>${esc(s.title || '')}</h3>`;
    }
    const style = t === 'cover' ? ` style="--tc:var(--t-${esc(c.topic)})"` : '';
    return `<article class="slide s-${esc(t)}" data-i="${i}"${style} aria-label="Slide ${i + 1} of ${c.slides.length}">${h}</article>`;
  }

  // Shrink a slide's type until it fits (all slide text is in em, scaled by --k).
  function fitSlide(sl) {
    let k = 1;
    sl.style.setProperty('--k', '1');
    const over = () => sl.scrollHeight > sl.clientHeight + 1 ||
      [...sl.children].some((ch) => ch.scrollHeight > ch.clientHeight + 2 && getComputedStyle(ch).flexGrow !== '0');
    while (over() && k > 0.6) { k -= 0.05; sl.style.setProperty('--k', k.toFixed(2)); }
  }
  function fitReel(R) { if (R && R.deck) $$('.slide', R.deck).forEach(fitSlide); }
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => S.reels.forEach(fitReel), 150); });

  // KaTeX only loads if a card has an equation.
  let katexP;
  function katex() {
    return (katexP ||= new Promise((res, rej) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
      document.head.append(l);
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js';
      sc.onload = () => res(window.katex); sc.onerror = rej;
      document.head.append(sc);
    }));
  }
  function renderTex(el) {
    const sl = el.closest('.slide');
    katex().then((k) => {
      k.render(el.dataset.tex, el, { throwOnError: false, displayMode: true });
      $$('.gt', sl).forEach((g) => k.render(g.dataset.tex, g, { throwOnError: false }));
      fitSlide(sl);
    }).catch(() => {});
  }

  // Broken figure links fall back to a pointer to the paper.
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName === 'IMG' && img.closest('.fig')) {
      img.closest('.fig').innerHTML = '<p class="missing">This figure could not load. Open the paper to see it.</p>';
    }
  }, true);

  // ------------------------------------------------------------------ slide navigation
  function markSlide(R, i) {
    R.i = i;
    R.prog.forEach((p, k) => {
      p.classList.toggle('done', k < i || (!S.playing && k === i));
      if (k !== i || !S.playing) p.style.removeProperty('--p');
    });
    const sl = R.deck.children[i];
    sl && sl.classList.add('seen');
  }
  function goSlide(R, i, smooth = true) {
    i = Math.max(0, Math.min(R.card.slides.length - 1, i));
    R.auto = Date.now();
    R.deck.scrollTo({ left: i * R.deck.clientWidth, behavior: smooth && !reduced ? 'smooth' : 'auto' });
    markSlide(R, i);
  }
  function onDeckScroll(R) {
    const i = Math.round(R.deck.scrollLeft / Math.max(1, R.deck.clientWidth));
    if (i === R.i) return;
    markSlide(R, i);
    if (i > 0 && !document.body.classList.contains('swiped')) { document.body.classList.add('swiped'); store.set('swiped', true); }
    // a swipe by hand while playing restarts narration on that slide
    if (S.playing && P.reel === R && Date.now() - (R.auto || 0) > 700) play(R.id, i);
  }
  function onDeckClick(R, e) {
    if (e.target.closest('button, a')) return;
    const r = R.deck.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (x < 0.25) step(R, -1);
    else if (x > 0.75) step(R, 1);
  }
  function step(R, d) {
    const i = R.i + d;
    if (i < 0) return;
    if (i >= R.card.slides.length) { nextReel(1); return; }
    if (S.playing && P.reel === R) play(R.id, i); else goSlide(R, i);
  }
  function nextReel(d) {
    const i = S.list.findIndex((p) => p.id === S.current) + d;
    const el = feed.children[i];
    if (el && el.classList.contains('reel')) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  }

  // ------------------------------------------------------------------ narration
  const P = { reel: null, token: 0, timer: null };

  function initVoices() {
    if (!S.speechOK) return;
    const load = () => {
      const vs = speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
      if (!vs.length) return;
      vs.sort((a, b) => voiceScore(b) - voiceScore(a));
      S.voices = vs;
      S.voice = vs.find((v) => v.voiceURI === S.voiceURI) || vs[0];
      $('#voice-select').innerHTML = vs.map((v) =>
        `<option value="${esc(v.voiceURI)}"${v === S.voice ? ' selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('');
    };
    load();
    speechSynthesis.addEventListener?.('voiceschanged', load);
  }
  function voiceScore(v) {
    const n = v.name;
    let s = 0;
    if (/premium|enhanced|natural|neural/i.test(n)) s += 50;
    if (/siri/i.test(n)) s += 40;
    if (/google/i.test(n)) s += 22;
    if (/\b(ava|zoe|samantha|allison|evan|nathan|serena|daniel|karen|moira|aria|jenny|guy|libby|sonia|ryan)\b/i.test(n)) s += 10;
    if (/en[-_]US/i.test(v.lang)) s += 6; else if (/en[-_]GB/i.test(v.lang)) s += 4;
    if (v.localService) s += 2;
    if (/albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox/i.test(n)) s -= 100;
    return s;
  }

  // Split narration into sentences for the speech engine. A sentence ends at . ! or ? only when
  // followed by a space or the end, so decimals (0.53, GPT-3.5) and versions stay whole, and
  // common abbreviations (e.g., vs., et al.) do not end a sentence.
  const ABBR = /(?:^|[\s(])(?:e\.g|i\.e|vs|etc|et al|cf|approx|Dr|Mr|Ms|Mrs|Prof|Fig|Figs|Sec|Eq|No|U\.S|U\.K|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.$/i;
  function sentencesOf(t) {
    const s = String(t).replace(/\s+/g, ' ').trim();
    const out = [];
    const re = /[.!?]+["')\]]*(?=\s|$)/g;
    let start = 0, m;
    while ((m = re.exec(s))) {
      const end = m.index + m[0].length;
      if (m[0][0] === '.' && m[0].length === 1 && ABBR.test(s.slice(start, m.index + 1))) continue;
      out.push(s.slice(start, end).trim());
      start = end;
    }
    if (start < s.length) out.push(s.slice(start).trim());
    return out.filter(Boolean);
  }

  function play(id, from) {
    const R = S.reels.get(id);
    S.playing = true;
    updatePlayButtons();
    if (!R) { loadCard(id).then(() => S.playing && S.current === id && play(id, from)); return; }
    P.token++; clearTimeout(P.timer);
    if (S.speechOK) speechSynthesis.cancel();
    if (P.reel && P.reel !== R) stopVisuals(P.reel);
    P.reel = R;
    R.stage.classList.add('playing');
    fitReel(R);
    const tok = P.token;
    const start = from ?? (R.i >= R.card.slides.length - 1 ? 0 : R.i);
    setTimeout(() => speakSlide(R, start, tok), S.speechOK ? 60 : 0);
  }

  function pause() {
    const was = S.playing;
    S.playing = false;
    P.token++; clearTimeout(P.timer);
    if (S.speechOK) speechSynthesis.cancel();
    if (P.reel) { stopVisuals(P.reel); markSlide(P.reel, P.reel.i); }
    P.reel = null;
    if (was) updatePlayButtons();
  }
  function stopVisuals(R) {
    R.stage.classList.remove('playing');
    R.cap.hidden = true;
    fitReel(R);
  }

  function updatePlayButtons() {
    $$('[data-act="play"]', feed).forEach((b) => {
      const on = S.playing && b.closest('.reel')?.dataset.id === S.current;
      b.innerHTML = on ? `${ICON.pause}<span>Pause</span>` : `${ICON.play}<span>Play</span>`;
      b.setAttribute('aria-label', on ? 'Pause' : 'Play this paper');
    });
  }

  function speakSlide(R, i, tok) {
    if (tok !== P.token) return;
    if (i >= R.card.slides.length) {
      R.prog.forEach((p) => p.classList.add('done'));
      R.cap.hidden = true;
      if (S.autonext && S.list.findIndex((p) => p.id === R.id) < S.list.length - 1) {
        P.timer = setTimeout(() => tok === P.token && nextReel(1), 500);
      } else pause();
      return;
    }
    goSlide(R, i);
    const sents = sentencesOf(R.card.slides[i].say || '');
    const total = sents.reduce((a, s) => a + estimate(s), 0) || 1;
    let k = 0, before = 0;
    const next = () => {
      if (tok !== P.token) return;
      if (k >= sents.length) { P.timer = setTimeout(() => speakSlide(R, i + 1, tok), 380); return; }
      const s = sents[k], est = estimate(s);
      const p0 = before / total, p1 = (before + est) / total;
      speakSentence(R, i, s, tok, p0, p1).then(() => { before += est; k++; next(); });
    };
    next();
  }

  // rough speaking time in ms for timing captions when the voice gives no word events
  const estimate = (s) => (s.length * 62 + 250) / S.rate;

  function speakSentence(R, i, text, tok, p0, p1) {
    return new Promise((resolve) => {
      const words = text.split(/\s+/).filter(Boolean);
      const offs = []; let pos = 0;
      for (const w of words) { const at = text.indexOf(w, pos); offs.push(at); pos = at + w.length; }
      R.cap.hidden = false;
      R.cap.innerHTML = `<span>${words.map((w) => `<span class="w">${esc(w)}</span>`).join(' ')}</span>`;
      const spans = $$('.w', R.cap);
      const dur = estimate(text);
      const cum = []; let acc = 0;
      for (const w of words) { acc += w.length + 1; cum.push(acc); }
      let boundary = -1, finished = false, raf = 0;
      const t0 = performance.now();
      const mark = (j) => spans.forEach((s, x) => { s.classList.toggle('on', x <= j); s.classList.toggle('now', x === j); });
      const bar = R.prog[i];
      const tick = () => {
        if (tok !== P.token || finished) return;
        const f = Math.min(1, (performance.now() - t0) / dur);
        if (boundary < 0) { const c = f * acc; mark(cum.findIndex((x) => x >= c)); }
        bar && bar.style.setProperty('--p', `${(100 * (p0 + (p1 - p0) * f)).toFixed(1)}%`);
        raf = requestAnimationFrame(tick);
      };
      const done = () => {
        if (finished) return;
        finished = true; cancelAnimationFrame(raf); clearTimeout(guard);
        if (tok !== P.token) return;
        mark(words.length - 1);
        bar && bar.style.setProperty('--p', `${(100 * p1).toFixed(1)}%`);
        resolve();
      };
      let guard = 0;
      tick();
      if (!S.speechOK || !S.voices.length) { guard = setTimeout(done, dur); return; }
      const u = new SpeechSynthesisUtterance(text);
      u.rate = S.rate; u.pitch = 1;
      if (S.voice) { u.voice = S.voice; u.lang = S.voice.lang; } else u.lang = 'en-US';
      u.onboundary = (e) => {
        if (e.name && e.name !== 'word') return;
        let j = offs.findIndex((o) => o > e.charIndex) - 1;
        if (j < -1) j = words.length - 1; if (j < 0) j = 0;
        boundary = j; mark(j);
      };
      u.onend = done;
      u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') done(); };
      speechSynthesis.speak(u);
      guard = setTimeout(done, dur * 2.5 + 4000); // some engines never fire onend
    });
  }

  // ------------------------------------------------------------------ paper view
  async function openPaper(id) {
    pause();
    let c = S.cards.get(id);
    if (!c) c = await loadCard(id);
    if (!c) return;
    const L = c.links || {};
    $('#paper-body').innerHTML = `
      <div class="sheet-head">
        <div class="kicker" style="--tc:var(--t-${esc(c.topic)})"><span class="t"><i></i>${esc(TNAME[c.topic] || c.topic)}</span><span>${fmtDate(c.date)}</span><span>${esc(c.venue || 'arXiv')}, ${esc(c.id)}</span></div>
        <button class="icon-btn close" data-close aria-label="Close">${ICON.close}</button>
      </div>
      <h1 id="paper-title">${esc(c.title)}</h1>
      <p class="authors">${esc((c.authors || []).join(', '))}</p>
      ${c.orgs && c.orgs.length ? `<p class="orgs">${esc(c.orgs.join(', '))}</p>` : ''}
      <div class="tldr"><b>In one sentence</b>${esc(c.tldr)}</div>
      <div class="links">
        <a class="primary" href="${esc(L.pdf)}" target="_blank" rel="noopener">${ICON.doc}Read the PDF</a>
        <a href="${esc(L.abs)}" target="_blank" rel="noopener">${ICON.ext}arXiv page</a>
        ${L.code ? `<a href="${esc(L.code)}" target="_blank" rel="noopener">${ICON.code}Code</a>` : ''}
        ${L.blog ? `<a href="${esc(L.blog)}" target="_blank" rel="noopener">${ICON.ext}Blog post</a>` : ''}
        <button data-act="bib">${ICON.copy}Copy BibTeX</button>
      </div>
      <h2>Why it matters for safety</h2>
      <p class="abstract">${esc(c.why)}</p>
      <h2>Abstract</h2>
      <p class="abstract">${esc(c.abstract)}</p>
      <p class="fine">The explainer was written with AI from this paper and checked against it. The paper itself is the source of truth.</p>`;
    $('#paper').dataset.id = id;
    $('#paper').showModal();
    $('#paper').scrollTop = 0;
  }

  // ------------------------------------------------------------------ actions
  function toggleSave(id, btn) {
    if (S.saved.has(id)) S.saved.delete(id); else S.saved.add(id);
    store.set('saved', [...S.saved]);
    const on = S.saved.has(id);
    $$(`.reel[data-id="${CSS.escape(id)}"] [data-act="save"]`).forEach((b) => b.setAttribute('aria-pressed', String(on)));
    btn && btn.setAttribute('aria-pressed', String(on));
    toast(on ? 'Saved' : 'Removed from Saved');
  }
  async function share(id) {
    const p = S.index.find((x) => x.id === id);
    const url = `${location.origin}${location.pathname}#${id}`;
    if (navigator.share) {
      try { await navigator.share({ title: p ? p.title : 'Safety Scroll', text: p ? p.tldr : '', url }); return; } catch { return; }
    }
    copy(url, 'Link copied');
  }
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Copy failed, select the text instead'); }
  }

  function bindGlobal() {
    $('#chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]');
      if (b && b.dataset.filter !== S.filter) applyFilter(b.dataset.filter);
    });
    feed.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const id = b.closest('.reel')?.dataset.id;
      if (!id) return;
      switch (b.dataset.act) {
        case 'play': if (S.playing && P.reel && P.reel.id === id) pause(); else { S.current = id; play(id); } break;
        case 'paper': openPaper(id); break;
        case 'save': toggleSave(id, b); break;
        case 'share': share(id); break;
        case 'next': nextReel(1); break;
      }
    });
    $('#paper').addEventListener('click', (e) => {
      if (e.target.closest('[data-act="bib"]')) {
        const c = S.cards.get($('#paper').dataset.id);
        c && copy(c.bibtex, 'BibTeX copied');
      }
    });
    $$('dialog').forEach((d) => d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    }));
    $('#btn-settings').addEventListener('click', () => { pause(); $('#settings').showModal(); });
    $('#btn-about').addEventListener('click', () => { pause(); $('#about').showModal(); });
    $('#hint-ok').addEventListener('click', () => { $('#hint').hidden = true; store.set('hinted', true); });
    feed.addEventListener('scroll', () => {
      if (!$('#hint').hidden && feed.scrollTop > 100) { $('#hint').hidden = true; store.set('hinted', true); }
    }, { passive: true });

    // voice settings
    const rate = $('#rate'), out = $('#rate-out');
    rate.value = S.rate; out.textContent = `${(+S.rate).toFixed(2)}×`;
    rate.addEventListener('input', () => { S.rate = +rate.value; out.textContent = `${S.rate.toFixed(2)}×`; store.set('rate', S.rate); });
    $('#voice-select').addEventListener('change', (e) => {
      S.voice = S.voices.find((v) => v.voiceURI === e.target.value) || S.voice;
      store.set('voice', S.voice && S.voice.voiceURI);
    });
    $('#autonext').checked = S.autonext;
    $('#autonext').addEventListener('change', (e) => { S.autonext = e.target.checked; store.set('autonext', S.autonext); });
    $('#voice-test').addEventListener('click', () => {
      if (!S.speechOK) { toast('This browser has no built-in voices'); return; }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance('In 1902, Hanoi paid people for every rat tail they brought in. People started breeding rats.');
      u.rate = S.rate; if (S.voice) { u.voice = S.voice; u.lang = S.voice.lang; }
      speechSynthesis.speak(u);
    });
    if (!S.speechOK) $('#voice-select').outerHTML = '<p class="muted">This browser has no built-in voices, so Play shows captions without sound.</p>';

    // keyboard
    addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest && e.target.closest('input, select, textarea')) return;
      const R = S.reels.get(S.current);
      switch (e.key) {
        case 'ArrowDown': case 'j': e.preventDefault(); nextReel(1); break;
        case 'ArrowUp': case 'k': e.preventDefault(); nextReel(-1); break;
        case 'ArrowRight': case 'l': e.preventDefault(); R && step(R, 1); break;
        case 'ArrowLeft': case 'h': e.preventDefault(); R && step(R, -1); break;
        case ' ': e.preventDefault(); if (S.playing) pause(); else if (S.current) play(S.current); break;
        case 'p': case 'P': S.current && openPaper(S.current); break;
        case 's': case 'S': S.current && toggleSave(S.current); break;
      }
    });
    addEventListener('hashchange', () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id && id !== S.current) {
        const i = S.list.findIndex((p) => p.id === id);
        if (i >= 0) feed.children[i].scrollIntoView({ behavior: 'auto' });
        else if (S.index.some((p) => p.id === id)) applyFilter('all', id);
      }
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing) pause(); });
  }

  init();
})();
