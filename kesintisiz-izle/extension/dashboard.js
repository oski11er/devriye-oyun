{
'use strict';
const K = globalThis.KI;
const T = K.t;
K.applyI18n(document);
document.querySelectorAll('#countdownSec option').forEach(o => { o.textContent = T('secs', o.value); });
const $ = id => document.getElementById(id);
const make = (tag, props = {}, kids = []) => {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach(k => n.append(k));
  return n;
};
const VIEWS = ['hosgeldin', 'devam', 'listem', 'diziler', 'istatistik', 'ayarlar'];
// URL'ler her zaman doğrulanmış kimliklerden üretilir; depodaki hiçbir URL doğrudan açılmaz.
const yt = (id, list, t) => K.watchUrl(id, list, t);
const openTab = url => { if (url) window.open(url, '_blank', 'noopener'); };

function toast(t) {
  const n = $('toast');
  n.textContent = t; n.style.display = 'block';
  clearTimeout(toast.t); toast.t = setTimeout(() => { n.style.display = 'none'; }, 2200);
}

// ---------------------------------------------------------------- yönlendirme
function route() {
  const h = location.hash.slice(1);
  const v = VIEWS.includes(h) ? h : 'devam';
  VIEWS.forEach(x => $('v-' + x).classList.toggle('on', x === v));
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + v));
  ({ devam: renderCont, listem: renderList, diziler: renderSeries, istatistik: renderStats, ayarlar: renderSettings }[v] || (() => {}))();
}
addEventListener('hashchange', route);
$('goStart').onclick = () => { location.hash = 'devam'; };
chrome.storage.onChanged.addListener(() => {
  const h = location.hash.slice(1);
  if (h !== 'ayarlar') route();
});

function tile({ img, title, sub, tag, pct, href, actions }) {
  const t = make('article', { className: 'tile' });
  const a = make('a', { href: href || '#', target: '_blank', rel: 'noopener noreferrer' }, [make('img', { src: img, alt: '', loading: 'lazy' })]);
  const b = make('div', { className: 'b' });
  if (tag) b.append(make('span', { className: 'tag', textContent: tag }));
  b.append(make('div', { className: 't', textContent: title }));
  if (sub) b.append(make('div', { className: 'muted', textContent: sub }));
  if (pct != null) { const bar = make('div', { className: 'bar' }, [make('i')]); bar.firstChild.style.width = pct + '%'; b.append(bar); }
  const row = make('div', { className: 'row' });
  actions.forEach(([label, fn, cls]) => { const x = make('button', { textContent: label, className: cls || '' }); x.onclick = fn; row.append(x); });
  b.append(row);
  t.append(a, b);
  return t;
}

// ---------------------------------------------------------------- İzlemeye devam et
async function renderCont() {
  const pos = await K.getPos();
  const g = $('contGrid');
  g.textContent = '';
  const items = Object.entries(pos).sort((a, b) => b[1][2] - a[1][2]);
  if (!items.length) { g.append(make('div', { className: 'empty', textContent: T('contEmpty') })); return; }
  items.forEach(([id, [sec, dur, , title, list]]) => {
    const href = yt(id, list, sec);
    g.append(tile({
      img: K.thumb(id), title: title || T('videoFallback'), sub: K.fmt(sec) + ' / ' + K.fmt(dur) + ' · ' + T('left', K.fmtDur(dur - sec)),
      pct: dur ? Math.min(100, sec / dur * 100) : 0, href,
      actions: [[T('resumeAction'), () => openTab(href), 'pri'], [T('remove'), async () => { await K.removePos(id); toast(T('removed')); }]]
    }));
  });
}

// ---------------------------------------------------------------- Listem
async function renderList() {
  const list = await K.list();
  const g = $('listGrid');
  g.textContent = '';
  if (!list.length) { g.append(make('div', { className: 'empty', textContent: T('listEmpty') })); return; }
  list.forEach(it => { const url = K.itemUrl(it); g.append(tile({
    img: K.thumb(it.thumb), title: it.title, sub: it.channel, tag: it.type === 'series' ? T('tagSeries') : T('tagVideo'), href: url,
    actions: [[T('watch'), () => openTab(url), 'pri'], [T('remove'), async () => { await K.removeList(it.id); toast(T('listRemoved')); }]]
  })); });
}

