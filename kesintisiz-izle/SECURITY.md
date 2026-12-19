# Güvenlik

Kesintisiz İzle her gün milyonlarca kişinin kullandığı bir sitede (YouTube) çalışır ve kullanıcının izleme geçmişine dokunur. Bir eklenti ele geçirilirse, onu kuran herkes etkilenir. Bu yüzden güvenlik bir özellik değil, varsayılan tasarım ilkesidir.

## Güvenlik açığı bildirme

Bir açık bulduysan lütfen herkese açık issue **açma**. GitHub'da bu deponun **Security → Report a vulnerability** sekmesinden gizli bildirim gönder. 72 saat içinde dönüş yapılır; düzeltme yayınlanana kadar ayrıntılar gizli tutulur.

## Tehdit modeli

| Tehdit | Örnek | Önlem |
|---|---|---|
| Sayfa içeriğiyle enjeksiyon (XSS) | Video başlığına `<img onerror=...>` yazılması | Hiçbir yerde `innerHTML` yok; tüm metinler `textContent` ile basılır. ESLint ve `scripts/validate.mjs` HTML enjeksiyonu yapan API'leri derlemede reddeder. |
| Sayfa betiklerinin eklenti arayüzüne erişmesi | YouTube'daki başka bir betiğin oyun kartını okuması/değiştirmesi | Arayüz **kapalı** (closed) shadow root içinde; stiller `adoptedStyleSheets` ile, sayfanın CSS'inden ve Trusted Types politikasından bağımsız. |
| Sahte mesajlar | Başka bir eklentinin veya ele geçirilmiş bir sayfanın komut göndermesi | Content script yalnızca bu eklentinin popup/arka planından (`sender.id` eşleşmesi, sekme yok) gelen ve izin listesindeki 4 komutu kabul eder. Arka plan, panelden yalnızca `checkNow`, YouTube sekmelerinden yalnızca `findNext` komutunu kabul eder (başlık uzunluğu sınırlı, sekme başına hız sınırı). `onMessageExternal` dinlenmez. |
| Bozuk veya kötü niyetli depolanmış veri | Senkron yoluyla gelen `javascript:` adresi, dev boyutlu veri | Depodan okunan her değer şemaya göre süzülür; video kimliği `^[A-Za-z0-9_-]{11}$`, liste kimliği `^[A-Za-z0-9_-]{2,64}$` olmalı. **Hiçbir URL depodan olduğu gibi açılmaz**; tüm bağlantılar doğrulanmış kimliklerden yeniden üretilir. Metinler kısaltılır, kontrol karakterleri temizlenir. |
| Ağ üzerinden saldırı | Ortadaki adam, sahte RSS veya arama içeriği | Yalnızca `https://www.youtube.com` adresine istek atılır (manifest izni + kod içi kontrol + CSP `connect-src`). İsteklerde çerez gönderilmez (`credentials: 'omit'`), yönlendirme kabul edilmez, 10 sn zaman aşımı ve 3 MB boyut sınırı vardır. RSS ve arama sonuçlarından gelen kimlikler doğrulanmadan kullanılmaz; arama verisi `JSON.parse` ile okunur, kod çalıştırılmaz. Sonraki bölüm araması çerezsiz yapılır, kullanıcının YouTube geçmişine yazılmaz. |
| Eklenti sayfalarında kod enjeksiyonu | Popup veya panelde dışarıdan betik çalışması | Manifest'te sıkı CSP: `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Satır içi betik/stil yok; `eval`, `new Function` yasak. |
| Fazla yetki | Ele geçirilmiş eklentinin bankacılık sitelerini okuması | Yalnızca 4 izin (`storage`, `alarms`, `notifications`, `activeTab`) ve tek bir site (`https://www.youtube.com/*`). `tabs`, `<all_urls>`, `scripting`, `cookies` istenmez. `web_accessible_resources` yok; siteler eklentiyi tespit edemez. |
| İstenmeyen otomatik tıklama | Eklentinin kullanıcının açtığı bir onay penceresine basması | "Devam ediyor musunuz?" yalnızca video duraklatılmışken ve kullanıcı son 3 saniyede hiçbir şeye dokunmamışken onaylanır. "Reklamı atla" yalnızca oynatıcının içinde, reklam oynarken ve buton görünür/etkinken aranır. |
| Tedarik zinciri | Kötü niyetli bir npm paketi | Eklentinin **hiçbir çalışma zamanı bağımlılığı yoktur**; paket yalnızca bu depodaki kodu içerir. npm paketleri sadece test/lint içindir ve kilit dosyasıyla sabitlenir. Dependabot haftalık günceller, CodeQL her değişikliği tarar. |
| Hizmet dışı bırakma | RSS'in sürekli hata vermesi, sonsuz döngü | Hata alan liste için üstel bekleme (1, 2, 4 … en fazla 24 saat); tek turda en fazla 40 dizi; aynı anda tek kontrol; kısayollar için hız sınırı. |
| Gizlilik sızıntısı | İzleme geçmişinin üçüncü kişilere gitmesi | Sunucu yok, analiz/izleme yok. Veriler yalnızca tarayıcıda ve kullanıcının Chrome senkron alanında. Dışa aktarma ekranı dosyanın izleme geçmişi içerdiği konusunda uyarır. |

## Otomatik kontroller

`kesintisiz-izle/` klasörünü değiştiren her `push` ve `pull request`'te GitHub Actions şunları çalıştırır:

- `npm run validate`: manifest izinleri, CSP, yasaklı API'ler, satır içi betik/stil, `http://` adresleri
- `npm run lint`: ESLint, `eval`, `innerHTML`, `document.write` gibi kalıplar hata sayılır
- `npm test`: 40'tan fazla test (sahte gönderici reddi, kötü niyetli kimlik reddi, güvenli URL üretimi, oynatıcı dışındaki sahte butonun yok sayılması vb.)
- CodeQL `security-extended` taraması (ayrıca her hafta)

## Bakımcı kontrol listesi

Eklentinin en zayıf halkası çoğu zaman kod değil, hesaplardır. Ele geçirilen bir geliştirici hesabı, kötü amaçlı bir güncellemeyi tüm kullanıcılara gönderebilir.

- [ ] Chrome Web Store'a bağlı Google hesabında **iki adımlı doğrulama** (tercihen güvenlik anahtarı) açık
- [ ] GitHub hesabında iki adımlı doğrulama açık
- [ ] `main` dalı korumalı: doğrudan push kapalı, CI geçmeden birleştirme yok
- [ ] Depo ayarlarında **Private vulnerability reporting**, **Secret scanning** ve **Dependabot alerts** açık
- [ ] Mağazaya yalnızca `Release` iş akışının ürettiği zip yükleniyor
- [ ] Eklentiyi satın almak isteyen tekliflere dikkat: satın alınan popüler eklentiler sıkça kötü amaçlı güncellemelerle kullanıcılara saldırmak için kullanılır
