/* Topic Autoplay popup. Reads and writes chrome.storage.local; the YouTube tab
   picks up every change on its own. */
(function () {
  const S = TV.settings;
  const M = TV.matcher;
  const $ = (sel) => document.querySelector(sel);

  const STRICTNESS_HINT = {
    loose: 'Any title that shares a main word with your topic.',
    balanced: 'The subject has to match. Ask for edits and only real edits play.',
    strict: 'The subject and the kind of video both have to match, like “edit”.',
  };
  const ORDER = ['loose', 'balanced', 'strict'];

  let cfg = S.withDefaults({});

  const x = () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 10 10');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M2 2l6 6M8 2l-6 6');
    svg.append(p);
    return svg;
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function setSwitch(btn, on) {
    btn.setAttribute('aria-checked', String(Boolean(on)));
  }

  function topicKey() {
    return S.topicKey(cfg.topic);
  }

  function renderChips(container, words, onRemove) {
    container.replaceChildren();
    words.forEach((w) => {
      const b = el('button', 'chip');
      b.type = 'button';
      b.setAttribute('aria-label', 'Remove ' + w);
      const t = el('span', null, w);
      const xi = el('span', 'x');
      xi.append(x());
      b.append(t, xi);
      b.addEventListener('click', () => onRemove(w));
      container.append(b);
    });
  }

  function render() {
    const app = $('#app');
    const on = cfg.enabled;
    app.toggleAttribute('data-on', on);
    setSwitch($('#enabled'), on);
    $('#state').textContent = !on ? 'Lock is off' : cfg.topic ? 'Lock is on' : 'Waiting for a topic';

    const input = $('#topic');
    if (document.activeElement !== input) input.value = cfg.topic;
    $('#topic-save').hidden = S.topicKey(input.value) === topicKey() || !input.value.trim();
    $('#topic-hint').textContent = !on
      ? 'YouTube behaves as usual until you turn the lock back on.'
      : cfg.topic
      ? 'Up next, the end screen and autoplay stay on this topic.'
      : 'Search anything on YouTube and it becomes your topic.';

    // Recent topics
    const recents = $('#recents');
    recents.replaceChildren();
    cfg.recentTopics
      .filter((t) => S.topicKey(t) !== topicKey())
      .slice(0, 4)
      .forEach((t) => {
        const b = el('button', 'chip');
        b.type = 'button';
        b.append(el('span', null, t));
        b.setAttribute('aria-label', 'Switch topic to ' + t);
        b.addEventListener('click', () => S.save(S.lockTopicPatch(cfg, t)));
        recents.append(b);
      });

    // Strictness
    const idx = ORDER.indexOf(cfg.strictness);
    const seg = $('#strictness');
    seg.dataset.index = String(Math.max(0, idx));
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === cfg.strictness)));
    $('#strictness-hint').textContent = STRICTNESS_HINT[cfg.strictness] || '';

    // Aliases the matcher already knows
    const aliasHint = $('#aliases-hint');
    if (cfg.topic) {
      const rule = M.compileTopic({ topic: cfg.topic });
      aliasHint.hidden = !rule.aliases.length;
      aliasHint.textContent = rule.aliases.length ? 'Already matches ' + rule.aliases.join(', ') + '.' : '';
    } else {
      aliasHint.hidden = true;
    }

    const extra = cfg.keywordsByTopic[topicKey()] || [];
    renderChips($('#extra'), extra, (w) => saveExtra(extra.filter((k) => k !== w)));
    renderChips($('#block'), cfg.blockWords, (w) => S.save({ blockWords: cfg.blockWords.filter((k) => k !== w) }));
    document.querySelector('.add[data-list="extra"] input').disabled = !cfg.topic;

    // Switch rows
    document.querySelectorAll('[data-surface]').forEach((b) => setSwitch(b, cfg.surfaces[b.dataset.surface]));
    document.querySelectorAll('[data-key]').forEach((b) => setSwitch(b, cfg[b.dataset.key]));

    // Stats come straight from what the extension counted in your browser.
    const stats = $('#stats');
    stats.replaceChildren();
    const hidden = el('strong', null, cfg.stats.hidden.toLocaleString());
    const played = el('strong', null, cfg.stats.played.toLocaleString());
    stats.append(hidden, ' off-topic videos hidden, ', played, ' played on topic');
    $('#play-next').disabled = !on || !cfg.topic;
    $('#clear-history').disabled = !cfg.history.length;
  }

  function saveExtra(list) {
    const map = Object.assign({}, cfg.keywordsByTopic);
    if (list.length) map[topicKey()] = list;
    else delete map[topicKey()];
    return S.save({ keywordsByTopic: map });
  }

  function say(text, tone) {
    const m = $('#foot-msg');
    m.textContent = text;
    if (tone) m.dataset.tone = tone;
    else delete m.dataset.tone;
  }

  // ---------- events
  $('#enabled').addEventListener('click', () => S.save({ enabled: !cfg.enabled }));

  $('#topic').addEventListener('input', (e) => {
    $('#topic-save').hidden = S.topicKey(e.target.value) === topicKey() || !e.target.value.trim();
  });
  $('#topic-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#topic').value.trim();
    if (!v) return;
    S.save(Object.assign({ enabled: true }, S.lockTopicPatch(cfg, v)));
    $('#topic').blur();
  });

  $('#strictness').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-value]');
    if (b) S.save({ strictness: b.dataset.value });
  });
  $('#strictness').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const i = ORDER.indexOf(cfg.strictness) + (e.key === 'ArrowRight' ? 1 : -1);
    const next = ORDER[(i + ORDER.length) % ORDER.length];
    S.save({ strictness: next }).then(() => $('#strictness [data-value="' + next + '"]').focus());
  });

  document.querySelectorAll('form.add').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const word = input.value.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!word) return;
      if (form.dataset.list === 'extra') {
        const list = cfg.keywordsByTopic[topicKey()] || [];
        if (!list.includes(word)) saveExtra([...list, word]);
      } else if (!cfg.blockWords.includes(word)) {
        S.save({ blockWords: [...cfg.blockWords, word] });
      }
      input.value = '';
    });
  });

  document.querySelectorAll('[data-surface]').forEach((b) =>
    b.addEventListener('click', () => {
      const surfaces = Object.assign({}, cfg.surfaces, { [b.dataset.surface]: !cfg.surfaces[b.dataset.surface] });
      S.save({ surfaces });
    })
  );
  document.querySelectorAll('[data-key]').forEach((b) =>
    b.addEventListener('click', () => S.save({ [b.dataset.key]: !cfg[b.dataset.key] }))
  );

  $('#clear-history').addEventListener('click', () => {
    S.save({ history: [] });
    say('Watched list cleared. Matches can play again.');
  });

  $('#play-next').addEventListener('click', async () => {
    const btn = $('#play-next');
    btn.setAttribute('aria-busy', 'true');
    say('');
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'tv:play-next' });
      if (res && res.ok) window.close();
      else say('No match found yet. Give it a second and try again.', 'error');
    } catch (_) {
      say('Open a YouTube tab first.', 'error');
    } finally {
      btn.removeAttribute('aria-busy');
    }
  });

  chrome.storage.onChanged.addListener((_c, area) => {
    if (area === 'local') S.load().then((next) => { cfg = next; render(); });
  });

  S.load().then((loaded) => {
    cfg = loaded;
    render();
  });
})();
