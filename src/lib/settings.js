/*
 * Topic Autoplay — settings shared by the popup, the page script and the
 * background worker. Everything lives in chrome.storage.local.
 */
(function (root) {
  const DEFAULTS = {
    enabled: true, // master switch
    followSearches: true, // a new YouTube search becomes the locked topic
    homeEndsLock: true, // opening the YouTube home page unlocks and puts YouTube back to normal
    topic: '', // e.g. "iron man edits"
    strictness: 'balanced', // loose | balanced | strict
    keywordsByTopic: {}, // { "iron man edits": ["tony stark"] }
    blockWords: [], // never show titles with these words
    surfaces: {
      sidebar: true, // up next column on the watch page
      endscreen: true, // the grid shown when a video ends
      home: true, // the home feed
      search: true, // unrelated shelves inside search results
      shorts: true, // hide Shorts shelves while locked
    },
    autoplay: true, // play the next on-topic video when one ends
    recentTopics: [], // last few topics, newest first
    history: [], // video ids already played on this topic
    stats: { hidden: 0, played: 0 },
  };

  function topicKey(topic) {
    return String(topic || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function withDefaults(stored) {
    const s = Object.assign({}, DEFAULTS, stored || {});
    s.surfaces = Object.assign({}, DEFAULTS.surfaces, (stored && stored.surfaces) || {});
    s.stats = Object.assign({}, DEFAULTS.stats, (stored && stored.stats) || {});
    return s;
  }

  function load() {
    return new Promise((resolve) => {
      chrome.storage.local.get(null, (stored) => resolve(withDefaults(stored)));
    });
  }

  function save(patch) {
    return new Promise((resolve) => chrome.storage.local.set(patch, resolve));
  }

  /** Lock a new topic and remember it in recents. */
  function lockTopicPatch(current, topic) {
    const clean = String(topic || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const key = topicKey(clean);
    const recents = [clean, ...current.recentTopics.filter((t) => topicKey(t) !== key)].slice(0, 6);
    const patch = { topic: clean, recentTopics: recents };
    if (topicKey(current.topic) !== key) patch.history = [];
    return patch;
  }

  // Ends the lock: no topic, nothing filtered. The topic stays in recents.
  function unlockPatch() {
    return { topic: '', history: [] };
  }

  const api = { DEFAULTS, topicKey, withDefaults, load, save, lockTopicPatch, unlockPatch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TV = root.TV || {};
  root.TV.settings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