// ---------------------------------------------------------------- Dizilerim
async function renderSeries() {
  const [follows, pos, loc] = await Promise.all([K.follows(), K.getPos(), chrome.storage.local.get(null)]);
  $('lastCheck').textContent = loc.lastCheck ? T('lastCheck', new Date(loc.lastCheck).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })) : '';
  const box = $('seriesList');
  box.textContent = '';
  if (!follows.length) {
    box.append(make('div', { className: 'empty', textContent: T('seriesEmpty') }));
    return;
  }
  follows.forEach(f => {
    const ep = loc['EP:' + f.id];
    const watched = new Set(f.watched);
    const eps = ep && Array.isArray(ep.eps) ? ep.eps.filter(e => e && K.isVid(e.id)).map(e => ({ id: e.id, t: K.cut(e.t, 80) })) : [];
    const doneN = eps.filter(e => watched.has(e.id)).length;
    const firstOpen = eps.find(e => !watched.has(e.id));
    const s = make('section', { className: 'series' });
    const sp = make('div', { className: 'sp' }, [
      make('h3', { textContent: f.title }),
      make('div', { className: 'muted', textContent: f.channel + (eps.length ? ' · ' + T('epsWatched', doneN, eps.length) : '') })
    ]);
    if (eps.length) { const bar = make('div', { className: 'bar' }, [make('i')]); bar.firstChild.style.width = (doneN / eps.length * 100) + '%'; sp.append(bar); }
    const cont = make('button', { className: 'pri', textContent: firstOpen ? T('nextEpBtn') : T('openList') });
    const contUrl = firstOpen ? yt(firstOpen.id, f.id, pos[firstOpen.id]?.[0]) : K.playlistUrl(f.id);
    cont.onclick = () => openTab(contUrl);
    const un = make('button', { className: 'ghost', textContent: T('unfollowBtn') });
    un.onclick = async () => { await K.unfollow(f.id); toast(T('unfollowed')); };
    s.append(make('div', { className: 'shead' }, [make('img', { src: K.thumb(f.thumb), alt: '' }), sp, cont, un]));
    if (!eps.length) {
      s.append(make('p', { className: 'muted', textContent: T('epListLater') }));
    } else {
      const grid = make('div', { className: 'eps' });
      eps.forEach((e, i) => {
        const p = pos[e.id];
        const state = watched.has(e.id) ? 'w' : p ? 'p' : '';
        const label = T('epN', i + 1) + (state === 'w' ? ' · ' + T('watched') : state === 'p' && p[1] ? ' · ' + Math.round(p[0] / p[1] * 100) + '%' : '');
        grid.append(make('a', { className: 'ep ' + state, href: yt(e.id, f.id, p?.[0]), target: '_blank', rel: 'noopener noreferrer' },
          [make('b', { textContent: label }), make('span', { className: 't', textContent: e.t })]));
      });
      s.append(grid);
    }
    box.append(s);
  });
}
$('checkNow').onclick = async () => {
  $('checkNow').disabled = true; $('checkNow').textContent = T('checking');
  try { await chrome.runtime.sendMessage({ cmd: 'checkNow' }); } catch (e) { /* yoksay */ }
  $('checkNow').disabled = false; $('checkNow').textContent = T('checkNow');
  toast(T('checkDone')); renderSeries();
};

// ---------------------------------------------------------------- İstatistik
const BADGES = [
  { id: 'gece', i: '🦉', n: 'bgNight' }, { id: 'maraton', i: '🏃', n: 'bgMarathon' }, { id: 'sadik', i: '📅', n: 'bgLoyal' },
  { id: 'emoji', i: '🎯', n: 'bgEmoji' }, { id: 'kurt', i: '🎬', n: 'bgBuff' }, { id: 'koleksiyon', i: '📚', n: 'bgCollector' }
];
const dayName = d => d.toLocaleDateString(undefined, { weekday: 'short' });

function dayKey(offset) { const d = new Date(); d.setDate(d.getDate() - offset); return d; }

