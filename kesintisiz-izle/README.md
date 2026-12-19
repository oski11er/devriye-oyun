# Kesintisiz İzle — YouTube Dizi Asistanı

> Bu klasör `devriye-oyun` deposunun içinde bağımsız bir projedir; oyunla ortak dosyası yoktur.

[![CI](https://github.com/oski11er/devriye-oyun/actions/workflows/kesintisiz-izle-ci.yml/badge.svg)](https://github.com/oski11er/devriye-oyun/actions/workflows/kesintisiz-izle-ci.yml)
[![CodeQL](https://github.com/oski11er/devriye-oyun/actions/workflows/kesintisiz-izle-codeql.yml/badge.svg)](https://github.com/oski11er/devriye-oyun/actions/workflows/kesintisiz-izle-codeql.yml)

YouTube'da dizi ve film izleyenler için Chrome eklentisi (Manifest V3). Reklamı engellemez; bekleme süresini rahatsız edici olmaktan çıkarır, kaldığın yeri unutmaz, bölümler arasında seni elinden tutar. **Sunucu yok, hesap yok, izleme yok.**

## Özellikler

| | Özellik | Ne yapar |
|---|---|---|
| 🔇 | Sessiz reklam | Reklam başlayınca sesi kapatır, bitince eski seviyesine döndürür. Reklamı engellemez, hızlandırmaz, gizlemez. |
| 🎬 | Emojiden Film Bul | Reklam süresince oynatıcının köşesinde 72 soruluk mini oyun; reklam bitince kapanır. |
| ⏭️ | Otomatik atla *(isteğe bağlı)* | YouTube "Reklamı atla"yı gösterdiğinde basar. Varsayılan kapalı. |
| ▶️ | "Devam ediyor musunuz?" | Uyarıyı onaylar, uzun izlemelerde video durmaz. |
| 📍 | Kaldığın yerden devam | Son 50 videonun kaldığı saniye; açınca sorar veya otomatik devam eder. |
| ⏱️ | Akıllı sonraki bölüm | Başlıktan dizi adını ve bölüm numarasını okur (ör. *Kurtlar Vadisi Pusu 1. Bölüm*), aynı dizinin gerçek sonraki bölümünü bulur ve geri sayım kartıyla oraya geçer. Fragman, özet ve alakasız videolar seçilmez; bulunamazsa video durur. |
| 📺 | Sezon/bölüm ekranı | Takip edilen dizilerin bölümleri: izlendi / yarım / yeni. |
| 📌 | Listem | Video veya diziyi sonra izlemek için kaydet (`Alt+Shift+L`). |
| 🔔 | Yeni bölüm bildirimi | Takip edilen listeler saatte bir kontrol edilir. |
| 📊 | İstatistik ve rozetler | Son 7 gün, seri, bitirilen bölüm, oyun rekorları, 6 rozet. |
| 🌍 | 4 dil | Arayüz Türkçe, İngilizce, İspanyolca, Portekizce; bölüm tanıma 10'dan fazla dilde. |
| 💻 | Bilgisayarlar arası senkron | Ayarlar, Listem, takipler, kaldığın yerler ve oyun skoru Chrome hesabınla taşınır. |

## Güvenlik özeti

Ayrıntılar ve tehdit modeli için [SECURITY.md](SECURITY.md).

- Yalnızca 4 izin ve tek site (`https://www.youtube.com/*`); `web_accessible_resources` yok
- Sıkı CSP, satır içi betik/stil yok, `eval` / `innerHTML` yok (derlemede otomatik denetlenir)
- Arayüz kapalı shadow root içinde; mesajlarda gönderici doğrulaması ve komut izin listesi
- Depodan okunan veriler şemaya göre süzülür; URL'ler yalnızca doğrulanmış kimliklerden üretilir
- Çalışma zamanı bağımlılığı yok; CodeQL ve Dependabot açık

## Kurulum (geliştirici modu)

1. [Releases](https://github.com/oski11er/devriye-oyun/releases) sayfasından son `kesintisiz-izle-vX.Y.Z.zip` dosyasını indir ve bir klasöre çıkar (veya depoyu klonla ve `extension/` klasörünü kullan).
2. Chrome'da `chrome://extensions` aç, sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle** → `manifest.json` dosyasının bulunduğu klasörü seç.
4. Açık YouTube sekmelerini bir kez yenile.

Edge'de aynı adımlar `edge://extensions` üzerinden yapılır.

## Geliştirme

```bash
npm ci            # Node 22+; yalnızca test/lint araçları, eklentinin kendisinin bağımlılığı yok
npm run check     # manifest + güvenlik doğrulaması, lint, testler
npm run build     # dist/kesintisiz-izle-vX.Y.Z.zip
```

### Klasör yapısı

```
extension/              Mağazaya giden eklentinin kendisi
  manifest.json         İzinler, CSP, kısayollar
  src/config.js         YouTube seçicileri (YouTube değişirse önce burası)
  src/storage.js        Depolama, senkron, doğrulama ve güvenli URL üretimi
  src/questions.js      Emojiden Film Bul soru havuzu
  src/content.js        YouTube sayfasında çalışan ana betik
  src/background.js     Yeni bölüm kontrolü, bildirimler, kısayollar
  popup.* dashboard.*   Eklenti penceresi ve panel
tests/                  jsdom ile YouTube simülasyonu ve güvenlik testleri
scripts/validate.mjs    Manifest ve kaynak kod güvenlik denetimi
scripts/build.mjs       Mağaza zip'i
docs/                   Gizlilik politikası ve mağaza metinleri
```

GitHub Actions iş akışları deponun kökündeki `.github/workflows/kesintisiz-izle-*.yml` dosyalarındadır ve yalnızca bu klasör değişince çalışır.

### Yeni sürüm yayınlama

1. `extension/manifest.json` ve `package.json` içindeki `version` değerini artır, `CHANGELOG.md`'ye not ekle.
2. `git tag kesintisiz-izle-v1.2.0 && git push origin kesintisiz-izle-v1.2.0`
3. **Kesintisiz İzle — Sürüm** iş akışı testleri çalıştırır, zip'i üretir ve GitHub sürümüne ekler.
4. Bu zip'i [Chrome Web Store geliştirici konsolu](https://chrome.google.com/webstore/devconsole)na yükle. Mağaza metinleri ve izin gerekçeleri [docs/STORE.md](docs/STORE.md) dosyasında.

### YouTube bir şeyi değiştirirse

Eklenti YouTube'un sayfa yapısını okur. Bir özellik bozulursa YouTube'da sağ tık → **İncele** ile yeni sınıf adını bul, `extension/src/config.js` dosyasını güncelle, testleri çalıştır ve yeni sürüm yayınla. Reklam tespiti oynatıcıdaki `ad-showing` / `ad-interrupting` sınıflarına dayanır.

### Çeviri eklemek / düzeltmek

Arayüz metinleri `extension/_locales/<dil>/messages.json` dosyalarındadır (`en` varsayılan). Yeni dil için `en` klasörünü kopyalayıp metinleri çevir; `npm test` eksik anahtar veya mağaza sınırını aşan metin varsa hata verir. Bölüm tanıma kalıpları `extension/src/storage.js` içindeki `EP_PATTERNS`, `BAD_RE` ve `NOISE` ifadeleridir.

### Soru eklemek

`extension/src/questions.js` içine aynı biçimde satır ekle: `{"e": "🦁👑🌅", "c": "an", "t": {"tr": "Aslan Kral", "en": "The Lion King", "es": "El rey león", "pt": "O Rei Leão"}}`. Kategoriler: `yd` yerli dizi, `yf` yerli film, `yb` dünya filmi, `an` animasyon. Soru yalnızca adı yazılan dillerde sorulur; her dilde her kategoride en az 3 soru olmalı.

## Bilinen sınırlar

- Testler jsdom ile YouTube simülasyonunda çalışır; gerçek YouTube'daki A/B testleri farklı davranabilir.
- Otomatik "Reklamı atla" tıklaması tarayıcı açısından sentetiktir; YouTube bunu yok saymaya başlarsa reklam sessiz şekilde oynamaya devam eder.
- YouTube "Devam ediyor musunuz?" için sekme odağını da izliyor; bazı durumlarda otomatik onay yetmeyebilir.
- Sonraki bölüm, başlıkta bölüm numarası olan videolarda çalışır ("1. Bölüm", "Bölüm 12", "2. Sezon 5. Bölüm", "S01E05", "Episode 7"). Numarasız başlıklarda YouTube'un kendi davranışına dokunulmaz.
- Yeni bölüm bildirimi RSS akışına (son ~15 video) ve liste sayfasındaki bölüm sayısına dayanır; YouTube bunları değiştirirse gecikebilir.
- YouTube reklamı sunucuda videoya gömerse (server-side ad insertion) reklam sınıfları gelmeyebilir; o durumda reklam özellikleri devreye girmez, diğerleri çalışır.
- Chrome senkron alanı ~100 KB ile sınırlıdır; ayrıntılı istatistik yalnızca yerel tutulur.

## Lisans

[MIT](LICENSE)
