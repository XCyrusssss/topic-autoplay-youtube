/* Topic Autoplay — background worker: defaults, keyboard shortcuts, badge. */
importScripts('lib/settings.js');
const S = globalThis.TV.settings;

async function refreshBadge() {
  const cfg = await S.load();
  const on = cfg.enabled && Boolean(cfg.topic);
  await chrome.action.setBadgeText({ text: on ? 'ON' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#C6F432' });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: '#141A00' });
  await chrome.action.setTitle({
    title: on ? 'Topic Autoplay: locked to “' + cfg.topic + '”' : 'Topic Autoplay: lock is off',
  });
}

// After an install, update or reload, YouTube tabs that were already open
// still run the old copy of the page script, which can no longer save
// anything. Put the new copy into those tabs so they work without a refresh;
// the old copy sees it and switches itself off.
const PAGE_SCRIPTS = ['lib/aliases.js', 'lib/matcher.js', 'lib/ytdata.js', 'lib/settings.js', 'content/main.js'];

async function refreshOpenTabs() {
  if (!chrome.scripting) return;
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  for (const tab of tabs) {
    const target = { tabId: tab.id };
    try {
      await chrome.scripting.insertCSS({ target, files: ['content/content.css'] });
      await chrome.scripting.executeScript({ target, world: 'MAIN', files: ['content/bridge.js'] });
      await chrome.scripting.executeScript({ target, files: PAGE_SCRIPTS });
    } catch (err) {
      // A tab that is still loading or discarded gets the scripts on its next load.
    }
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const cfg = await S.load();
  await S.save(cfg); // write any missing defaults
  refreshBadge();
  refreshOpenTabs();
});
chrome.runtime.onStartup.addListener(refreshBadge);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.enabled || changes.topic)) refreshBadge();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-lock') {
    const cfg = await S.load();
    await S.save({ enabled: !cfg.enabled });
    return;
  }
  if (command === 'play-next') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'tv:play-next' }).catch(() => {});
    }
  }
});
