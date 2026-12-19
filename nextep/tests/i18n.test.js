// Çok dillilik: çeviri dosyaları, çok dilli bölüm tanıma, dile göre arayüz ve soru havuzu.
const fs = require('fs'); const path = require('path'); const { JSDOM } = require('jsdom');
const ext = path.join(__dirname, '..', 'extension');
const i18nMock = require('./i18n-mock');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1) bölüm tanıma (çok dilli)
global.chrome = { storage: { sync: {} }, i18n: i18nMock('en') };
require(path.join(ext, 'src', 'storage.js'));
const K = globalThis.KI;
const cases = [
  ['Kurtlar Vadisi Pusu 1. Bölüm', 'kurtlar vadisi pusu', 1, 0, 'Kurtlar Vadisi Pusu 2. Bölüm'],
  ['Muhteşem Yüzyıl 2. Sezon 5. Bölüm', 'muhtesem yuzyil', 5, 2, 'Muhteşem Yüzyıl 2. Sezon 6. Bölüm'],
  ['Breaking Bad Season 2 Episode 5', 'breaking bad', 5, 2, 'Breaking Bad Season 2 Episode 6'],
  ['Ezel S01E05', 'ezel', 5, 1, 'Ezel S01E06'],
  ['Kara Sevda Capítulo 12 (Audio Español)', 'kara sevda', 12, 0, 'Kara Sevda Capítulo 13'],
  ['Amor Eterno - Capítulo 13 | Doblado al Español', 'amor eterno', 13, 0, 'Amor Eterno Capítulo 14'],
  ['Erkenci Kuş Temporada 2 Capítulo 7', 'erkenci kus', 7, 2, 'Erkenci Kuş Temporada 2 Capítulo 8'],
  ['Fatmagül Episódio 3 | Legendado', 'fatmagul', 3, 0, 'Fatmagül Episódio 4'],
  ['Dark Folge 4', 'dark', 4, 0, 'Dark Folge 5'],
  ['Lupin Épisode 6', 'lupin', 6, 0, 'Lupin Épisode 7']
];
for (const [t, series, ep, season, query] of cases) {
  const p = K.parseEpisode(t);
  ok(p && p.series === series && p.ep === ep && p.season === season && p.query === query, 'parse: ' + t + ' → ' + JSON.stringify(p));
}
for (const t of ['Kara Sevda Capítulo 12 Avance', 'Ertugrul Episode 7 Trailer', 'Fatmagül Episódio 3 Prévia', 'Resumen Capítulo 40', 'Kedi videosu'])
  ok(K.parseEpisode(t) === null, 'not an episode: ' + t);
ok(K.sameSeries(K.parseEpisode('Kara Sevda Capítulo 12 (Audio Español)').series, K.parseEpisode('Kara Sevda - Capítulo 13 | Doblado al Español').series), 'same series across channel naming styles');
ok(!K.sameSeries(K.parseEpisode('Kara Sevda Capítulo 12').series, K.parseEpisode('Kara Para Aşk Capítulo 13').series), 'different series not merged');

// 2) çeviri dosyaları tutarlı
const locs = fs.readdirSync(path.join(ext, '_locales'));
const load = l => JSON.parse(fs.readFileSync(path.join(ext, '_locales', l, 'messages.json'), 'utf8'));
const en = load('en'); const enKeys = Object.keys(en).sort().join();
for (const l of locs) {
  const m = load(l);
  ok(Object.keys(m).sort().join() === enKeys, l + ': same keys as en');
  ok(m.extDesc.message.length <= 132 && m.extName.message.length <= 75, l + ': store limits (name ≤75, description ≤132)');
  const bad = Object.entries(m).filter(([k, v]) => JSON.stringify(Object.keys(v.placeholders || {})) !== JSON.stringify(Object.keys(en[k].placeholders || {})));
  ok(!bad.length, l + ': placeholders match en ' + bad.map(b => b[0]));
}
ok(['en', 'tr', 'es', 'pt_BR', 'pt_PT'].every(l => locs.includes(l)), 'locales: en, tr, es, pt_BR, pt_PT');

// 3) koddaki tüm anahtarlar çeviride var
const src = ['src/content.js', 'src/background.js', 'src/storage.js', 'popup.js', 'dashboard.js', 'popup.html', 'dashboard.html', 'manifest.json']
  .map(f => fs.readFileSync(path.join(ext, f), 'utf8')).join('\n');
