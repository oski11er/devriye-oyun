{
'use strict';
const K = globalThis.KI;
const $ = id => document.getElementById(id);
const make = (tag, props = {}, kids = []) => {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach(k => n.append(k));
  return n;
};
let tab = null;

$('openDash').onclick = () => chrome.tabs.create({ url: 'dashboard.html#devam' });

function say(t) { $('msg').textContent = t; setTimeout(() => { $('msg').textContent = ''; }, 2500); }

async function send(msg) {
  try { return await chrome.tabs.sendMessage(tab.id, msg); }
  catch (e) { say('Sayfayı yenileyip tekrar dene.'); return null; }
}

async function renderNow() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https:\/\/www\.youtube\.com\/watch/.test(tab.url || '')) return;
  let info = null;
  try { info = await chrome.tabs.sendMessage(tab.id, { cmd: 'info' }); } catch (e) { info = null; }
  const body = $('nowBody');
  if (!info || !info.vid) {
    body.textContent = 'Eklenti bu sekmede henüz çalışmıyor. Sayfayı bir kez yenile.';
    return;
  }
  body.className = '';
  body.textContent = '';
  body.append(
    make('div', { className: 'now-title', textContent: info.title }),
    make('div', { className: 'muted', textContent: info.channel + (info.dur ? ' · ' + K.fmt(info.cur) + ' / ' + K.fmt(info.dur) : '') })
  );
  const acts = make('div', { className: 'acts' });
  const b1 = make('button', { className: 'pri', textContent: '＋ Videoyu Listem’e ekle' });
  b1.onclick = async () => { if ((await send({ cmd: 'addList', what: 'video' }))?.ok) say('Listem’e eklendi ✓'); };
  acts.append(b1);
  if (K.isList(info.listId)) {
    const b2 = make('button', { textContent: '＋ Diziyi Listem’e ekle' });
    b2.onclick = async () => { if ((await send({ cmd: 'addList', what: 'series' }))?.ok) say('Dizi Listem’e eklendi ✓'); };
    const followed = K.isList(info.listId) && (await chrome.storage.sync.get('F:' + info.listId))['F:' + info.listId];
    const b3 = make('button', { textContent: followed ? '✓ Dizi takip ediliyor (bırak)' : '🔔 Diziyi takip et' });
    b3.onclick = async () => {
      if (followed) { await K.unfollow(info.listId); say('Takip bırakıldı.'); }
      else if ((await send({ cmd: 'follow' }))?.ok) say('Takip ediliyor. Yeni bölümde bildirim gelecek.');
      renderNow();
    };
    acts.append(b2, b3);
  }
  body.append(acts);
}

async function renderSleep() {
  const s = (await chrome.storage.local.get('sleep')).sleep;
  const active = s && (s.mode === 'episode' || (s.mode === 'time' && s.until > Date.now()));
  [...$('sleepChips').children].forEach(b => {
    b.classList.toggle('on', !!active && (b.dataset.s === s.mode || b.dataset.s === String(s.min)));
  });
  const st = $('sleepState');
  st.textContent = '';
  if (!active) { st.textContent = 'Kapalı'; return; }
  if (s.mode === 'episode') { st.append('Video, ', make('b', { textContent: 'bu bölüm bitince' }), ' duracak.'); return; }
  const left = Math.ceil((s.until - Date.now()) / 60000);
  const at = new Date(s.until).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  st.append('Video ', make('b', { textContent: at }), '’de duracak (' + left + ' dk kaldı).');
}
$('sleepChips').onclick = async e => {
  const v = e.target.closest('button')?.dataset.s;
  if (!v) return;
  if (v === 'off') await chrome.storage.local.remove('sleep');
  else if (v === 'episode') await chrome.storage.local.set({ sleep: { mode: 'episode', set: Date.now() } });
  else await chrome.storage.local.set({ sleep: { mode: 'time', min: +v, until: Date.now() + v * 60000 } });
  renderSleep();
};

async function renderToggles() {
  const s = await K.settings();
  document.querySelectorAll('[data-k]').forEach(i => {
    i.checked = !!s[i.dataset.k];
    i.onchange = () => K.setSettings({ [i.dataset.k]: i.checked });
  });
}

async function renderCont() {
  const pos = await K.getPos();
  const items = Object.entries(pos).sort((a, b) => b[1][2] - a[1][2]).slice(0, 3);
  if (!items.length) return;
  $('contSec').hidden = false;
  const box = $('cont');
  items.forEach(([id, [sec, dur, , title, list]]) => {
    const url = K.watchUrl(id, list, sec);
    if (!url) return;
    const a = make('a', { href: url, target: '_blank' });
    const bar = make('div', { className: 'bar' }, [make('i')]);
    bar.firstChild.style.width = (dur ? Math.min(100, sec / dur * 100) : 0) + '%';
    a.append(make('img', { src: K.thumb(id), alt: '' }),
      make('div', { className: 'grow' }, [make('span', { textContent: title || 'Video' }), make('span', { className: 'muted', textContent: K.fmt(sec) + ' / ' + K.fmt(dur) }), bar]));
    a.onclick = e => { e.preventDefault(); chrome.tabs.create({ url }); };
    box.append(a);
  });
}

renderNow(); renderSleep(); renderToggles(); renderCont();
}
