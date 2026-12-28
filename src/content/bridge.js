/*
 * Topic Autoplay — page-world bridge.
 *
 * Runs in YouTube's own JavaScript world so it can ask the YouTube app to
 * open a video without a full page reload. The extension's main script talks
 * to it with window.postMessage. If YouTube ignores the request, it falls
 * back to a normal page load.
 */
(function () {
  // The bridge needs nothing from the extension, so one copy per tab is enough,
  // even after the extension is updated and injects its scripts again.
  if (window.__topicAutoplayBridge) return;
  window.__topicAutoplayBridge = true;
  const VIDEO_ID = /^[\w-]{11}$/;

  function softNavigate(videoId) {
    const url = '/watch?v=' + videoId;
    const endpoint = {
      clickTrackingParams: '',
      commandMetadata: { webCommandMetadata: { url, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 } },
      watchEndpoint: { videoId },
    };
    const app = document.querySelector('ytd-app');
    if (!app) return false;
    app.dispatchEvent(
      new CustomEvent('yt-navigate', { bubbles: true, composed: true, detail: { endpoint } })
    );
    return true;
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const msg = e.data;
    if (!msg || msg.__topicAutoplay !== true || msg.type !== 'navigate') return;
    const id = String(msg.videoId || '');
    if (!VIDEO_ID.test(id)) return;
    let sent = false;
    try {
      sent = softNavigate(id);
    } catch (_) {
      sent = false;
    }
    const hard = () => {
      if (new URLSearchParams(location.search).get('v') !== id) location.assign('/watch?v=' + id);
    };
    if (sent) setTimeout(hard, 1800);
    else hard();
  });
})();
