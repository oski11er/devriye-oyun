// YouTube sayfa seçicileri.
// YouTube arayüzünü değiştirdiğinde çoğu zaman yalnızca bu dosyayı güncellemek yeterlidir.
// Kaynaklar: açık kaynak reklam-atla eklentilerinin Kasım 2026 güncellemeleri
// (yeni "clean-player" reklam düzeni: .ytp-skip-ad-button--clean-player).
globalThis.KI_CONFIG = Object.freeze({
  player: '#movie_player',
  video: '#movie_player video.html5-main-video, #movie_player video',
  // Reklam oynarken YouTube oynatıcıya bu sınıflardan birini ekler.
  adClasses: ['ad-showing', 'ad-interrupting'],
  // "Reklamı atla" butonu: farklı düzen sürümleri için sınıf parçasıyla eşleşir.
  // Yalnızca oynatıcının içinde ve reklam oynarken aranır.
  skip: [
    'button[class*="ytp-skip-ad-button"]',
    'button[class*="ytp-ad-skip-button"]',
    '[class*="ytp-skip-ad-button"] button',
    '[class*="ytp-ad-skip-button"] button',
    'button[id^="skip-button"]'
  ],
  skipLabels: ['skip ad', 'skip ads', 'skip', 'reklamı atla', 'reklamları atla', 'atla'],
  nextBtn: '.ytp-next-button',
  confirmDialog: 'ytd-popup-container yt-confirm-dialog-renderer',
  confirmBtn: ['#confirm-button button', '#confirm-button'],
  title: 'ytd-watch-metadata h1 yt-formatted-string, h1.ytd-watch-metadata',
  channel: 'ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a',
  panelItems: 'ytd-watch-flexy ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer',
  panelSelected: 'ytd-watch-flexy ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer[selected]',
  panelTitle: 'ytd-watch-flexy ytd-playlist-panel-renderer #header-description h3 a, ytd-watch-flexy ytd-playlist-panel-renderer .title',
  itemLink: 'a#wc-endpoint, a#thumbnail',
  itemTitle: '#video-title',
  // Sağ sütundaki önerilen videolar (eski ve yeni YouTube düzenleri)
  related: '#secondary a[href*="/watch?v="], ytd-watch-next-secondary-results-renderer a[href*="/watch?v="]'
});
