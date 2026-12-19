# Değişiklik günlüğü

## 1.4.0 — 2026-12-19

### Yeni kimlik: NextEp
- Eklentinin adı **NextEp** oldu (tüm dillerde "NextEp — … for YouTube"). Klasör, iş akışları ve sürüm etiketleri `nextep` olarak yeniden adlandırıldı (`nextep-vX.Y.Z`).
- Yeni ikon: açık kırmızı zemin üzerinde "sonraki bölüm" simgesi.
- **Açık kırmızı, sade arayüz:** popup, panel ve oynatıcı üstündeki kartlar açık temaya geçti; büyük, net butonlar.
- Paneldeki üst boşluk hatası düzeltildi (başlıklar menüye yapışıyordu); istatistikte gün satırları artık kaymıyor.
- İletişim: nextep1@gmail.com (gizlilik politikalarında ve web sitesinde).
- Mağaza görselleri (4 dil × 5 ekran görüntüsü, 440×280 ve 1400×560 tanıtım görselleri) `docs/store/` klasöründe.

## 1.3.0 — 2026-12-19

### Uluslararası kullanım
- Arayüz **Türkçe, İngilizce, İspanyolca ve Portekizce** (`_locales/en, tr, es, pt_BR, pt_PT`); tarayıcının diline göre otomatik seçilir, desteklenmeyen dillerde İngilizce.
- **Çok dilli bölüm tanıma:** "Bölüm", "Episode", "Season/Episode", "S01E05", "Capítulo", "Temporada", "Episodio", "Episódio", "Folge", "Épisode", "Puntata", "Серия". "Audio Español", "Doblado", "Legendado" gibi kanal ekleri dizi adından ayıklanır; avance, prévia, resumen, trailer gibi videolar bölüm sayılmaz.
- Sonraki bölüm araması dil bağımsız: başlıktaki bölüm numarası bir artırılarak aranır ("Kara Sevda Capítulo 12" → "Kara Sevda Capítulo 13").
- **Emojiden Film Bul dile göre:** Türk kullanıcılar yerli dizi/film + dünya filmlerini, diğer diller dünya filmleri ve animasyonları kendi dillerindeki adlarıyla görür (83 soru; 11 yeni).
- Tarih, gün adı ve süre birimleri kullanıcının dilinde.
- Mağaza metinleri (EN/ES/PT) ve İngilizce gizlilik politikası eklendi.

### Geliştirme
- `tests/i18n.test.js`: çeviri dosyaları aynı anahtarlara sahip mi, mağaza karakter sınırları, koddaki her anahtarın çevirisi var mı, 10+ dilde bölüm tanıma, İspanyolca panel ve İngilizce oyun.

## 1.2.0 — 2026-12-19

Telefonda yapılan ilk gerçek testin geri bildirimine göre.

### Değişti
- **Akıllı sonraki bölüm:** Geri sayım kartı artık oynatma listesi gerektirmiyor. Eklenti başlıktan dizi adını ve bölüm numarasını okur ("1. Bölüm", "Bölüm 12", "2. Sezon 5. Bölüm", "S01E05", "Episode 7"), aynı dizinin bir sonraki bölümünü önce oynatma listesinde ve önerilerde, sonra YouTube aramasında bulur ve doğrudan oraya geçer.
- Fragman, özet, kamera arkası ve başka dizilerin bölümleri seçilmez. Sonraki bölüm bulunamazsa alakasız bir video başlamasın diye video durdurulur.
- Önceki sürümde liste dışında izlenen bölümlerde kart hiç çıkmıyordu ve YouTube'un "sonraki" butonu alakasız video açabiliyordu; düzeltildi.

### Kaldırıldı
- Uyku zamanlayıcı ve `Alt+Shift+S` kısayolu (YouTube'da zaten var).

### Güvenlik
- Yeni `findNext` mesajı yalnızca YouTube sekmelerinden, sınırlı başlık uzunluğu ve sekme başına hız sınırıyla kabul edilir; arama çerezsiz yapılır.

## 1.1.0 — 2026-12-19

### Güçlendirme (araştırmaya dayalı)
- YouTube'un Kasım 2026'da test etmeye başladığı yeni "clean-player" reklam düzeni destekleniyor (`ytp-skip-ad-button--clean-player`); atla butonu sınıf parçasıyla eşleşiyor.
- Reklam tespiti `ad-showing` sınıfına ek olarak `ad-interrupting` sınıfını da tanıyor.
- "Reklamı atla" yalnızca oynatıcının içinde aranıyor; erişilebilirlik etiketiyle (Skip ad / Reklamı atla) yedek eşleşme eklendi.
- "Devam ediyor musunuz?" için YouTube'un `yt-popup-opened` olayı dinleniyor, tepki süresi kısaldı.
- YouTube RSS akışının ara sıra verdiği 404 hatalarına karşı liste başına üstel bekleme eklendi.

### Güvenlik
- Manifest'e sıkı içerik güvenliği politikası (CSP) eklendi; popup ve paneldeki tüm satır içi stiller ayrı dosyalara taşındı.
- Content script'te `innerHTML` tamamen kaldırıldı; arayüz kapalı shadow root ve `adoptedStyleSheets` ile kuruluyor.
- Tüm mesajlarda gönderici doğrulaması ve komut izin listesi.
- Depodan okunan veriler şemaya göre süzülüyor; tüm URL'ler doğrulanmış kimliklerden üretiliyor.
- Ağ isteklerinde zaman aşımı, boyut sınırı, çerezsiz istek ve yönlendirme reddi.
- Kısayollar için hız sınırı; Listem en fazla 150 öğe.
- Dışa aktarma ekranına gizlilik uyarısı.

### Geliştirme
- GitHub deposu yapısı: CI (doğrulama, lint, test, paket), etikete bağlı otomatik sürüm, CodeQL, Dependabot.
- `scripts/validate.mjs`: manifest ve kaynak kod güvenlik denetimi.
- Arka plan için yeni testler; toplam 40'tan fazla test.
- Geliştirme araçları güncel sürümlerde (ESLint 10, jsdom 31); Dependabot güncellemeleri aylık tek PR.

## 1.0.0 — 2026-12-19

İlk sürüm: sessiz reklam, Emojiden Film Bul, otomatik atla (isteğe bağlı), "Devam ediyor musunuz?" kapatma, kaldığın yerden devam, sonraki bölüm geri sayımı, sezon/bölüm ekranı, Listem, uyku zamanlayıcı, yeni bölüm bildirimi, istatistik ve rozetler, bilgisayarlar arası senkron.
