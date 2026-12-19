// chrome.i18n taklidi: _locales/<dil>/messages.json dosyasını okur, $1.. yer tutucularını doldurur.
const fs = require('fs'); const path = require('path');
module.exports = function i18nMock(locale = 'tr') {
  const dir = { tr: 'tr', en: 'en', es: 'es', pt: 'pt_BR' }[locale] || locale;
  const msgs = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', '_locales', dir, 'messages.json'), 'utf8'));
  return {
    getUILanguage: () => locale,
    getMessage: (key, subs) => {
      const m = msgs[key]; if (!m) return '';
      const arr = subs == null ? [] : [].concat(subs);
      let out = m.message;
      for (const [name, ph] of Object.entries(m.placeholders || {})) {
        const n = +ph.content.slice(1);
        out = out.split('$' + name.toUpperCase() + '$').join(arr[n - 1] != null ? String(arr[n - 1]) : '');
      }
      return out;
    }
  };
};
