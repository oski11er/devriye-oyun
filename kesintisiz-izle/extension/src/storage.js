// Ortak depolama ve doğrulama yardımcıları: content script, popup, panel ve arka plan birlikte kullanır.
// chrome.storage.sync  -> kullanıcının Chrome hesabıyla bilgisayarlar arasında taşınır (~100 KB, öğe başına 8 KB).
// chrome.storage.local -> yalnızca bu bilgisayarda kalır.
//
// Güvenlik ilkesi: depodan okunan her değer güvenilmez kabul edilir (bozulmuş, eski sürümden kalmış
// veya senkron yoluyla başka bir cihazdan gelmiş olabilir). Bu yüzden okunan veriler şemaya göre
// süzülür ve hiçbir URL depodan olduğu gibi kullanılmaz; URL'ler her zaman doğrulanmış kimliklerden üretilir.
(function (g) {
  'use strict';

  const DEF_SETTINGS = Object.freeze({
    muteAds: true,        // Reklam sırasında sesi kapat
    autoSkip: false,      // "Reklamı atla" çıkınca otomatik bas
    adGame: true,         // Reklam molası oyunu (Emojiden Film Bul)
    autoContinue: true,   // "Devam ediyor musunuz?" uyarısını kapat
    resume: 'ask',        // 'ask' | 'auto' | 'off'
    nextCountdown: true,  // Sonraki bölüm geri sayımı
    countdownSec: 10,
    notify: true,         // Yeni bölüm bildirimi
    stats: true           // İzleme istatistiği
  });
  const POS_MAX = 50;
  const LIST_MAX = 150;
  const sync = chrome.storage.sync;

  // ---- doğrulayıcılar ----
  const VID_RE = /^[A-Za-z0-9_-]{11}$/;
  const LIST_RE = /^[A-Za-z0-9_-]{2,64}$/;
  const isVid = v => typeof v === 'string' && VID_RE.test(v);
  const isList = v => typeof v === 'string' && LIST_RE.test(v);
  const num = (v, min = 0, max = 1e9) => (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, v)) : min);
  const str = (v, n) => {
    const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  };
  const pad = n => String(n).padStart(2, '0');

  function cleanSettings(raw) {
    const s = Object.assign({}, DEF_SETTINGS);
    if (raw && typeof raw === 'object') {
      for (const k of Object.keys(DEF_SETTINGS)) {
        if (typeof raw[k] === typeof DEF_SETTINGS[k]) s[k] = raw[k];
      }
    }
    if (!['ask', 'auto', 'off'].includes(s.resume)) s.resume = 'ask';
    s.countdownSec = [5, 10, 15, 20].includes(s.countdownSec) ? s.countdownSec : 10;
    return s;
  }
  function cleanPos(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [id, v] of Object.entries(raw)) {
      if (!isVid(id) || !Array.isArray(v)) continue;
      out[id] = [num(v[0], 0, 864000) | 0, num(v[1], 0, 864000) | 0, num(v[2], 0, 4e12), str(v[3], 40), isList(v[4]) ? v[4] : ''];
    }
    return out;
  }
  async function safeSet(area, obj) {
    try { await area.set(obj); return true; }
    catch (e) { console.warn('[Kesintisiz İzle] kayıt yapılamadı:', e && e.message); return false; }
  }

  const KI = {
    DEF_SETTINGS,
    isVid,
    isList,
    cut: str,

    today(d = new Date()) {
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    },
    fmt(sec) {
      sec = Math.max(0, Math.floor(sec || 0));
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
    },
    fmtDur(sec) {
      sec = Math.round(sec || 0);
      const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
      if (h && m) return h + ' sa ' + m + ' dk';
      if (h) return h + ' sa';
      return m + ' dk';
    },

    // ---- güvenli URL üreticiler (yalnızca doğrulanmış kimliklerden) ----
    thumb(id) {
      return isVid(id) ? 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' : 'icons/icon128.png';
    },
    watchUrl(id, list, t) {
      if (!isVid(id)) return null;
      let u = 'https://www.youtube.com/watch?v=' + id;
      if (isList(list)) u += '&list=' + list;
      if (t && num(t) > 0) u += '&t=' + (num(t) | 0) + 's';
      return u;
    },
    playlistUrl(list) {
      return isList(list) ? 'https://www.youtube.com/playlist?list=' + list : null;
    },
    itemUrl(it) {
      return it.type === 'series' ? KI.playlistUrl(it.id) : KI.watchUrl(it.id, it.list);
    },

    // ---- Ayarlar (sync) ----
    async settings() {
      const r = await sync.get('settings');
      return cleanSettings(r.settings);
    },
    async setSettings(patch) {
      const s = cleanSettings(Object.assign(await KI.settings(), patch));
      await safeSet(sync, { settings: s });
      return s;
    },
    cleanSettings,

    // ---- Kaldığın yer (sync, son 50 video) ----
    // pos[videoId] = [saniye, süre, zaman, başlık, listId]
    async getPos() {
      const r = await sync.get('pos');
      return cleanPos(r.pos);
    },
    async savePos(map) {
      const e = Object.entries(cleanPos(map)).sort((a, b) => b[1][2] - a[1][2]).slice(0, POS_MAX);
      return safeSet(sync, { pos: Object.fromEntries(e) });
    },
    async removePos(id) {
      const p = await KI.getPos();
      delete p[id];
      return safeSet(sync, { pos: p });
    },

    // ---- Listem (sync, öğe başına ayrı anahtar) ----
    async list() {
      const all = await sync.get(null);
      return Object.entries(all)
        .filter(([k, v]) => k.startsWith('L:') && v && typeof v === 'object')
        .map(([, v]) => ({
          type: v.type === 'series' ? 'series' : 'video',
          id: v.id, list: isList(v.list) ? v.list : '',
          title: str(v.title, 70), channel: str(v.channel, 40),
          thumb: isVid(v.thumb) ? v.thumb : '', added: num(v.added, 0, 4e12)
        }))
        .filter(v => (v.type === 'series' ? isList(v.id) : isVid(v.id)))
        .sort((a, b) => b.added - a.added);
    },
    async addList(item) {
      const ok = item && (item.type === 'series' ? isList(item.id) : isVid(item.id));
      if (!ok) return false;
      if ((await KI.list()).length >= LIST_MAX) return false;
      return safeSet(sync, {
        ['L:' + item.id]: {
          type: item.type === 'series' ? 'series' : 'video', id: item.id,
          list: isList(item.list) ? item.list : '',
          title: str(item.title, 70), channel: str(item.channel, 40),
          thumb: isVid(item.thumb) ? item.thumb : '', added: Date.now()
        }
      });
    },
    async removeList(id) {
      if (isVid(id) || isList(id)) await sync.remove('L:' + id);
    },

    // ---- Takip edilen diziler (sync) ----
    async follows() {
      const all = await sync.get(null);
      return Object.entries(all)
        .filter(([k, v]) => k.startsWith('F:') && v && typeof v === 'object' && isList(v.id))
        .map(([, v]) => ({
          id: v.id, title: str(v.title, 70), channel: str(v.channel, 40),
          thumb: isVid(v.thumb) ? v.thumb : '', added: num(v.added, 0, 4e12),
          watched: Array.isArray(v.watched) ? v.watched.filter(isVid).slice(-150) : []
        }))
        .sort((a, b) => b.added - a.added);
    },
    async follow(f) {
      if (!f || !isList(f.id)) return false;
      const k = 'F:' + f.id;
      const old = (await sync.get(k))[k];
      return safeSet(sync, {
        [k]: {
          id: f.id, title: str(f.title, 70), channel: str(f.channel, 40),
          thumb: isVid(f.thumb) ? f.thumb : '', added: old ? num(old.added, 0, 4e12) : Date.now(),
          watched: old && Array.isArray(old.watched) ? old.watched.filter(isVid).slice(-150) : []
        }
      });
    },
    async unfollow(id) {
      if (isList(id)) await sync.remove('F:' + id);
    },
    async markWatched(listId, vid) {
      if (!isList(listId) || !isVid(vid)) return;
      const k = 'F:' + listId;
      const f = (await sync.get(k))[k];
      if (!f) return;
      const w = new Set(Array.isArray(f.watched) ? f.watched.filter(isVid) : []);
      if (w.has(vid)) return;
      w.add(vid);
      f.watched = [...w].slice(-150);
      await safeSet(sync, { [k]: f });
    },

    // ---- Oyun ve rozetler (sync) ----
    async game() {
      const r = (await sync.get('game')).game || {};
      return {
        best: num(r.best) | 0, right: num(r.right) | 0, total: num(r.total) | 0,
        bestStreak: num(r.bestStreak) | 0, streak: num(r.streak) | 0
      };
    },
    async setGame(gm) {
      return safeSet(sync, { game: gm });
    },
    async badges() {
      const r = await sync.get('badges');
      return Array.isArray(r.badges) ? r.badges.filter(b => typeof b === 'string' && b.length < 20) : [];
    },
    async addBadges(ids) {
      const cur = new Set(await KI.badges());
      let changed = false;
      ids.forEach(i => { if (!cur.has(i)) { cur.add(i); changed = true; } });
      if (changed) await safeSet(sync, { badges: [...cur] });
      return [...cur];
    }
  };

  g.KI = Object.freeze(KI);
})(globalThis);
