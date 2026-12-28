/*
 * Topic Autoplay — topic matcher.
 *
 * Turns a search like "iron man edits" into a rule that decides whether a
 * video title (plus channel name) belongs to that topic.
 *
 *   subject  = the thing you care about       ("iron man")
 *   style    = the kind of video you want      ("edits")
 *
 * The subject must match (exact phrase, squashed like "ironman", a known
 * alias like "tony stark", or the words close together in any order).
 * Style words only rank results, unless strictness is "strict".
 *
 * Edits: when the topic asks for edits ("edit", "amv", "montage", "velocity",
 * "tribute"...), only real edits count (Balanced and Strict). The title or
 * channel has to say it's an edit, and raw material or promo videos are
 * out: scene packs, free clips, twixtor clips, trailers, teasers, reactions,
 * interviews, reviews.
 */
(function (root) {
  const STOPWORDS = new Set([
    'a', 'an', 'the', 'of', 'and', 'or', 'for', 'in', 'on', 'to', 'with', 'by',
    'at', 'from', 'my', 'your', 'new', 'latest', 'official', 'full', 'vs', 'v',
    'x', 'ft', 'feat', 'part', 'pt', 'is', 'are', 'its', 'this', 'that', 'all',
  ]);

  const STYLE_WORDS = [
    'edit', 'edits', 'edited', 'editz', 'amv', 'mv', 'status', 'whatsapp', '4k',
    'hd', 'hdr', 'uhd', '1080p', '60fps', 'tribute', 'compilation', 'montage',
    'scene', 'scenes', 'moment', 'moments', 'clip', 'clips', 'short', 'shorts',
    'video', 'videos', 'song', 'songs', 'music', 'sigma', 'attitude', 'badass',
    'slowed', 'reverb', 'phonk', 'remix', 'lofi', 'fight', 'fights', 'best',
    'top', 'cool', 'aesthetic', 'vibe', 'vibes', 'reel', 'reels', 'transition',
    'transitions', 'velocity', 'cc', 'twixtor', 'flow', 'version', 'trending',
    'edz', 'fmv', 'gmv', 'montages',
  ];

  // Words in a topic that mean "I want edits".
  const EDIT_WORDS = ['edit', 'edits', 'edited', 'editz', 'edz', 'amv', 'fmv', 'gmv', 'montage', 'montages', 'velocity', 'tribute'];
  // Raw material and promo videos: never an edit, even if the title says "for edits".
  const NOT_EDIT_PHRASES = [
    'scene pack', 'scenepack', 'free clip', 'clip for edit', 'clips for edits', 'raw clip', 'raw footage',
    'twixtor clip', 'no watermark', 'trailer', 'teaser', 'reaction', 'react', 'interview', 'review',
    'behind the scene', 'bts', 'explained', 'breakdown', 'official clip', 'movie clip', 'deleted scene',
    'full movie', 'full scene', 'making of',
  ];
  // Words that mark raw clips; a bare "A x B" title with one of these is not an edit.
  const RAW_WORDS = ['scene', 'scenes', 'clip', 'clips', 'twixtor', 'raw', 'cc', 'footage'];

  /** Lowercase, strip accents and punctuation, collapse spaces. Keeps any script. */
  function normalize(s) {
    return String(s || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  /** Very small stemmer: "edits" -> "edit", keeps "boss" as is. Applied to both sides. */
  function stem(t) {
    if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
    return t;
  }

  function tokenize(s) {
    const n = normalize(s);
    return n ? n.split(' ').map(stem) : [];
  }

  const STYLE = new Set(STYLE_WORDS.map(stem));
  const EDIT = new Set(EDIT_WORDS.map(stem));
  const RAW = new Set(RAW_WORDS.map(stem));
  const NOT_EDIT = NOT_EDIT_PHRASES.map((p) => tokenize(p));

  /** A token that says "edit": edit, editz, #ironmanedit, edz, amv... but not credit or edition. */
  function isEditToken(t) {
    if (EDIT.has(t)) return true;
    if (/^(credit|edition|editor|editorial|editing)/.test(t) || t.endsWith('credit')) return false;
    return t.startsWith('edit') || t.endsWith('edit') || t.endsWith('editz') || t.endsWith('edz');
  }

  /** Does this title (plus channel) look like an edit rather than a raw clip or promo? */
  function editCheck(ctx) {
    for (const p of NOT_EDIT) if (phraseIn(p, ctx)) return { ok: false, signal: false };
    if (ctx.tokens.some(isEditToken)) return { ok: true, signal: true };
    // "Iron Man x Believer": an edit set to a song, as long as it isn't a raw clip.
    const toks = ctx.tokens;
    const xAt = toks.indexOf('x');
    const songStyle = xAt > 0 && xAt < toks.length - 1 && !toks.some((t) => RAW.has(t));
    return { ok: songStyle, signal: songStyle };
  }

  /** Pre-compute everything we need to test one piece of text. */
  function context(text) {
    const tokens = tokenize(text);
    return {
      tokens,
      set: new Set(tokens),
      padded: ' ' + tokens.join(' ') + ' ',
      squash: tokens.join(''),
    };
  }

  /**
   * Does a phrase (array of stemmed tokens) appear in the text?
   * 1. as a contiguous phrase           "iron man edit"
   * 2. squashed together (6+ letters)   "#ironmanedit", "Iron-Man"
   * 3. all words close together, any order  "Thanos vs Iron Man" for [iron, man, thanos]
   */
  function phraseIn(phrase, ctx) {
    if (!phrase.length) return false;
    if (ctx.padded.includes(' ' + phrase.join(' ') + ' ')) return true;
    const sq = phrase.join('');
    if (sq.length >= 6 && ctx.squash.includes(sq)) return true;
    if (phrase.length === 1) return false;
    for (const t of phrase) if (!ctx.set.has(t)) return false;
    const need = new Set(phrase);
    const span = phrase.length + 2;
    const toks = ctx.tokens;
    for (let i = 0; i < toks.length; i++) {
      if (!need.has(toks[i])) continue;
      const seen = new Set();
      for (let j = i; j < Math.min(toks.length, i + span); j++) {
        if (need.has(toks[j])) seen.add(toks[j]);
      }
      if (seen.size === need.size) return true;
    }
    return false;
  }

  function indexOfSeq(hay, needle) {
    outer: for (let i = 0; i + needle.length <= hay.length; i++) {
      for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
      return i;
    }
    return -1;
  }

  function uniqPhrases(list) {
    const seen = new Set();
    const out = [];
    for (const p of list) {
      const k = p.join(' ');
      if (p.length && !seen.has(k)) {
        seen.add(k);
        out.push(p);
      }
    }
    return out;
  }

  /**
   * Build a matcher for a topic.
   * @param {object} opts
   * @param {string} opts.topic            e.g. "iron man edits"
   * @param {string[]} [opts.extraKeywords] phrases that also count, e.g. ["tony stark"]
   * @param {string[]} [opts.blockWords]    phrases that always reject, e.g. ["reaction"]
   * @param {'loose'|'balanced'|'strict'} [opts.strictness]
   * @param {string[][]} [opts.aliasGroups] defaults to the built-in list
   */
  function compileTopic(opts) {
    const strictness = opts.strictness || 'balanced';
    const raw = tokenize(opts.topic).filter((t) => !STOPWORDS.has(t));
    let subject = raw.filter((t) => !STYLE.has(t));
    let style = raw.filter((t) => STYLE.has(t));
    if (!subject.length) {
      subject = style;
      style = [];
    }

    const groups =
      opts.aliasGroups ||
      (root.TV && root.TV.aliases && root.TV.aliases.ALIAS_GROUPS) ||
      (typeof require === 'function' ? require('./aliases.js').ALIAS_GROUPS : []);

    // Alternatives: the subject itself, plus the subject with any known alias swapped in.
    const alternatives = [subject];
    const aliasNames = [];
    for (const group of groups) {
      const members = group.map(tokenize).filter((m) => m.length);
      for (const m of members) {
        const at = indexOfSeq(subject, m);
        if (at === -1) continue;
        for (const other of members) {
          if (other === m) continue;
          alternatives.push([...subject.slice(0, at), ...other, ...subject.slice(at + m.length)]);
          aliasNames.push(other.join(' '));
        }
        break;
      }
    }
    const extras = (opts.extraKeywords || []).map(tokenize).filter((p) => p.length);
    const phrases = uniqPhrases([...alternatives, ...extras]);
    const blocks = (opts.blockWords || []).map(tokenize).filter((p) => p.length);
    const looseTokens = subject.filter((t) => t.length >= 4);
    const wantsEdits = strictness !== 'loose' && style.some((t) => EDIT.has(t));

    function match(text) {
      const ctx = typeof text === 'string' ? context(text) : text;
      for (const b of blocks) {
        if (phraseIn(b, ctx)) return { ok: false, score: 0, reason: 'blocked' };
      }
      let subjectOk = phrases.some((p) => phraseIn(p, ctx));
      if (!subjectOk && strictness === 'loose') {
        subjectOk = looseTokens.some((t) => ctx.set.has(t));
      }
      const styleOk =
        style.length === 0 ||
        style.some((t) => ctx.set.has(t) || (t.length >= 3 && ctx.squash.includes(t)));
      const edit = wantsEdits && subjectOk ? editCheck(ctx) : null;
      const ok = subjectOk && (strictness !== 'strict' || styleOk) && (!edit || edit.ok);
      let score = 0;
      if (subjectOk) score += 2;
      if (subjectOk && style.length && (styleOk || (edit && edit.signal))) score += 1;
      if (subjectOk && phraseIn(subject, ctx)) score += 0.5;
      const reason = ok ? 'match' : !subjectOk ? 'subject' : edit && !edit.ok ? 'not-edit' : 'style';
      return { ok, score, reason };
    }

    return {
      topic: opts.topic,
      strictness,
      subject: subject.join(' '),
      style: style.join(' '),
      aliases: [...new Set(aliasNames)],
      wantsEdits,
      empty: subject.length === 0,
      match,
    };
  }

  const api = { normalize, tokenize, stem, context, phraseIn, compileTopic, isEditToken, STOPWORDS, STYLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TV = root.TV || {};
  root.TV.matcher = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