async function renderStats() {
  const [loc, game, list] = await Promise.all([chrome.storage.local.get('daily'), K.game(), K.list()]);
  const daily = {};
  if (loc.daily && typeof loc.daily === 'object') {
    for (const [k, v] of Object.entries(loc.daily)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object') {
        daily[k] = { sec: Math.max(0, +v.sec || 0), eps: Math.max(0, +v.eps || 0), night: v.night === true };
      }
    }
  }
  const week = [6, 5, 4, 3, 2, 1, 0].map(o => { const d = dayKey(o); return { d, k: K.today(d), v: daily[K.today(d)] || { sec: 0, eps: 0 } }; });
  const wSec = week.reduce((s, x) => s + x.v.sec, 0);
  const wEps = week.reduce((s, x) => s + x.v.eps, 0);
  const active = week.filter(x => x.v.sec >= 60).length;
  let streak = 0;
  for (let o = daily[K.today()]?.sec >= 600 ? 0 : 1; o < 120; o++) { if ((daily[K.today(dayKey(o))]?.sec || 0) >= 600) streak++; else break; }
  const allSec = Object.values(daily).reduce((s, x) => s + x.sec, 0);

  $('statTitle').textContent = wSec ? T('statsWeek', K.fmtDur(wSec)) : T('statsTitle');
  const kp = $('kpis'); kp.textContent = '';
  [[K.fmtDur(wSec), T('kWeek')], [String(wEps), T('kEps')], [active + '/7', T('kActive')], [T('daysN', streak), T('kStreak')], [K.fmtDur(allSec), T('kAll')]]
    .forEach(([b, s]) => kp.append(make('div', {}, [make('b', { textContent: b }), make('span', { textContent: s })])));

  const max = Math.max(1, ...week.map(x => x.v.sec));
  const days = $('days'); days.textContent = '';
  week.forEach((x, i) => {
    const bar = make('div', { className: 'bar' }, [make('i')]);
    bar.firstChild.style.width = (x.v.sec / max * 100) + '%';
    days.append(make('div', { className: 'day' + (i === 6 ? ' today' : '') }, [
      make('span', { textContent: i === 6 ? T('today') : dayName(x.d) }), bar,
      make('em', { textContent: x.v.sec ? K.fmtDur(x.v.sec) + (x.v.eps ? ' · ' + T('epsShort', x.v.eps) : '') : '—' })
    ]));
  });

  const gk = $('gameKpis'); gk.textContent = '';
  [[game.best, T('gBest')], [game.right, T('gRight')], [game.bestStreak, T('gStreak')], [game.total, T('gTotal')]]
    .forEach(([b, s]) => gk.append(make('div', {}, [make('b', { textContent: String(b) }), make('span', { textContent: s })])));

  const vals = Object.values(daily);
  const earnedNow = [];
  if (vals.some(v => v.night)) earnedNow.push('gece');
  if (vals.some(v => v.eps >= 5)) earnedNow.push('maraton');
  if (streak >= 7) earnedNow.push('sadik');
  if (game.bestStreak >= 20) earnedNow.push('emoji');
  if (game.right >= 100) earnedNow.push('kurt');
  if (list.length >= 10) earnedNow.push('koleksiyon');
  const earned = new Set(await K.addBadges(earnedNow));
  const bx = $('badges'); bx.textContent = '';
  BADGES.forEach(b => bx.append(make('div', { className: 'badge' + (earned.has(b.id) ? ' got' : '') }, [
    make('span', { className: 'i', textContent: b.i }), make('strong', { textContent: T(b.n) }), make('span', { textContent: T(b.n + 'D') })
  ])));

  $('share').onclick = async () => {
    const t = T('shareText', K.fmtDur(wSec), wEps, game.right, game.best);
    try { await navigator.clipboard.writeText(t); toast(T('copied')); } catch (e) { toast(T('copyFail')); }
  };
}

// ---------------------------------------------------------------- Ayarlar
async function renderSettings() {
  const s = await K.settings();
  document.querySelectorAll('#v-ayarlar [data-k]').forEach(i => {
    i.checked = !!s[i.dataset.k];
    i.onchange = async () => { await K.setSettings({ [i.dataset.k]: i.checked }); toast(T('saved')); };
  });
  $('resume').value = s.resume;
  $('resume').onchange = async e => { await K.setSettings({ resume: e.target.value }); toast(T('saved')); };
  $('countdownSec').value = String(s.countdownSec);
  $('countdownSec').onchange = async e => { await K.setSettings({ countdownSec: +e.target.value }); toast(T('saved')); };
}
$('export').onclick = async () => {
  const data = { sync: await chrome.storage.sync.get(null), local: await chrome.storage.local.get(null), exported: new Date().toISOString() };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = make('a', { href: url, download: 'kesintisiz-izle-yedek.json' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
let wipeArmed = 0;
$('wipe').onclick = async () => {
  if (Date.now() - wipeArmed > 4000) { wipeArmed = Date.now(); $('wipe').textContent = T('wipeConfirm'); setTimeout(() => { $('wipe').textContent = T('wipe'); }, 4000); return; }
  await chrome.storage.sync.clear(); await chrome.storage.local.clear();
  $('wipe').textContent = T('wipe'); toast(T('wiped')); renderSettings();
};

route();
}
