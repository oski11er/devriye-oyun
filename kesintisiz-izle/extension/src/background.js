// Kesintisiz İzle — arka plan (service worker)
// Görevler: kurulumda hoş geldin sayfası, saatlik yeni bölüm kontrolü, bildirimler, klavye kısayolları.
'use strict';
importScripts('storage.js');

const K = globalThis.KI;
const CHECK_MIN = 60;
const FETCH_TIMEOUT_MS = 10000;
const MAX_BODY = 3 * 1024 * 1024;   // 3 MB: beklenmedik büyük yanıtları işleme
const MAX_FOLLOWS_PER_RUN = 40;

function ensureAlarm() {
  chrome.alarms.get('check', a => {
    if (!a) chrome.alarms.create('check', { delayInMinutes: 1, periodInMinutes: CHECK_MIN });
  });
}

chrome.runtime.onInstalled.addListener(d => {
  ensureAlarm();
  if (d.reason === 'install') chrome.tabs.create({ url: 'dashboard.html#hosgeldin' });
});
chrome.runtime.onStartup.addListener(ensureAlarm);
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'check') checkNew(); });

const decode = s => s
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Zaman aşımı ve boyut sınırı olan, yalnızca YouTube'a giden istek.
async function getText(url) {
  if (!url.startsWith('https://www.youtube.com/')) throw new Error('izin verilmeyen adres');
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', cache: 'no-store', redirect: 'error' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const len = +r.headers.get('content-length');
    if (len && len > MAX_BODY) throw new Error('yanıt çok büyük');
    const text = await r.text();
    if (text.length > MAX_BODY) throw new Error('yanıt çok büyük');
    return text;
  } finally {
    clearTimeout(t);
  }
}

// Oynatma listesinin RSS akışı: en fazla ~15 video verir.
async function feedItems(listId) {
  const x = await getText('https://www.youtube.com/feeds/videos.xml?playlist_id=' + listId);
  const out = [];
  for (const entry of x.split('<entry>').slice(1, 51)) {
    const id = (entry.match(/<yt:videoId>([^<]{1,20})<\/yt:videoId>/) || [])[1];
    const title = (entry.match(/<title>([^<]{0,300})<\/title>/) || [])[1] || '';
    if (K.isVid(id)) out.push({ id, t: K.cut(decode(title), 120) });
  }
  return out;
}

// Uzun ve eskiden yeniye sıralı listelerde RSS yeni bölümü göstermeyebilir;
// bu yüzden oynatma listesi sayfasındaki toplam video sayısını da kontrol ederiz.
async function playlistCount(listId) {
  try {
    const page = await getText('https://www.youtube.com/playlist?list=' + listId + '&hl=tr');
    const m = page.match(/"numVideosText":\{"runs":\[\{"text":"([\d.,]{1,9})"/) ||
              page.match(/"stats":\[\{"runs":\[\{"text":"([\d.,]{1,9})"/);
    const n = m ? parseInt(m[1].replace(/[.,]/g, ''), 10) : NaN;
    return n > 0 && n < 100000 ? n : null;
  } catch (e) { return null; }
}

function notify(id, title, message) {
  chrome.notifications.create(id, {
    type: 'basic', iconUrl: 'icons/icon128.png',
    title: K.cut(title, 90), message: K.cut(message, 180), priority: 1
  });
}

let running = false;
async function checkNew(force) {
  if (running) return;
  running = true;
  try {
    const s = await K.settings();
    if (!s.notify && !force) return;
    const follows = (await K.follows()).slice(0, MAX_FOLLOWS_PER_RUN);
    const now = Date.now();
    for (const f of follows) {
      const keyK = 'known:' + f.id, keyC = 'count:' + f.id, keyE = 'EP:' + f.id, keyB = 'backoff:' + f.id;
      const loc = await chrome.storage.local.get([keyK, keyC, keyE, keyB]);
      const bo = loc[keyB];
      if (!force && bo && now < bo.until) continue; // art arda hata alan listeyi bir süre dinlendir
      try {
        const items = await feedItems(f.id);
        const count = await playlistCount(f.id);
        const known = Array.isArray(loc[keyK]) ? loc[keyK].filter(K.isVid) : null;
        const save = {};

        if (!known) {
          // İlk kontrol: mevcut bölümleri "bilinen" olarak kaydet, bildirim gönderme.
          save[keyK] = items.map(i => i.id);
        } else {
          const fresh = items.filter(i => !known.includes(i.id));
          if (s.notify) {
            fresh.slice(0, 3).forEach(i => notify('v|' + i.id + '|' + f.id, 'Yeni bölüm: ' + f.title, i.t));
            const prev = typeof loc[keyC] === 'number' ? loc[keyC] : 0;
            if (!fresh.length && count && prev && count > prev) {
              notify('p|' + f.id, 'Yeni bölüm: ' + f.title,
                'Listeye ' + (count - prev) + ' yeni bölüm eklendi. Toplam ' + count + ' bölüm.');
            }
          }
          save[keyK] = [...new Set([...known, ...items.map(i => i.id)])].slice(-300);
          const ep = loc[keyE];
          if (ep && Array.isArray(ep.eps) && fresh.length) {
            const ids = new Set(ep.eps.map(e => e.id));
            fresh.forEach(i => { if (!ids.has(i.id)) ep.eps.push({ id: i.id, t: K.cut(i.t, 80) }); });
            save[keyE] = ep;
          }
        }
        if (count) save[keyC] = count;
        await chrome.storage.local.set(save);
        if (bo) await chrome.storage.local.remove(keyB);
      } catch (e) {
        // YouTube RSS zaman zaman 404 verebiliyor: 1, 2, 4 ... en fazla 24 saat bekle.
        const fails = (bo && bo.fails ? bo.fails : 0) + 1;
        const waitH = Math.min(24, 2 ** (fails - 1));
        await chrome.storage.local.set({ [keyB]: { fails, until: now + waitH * 3600000 } });
      }
    }
    await chrome.storage.local.set({ lastCheck: Date.now() });
  } finally {
    running = false;
  }
}

chrome.notifications.onClicked.addListener(id => {
  const [kind, a, b] = String(id).split('|');
  const url = kind === 'v' ? K.watchUrl(a, b) : kind === 'p' ? K.playlistUrl(a) : null;
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

let lastCmd = 0;
chrome.commands.onCommand.addListener(async cmd => {
  if (Date.now() - lastCmd < 800) return; // tuşa basılı tutmaya karşı
  lastCmd = Date.now();
  if (cmd !== 'add-to-list' && cmd !== 'sleep-episode') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https:\/\/www\.youtube\.com\/watch\?/.test(tab.url || '')) return;
  const msg = cmd === 'add-to-list' ? { cmd: 'addList', what: 'video' } : { cmd: 'sleepEpisode' };
  chrome.tabs.sendMessage(tab.id, msg).catch(() => {});
});

// Yalnızca eklentinin kendi sayfalarından (panel) gelen komutlar; content script'ten gelenler reddedilir.
chrome.runtime.onMessage.addListener((m, sender, send) => {
  // Not: panel bir sekmede açıldığı için sender.tab dolu olabilir; ayırt edici olan sender.url'dir.
  const fromOwnPage = sender.id === chrome.runtime.id &&
    typeof sender.url === 'string' && sender.url.startsWith(chrome.runtime.getURL(''));
  if (!fromOwnPage || !m || m.cmd !== 'checkNow') return;
  checkNew(true).then(() => send({ ok: true }), () => send({ ok: false }));
  return true;
});
