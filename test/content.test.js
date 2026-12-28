/*
 * Runs the real content scripts inside jsdom against a stand-in YouTube watch
 * page (same element names and classes YouTube uses), with chrome.storage and
 * fetch faked. Needs the dev dependency jsdom (npm install).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const fx = require('./fixtures/make-fixtures.js');

const SRC = path.join(__dirname, '..', 'src');
const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function lockupItem(id, title, channel) {
  return `<yt-lockup-view-model><div class="yt-lockup-view-model">
    <a href="/watch?v=${id}" class="yt-lockup-view-model__content-image"></a>
    <div class="yt-lockup-metadata-view-model"><h3 title="${title}"><a class="yt-lockup-metadata-view-model__title" href="/watch?v=${id}"><span>${title}</span></a></h3>
    <div class="yt-content-metadata-view-model">${channel}</div></div></div></yt-lockup-view-model>`;
}
function compactItem(id, title, channel) {
  return `<ytd-compact-video-renderer><a id="thumbnail" href="/watch?v=${id}"></a>
    <span id="video-title" title="${title}">${title}</span><ytd-channel-name><div id="text">${channel}</div></ytd-channel-name></ytd-compact-video-renderer>`;
}

const WATCH_HTML = `<!doctype html><html><head></head><body><ytd-app>
  <ytd-watch-flexy>
    <div id="primary"><div id="movie_player" class="html5-video-player">
      <video class="html5-main-video"></video>
      <div class="ytp-endscreen-content">
        <a class="ytp-videowall-still" href="/watch?v=ENDIRON0001"><span class="ytp-videowall-still-info-title">Iron Man edit | Legends</span></a>
        <a class="ytp-videowall-still" href="/watch?v=ENDSONG0001"><span class="ytp-videowall-still-info-title">Arijit Singh romantic songs</span></a>
      </div>
    </div>
    <ytd-watch-metadata><h1>Iron Man Edit | Believer 4K</h1></ytd-watch-metadata></div>
    <div id="secondary"><div id="secondary-inner">
      <ytd-watch-next-secondary-results-renderer><div id="items">
        ${lockupItem('SIDEIRON001', 'Iron Man | Phonk edit', 'Stark Fan')}
        ${lockupItem('SIDESONG001', 'Kesariya full song', 'Sony Music')}
        ${compactItem('SIDEIRON002', 'Tony Stark 4K edit', 'Edits')}
        ${compactItem('SIDEVLOG001', 'My morning routine vlog', 'Vlogger')}
      </div></ytd-watch-next-secondary-results-renderer>
    </div></div>
  </ytd-watch-flexy></ytd-app></body></html>`;

function makeChrome(initial) {
  const store = JSON.parse(JSON.stringify(initial));
  const changeListeners = [];
  const msgListeners = [];
  return {
    store,
    msgListeners,
    storage: {
      local: {
        get(keys, cb) {
          let out;
          if (keys == null) out = JSON.parse(JSON.stringify(store));
          else {
            out = {};
            for (const k of [].concat(keys)) if (k in store) out[k] = JSON.parse(JSON.stringify(store[k]));
          }
          setTimeout(() => cb(out), 0);
        },
        set(patch, cb) {
          const changes = {};
          for (const [k, v] of Object.entries(patch)) {
            changes[k] = { oldValue: store[k], newValue: v };
            store[k] = JSON.parse(JSON.stringify(v));
          }
          setTimeout(() => {
            changeListeners.forEach((l) => l(changes, 'local'));
            cb && cb();
          }, 0);
        },
      },
      onChanged: { addListener: (l) => changeListeners.push(l) },
    },
    runtime: { id: 'test-extension', onMessage: { addListener: (l) => msgListeners.push(l) } },
  };
}

async function boot(url, html, settings) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const chrome = makeChrome(settings);
  window.chrome = chrome;
  window.console.debug = () => {};
  const fetchCalls = [];
  window.fetch = async (u, init) => {
    fetchCalls.push(u);
    if (String(u).startsWith('/results')) return { text: async () => fx.searchHtml() };
    return { json: async () => fx.continuationPage() };
  };
  const posted = [];
  const realPost = window.postMessage.bind(window);
  window.postMessage = (msg, origin) => {
    posted.push(msg);
    return realPost(msg, origin);
  };
  const style = window.document.createElement('style');
  style.textContent = read('content/content.css');
  window.document.head.append(style);
  for (const f of ['lib/aliases.js', 'lib/matcher.js', 'lib/ytdata.js', 'lib/settings.js', 'content/main.js']) {
    window.eval(read(f));
  }
  await wait(400);
  return { window, document: window.document, chrome, posted, fetchCalls };
}

const BASE = {
  enabled: true,
  topic: 'iron man edits',
  followSearches: true,
  strictness: 'balanced',
  history: [],
};

test('watch page: hides off-topic Up next and end screen items, keeps matches', async () => {
  const { document, window } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  const state = (sel) => {
    const el = document.querySelector(sel);
    return el.hasAttribute('data-tv-ok') ? 'shown' : el.hasAttribute('data-tv-off') ? 'hidden' : 'pending';
  };
  const item = (id) => `[href="/watch?v=${id}"]`;
  const owner = (id) => document.querySelector("ytd-watch-next-secondary-results-renderer " + item(id)).closest('yt-lockup-view-model, ytd-compact-video-renderer');
  assert.equal(owner('SIDEIRON001').hasAttribute('data-tv-ok'), true);
  assert.equal(owner('SIDEIRON002').hasAttribute('data-tv-ok'), true);
  assert.equal(owner('SIDESONG001').hasAttribute('data-tv-off'), true);
  assert.equal(owner('SIDEVLOG001').hasAttribute('data-tv-off'), true);
  assert.equal(state('.ytp-videowall-still[href="/watch?v=ENDIRON0001"]'), 'shown');
  assert.equal(state('.ytp-videowall-still[href="/watch?v=ENDSONG0001"]'), 'hidden');
  assert.equal(document.documentElement.hasAttribute('data-tv-on'), true);
  // The stylesheet really hides the off-topic ones.
  assert.equal(window.getComputedStyle(owner('SIDESONG001')).display, 'none');
  assert.notEqual(window.getComputedStyle(owner('SIDEIRON001')).display, 'none');
});

test('watch page: shows the on-topic queue panel from search results', async () => {
  const { document, fetchCalls } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  assert.ok(fetchCalls.some((u) => u === '/results?search_query=iron%20man%20edits'));
  const panel = document.getElementById('tv-panel');
  assert.ok(panel, 'panel is injected');
  assert.equal(panel.parentElement.id, 'secondary-inner');
  assert.equal(panel.querySelector('.tv-topic').textContent, 'iron man edits');
  const ids = [...panel.querySelectorAll('.tv-item')].map((a) => a.getAttribute('href').split('=')[1]);
  assert.ok(ids.length >= 3);
  assert.ok(!ids.includes('IRONEDIT001'), 'current video is not queued');
  assert.ok(!ids.includes('SONGVID0001'), 'off-topic search result is not queued');
  assert.ok(!ids.includes('IRONSHRT002'), 'Shorts are not queued');
  assert.ok(!ids.includes('LIVEVIDEO01'), 'live streams are not queued');
  assert.equal(ids[0], 'IRONEDIT002');
});

test('autoplay: when the video ends, the next match plays and YouTube never sees the event', async () => {
  const { document, window, posted, chrome } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  let youtubeSawEnd = false;
  const video = document.querySelector('video');
  video.addEventListener('ended', () => (youtubeSawEnd = true));
  video.dispatchEvent(new window.Event('ended'));
  await wait(50);
  const nav = posted.find((m) => m && m.type === 'navigate');
  assert.ok(nav, 'asked the page to navigate');
  assert.equal(nav.videoId, 'IRONEDIT002');
  assert.equal(youtubeSawEnd, false);
  assert.equal(chrome.store.history[0], 'IRONEDIT001', 'current video recorded as watched');
});

test('autoplay: respects a playlist the user is playing, and ads', async () => {
  const pl = await boot('https://www.youtube.com/watch?v=IRONEDIT001&list=PLmyplaylist', WATCH_HTML, BASE);
  pl.document.querySelector('video').dispatchEvent(new pl.window.Event('ended'));
  await wait(50);
  assert.equal(pl.posted.filter((m) => m && m.type === 'navigate').length, 0);

  const ad = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  ad.document.getElementById('movie_player').classList.add('ad-showing');
  ad.document.querySelector('video').dispatchEvent(new ad.window.Event('ended'));
  await wait(50);
  assert.equal(ad.posted.filter((m) => m && m.type === 'navigate').length, 0);
});

test('lock off: nothing is filtered and autoplay is left to YouTube', async () => {
  const { document, window, posted } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, { ...BASE, enabled: false });
  assert.equal(document.documentElement.hasAttribute('data-tv-on'), false);
  assert.equal(document.querySelectorAll('[data-tv-off]').length, 0);
  assert.equal(document.getElementById('tv-panel'), null);
  document.querySelector('video').dispatchEvent(new window.Event('ended'));
  await wait(50);
  assert.equal(posted.filter((m) => m && m.type === 'navigate').length, 0);
});

test('recycled items are checked again when YouTube swaps their content', async () => {
  const { document } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  const el = document.querySelector('[href="/watch?v=SIDEIRON002"]').closest('ytd-compact-video-renderer');
  assert.equal(el.hasAttribute('data-tv-ok'), true);
  el.querySelector('a').setAttribute('href', '/watch?v=SIDENEWS001');
  const t = el.querySelector('#video-title');
  t.setAttribute('title', 'Breaking news tonight');
  t.textContent = 'Breaking news tonight';
  await wait(200);
  assert.equal(el.hasAttribute('data-tv-off'), true);
});

test('a new search becomes the locked topic, with a toast to undo', async () => {
  const { document, window, chrome } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  window.history.pushState({}, '', '/results?search_query=gojo+edits');
  document.dispatchEvent(new window.Event('yt-navigate-finish'));
  await wait(300);
  assert.equal(chrome.store.topic, 'gojo edits');
  assert.equal(chrome.store.recentTopics[0], 'gojo edits');
  assert.equal(chrome.store.history.length, 0, 'watched list resets for a new topic');
  const toast = document.getElementById('tv-toast');
  assert.ok(toast && /gojo edits/.test(toast.textContent));
  toast.querySelector('button').click();
  await wait(100);
  assert.equal(chrome.store.topic, 'iron man edits', 'undo restores the previous topic');
});

test('with "new searches change the topic" off, a search leaves the lock alone', async () => {
  const { document, window, chrome } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, { ...BASE, followSearches: false });
  window.history.pushState({}, '', '/results?search_query=cats');
  document.dispatchEvent(new window.Event('yt-navigate-finish'));
  await wait(200);
  assert.equal(chrome.store.topic, 'iron man edits');
  assert.equal(document.documentElement.hasAttribute('data-tv-search'), false, 'search results for other topics are not filtered');
});

const rich = (id, title) =>
  `<ytd-rich-item-renderer><a id="thumbnail" href="/watch?v=${id}"></a><span id="video-title" title="${title}">${title}</span></ytd-rich-item-renderer>`;
const HOME = `<!doctype html><html><body><ytd-app><ytd-browse page-subtype="home"><div id="primary">
  <ytd-rich-grid-renderer><div id="contents">
    ${rich('HOMEIRON001', 'Iron Man edit that hits different')}
    ${rich('HOMECOOK001', 'Easy paneer recipe')}
    <ytd-rich-section-renderer><span>Shorts</span></ytd-rich-section-renderer>
  </div></ytd-rich-grid-renderer></div></ytd-browse></ytd-app></body></html>`;

test('home page ends the lock: nothing filtered, no banner, Lock again restores it', async () => {
  const { document, window, chrome } = await boot('https://www.youtube.com/', HOME, BASE);
  assert.equal(chrome.store.topic, '', 'topic cleared');
  assert.equal(document.documentElement.hasAttribute('data-tv-on'), false);
  assert.equal(document.getElementById('tv-home'), null, 'no Locked to banner');
  const item = (id) => document.querySelector(`[href="/watch?v=${id}"]`).closest('ytd-rich-item-renderer');
  assert.notEqual(window.getComputedStyle(item('HOMECOOK001')).display, 'none', 'home feed is back to normal');
  const toastEl = document.getElementById('tv-toast');
  assert.match(toastEl.textContent, /Lock ended/);
  [...toastEl.querySelectorAll('button')].find((b) => b.textContent === 'Lock again').click();
  await wait(300);
  assert.equal(chrome.store.topic, 'iron man edits', 'Lock again restores the topic');
  assert.ok(document.getElementById('tv-home'), 'banner back once locked again');
});

test('going Home from a video ends the lock; a new search locks again', async () => {
  const { document, window, chrome } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  assert.equal(document.documentElement.hasAttribute('data-tv-on'), true);
  window.history.pushState({}, '', '/');
  document.dispatchEvent(new window.Event('yt-navigate-finish'));
  await wait(300);
  assert.equal(chrome.store.topic, '');
  assert.equal(document.documentElement.hasAttribute('data-tv-on'), false, 'filters off');
  assert.equal(document.querySelector('[data-tv-off]'), null, 'no item left hidden');
  window.history.pushState({}, '', '/results?search_query=blue+eyes');
  document.dispatchEvent(new window.Event('yt-navigate-finish'));
  await wait(300);
  assert.equal(chrome.store.topic, 'blue eyes', 'search locks again');
});

test('home feed: with "Going Home ends the lock" off, hides off-topic items and shows an on-topic row', async () => {
  const { document, window } = await boot('https://www.youtube.com/', HOME, { ...BASE, homeEndsLock: false });
  const item = (id) => document.querySelector(`[href="/watch?v=${id}"]`).closest('ytd-rich-item-renderer');
  assert.equal(item('HOMEIRON001').hasAttribute('data-tv-ok'), true);
  assert.equal(window.getComputedStyle(item('HOMECOOK001')).display, 'none');
  assert.equal(window.getComputedStyle(document.querySelector('ytd-rich-section-renderer')).display, 'none');
  const banner = document.getElementById('tv-home');
  assert.ok(banner, 'home banner injected');
  assert.ok(banner.querySelectorAll('.tv-card').length >= 3);
});

const navigations = (posted) => posted.filter((m) => m && m.type === 'navigate');

test('Kam\'s case: locked to an old topic, a new search on a video page switches Up next to the new topic', async () => {
  const { document, window, chrome } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, { ...BASE, topic: 'blue eyes' });
  window.history.pushState({}, '', '/results?search_query=tony+stark+edit+4k');
  document.dispatchEvent(new window.Event('yt-navigate-finish'));
  await wait(300);
  window.history.pushState({}, '', '/watch?v=IRONEDIT001');
  document.dispatchEvent(new window.Event('yt-navigate-finish'));
  await wait(500);
  assert.equal(chrome.store.topic, 'tony stark edit 4k');
  const panel = document.getElementById('tv-panel');
  assert.equal(panel.querySelector('.tv-topic').textContent, 'tony stark edit 4k', 'chip shows the topic');
  const titles = [...panel.querySelectorAll('.tv-item')].map((a) => a.textContent);
  assert.ok(titles.length >= 3, 'queue filled from the new search');
  for (const t of titles) assert.match(t, /iron ?man|tony stark|stark/i, 'only on-topic videos in the panel: ' + t);
  const state = (id) => document.querySelector(`[href="/watch?v=${id}"]`).closest('yt-lockup-view-model, ytd-compact-video-renderer');
  assert.equal(window.getComputedStyle(state('SIDESONG001')).display, 'none', 'Kesariya stays hidden');
});

test('after the extension is updated, the old copy switches itself off', async () => {
  const { document, window, posted } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  assert.ok(document.getElementById('tv-panel'));
  delete window.chrome.runtime.id; // what Chrome does to a copy whose extension was reloaded
  document.body.append(document.createElement('div')); // any page change
  await wait(100);
  assert.equal(document.documentElement.hasAttribute('data-tv-on'), false, 'filters off');
  assert.equal(document.getElementById('tv-panel'), null, 'panel removed');
  let youtubeSawEnd = false;
  const video = document.querySelector('video');
  video.addEventListener('ended', () => (youtubeSawEnd = true));
  video.dispatchEvent(new window.Event('ended'));
  await wait(100);
  assert.equal(navigations(posted).length, 0, 'old copy no longer steers autoplay');
  assert.equal(youtubeSawEnd, true);
});

test('a new copy of the script takes over from an old one in the same tab', async () => {
  const { document, window, posted } = await boot('https://www.youtube.com/watch?v=IRONEDIT001', WATCH_HTML, BASE);
  for (const f of ['lib/aliases.js', 'lib/matcher.js', 'lib/ytdata.js', 'lib/settings.js', 'content/main.js']) window.eval(read(f));
  await wait(500);
  assert.equal(document.querySelectorAll('#tv-panel').length, 1, 'one panel');
  document.querySelector('video').dispatchEvent(new window.Event('ended'));
  await wait(200);
  assert.equal(navigations(posted).length, 1, 'only one copy acts when a video ends');
});

test('bridge: asks the YouTube app to open the video, ignores bad ids', async () => {
  const dom = new JSDOM('<!doctype html><html><body><ytd-app></ytd-app></body></html>', {
    url: 'https://www.youtube.com/watch?v=IRONEDIT001',
    runScripts: 'outside-only',
  });
  const { window } = dom;
  window.eval(read('content/bridge.js'));
  const seen = [];
  window.document.querySelector('ytd-app').addEventListener('yt-navigate', (e) => seen.push(e.detail.endpoint));
  // jsdom's postMessage leaves event.source empty, so send the event the way Chrome delivers it.
  const send = (data, source = window) =>
    window.dispatchEvent(new window.MessageEvent('message', { data, source, origin: 'https://www.youtube.com' }));
  send({ __topicAutoplay: true, type: 'navigate', videoId: 'IRONEDIT002' });
  send({ __topicAutoplay: true, type: 'navigate', videoId: '"><img src=x>' });
  send({ __topicAutoplay: true, type: 'navigate', videoId: 'IRONEDIT003' }, null); // not from this page
  await wait(50);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].watchEndpoint.videoId, 'IRONEDIT002');
  assert.equal(seen[0].commandMetadata.webCommandMetadata.url, '/watch?v=IRONEDIT002');
  window.close();
});
