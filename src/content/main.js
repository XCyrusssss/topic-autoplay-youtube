/*
 * Topic Autoplay — the page script.
 *
 * 1. Follows your searches: searching "iron man edits" locks that topic.
 * 2. Filters the page: off-topic items in Up next, the end screen, the home
 *    feed and search shelves are hidden (CSS hides them until checked, so
 *    nothing flashes).
 * 3. Keeps autoplay on topic: when a video ends, the next unwatched match
 *    from the topic's search results plays instead of YouTube's pick.
 */
(function () {
  const { matcher, ytdata, settings: S } = globalThis.TV;
  const ROOT = document.documentElement;
  // Each copy of this script has its own id. When the extension is updated or
  // reloaded, the copy already in an open YouTube tab loses its connection to
  // the extension; it notices and switches itself off, and the new copy takes
  // over (see alive() and start()).
  const INSTANCE = Math.random().toString(36).slice(2);
  let dead = false;
  const VIDEO_ID = ytdata.VIDEO_ID;
  const LOG = (...a) => console.debug('[Topic Autoplay]', ...a);

  let cfg = S.withDefaults({});
  let rule = null;
  let pendingHidden = 0;

  // ---------------------------------------------------------------- queue
  const queue = {
    topic: '',
    items: [], // from search results, in YouTube's relevance order
    related: [], // matching items spotted in the Up next column
    ids: new Set(),
    continuation: null,
    config: null,
    pages: 0,
    fetching: null,
    failed: false,
  };

  function resetQueue(topicKey) {
    Object.assign(queue, {
      topic: topicKey,
      items: [],
      related: [],
      ids: new Set(),
      continuation: null,
      config: null,
      pages: 0,
      fetching: null,
      failed: false,
    });
  }

  function addVideos(list, target) {
    const page = [];
    for (const v of list) {
      if (!v || !VIDEO_ID.test(v.id) || queue.ids.has(v.id) || v.live) continue;
      const m = rule.match(v.title + ' ' + (v.channel || ''));
      if (!m.ok) continue;
      queue.ids.add(v.id);
      page.push({ ...v, score: m.score });
    }
    // Keep YouTube's order, but titles that also match the kind of video
    // ("edit") go ahead of plain mentions like trailers. Array sort is stable.
    target.push(...page);
    target.sort((a, b) => Math.floor(b.score) - Math.floor(a.score));
  }

  function currentVideoId() {
    return location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : null;
  }

  function available() {
    const played = new Set(cfg.history);
    const now = currentVideoId();
    if (!active()) return [];
    return [...queue.items, ...queue.related].filter(
      (v) => v.id !== now && !played.has(v.id) && rule.match(v.title + ' ' + (v.channel || '')).ok
    );
  }

  async function ensureQueue(min = 8) {
    if (!active()) return;
    const key = S.topicKey(cfg.topic);
    if (queue.topic !== key) resetQueue(key);
    if (queue.fetching) return queue.fetching;
    if (available().length >= min || queue.failed) return;
    queue.fetching = (async () => {
      try {
        if (!queue.config) {
          const first = await ytdata.fetchSearch(cfg.topic);
          if (queue.topic !== key) return;
          addVideos(first.videos, queue.items);
          queue.continuation = first.continuation;
          queue.config = first.config;
          queue.pages = 1;
        }
        while (available().length < min && queue.continuation && queue.pages < 6) {
          const more = await ytdata.fetchMore(queue.continuation, queue.config);
          if (queue.topic !== key) return;
          addVideos(more.videos, queue.items);
          queue.continuation = more.continuation;
          queue.pages++;
        }
      } catch (err) {
        LOG('could not read search results', err);
        queue.failed = !queue.items.length;
      } finally {
        if (queue.topic === key) {
          queue.fetching = null;
          render();
        }
      }
    })();
    return queue.fetching;
  }

  async function pickNext() {
    let list = available();
    if (!list.length) {
      await ensureQueue();
      list = available();
    }
    if (!list.length && queue.items.length) {
      // Everything on this topic has been played: start the loop again.
      cfg.history = [];
      S.save({ history: [] });
      list = available();
    }
    return list[0] || null;
  }

  // ---------------------------------------------------------------- state
  function active() {
    return Boolean(!dead && cfg.enabled && rule && !rule.empty);
  }

  function owner() {
    return ROOT.getAttribute('data-tv-instance') === INSTANCE;
  }

  /** False once the extension was updated, reloaded or removed under this copy. */
  function alive() {
    if (dead) return false;
    let ok = false;
    try {
      ok = Boolean(chrome.runtime && chrome.runtime.id);
    } catch (err) {
      ok = false;
    }
    if (!ok) teardown();
    return ok;
  }

  function removeUi() {
    for (const id of ['tv-panel', 'tv-home', 'tv-toast']) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }
  }

  /** Switch this copy off and, if it owns the page, put YouTube back to normal. */
  function teardown() {
    if (dead) return;
    dead = true;
    try {
      observer.disconnect();
    } catch (err) {
      /* not started yet */
    }
    if (owner()) {
      for (const name of ROOT.getAttributeNames()) if (name.startsWith('data-tv-')) ROOT.removeAttribute(name);
      clearMarks();
      removeUi();
    }
  }

  function compile() {
    if (!cfg.topic) {
      rule = null;
      return;
    }
    rule = matcher.compileTopic({
      topic: cfg.topic,
      extraKeywords: cfg.keywordsByTopic[S.topicKey(cfg.topic)] || [],
      blockWords: cfg.blockWords,
      strictness: cfg.strictness,
    });
  }

  function searchQuery() {
    return location.pathname === '/results'
      ? new URLSearchParams(location.search).get('search_query') || ''
      : '';
  }

  function applyAttributes() {
    const on = active();
    const set = (name, val) => ROOT.toggleAttribute(name, Boolean(on && val));
    set('data-tv-on', true);
    set('data-tv-sidebar', cfg.surfaces.sidebar);
    set('data-tv-endscreen', cfg.surfaces.endscreen);
    set('data-tv-home', cfg.surfaces.home);
    set('data-tv-shorts', cfg.surfaces.shorts);
    set('data-tv-autoplay', cfg.autoplay);
    const q = searchQuery();
    set('data-tv-search', cfg.surfaces.search && q && S.topicKey(q) === S.topicKey(cfg.topic));
  }

  // ---------------------------------------------------------------- filtering
  const ITEM_SELECTORS = [
    // Up next column (classic and 2025 "lockup" layouts)
    'ytd-watch-next-secondary-results-renderer ytd-compact-video-renderer',
    'ytd-watch-next-secondary-results-renderer yt-lockup-view-model',
    'ytd-watch-next-secondary-results-renderer ytd-compact-radio-renderer',
    'ytd-watch-next-secondary-results-renderer ytd-compact-playlist-renderer',
    'ytd-watch-next-secondary-results-renderer ytd-compact-movie-renderer',
    // Home feed
    'ytd-browse[page-subtype="home"] ytd-rich-item-renderer',
    // Search results
    'ytd-search ytd-video-renderer',
    'ytd-search ytd-item-section-renderer > #contents > yt-lockup-view-model',
    'ytd-search ytd-radio-renderer',
    'ytd-search ytd-playlist-renderer',
    // Player end screen and in-video cards
    '.ytp-endscreen-content .ytp-videowall-still',
    '.ytp-ce-element.ytp-ce-video',
  ].join(',');

  const TITLE_SELECTORS = [
    '#video-title',
    '.yt-lockup-metadata-view-model__title',
    '.yt-lockup-metadata-view-model-wiz__title',
    '.ytp-videowall-still-info-title',
    '.ytp-ce-video-title',
    'h3',
  ].join(',');

  function readItem(el) {
    const link = el.matches('a[href]')
      ? el
      : el.querySelector('a[href*="/watch?v="], a[href*="/shorts/"], a[href*="list="]');
    const href = link ? link.getAttribute('href') || '' : '';
    const titleEl = el.querySelector(TITLE_SELECTORS);
    const title = titleEl
      ? (titleEl.getAttribute('title') || titleEl.getAttribute('aria-label') || titleEl.textContent || '').trim()
      : (el.getAttribute('aria-label') || '').trim();
    const text = (title + ' ' + (el.textContent || '')).replace(/\s+/g, ' ').trim().slice(0, 700);
    const idMatch = href.match(/[?&]v=([\w-]{11})/);
    return { href, title, text, id: idMatch ? idMatch[1] : null };
  }

  function judge(el) {
    const info = readItem(el);
    if (!info.text) return; // not filled in yet; stays hidden until it is
    // The topic is part of the key, so a new topic always re-checks every item.
    const key = S.topicKey(cfg.topic) + '|' + info.href + '|' + info.title;
    if (el.getAttribute('data-tv-key') === key) return;
    el.setAttribute('data-tv-key', key);
    const verdict = rule.match(info.text);
    if (verdict.ok) {
      el.setAttribute('data-tv-ok', '');
      el.removeAttribute('data-tv-off');
      if (info.id && el.closest('ytd-watch-next-secondary-results-renderer') && !queue.ids.has(info.id)) {
        addVideos([{ id: info.id, title: info.title || info.text, channel: '' }], queue.related);
        scheduleRender();
      }
    } else {
      el.removeAttribute('data-tv-ok');
      el.setAttribute('data-tv-off', '');
      pendingHidden++;
    }
  }

  function scan() {
    if (!active()) return;
    document.querySelectorAll(ITEM_SELECTORS).forEach(judge);
    cancelYouTubeCountdown();
    // YouTube builds the page bit by bit; add the panel once its column exists.
    if (location.pathname === '/watch' && !document.getElementById('tv-panel')) scheduleRender();
    if (location.pathname === '/' && cfg.surfaces.home && !document.getElementById('tv-home')) scheduleRender();
    if (pendingHidden) flushStats();
  }

  function clearMarks() {
    document.querySelectorAll('[data-tv-key]').forEach((el) => {
      el.removeAttribute('data-tv-key');
      el.removeAttribute('data-tv-ok');
      el.removeAttribute('data-tv-off');
    });
  }

  let scanTimer = 0;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      try {
        scan();
      } catch (err) {
        LOG('scan failed', err);
      }
    }, 60);
  }

  let statsTimer = 0;
  function flushStats() {
    if (statsTimer) return;
    statsTimer = setTimeout(() => {
      statsTimer = 0;
      const n = pendingHidden;
      pendingHidden = 0;
      if (!n) return;
      chrome.storage.local.get('stats', ({ stats }) => {
        const s = Object.assign({ hidden: 0, played: 0 }, stats);
        s.hidden += n;
        chrome.storage.local.set({ stats: s });
      });
    }, 2000);
  }

  // ---------------------------------------------------------------- autoplay
  function isMainVideo(v) {
    if (!(v instanceof HTMLVideoElement)) return false;
    if (v.closest('ytd-video-preview, #inline-preview-player, ytd-reel-video-renderer, ytd-shorts')) return false;
    return Boolean(v.closest('#movie_player, .html5-video-player'));
  }

  function inUserPlaylist() {
    const list = new URLSearchParams(location.search).get('list');
    return Boolean(list && !list.startsWith('RD')); // RD… = YouTube "Mix", which we do override
  }

  function go(videoId, reason) {
    if (!VIDEO_ID.test(videoId)) return;
    sessionStorage.setItem('tvExpect', videoId);
    window.postMessage({ __topicAutoplay: true, type: 'navigate', videoId }, location.origin);
    chrome.storage.local.get('stats', ({ stats }) => {
      const s = Object.assign({ hidden: 0, played: 0 }, stats);
      s.played += 1;
      chrome.storage.local.set({ stats: s });
    });
    LOG('playing next on topic', videoId, reason || '');
  }

  async function playNext(reason) {
    const next = await pickNext();
    if (next) go(next.id, reason);
    return next;
  }

  document.addEventListener(
    'ended',
    (e) => {
      const v = e.target;
      if (!alive() || !active() || !cfg.autoplay || location.pathname !== '/watch' || !isMainVideo(v)) return;
      const player = v.closest('.html5-video-player');
      if ((player && player.classList.contains('ad-showing')) || v.loop || inUserPlaylist()) return;
      sessionStorage.setItem('tvEndedAt', String(Date.now()));
      const ready = available()[0];
      if (ready) {
        // Stop the event before YouTube's player sees it, so its own autoplay never starts.
        e.stopImmediatePropagation();
        e.stopPropagation();
        go(ready.id, 'video ended');
      } else {
        playNext('video ended');
      }
    },
    true
  );

  function cancelYouTubeCountdown() {
    if (!cfg.autoplay || location.pathname !== '/watch') return;
    const overlay = document.querySelector('.ytp-autonav-endscreen-countdown-overlay');
    if (overlay && overlay.offsetParent !== null) {
      const cancel = document.querySelector('.ytp-autonav-endscreen-upnext-cancel-button');
      if (cancel) cancel.click();
    }
  }

  /** If YouTube autoplayed something off topic anyway, move on to an on-topic video. */
  function checkArrival(videoId) {
    const endedAt = Number(sessionStorage.getItem('tvEndedAt') || 0);
    const expected = sessionStorage.getItem('tvExpect');
    sessionStorage.removeItem('tvExpect');
    if (expected === videoId) {
      sessionStorage.removeItem('tvEndedAt');
      return;
    }
    if (!endedAt || Date.now() - endedAt > 20000) return;
    sessionStorage.removeItem('tvEndedAt');
    if (!active() || !cfg.autoplay || inUserPlaylist()) return;
    let tries = 0;
    const look = () => {
      const h1 = document.querySelector('ytd-watch-metadata h1, h1.ytd-watch-metadata, #title h1');
      const owner = document.querySelector('ytd-watch-metadata #owner #channel-name, #owner #channel-name');
      const title = h1 ? h1.textContent.trim() : '';
      if (!title && tries++ < 20) return setTimeout(look, 200);
      if (currentVideoId() !== videoId) return;
      const text = title || document.title.replace(/ - YouTube$/, '');
      if (!rule.match(text + ' ' + (owner ? owner.textContent : '')).ok) playNext('YouTube autoplayed off topic');
    };
    look();
  }

  // ---------------------------------------------------------------- UI on YouTube
  const h = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };

  const thumb = (id) => 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';

  function videoLink(v, cls) {
    const a = h('a', cls);
    a.href = '/watch?v=' + v.id;
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      go(v.id, 'picked from panel');
    });
    const img = h('img', 'tv-thumb');
    img.src = thumb(v.id);
    img.alt = '';
    img.loading = 'lazy';
    const meta = h('span', 'tv-meta');
    meta.append(h('span', 'tv-title', v.title));
    if (v.channel) meta.append(h('span', 'tv-sub', v.channel));
    const media = h('span', 'tv-media');
    media.append(img);
    if (v.length) media.append(h('span', 'tv-len', v.length));
    a.append(media, meta);
    return a;
  }

  function lockIcon() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('class', 'tv-lock');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute(
      'd',
      'M5 6.5V5a3 3 0 1 1 6 0v1.5h.5A1.5 1.5 0 0 1 13 8v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13V8a1.5 1.5 0 0 1 1.5-1.5H5Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v1.5Z'
    );
    svg.append(path);
    return svg;
  }

  function pill() {
    const p = h('span', 'tv-pill');
    p.append(lockIcon(), h('span', null, 'Locked to'));
    return p;
  }

  function renderWatchPanel() {
    const host =
      document.querySelector('ytd-watch-flexy #secondary-inner') || document.querySelector('ytd-watch-flexy #secondary');
    let panel = document.getElementById('tv-panel');
    if (!active() || location.pathname !== '/watch' || !host) {
      if (panel) panel.remove();
      return;
    }
    if (!panel) {
      panel = h('section', 'tv-panel');
      panel.id = 'tv-panel';
    }
    if (panel.parentElement !== host) host.prepend(panel);
    panel.replaceChildren();

    const head = h('div', 'tv-head');
    const titles = h('div', 'tv-head-text');
    titles.append(pill(), h('span', 'tv-topic', cfg.topic));
    const skip = h('button', 'tv-btn', 'Play next');
    skip.type = 'button';
    skip.addEventListener('click', () => playNext('Play next button'));
    head.append(titles, skip);
    panel.append(head);

    const list = available().slice(0, 5);
    if (list.length) {
      const ol = h('ol', 'tv-list');
      list.forEach((v) => {
        const li = h('li');
        li.append(videoLink(v, 'tv-item'));
        ol.append(li);
      });
      panel.append(ol);
    } else {
      panel.append(
        h('p', 'tv-empty', queue.fetching ? 'Finding on-topic videos…' : queue.failed ? 'Couldn’t read results for this topic. Try “Play next” in a moment.' : 'No more matches yet.')
      );
    }
    if (!cfg.autoplay) panel.append(h('p', 'tv-note', 'Autoplay lock is off, so YouTube picks what plays next.'));
  }

  function renderHomeBanner() {
    const page = document.querySelector('ytd-browse[page-subtype="home"]');
    let banner = document.getElementById('tv-home');
    if (!active() || !cfg.surfaces.home || location.pathname !== '/' || !page) {
      if (banner) banner.remove();
      return;
    }
    const grid = page.querySelector('ytd-rich-grid-renderer');
    if (!grid) return;
    if (!banner) {
      banner = h('section', 'tv-home');
      banner.id = 'tv-home';
    }
    if (banner.parentElement !== grid.parentElement) grid.parentElement.insertBefore(banner, grid);
    banner.replaceChildren();
    const head = h('div', 'tv-head');
    const titles = h('div', 'tv-head-text');
    titles.append(pill(), h('span', 'tv-topic', cfg.topic));
    head.append(titles);
    banner.append(head);
    const list = available().slice(0, 8);
    if (list.length) {
      const grid2 = h('div', 'tv-grid');
      list.forEach((v) => grid2.append(videoLink(v, 'tv-card')));
      banner.append(grid2);
    } else {
      banner.append(h('p', 'tv-empty', 'Finding on-topic videos…'));
    }
  }

  let renderTimer = 0;
  function scheduleRender() {
    if (renderTimer) return;
    renderTimer = setTimeout(() => {
      renderTimer = 0;
      render();
    }, 250);
  }

  function render() {
    try {
      renderWatchPanel();
      renderHomeBanner();
    } catch (err) {
      LOG('render failed', err);
    }
  }

  let toastTimer = 0;
  function toast(message, action) {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', () => toast(message, action), { once: true });
      return;
    }
    let t = document.getElementById('tv-toast');
    if (!t) {
      t = h('div', 'tv-toast');
      t.id = 'tv-toast';
      t.setAttribute('role', 'status');
      document.body.append(t);
    }
    t.replaceChildren(lockIcon(), h('span', 'tv-toast-text', message));
    if (action) {
      const b = h('button', 'tv-btn tv-btn-ghost', action.label);
      b.type = 'button';
      b.addEventListener('click', () => {
        action.run();
        t.classList.remove('tv-show');
      });
      t.append(b);
    }
    requestAnimationFrame(() => t.classList.add('tv-show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('tv-show'), 5200);
  }

  // ---------------------------------------------------------------- routing
  let lastRoute = '';
  function onRoute() {
    if (!alive()) return;
    const route = location.pathname + location.search;
    if (route === lastRoute) return;
    lastRoute = route;

    // Home page: end the lock so YouTube is back to normal. A new search locks again.
    if (location.pathname === '/' && cfg.homeEndsLock && cfg.topic) {
      const previous = cfg.topic;
      cfg = Object.assign({}, cfg, S.unlockPatch());
      compile();
      clearMarks();
      resetQueue('');
      S.save(S.unlockPatch()).then(() => {
        toast('Lock ended, YouTube is back to normal', { label: 'Lock again', run: () => S.save(S.lockTopicPatch(cfg, previous)) });
      });
    }

    const q = searchQuery().trim();
    if (q && cfg.enabled && cfg.followSearches && S.topicKey(q) !== S.topicKey(cfg.topic)) {
      const previous = cfg.topic;
      S.save(S.lockTopicPatch(cfg, q)).then(() => {
        toast('Locked to “' + q + '”', previous ? { label: 'Undo', run: () => S.save(S.lockTopicPatch(cfg, previous)) } : null);
      });
    }

    const vid = currentVideoId();
    if (vid && active()) {
      if (!cfg.history.includes(vid)) {
        cfg.history = [vid, ...cfg.history].slice(0, 400);
        S.save({ history: cfg.history });
      }
      checkArrival(vid);
    }
    applyAttributes();
    scheduleScan();
    ensureQueue();
    render();
  }

  // ---------------------------------------------------------------- wiring
  function onSettings(next) {
    const before = cfg;
    cfg = S.withDefaults(next);
    const ruleChanged =
      S.topicKey(before.topic) !== S.topicKey(cfg.topic) ||
      before.strictness !== cfg.strictness ||
      JSON.stringify(before.blockWords) !== JSON.stringify(cfg.blockWords) ||
      JSON.stringify(before.keywordsByTopic) !== JSON.stringify(cfg.keywordsByTopic) ||
      before.enabled !== cfg.enabled;
    if (ruleChanged) {
      compile();
      clearMarks();
      resetQueue(S.topicKey(cfg.topic));
      ensureQueue();
    }
    applyAttributes();
    scheduleScan();
    render();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (dead || area !== 'local') return;
    const keys = Object.keys(changes);
    if (keys.every((k) => k === 'stats' || k === 'history')) {
      if (changes.history) cfg.history = changes.history.newValue || [];
      return;
    }
    S.load().then(onSettings);
  });

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'tv:play-next') {
      playNext('shortcut').then((v) => reply({ ok: Boolean(v) }));
      return true;
    }
    if (msg.type === 'tv:status') {
      reply({ onWatch: location.pathname === '/watch', queued: available().length });
    }
  });

  const observer = new MutationObserver(() => {
    if (!alive()) return;
    scheduleScan();
    if (location.pathname + location.search !== lastRoute) onRoute();
  });

  function start() {
    // Take over from any older copy still running in this tab.
    ROOT.setAttribute('data-tv-instance', INSTANCE);
    document.dispatchEvent(new Event('topic-autoplay-takeover'));
    document.addEventListener('topic-autoplay-takeover', () => {
      if (!owner()) teardown();
    });
    clearMarks();
    removeUi();
    observer.observe(ROOT, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href', 'title'],
    });
    document.addEventListener('yt-navigate-finish', () => {
      if (!alive()) return;
      onRoute();
      scheduleRender();
    });
    document.addEventListener('yt-page-data-updated', scheduleScan);
    window.addEventListener('popstate', onRoute);
    S.load().then((loaded) => {
      cfg = loaded;
      compile();
      resetQueue(S.topicKey(cfg.topic));
      onRoute();
    });
  }

  start();

  // Exposed for tests only.
  globalThis.__topicAutoplay = { scan, judge, readItem, available, queue, onRoute, render, get rule() { return rule; }, get cfg() { return cfg; } };
})();
