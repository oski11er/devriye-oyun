// Arka plan betiği: RSS ayrıştırma, bildirim, hata sonrası bekleme ve gönderici doğrulaması.
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const dir = path.join(__dirname, '..', 'extension', 'src');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const store = d => ({ _d: d, get: async k => { if (k == null) return { ...d }; if (typeof k === 'string') return k in d ? { [k]: d[k] } : {}; const o = {}; k.forEach(x => { if (x in d) o[x] = d[x]; }); return o; }, set: async o => Object.assign(d, o), remove: async k => { [].concat(k).forEach(x => delete d[x]); } });
const sync = { settings: { notify: true }, 'F:PL1': { id: 'PL1', title: 'Dizi', channel: 'K', added: 1, watched: [] } };
const local = { 'known:PL1': ['AAAAAAAAAAA'] };
const notes = []; const opened = []; const searched = []; let onMsg, onClick; let feedOk = true;
const feed = '<feed><entry><yt:videoId>AAAAAAAAAAA</yt:videoId><title>Bölüm 1</title></entry><entry><yt:videoId>BBBBBBBBBBB</yt:videoId><title>Bölüm 2 &amp; Final</title></entry><entry><yt:videoId>"><script></yt:videoId><title>kötü</title></entry></feed>';
const ctx = {
  console, setTimeout, clearTimeout, AbortController, URL,
  fetch: async url => {
    if (url.includes('/feeds/')) return feedOk ? { ok: true, headers: { get: () => null }, text: async () => feed } : { ok: false, status: 404, headers: { get: () => null } };
    if (url.includes('/results?')) {
      searched.push(url);
      const data = { contents: { list: [
        { videoRenderer: { videoId: 'TTTTTTTTTTT', title: { runs: [{ text: 'Kurtlar Vadisi Pusu 2. Bölüm Fragmanı' }] }, ownerText: { runs: [{ text: 'KV' }] } } },
        { videoRenderer: { videoId: 'UUUUUUUUUUU', title: { runs: [{ text: 'Arka Sokaklar 2. Bölüm' }] } } },
        { lockupViewModel: { contentId: 'NNNNNNNNNNN', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', metadata: { lockupMetadataViewModel: { title: { content: 'Kurtlar Vadisi Pusu 2. Bölüm' } } } } }
      ] } };
      return { ok: true, headers: { get: () => null }, text: async () => '<script>var ytInitialData = ' + JSON.stringify(data) + ';</script>' };
    }
    return { ok: true, headers: { get: () => null }, text: async () => '"numVideosText":{"runs":[{"text":"2"}' };
  },
  chrome: {
    i18n: require('./i18n-mock')('tr'),
    runtime: { id: 'me', getURL: p => 'chrome-extension://me/' + p, onInstalled: { addListener() {} }, onStartup: { addListener() {} }, onMessage: { addListener: f => { onMsg = f; } } },
    alarms: { get() {}, create() {}, onAlarm: { addListener() {} } },
    storage: { sync: store(sync), local: store(local) },
    notifications: { create: (id, o) => notes.push([id, o]), clear() {}, onClicked: { addListener: f => { onClick = f; } } },
    commands: { onCommand: { addListener() {} } },
    tabs: { create: o => opened.push(o.url), query: async () => [] }
  }
};
ctx.globalThis = ctx;
ctx.importScripts = f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx);
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir, 'background.js'), 'utf8'), ctx);
const ask = (m, sender) => new Promise(r => { const ret = onMsg(m, sender, r); if (!ret) setTimeout(() => r('ignored'), 30); });
(async () => {
  ok(await ask({ cmd: 'checkNow' }, { id: 'me', url: 'https://www.youtube.com/watch?v=x', tab: { id: 1 } }) === 'ignored', 'checkNow from content script rejected');
  ok(await ask({ cmd: 'checkNow' }, { id: 'other', url: 'chrome-extension://other/x.html' }) === 'ignored', 'checkNow from other extension rejected');
  const r = await ask({ cmd: 'checkNow' }, { id: 'me', url: 'chrome-extension://me/dashboard.html', tab: { id: 2 } });
  ok(r && r.ok, 'checkNow from own dashboard tab accepted');
  ok(notes.length === 1 && notes[0][0] === 'v|BBBBBBBBBBB|PL1' && notes[0][1].message === 'Bölüm 2 & Final', 'one new-episode notification, invalid id dropped');
  ok(local['known:PL1'].length === 2 && !local['known:PL1'].some(x => x.includes('<')), 'known list updated safely');
  onClick('v|BBBBBBBBBBB|PL1'); onClick('v|javascript:alert(1)|PL1'); onClick('p|PL1&x=<y>');
  ok(opened.length === 1 && opened[0] === 'https://www.youtube.com/watch?v=BBBBBBBBBBB&list=PL1', 'notification click opens only validated URL');
  feedOk = false; await ask({ cmd: 'checkNow' }, { id: 'me', url: 'chrome-extension://me/dashboard.html' });
  ok(local['backoff:PL1'] && local['backoff:PL1'].fails === 1, 'feed error records backoff');
  feedOk = true; await ask({ cmd: 'checkNow' }, { id: 'me', url: 'chrome-extension://me/dashboard.html' });
  ok(!local['backoff:PL1'], 'backoff cleared after success');
  const yt = { id: 'me', url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA', tab: { id: 7 } };
  const nx = await ask({ cmd: 'findNext', title: 'Kurtlar Vadisi Pusu 1. Bölüm', channel: 'KV' }, yt);
  ok(nx && nx.id === 'NNNNNNNNNNN', 'search finds real episode 2 (trailer and other series skipped): ' + JSON.stringify(nx));
  ok(searched.length === 1 && decodeURIComponent(searched[0]).includes('Kurtlar Vadisi Pusu 2. Bölüm'), 'search query built from series + next episode');
  ok(await ask({ cmd: 'findNext', title: 'x 1. Bölüm' }, yt) === null, 'per-tab rate limit');
  ok(await ask({ cmd: 'findNext', title: 'Kurtlar Vadisi Pusu 1. Bölüm' }, { id: 'me', url: 'https://evil.example/', tab: { id: 8 } }) === 'ignored', 'findNext from non-YouTube page rejected');
  ok(await ask({ cmd: 'findNext', title: 'a'.repeat(400) }, { ...yt, tab: { id: 9 } }) === 'ignored', 'oversized title rejected');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