const used = new Set([...src.matchAll(/\bT\('([A-Za-z0-9]+)'/g), ...src.matchAll(/K\.t\('([A-Za-z0-9]+)'/g), ...src.matchAll(/data-i18n="([A-Za-z0-9]+)"/g), ...src.matchAll(/__MSG_([A-Za-z0-9]+)__/g), ...src.matchAll(/t\('(unit[HM])'\)/g)].map(m => m[1]));
for (const b of ['bgNight', 'bgMarathon', 'bgLoyal', 'bgEmoji', 'bgBuff', 'bgCollector']) { used.add(b); used.add(b + 'D'); }
const missing = [...used].filter(k => !en[k]);
ok(!missing.length, 'every used key exists (' + used.size + ' keys) ' + missing);

// 4) Panel İspanyolca, oyun İngilizce
(async () => {
  const html = fs.readFileSync(path.join(ext, 'dashboard.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '').replace(/<link[^>]+>/g, '');
  const dom = new JSDOM(html, { url: 'chrome-extension://x/dashboard.html#ayarlar', runScripts: 'outside-only' });
  const w = dom.window; const mk = () => ({ get: async () => ({}), set: async () => {}, remove: async () => {}, clear: async () => {} });
  w.chrome = { i18n: i18nMock('es'), storage: { sync: mk(), local: mk(), onChanged: { addListener() {} } }, runtime: { sendMessage: async () => ({}) } };
  w.eval(fs.readFileSync(path.join(ext, 'src/storage.js'), 'utf8')); w.eval(fs.readFileSync(path.join(ext, 'dashboard.js'), 'utf8'));
  await sleep(200);
  const nav = [...w.document.querySelectorAll('#nav a')].map(a => a.textContent);
  ok(nav.join('|') === 'Seguir viendo|Mi lista|Mis series|Estadísticas|Ajustes', 'dashboard in Spanish: ' + nav.join(' | '));
  ok(w.document.documentElement.lang === 'es' && w.document.querySelector('#v-ayarlar h1').textContent === 'Ajustes', 'html lang and headings localized');
  ok(![...w.document.querySelectorAll('[data-i18n]')].some(e => !e.textContent.trim()), 'no empty translated element');

  const d2 = new JSDOM('<div id="movie_player" class="html5-video-player"><video class="html5-main-video"></video></div>', { url: 'https://www.youtube.com/watch?v=abc12345678', runScripts: 'outside-only' });
  const v2 = d2.window; let roots = [];
  const origAS = v2.Element.prototype.attachShadow; v2.Element.prototype.attachShadow = function (o) { const r = origAS.call(this, o); roots.push(r); return r; };
  v2.chrome = { i18n: i18nMock('en'), runtime: { id: 'x', sendMessage: async () => null, onMessage: { addListener() {} } }, storage: { sync: mk(), local: mk(), onChanged: { addListener() {} } } };
  const vid = v2.document.querySelector('video'); const st = { muted: false };
  Object.defineProperty(vid, 'duration', { get: () => 20 }); Object.defineProperty(vid, 'currentTime', { get: () => 1 });
  Object.defineProperty(vid, 'paused', { get: () => false }); Object.defineProperty(vid, 'readyState', { get: () => 4 });
  Object.defineProperty(vid, 'muted', { get: () => st.muted, set: x => { st.muted = x; } });
  Object.defineProperty(v2.document.getElementById('movie_player'), 'clientWidth', { get: () => 900 });
  for (const f of ['src/config.js', 'src/storage.js', 'src/questions.js', 'src/content.js']) v2.eval(fs.readFileSync(path.join(ext, f), 'utf8'));
  await sleep(700);
  v2.document.getElementById('movie_player').classList.add('ad-showing'); await sleep(400);
  const R = roots[0];
  const cat = R.getElementById('cat').textContent; const opts = [...R.getElementById('opts').children].map(b => b.textContent);
  const enTitles = new Set(v2.KI_QUESTIONS.filter(q => q.t.en).map(q => q.t.en));
  ok(['Movie', 'Animation'].includes(cat), 'English game category: ' + cat);
  ok(opts.length === 3 && opts.every(o => enTitles.has(o)), 'English options from world pool only: ' + opts.join(', '));
  ok(R.getElementById('next').textContent.startsWith('Next episode in'), 'content UI in English');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
