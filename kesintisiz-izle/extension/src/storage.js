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


  // ---- dil ----
  // chrome.i18n: arayüz metinleri _locales/<dil>/messages.json dosyalarından gelir.
  const t = (k, ...subs) => {
    try { return (chrome.i18n && chrome.i18n.getMessage(k, subs.map(String))) || k; } catch (e) { return k; }
  };
  function lang() {
    let l;
    try { l = (chrome.i18n && chrome.i18n.getUILanguage()) || 'en'; } catch (e) { l = 'en'; }
    const b = String(l).toLowerCase().split(/[-_]/)[0];
    return ['tr', 'en', 'es', 'pt'].includes(b) ? b : 'en';
  }
  function applyI18n(root) {
    root.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
    root.querySelectorAll('[data-i18n-aria]').forEach(e => e.setAttribute('aria-label', t(e.dataset.i18nAria)));
    if (root.documentElement) root.documentElement.lang = lang();
  }

  // ---- bölüm tanıma (çok dilli) ----
  // "Kurtlar Vadisi Pusu 1. Bölüm", "2. Sezon 5. Bölüm", "Season 2 Episode 5", "S01E05", "Episode 7",
  // "Capítulo 12", "Temporada 2 Capítulo 5", "Episódio 3", "Folge 4", "Épisode 6", "Puntata 8", "Серия 9"
  // gibi başlıklardan dizi adını ve bölüm numarasını çıkarır. Fragman, özet vb. bölüm sayılmaz.
  const BAD_RE = /fragman|trailer|tr[aá]iler|teaser|tanıtım|tanitim|özet|ozet|kamera arkas|kesit|sahne|klip|#shorts|reaction|reacci[oó]n|rea[cç][aã]o|react|tepki|inceleme|review|rese[ñn]a|recap|resumen|resumo|avance|adelanto|pr[eé]via|promo|bastidores|making of|behind the scenes|bande[- ]annonce|vorschau|трейлер|анонс|canlı yayın|live stream|en vivo|ao vivo/i;
  const NOISE = /\b(full ?hd|hd|4k|1080p|720p|tek parca|yeni|resmi|official|oficial|izle|full|full episode|completo|completa|turk dizisi|turkish series|serie turca|novela turca|audio espanol|en espanol|doblado al espanol|doblado|subtitulado|sub espanol|legendado|dublado|em portugues|english subtitles?|eng ?sub|subtitles?)\b/g;
  const fold = x => String(x || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const EP = '(?:b[oö]l[uü]m|episode|ep\\.?|cap[ií]tulo|cap\\.|episodio|epis[oó]dio|folge|[ée]pisode|puntata|серия|эпизод)';
  const SEASON = '(?:sezon|season|temporada|staffel|saison|stagione|сезон)';
  const NB = '(?<![\\p{L}\\p{N}])';
  const EP_PATTERNS = [
    // sezon + bölüm
    { re: new RegExp('(\\d{1,2})\\s*\\.?\\s*' + SEASON + '\\s*[,\\-–|:]?\\s*(\\d{1,4})\\s*\\.?\\s*' + EP, 'iu'), s: 1, e: 2 },
    { re: new RegExp(NB + SEASON + '\\s*(\\d{1,2})\\s*[,\\-–|:]?\\s*' + EP + '\\s*#?(\\d{1,4})', 'iu'), s: 1, e: 2 },
    { re: new RegExp(NB + 's(\\d{1,2})\\s*[ .-]?\\s*e(\\d{1,4})(?![\\p{L}\\p{N}])', 'iu'), s: 1, e: 2 },
    { re: new RegExp(NB + 't(\\d{1,2})\\s*[ .-]?\\s*(?:e|ep|cap)\\.?\\s*(\\d{1,4})(?![\\p{L}\\p{N}])', 'iu'), s: 1, e: 2 },
    // yalnızca bölüm: "12. Bölüm", "12 серия"
    { re: new RegExp('(\\d{1,4})\\s*\\.?\\s*(?:b[oö]l[uü]m|серия)', 'iu'), e: 1 },
    // "Bölüm 12", "Episode 12", "Capítulo 12"
    { re: new RegExp(NB + EP + '\\s*[:#\\-–]?\\s*(\\d{1,4})(?![\\p{N}])', 'iu'), e: 1 }
  ];
  function seriesKey(x) {
    return fold(x).replace(NOISE, ' ').replace(/[^a-z0-9\u0400-\u04ff]+/g, ' ').trim();
  }
  function parseEpisode(title) {
    const raw = String(title || '').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660));
    if (!raw || BAD_RE.test(raw)) return null;
    for (const p of EP_PATTERNS) {
      const m = raw.match(p.re);
      if (!m) continue;
      const ep = parseInt(m[p.e], 10);
      if (!(ep > 0 && ep < 5000)) continue;
      const season = p.s ? parseInt(m[p.s], 10) : 0;
      const before = raw.slice(0, m.index).replace(/[\s|\-–:(]+$/, '');
      const after = raw.slice(m.index + m[0].length).replace(/^[\s|\-–:)]+/, '').split(/[|\-–(]/)[0];
      // Dizi adı genelde bölüm ifadesinden öncedir; önce boşsa sonrasını kullan.
      let series = seriesKey(before), name = before;
      if (series.length < 2) { series = seriesKey(after); name = after.trim(); }
      if (series.length < 2) continue;
      // Arama sorgusu: başlıktaki bölüm numarası bir artırılır (dil bağımsız).
      const seg = m[0].replace(/(\d+)(?!.*\d)/, d => String(ep + 1).padStart(d.length, '0'));
      return { series, ep, season, query: (name + ' ' + seg).replace(/\s+/g, ' ').trim().slice(0, 120) };
    }
    return null;
  }
  function sameSeries(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    const A = new Set(a.split(' ')), B = new Set(b.split(' '));
    const inter = [...A].filter(x => B.has(x)).length;
    const small = Math.min(A.size, B.size);
    // Kısa ad uzun adın tamamen içinde (ör. "kurtlar vadisi pusu" ⊂ "kurtlar vadisi pusu atv") veya %75 benzerlik.
    return (inter === small && small >= 2) || inter / Math.max(A.size, B.size) >= 0.75;
  }
  // Adaylar arasından gerçek sonraki bölümü seçer. Bulamazsa null: alakasız bir video asla seçilmez.
  function pickNextEpisode(cur, candidates, curChannel) {
    if (!cur) return null;
    let best = null, bestScore = -1;
    for (const c of candidates || []) {
      if (!c || !isVid(c.id)) continue;
      const p = parseEpisode(c.title);
      if (!p || !sameSeries(cur.series, p.series)) continue;
      let ok;
      if (cur.season && p.season) ok = (p.season === cur.season && p.ep === cur.ep + 1) || (p.season === cur.season + 1 && p.ep === 1 && c.seasonStart);
      else ok = p.ep === cur.ep + 1 && (!cur.season || !p.season || p.season === cur.season);
      if (!ok) continue;
      let score = 10;
      if (curChannel && c.channel && fold(c.channel) === fold(curChannel)) score += 5;
      if (p.series === cur.series) score += 3;
      if (c.source === 'playlist') score += 4;
      if (score > bestScore) { best = c; bestScore = score; }
    }
    return best;
  }

  const KI = {
    DEF_SETTINGS,
    isVid,
    isList,
    cut: str,
    t,
    lang,
    applyI18n,
    parseEpisode,
    sameSeries,
    pickNextEpisode,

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
      const H = t('unitH'), M = t('unitM');
      if (h && m) return h + ' ' + H + ' ' + m + ' ' + M;
      if (h) return h + ' ' + H;
      return m + ' ' + M;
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
