// Manifest ve kaynak kod için güvenlik/mağaza kontrolleri. CI'da ve her derlemede çalışır.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../extension/', import.meta.url).pathname;
const m = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const errors = [];
const fail = msg => errors.push(msg);

if (m.manifest_version !== 3) fail('manifest_version 3 olmalı');
if (!/^\d+\.\d+\.\d+$/.test(m.version)) fail('version x.y.z biçiminde olmalı');
// Ad ve açıklama çeviri dosyalarından gelir: her dilde mağaza sınırları kontrol edilir.
if (!m.default_locale || !existsSync(join(root, '_locales', m.default_locale, 'messages.json'))) fail('default_locale ve çeviri dosyası gerekli');
for (const loc of existsSync(join(root, '_locales')) ? readdirSync(join(root, '_locales')) : []) {
  const msgs = JSON.parse(readFileSync(join(root, '_locales', loc, 'messages.json'), 'utf8'));
  const val = v => (/^__MSG_(\w+)__$/.test(v) ? msgs[v.slice(6, -2)]?.message : v) || '';
  if (val(m.description).length > 132) fail(loc + ': açıklama 132 karakteri aşıyor');
  if (val(m.name).length > 75) fail(loc + ': ad 75 karakteri aşıyor');
  if (!val(m.name)) fail(loc + ': ad çevirisi eksik');
}

const allowedPerms = ['storage', 'alarms', 'notifications', 'activeTab'];
for (const p of m.permissions || []) if (!allowedPerms.includes(p)) fail('beklenmeyen izin: ' + p);
const hosts = m.host_permissions || [];
if (hosts.length !== 1 || hosts[0] !== 'https://www.youtube.com/*') fail('host izni yalnızca https://www.youtube.com/* olmalı');
if (m.web_accessible_resources) fail('web_accessible_resources kullanılmamalı (eklenti tespit edilebilir olur)');
if (m.externally_connectable) fail('externally_connectable tanımlanmamalı');

const csp = m.content_security_policy?.extension_pages || '';
for (const need of ["script-src 'self'", "object-src 'none'", "base-uri 'none'"]) if (!csp.includes(need)) fail('CSP eksik: ' + need);
if (/unsafe-(inline|eval)/.test(csp)) fail('CSP unsafe-inline/unsafe-eval içermemeli');

const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p); else files.push(p);
  }
})(root);

for (const f of files) {
  if (!/\.(js|html)$/.test(f)) continue;
  const src = readFileSync(f, 'utf8');
  const rel = f.slice(root.length);
  if (/\beval\s*\(|new Function\s*\(/.test(src)) fail(rel + ': eval/new Function kullanılmış');
  if (/\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(src.replace(/\/\/.*$/gm, ''))) fail(rel + ': HTML enjeksiyonu riski');
  if (/<script[^>]+src=["']https?:/i.test(src)) fail(rel + ': uzaktan betik yükleniyor');
  if (/\bon[a-z]+=["']/i.test(src) && rel.endsWith('.html')) fail(rel + ': satır içi olay işleyicisi (CSP ile çalışmaz)');
  if (/style=["']/i.test(src) && rel.endsWith('.html')) fail(rel + ': satır içi style (CSP ile çalışmaz)');
  if (/<style>/i.test(src) && rel.endsWith('.html')) fail(rel + ': satır içi <style> (CSP ile çalışmaz)');
  if (/http:\/\//.test(src)) fail(rel + ': şifresiz http adresi');
}

const referenced = [
  m.background.service_worker, m.action.default_popup, m.options_page,
  ...Object.values(m.icons), ...m.content_scripts.flatMap(c => c.js)
];
for (const r of referenced) if (!existsSync(join(root, r))) fail('eksik dosya: ' + r);

if (errors.length) { console.error('Doğrulama BAŞARISIZ:\n - ' + errors.join('\n - ')); process.exit(1); }
console.log('Doğrulama başarılı: manifest v' + m.version + ', ' + files.length + ' dosya kontrol edildi.');
