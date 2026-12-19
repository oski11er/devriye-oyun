// NextEp — YouTube sayfasında çalışan ana betik.
// Reklamı engellemez, hızlandırmaz, gizlemez: yalnızca reklam sırasında sesi kapatır,
// isteğe bağlı olarak "Reklamı atla" butonuna basar ve bekleme süresini oyuna çevirir.
(() => {
  'use strict';
  if (window.__kiLoaded || location.hostname !== 'www.youtube.com' || window.top !== window) return;
  window.__kiLoaded = true;

  const C = globalThis.KI_CONFIG;
  const K = globalThis.KI;
  const T = K.t;
  const LANG = K.lang();
  // Kullanıcının dilinde adı olan sorular; yeterli soru yoksa İngilizce havuz.
  const ALLQ = globalThis.KI_QUESTIONS || [];
  const QLANG = ALLQ.filter(q => q.t && q.t[LANG]).length >= 12 ? LANG : 'en';
  const QS = ALLQ.map((q, i) => ({ i, e: q.e, c: q.c, a: q.t && q.t[QLANG] })).filter(q => q.a);
  const $ = (s, r = document) => r.querySelector(s);
  const now = () => Date.now();
  // Güvenli DOM üretici: innerHTML kullanılmaz (YouTube'un Trusted Types politikası ve XSS'e karşı).
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'hidden') e.hidden = !!v;
      else e.setAttribute(k, v);
    }
    kids.forEach(c => e.append(c));
    return e;
  };

  // ---------------------------------------------------------------- ayarlar
  let S = Object.assign({}, K.DEF_SETTINGS);
  K.settings().then(s => { S = s; });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'sync' && ch.settings) S = K.cleanSettings(ch.settings.newValue);
  });

  // Kullanıcının son etkileşimi: kendi yaptığı değişiklikleri otomatik işlemlerden ayırmak için.
  let lastUser = 0;
  ['pointerdown', 'keydown'].forEach(t =>
    document.addEventListener(t, e => { if (e.isTrusted) lastUser = now(); }, true));

  // ---------------------------------------------------------------- arayüz (shadow DOM)
  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box;font-family:"Segoe UI",Roboto,system-ui,Arial,sans-serif}
  [hidden]{display:none!important}
  .card,.pill{position:absolute;pointer-events:auto;color:#2b1518;background:rgba(255,255,255,.97);border:1px solid #f4d9db;border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.35)}
  .card{border-top:4px solid #f2545b}
  button{font:inherit;font-size:13px;font-weight:600;cursor:pointer;border-radius:9px;border:1px solid #f4d9db;background:#fff;color:#2b1518;padding:8px 12px;min-height:36px}
  button:hover{border-color:#f2545b;color:#d93a42}
  button:focus-visible{outline:2px solid #f2545b;outline-offset:2px}
  .pri{background:#f2545b;color:#fff;border-color:#f2545b}
  .pri:hover{background:#d93a42;color:#fff}
  .game{top:14px;left:14px;width:300px;max-width:calc(100% - 28px);padding:10px 12px 12px;font-size:13px;animation:pop .25s ease-out}
  @keyframes pop{from{transform:scale(.92);opacity:0}}
  .top{display:flex;justify-content:space-between;align-items:center;color:#7b5e61;font-weight:600}
  .top b{color:#d93a42}
  .x{background:none;border:0;color:#7b5e61;font-size:18px;min-height:32px;padding:0 6px}
  .emo{font-size:38px;text-align:center;letter-spacing:6px;margin:4px 0 8px;min-height:50px;line-height:1.3}
  .opts{display:grid;gap:6px}
  .opts button{text-align:left;font-size:14px;background:#ffe6e7;border-color:#ffe6e7}
  .opts button:hover{border-color:#f2545b;color:#2b1518}
  .opts .ok{background:#1f9d55;color:#fff;border-color:#1f9d55}
  .opts .bad{background:#d93a42;color:#fff;border-color:#d93a42}
  .foot{display:flex;justify-content:space-between;margin-top:8px;font-weight:600;color:#7b5e61}
  .foot b{color:#d93a42}
  .tbar{height:4px;background:#ffe6e7;border-radius:4px;margin-top:8px;overflow:hidden}
  .tbar i{display:block;height:100%;width:100%;background:#f2545b;transition:width .2s linear}
  .sum{text-align:center;padding:10px 0 4px;display:none;color:#7b5e61}
  .sum b{display:block;font-size:26px;color:#d93a42}
  .done .play{display:none}.done .sum{display:block}
  .gain{position:absolute;right:14px;top:36px;color:#1f9d55;font-weight:800;opacity:0;transition:opacity .2s,transform .5s}
  .gain.show{opacity:1;transform:translateY(-8px)}
  .note{top:14px;left:14px;padding:8px 12px;font-size:13px;font-weight:600}
  .next{right:14px;bottom:72px;width:290px;max-width:calc(100% - 28px);padding:12px;font-size:13px}
  .next .nt{font-size:15px;font-weight:700}
  .next .nt b{color:#d93a42}
  .next .nn{color:#7b5e61;margin:4px 0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .row{display:flex;gap:8px}
  .toast{left:50%;transform:translateX(-50%);bottom:76px;padding:8px 10px 8px 14px;font-size:14px;display:flex;gap:10px;align-items:center;max-width:90%;font-weight:600}
  @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  `;

  let host = null, R = null;
  function ui() {
    const p = $(C.player);
    if (!p) return null;
    if (host && host.isConnected && host.parentElement === p) return R;
    if (host) host.remove();
    host = document.createElement('div');
    host.id = 'nextep';
    host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:1100;';
    p.appendChild(host);
    // Kapalı shadow root: sayfadaki betikler eklentinin arayüzüne erişemez.
    R = host.attachShadow({ mode: 'closed' });
    if ('adoptedStyleSheets' in R && typeof CSSStyleSheet === 'function' && CSSStyleSheet.prototype.replaceSync) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      R.adoptedStyleSheets = [sheet];
    } else {
      R.append(h('style', { text: CSS }));
    }
    R.append(
      h('div', { class: 'card game', id: 'game', hidden: true, 'aria-live': 'polite' },
        h('div', { class: 'top' },
          h('span', {}, T('adBreak') + ' · ', h('b', { id: 'cat' })),
          h('button', { class: 'x', id: 'gx', 'aria-label': T('closeGame'), text: '✕' })),
        h('span', { class: 'gain', id: 'gain' }),
        h('div', { class: 'play' },
          h('div', { class: 'emo', id: 'emo' }),
          h('div', { class: 'opts', id: 'opts' }),
          h('div', { class: 'foot' },
            h('span', {}, T('score') + ': ', h('b', { id: 'sc', text: '0' })),
            h('span', {}, '🔥 ' + T('streak') + ': ', h('b', { id: 'st', text: '0' })))),
        h('div', { class: 'sum' }, h('b', { id: 'sums' }), h('span', { id: 'sumt' })),
        h('div', { class: 'tbar' }, h('i', { id: 'tf' }))),
      h('div', { class: 'pill note', id: 'adnote', hidden: true, text: T('adNote') }),
      h('div', { class: 'card next', id: 'next', hidden: true },
        h('div', { class: 'nt' }, T('nextBefore'), h('b', { id: 'nsec', text: '10' }), T('nextAfter')),
        h('div', { class: 'nn', id: 'nname' }),
        h('div', { class: 'row' },
          h('button', { class: 'pri', id: 'nplay', text: T('playNow') }),
          h('button', { id: 'ncancel', text: T('cancel') }))),
      h('div', { class: 'pill toast', id: 'toast', hidden: true },
        h('span', { id: 'tmsg' }),
        h('button', { class: 'pri', id: 'tbtn', hidden: true }))
    );
    R.getElementById('nplay').onclick = () => goNext();
    R.getElementById('ncancel').onclick = () => {
      nextCancelled = true; hideNext();
      toast(T('countdownCancelled'));
    };
    Game.bind(R);
    return R;
  }
  const el = id => (ui() ? R.getElementById(id) : null);

  let toastT = 0;
  function toast(msg, btn, fn, ms = 4500) {
    const t = el('toast');
    if (!t) return;
    el('tmsg').textContent = msg;
    const b = el('tbtn');
    if (btn) { b.hidden = false; b.textContent = btn; b.onclick = () => { t.hidden = true; fn(); }; }
    else b.hidden = true;
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.hidden = true; }, ms);
  }
  function hideNext() { const n = el('next'); if (n) n.hidden = true; }

  // ---------------------------------------------------------------- Emojiden Film Bul
  const Game = (() => {
    const CAT = { yd: T('catTrSeries'), yf: T('catTrFilm'), yb: T('catWorld'), an: T('catAnim') };
    let r = null, on = false, adDur = 0, cur = null, qT = 0, lock = false, closed = false;
    let brk = { s: 0, ok: 0, n: 0 }, G = null, seen = [], hideT = 0, loaded = false;
    const g = id => r.getElementById(id);
    const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

    async function load() {
      if (loaded) return;
      G = await K.game();
      seen = (await chrome.storage.local.get('seen')).seen || [];
      loaded = true;
    }
    function bind(root) {
      r = root;
      g('gx').onclick = () => { closed = true; g('game').hidden = true; };
    }
    function pick() {
      let pool = QS.filter(q => !seen.includes(q.i));
      if (!pool.length) { seen = seen.filter(i => !QS.some(q => q.i === i)); pool = QS; }
      const q = pool[Math.random() * pool.length | 0];
      seen.push(q.i);
      const wrong = shuf(QS.filter(x => x.c === q.c && x.a !== q.a)).slice(0, 2).map(x => x.a);
      return { e: q.e, a: q.a, c: q.c, opts: shuf([q.a, ...wrong]) };
    }
    function next() {
      cur = pick(); lock = false; qT = performance.now();
      g('cat').textContent = CAT[cur.c] || '';
      g('emo').textContent = cur.e;
      const box = g('opts');
      box.textContent = '';
      cur.opts.forEach(o => {
        const b = document.createElement('button');
        b.textContent = o;
        b.onclick = () => answer(b, o);
        box.appendChild(b);
      });
    }
    function answer(btn, o) {
      if (lock || !on) return;
      lock = true; brk.n++;
      const good = o === cur.a;
      if (good) {
        const sec = (performance.now() - qT) / 1000;
        const bonus = Math.max(0, 5 - Math.floor(sec));
        const pts = 10 + bonus;
        G.streak++; brk.ok++; brk.s += pts; G.right++; G.total += pts;
        if (G.streak > G.bestStreak) G.bestStreak = G.streak;
        btn.classList.add('ok');
        const gn = g('gain');
        gn.textContent = '+' + pts + (bonus ? T('fast') : '');
        gn.classList.add('show');
        setTimeout(() => gn.classList.remove('show'), 600);
      } else {
        G.streak = 0;
        btn.classList.add('bad');
        [...g('opts').children].forEach(b => { if (b.textContent === cur.a) b.classList.add('ok'); });
      }
      g('sc').textContent = brk.s;
      g('st').textContent = G.streak;
      setTimeout(() => { if (on) next(); }, good ? 550 : 900);
    }
    async function start() {
      if (!r || !QS.length) return false;
      on = true; closed = false; adDur = 0; brk = { s: 0, ok: 0, n: 0 };
      clearTimeout(hideT);
      await load();
      if (!on) return true;
      const box = g('game');
      box.classList.remove('done');
      box.hidden = false;
      g('sc').textContent = 0;
      g('st').textContent = G.streak;
      g('tf').style.width = '100%';
      next();
      return true;
    }
    function tick(rem) {
      if (!on || !r) return;
      if (rem > adDur) adDur = rem;
      g('tf').style.width = adDur ? Math.max(0, rem / adDur * 100) + '%' : '100%';
    }
    function end() {
      if (!on) return;
      on = false;
      if (!r || !loaded) return;
      const box = g('game');
      if (brk.s > G.best) G.best = brk.s;
      K.setGame(G).catch(() => {});
      chrome.storage.local.set({ seen }).catch(() => {});
      if (closed || brk.n === 0) { box.hidden = true; return; }
      g('sums').textContent = T('points', brk.s);
      g('sumt').textContent = T('summary', brk.ok, brk.n, G.best);
      g('tf').style.width = '0%';
      box.classList.add('done');
      hideT = setTimeout(() => { if (!on) box.hidden = true; }, 2400);
    }
    return { bind, start, end, tick };
  })();

  // ---------------------------------------------------------------- yardımcılar
  const video = () => $(C.video);
  const player = () => $(C.player);
  const params = () => new URLSearchParams(location.search);
  const isAd = p => C.adClasses.some(c => p.classList.contains(c));
  const curTitle = () => {
    const t = $(C.title)?.textContent?.trim();
    return t || document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '');
  };
  const curChannel = () => $(C.channel)?.textContent?.trim() || '';
  const panelTitle = () => $(C.panelTitle)?.textContent?.trim() || '';
  const visible = n => !!n && n.getClientRects().length > 0;

  // Sonraki bölüme git: YouTube'un "sonraki" butonu liste yoksa alakasız bir video açtığı için
  // doğrudan bulunan bölümün adresine gidilir.
  function goTo(url) {
    if (!url) return;
    const a = h('a', { href: url, hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
  }

  // Sayfadaki adaylar: oynatma listesi paneli ve sağ sütundaki öneriler.
  function pageCandidates() {
    const out = [];
    if (listId) {
      for (const it of document.querySelectorAll(C.panelItems)) {
        const a = it.querySelector(C.itemLink);
        let id;
        try { id = a && new URL(a.href, location.href).searchParams.get('v'); } catch (e) { id = null; }
        const title = it.querySelector(C.itemTitle)?.textContent?.trim() || '';
        if (K.isVid(id) && id !== vid && title) out.push({ id, title: K.cut(title, 150), list: listId, source: 'playlist' });
      }
    }
    const best = new Map();
    for (const a of document.querySelectorAll(C.related)) {
      let id;
      try { id = new URL(a.href, location.href).searchParams.get('v'); } catch (e) { id = null; }
      if (!K.isVid(id) || id === vid) continue;
      const title = (a.getAttribute('title') || a.querySelector('#video-title')?.textContent ||
        a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim();
      if (!title) continue;
      const prev = best.get(id);
      if (!prev || (K.parseEpisode(title) && !K.parseEpisode(prev))) best.set(id, title);
      if (best.size > 120) break;
    }
    for (const [id, title] of best) out.push({ id, title: K.cut(title, 150), source: 'related' });
    return out;
  }

  // ---------------------------------------------------------------- durum
  let vid = null, listId = null, navAt = 0, inAd = false, adSt = null;
  let resumeDone = false, nextCancelled = false, endedAt = 0, epCaptured = false, doneMarked = false;
  let curEp = null, nextEp = null, nextState = 'idle', navigating = false;
  let lastTick = now(), lastPosLocal = 0, lastSync = now(), lastFlush = now();
  let posLocal = {};
  const pend = { sec: 0, eps: 0, night: false };
  const epCounted = new Set();

  function onNav() {
    const p = params();
    const raw = location.pathname === '/watch' ? p.get('v') : null;
    const nv = K.isVid(raw) ? raw : null;
    if (nv !== vid) {
      flushPos();
      vid = nv; navAt = now();
      resumeDone = false; nextCancelled = false; endedAt = 0; epCaptured = false; doneMarked = false;
      curEp = null; nextEp = null; nextState = 'idle'; navigating = false;
      hideNext();
    }
    const l = vid ? p.get('list') : null;
    listId = K.isList(l) ? l : null;
  }

  // ---------------------------------------------------------------- reklam
  function adStart(v) {
    inAd = true;
    hideNext();
    adSt = { prev: v.muted, by: false, user: false };
    if (S.muteAds && !v.muted) { v.muted = true; adSt.by = true; }
    const small = (player()?.clientWidth || 0) < 480;
    if (S.adGame && QS.length && !small) Game.start();
    else if (S.muteAds) { const n = el('adnote'); if (n) n.hidden = false; }
  }
  function adTick(v) {
    // Arka arkaya gelen reklamlarda YouTube sesi geri açarsa tekrar kapat;
    // kullanıcı sesi kendisi açtıysa dokunma.
    if (S.muteAds && adSt && adSt.by && !adSt.user && !v.muted) {
      if (now() - lastUser < 1500) adSt.user = true;
      else v.muted = true;
    }
    if (S.autoSkip) {
      const b = findSkip();
      if (b) b.click();
    }
    const rem = isFinite(v.duration) ? v.duration - v.currentTime : 0;
    Game.tick(rem);
  }
  // "Reklamı atla" butonunu yalnızca oynatıcının içinde ve görünür/etkin olduğunda bul.
  function findSkip() {
    const p = player();
    if (!p) return null;
    for (const s of C.skip) {
      for (const b of p.querySelectorAll(s)) if (visible(b) && !b.disabled) return b;
    }
    for (const b of p.querySelectorAll('.ytp-ad-module button, .video-ads button, [class*="ad-overlay"] button')) {
      const label = ((b.getAttribute('aria-label') || '') + ' ' + b.textContent).trim().toLowerCase();
      if (visible(b) && !b.disabled && C.skipLabels.some(l => label === l || label.startsWith(l + ' '))) return b;
    }
    return null;
  }
  function adEnd(v) {
    inAd = false;
    if (adSt && adSt.by && !adSt.user) v.muted = adSt.prev;
    adSt = null;
    const n = el('adnote'); if (n) n.hidden = true;
    Game.end();
  }

  // ---------------------------------------------------------------- "Devam ediyor musunuz?"
  function continueWatching(v) {
    if (!S.autoContinue || !v.paused || location.pathname !== '/watch') return;
    const d = $(C.confirmDialog);
    if (!visible(d)) return;
    if (now() - lastUser < 3000) return; // kullanıcının açtığı bir pencereye dokunma
    let b = null;
    for (const sel of C.confirmBtn) { b = d.querySelector(sel); if (b) break; }
    if (!b) return;
    b.click();
    setTimeout(() => { const x = video(); if (x && x.paused) x.play().catch(() => {}); }, 300);
    toast(T('stillWatching'));
  }

  // ---------------------------------------------------------------- kaldığın yerden devam
  async function resume(v) {
    if (resumeDone || S.resume === 'off') return;
    if (now() - navAt < 1500 || !isFinite(v.duration) || v.duration < 60) return;
    resumeDone = true;
    if (params().has('t')) return;
    const e = posLocal[vid] || (await K.getPos())[vid];
    if (!e) return;
    const sec = e[0];
    if (sec < 30 || sec > v.duration - 30 || Math.abs(v.currentTime - sec) < 15) return;
    if (S.resume === 'auto') {
      v.currentTime = sec;
      toast(T('resumingAt', K.fmt(sec)));
    } else {
      toast(T('leftAt', K.fmt(sec)), T('resumeBtn'),
        () => { const x = video(); if (x) x.currentTime = sec; }, 10000);
    }
  }

  function savePos(v) {
    const t = now();
    if (t - lastPosLocal < 5000) return;
    lastPosLocal = t;
    if (t - navAt < 3000 || !isFinite(v.duration) || v.duration < 60 || v.currentTime < 5) return;
    const done = v.currentTime / v.duration > 0.95;
    if (done) {
      posLocal[vid] = null;
      if (!doneMarked) {
        doneMarked = true;
        if (listId) K.markWatched(listId, vid).catch(() => {});
      }
    } else {
      posLocal[vid] = [Math.floor(v.currentTime), Math.floor(v.duration), t, K.cut(curTitle(), 40), listId || ''];
    }
  }
  async function flushPos() {
    lastSync = now();
    const keys = Object.keys(posLocal);
    if (!keys.length) return;
    const local = posLocal;
    posLocal = {};
    try {
      const pos = await K.getPos();
      keys.forEach(k => { if (local[k] === null) delete pos[k]; else pos[k] = local[k]; });
      await K.savePos(pos);
    } catch (e) { /* kota veya bağlam hatası: bir sonraki turda tekrar dener */ }
  }

  // ---------------------------------------------------------------- istatistik
  function stats(dt, v) {
    if (!S.stats) return;
    pend.sec += dt;
    const pct = v.currentTime / v.duration;
    if (isFinite(pct) && pct > 0.9 && v.duration > 300 && !epCounted.has(vid)) {
      epCounted.add(vid);
      pend.eps++;
    }
    const h = new Date().getHours();
    if (h >= 2 && h < 5) pend.night = true;
  }
  async function flushStats() {
    lastFlush = now();
    if (pend.sec < 1 && !pend.eps && !pend.night) return;
    const add = { sec: Math.round(pend.sec), eps: pend.eps, night: pend.night };
    pend.sec = 0; pend.eps = 0; pend.night = false;
    try {
      const daily = (await chrome.storage.local.get('daily')).daily || {};
      const d = K.today();
      const day = daily[d] || (daily[d] = { sec: 0, eps: 0 });
      day.sec += add.sec; day.eps += add.eps;
      if (add.night) day.night = true;
      const ks = Object.keys(daily).sort();
      while (ks.length > 120) delete daily[ks.shift()];
      await chrome.storage.local.set({ daily });
    } catch (e) { /* yoksay */ }
  }

  // ---------------------------------------------------------------- sonraki bölüm
  // Başlıktan dizi adı ve bölüm numarası okunur (ör. "Kurtlar Vadisi Pusu 1. Bölüm"), önce sayfadaki
  // liste ve önerilerde, bulunamazsa YouTube aramasında aynı dizinin bir sonraki bölümü aranır.
  // Gerçek sonraki bölüm bulunamazsa alakasız bir videoya geçilmez.
  async function findNext() {
    if (nextState !== 'idle' || !S.nextCountdown || now() - navAt < 3000) return;
    nextState = 'searching';
    const forVid = vid;
    const title = curTitle(), channel = curChannel();
    curEp = K.parseEpisode(title);
    if (!curEp) { nextState = 'none'; return; }
    let found = K.pickNextEpisode(curEp, pageCandidates(), channel);
    if (!found) {
      try {
        const r = await chrome.runtime.sendMessage({ cmd: 'findNext', title, channel });
        if (r && K.isVid(r.id)) found = { id: r.id, title: K.cut(r.title, 150), source: 'search' };
      } catch (e) { /* arka plana ulaşılamadı */ }
    }
    if (forVid !== vid) return; // bu sırada başka videoya geçildi
    nextEp = found || null;
    nextState = nextEp ? 'found' : 'none';
  }

  function goNext() {
    if (!nextEp || navigating) return;
    navigating = true;
    hideNext();
    goTo(K.watchUrl(nextEp.id, nextEp.list));
  }

  function countdown(v) {
    const n = el('next');
    if (!n) return;
    const rem = v.duration - v.currentTime;
    const near = isFinite(rem) && v.duration >= 120 && rem <= S.countdownSec && rem > 0.4;
    const show = S.nextCountdown && nextState === 'found' && !nextCancelled && near && !v.paused;
    if (show) {
      n.hidden = false;
      el('nsec').textContent = Math.ceil(rem);
      el('nname').textContent = nextEp.title;
    } else if (!n.hidden) n.hidden = true;
    if (!isFinite(rem) || rem >= 0.8 || v.paused || !S.nextCountdown) return;
    if (nextCancelled === true) {
      // İptal edildi: bölümün sonunda dur (YouTube'un otomatik oynatmasından önce).
      v.pause(); nextCancelled = 'done';
    } else if (!nextCancelled && nextState === 'found') {
      goNext();
    } else if (!nextCancelled && nextState === 'none' && curEp) {
      // Bir dizi bölümü bitti ama sonraki bölüm bulunamadı: alakasız video başlamasın.
      v.pause(); nextCancelled = 'done';
      toast(T('noNext'), null, null, 8000);
    }
  }
  function endFallback(v) {
    if (!v.ended || nextCancelled || nextState !== 'found') { endedAt = 0; return; }
    if (!endedAt) endedAt = now();
    else if (now() - endedAt > 1500) { endedAt = now() + 60000; navigating = false; goNext(); }
  }

  // ---------------------------------------------------------------- bölüm listesini kaydet
  function capture(force) {
    if (!listId || (epCaptured && !force) || now() - navAt < 4000) return;
    epCaptured = true;
    const items = [...document.querySelectorAll(C.panelItems)];
    if (!items.length) return;
    const eps = [], ids = new Set();
    items.forEach(it => {
      const a = it.querySelector(C.itemLink);
      let id;
      try { id = a && new URL(a.href, location.href).searchParams.get('v'); } catch (e) { id = null; }
      if (K.isVid(id) && !ids.has(id)) {
        ids.add(id);
        eps.push({ id, t: K.cut(it.querySelector(C.itemTitle)?.textContent?.trim() || '', 80) });
      }
    });
    if (!eps.length) return;
    chrome.storage.local.set({ ['EP:' + listId]: { title: panelTitle(), eps, ts: now() } }).catch(() => {});
  }

  // ---------------------------------------------------------------- ana döngü
  let observed = null;
  const mo = new MutationObserver(() => tick());

  function tick() {
    if (!chrome.runtime?.id) return; // eklenti güncellendiyse eski betik sessizce durur
    onNav();
    const t = now(), dt = Math.min(2, (t - lastTick) / 1000);
    lastTick = t;
    if (!vid) return;
    const p = player(), v = video();
    if (!p || !v) return;
    if (p !== observed) {
      mo.disconnect();
      mo.observe(p, { attributes: true, attributeFilter: ['class'] });
      observed = p;
    }
    ui();
    const ad = isAd(p);
    if (ad && !inAd) adStart(v);
    else if (!ad && inAd) adEnd(v);
    if (ad) { adTick(v); return; }

    continueWatching(v);
    if (!v.paused && !v.ended && v.readyState > 2) stats(dt, v);
    resume(v);
    savePos(v);
    findNext();
    countdown(v);
    capture(false);
    endFallback(v);
    if (t - lastFlush > 15000) flushStats();
    if (t - lastSync > 60000) flushPos();
  }

  setInterval(tick, 500);
  document.addEventListener('yt-navigate-finish', () => setTimeout(tick, 50));
  document.addEventListener('yt-popup-opened', () => setTimeout(tick, 50));
  const flushAll = () => { flushPos(); flushStats(); };
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushAll(); });

  // ---------------------------------------------------------------- popup ve kısayollardan gelen mesajlar
  function info() {
    const v = video();
    return {
      vid, listId, title: curTitle(), channel: curChannel(), listTitle: panelTitle(),
      cur: v ? Math.floor(v.currentTime || 0) : 0, dur: v ? Math.floor(v.duration || 0) : 0
    };
  }
  async function addCurrent(what) {
    if (!vid) return { ok: false };
    if (what === 'series' && listId) {
      await K.addList({ type: 'series', id: listId, title: panelTitle() || curTitle(), channel: curChannel(), thumb: vid });
      toast(T('seriesAdded'));
    } else {
      await K.addList({ type: 'video', id: vid, list: listId || '', title: curTitle(), channel: curChannel(), thumb: vid });
      toast(T('videoAdded'));
    }
    return { ok: true };
  }
  async function followCurrent() {
    if (!listId) return { ok: false };
    await K.follow({ id: listId, title: panelTitle() || curTitle(), channel: curChannel(), thumb: vid });
    capture(true);
    toast(T('following'));
    return { ok: true };
  }

  const CMDS = new Set(['info', 'addList', 'follow']);
  chrome.runtime.onMessage.addListener((m, sender, send) => {
    // Yalnızca bu eklentinin kendi popup/arka planından gelen, tanınan komutları kabul et.
    if (sender.id !== chrome.runtime.id || sender.tab || !m || typeof m !== 'object' || !CMDS.has(m.cmd)) return;
    if (m.cmd === 'addList' && !['video', 'series'].includes(m.what)) return;
    if (m.cmd === 'info') { send(info()); return; }
    if (m.cmd === 'addList') { addCurrent(m.what).then(send, () => send({ ok: false })); return true; }
    if (m.cmd === 'follow') { followCurrent().then(send, () => send({ ok: false })); return true; }
  });
})();
