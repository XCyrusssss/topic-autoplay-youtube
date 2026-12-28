/*
 * Topic Autoplay — reading YouTube's own page data.
 *
 * No API key: we fetch the normal search results page (same origin, so it
 * works from the content script), read the ytInitialData JSON that YouTube
 * embeds in it, and follow its "load more" continuation the same way the
 * YouTube web app does.
 */
(function (root) {
  const VIDEO_ID = /^[\w-]{11}$/;

  function textOf(node) {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (node.simpleText) return node.simpleText;
    if (node.content) return node.content;
    if (Array.isArray(node.runs)) return node.runs.map((r) => r.text || '').join('');
    return '';
  }

  /** Pull a JSON object that starts at `start` (an index of "{") out of a string. */
  function sliceJson(src, start) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < src.length; i++) {
      const c = src[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) return src.slice(start, i + 1);
      }
    }
    return null;
  }

  /** Find `ytInitialData` in a YouTube HTML page. */
  function extractInitialData(html) {
    const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
    for (const m of markers) {
      const at = html.indexOf(m);
      if (at === -1) continue;
      const brace = html.indexOf('{', at + m.length - 1);
      const json = sliceJson(html, brace);
      if (!json) continue;
      try {
        return JSON.parse(json);
      } catch (_) {
        /* try the next marker */
      }
    }
    return null;
  }

  function extractConfig(html) {
    const get = (re) => {
      const m = html.match(re);
      return m ? m[1] : null;
    };
    return {
      apiKey: get(/"INNERTUBE_API_KEY":"([^"]+)"/),
      clientVersion: get(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) || '2.20250101.00.00',
      visitorData: get(/"VISITOR_DATA":"([^"]+)"/),
      hl: get(/"HL":"([^"]+)"/) || 'en',
      gl: get(/"GL":"([^"]+)"/) || 'US',
    };
  }

  function fromVideoRenderer(r) {
    if (!r || !VIDEO_ID.test(r.videoId || '')) return null;
    // Shorts sometimes appear as plain video renderers with a reel endpoint.
    if (r.navigationEndpoint && r.navigationEndpoint.reelWatchEndpoint) return null;
    const lengthText = textOf(r.lengthText);
    const live = !lengthText && JSON.stringify(r.badges || []).includes('LIVE');
    return {
      id: r.videoId,
      title: textOf(r.title),
      channel: textOf(r.ownerText) || textOf(r.longBylineText) || textOf(r.shortBylineText),
      length: lengthText,
      live,
    };
  }

  function fromLockup(l) {
    if (!l || !VIDEO_ID.test(l.contentId || '')) return null;
    if (l.contentType && l.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') return null;
    const meta = (l.metadata && l.metadata.lockupMetadataViewModel) || {};
    const rows =
      (meta.metadata &&
        meta.metadata.contentMetadataViewModel &&
        meta.metadata.contentMetadataViewModel.metadataRows) ||
      [];
    const firstPart = rows[0] && rows[0].metadataParts && rows[0].metadataParts[0];
    return {
      id: l.contentId,
      title: textOf(meta.title),
      channel: firstPart ? textOf(firstPart.text) : '',
      length: '',
      live: false,
    };
  }

  /** Walk any YouTube JSON and collect regular videos (no Shorts, playlists or mixes). */
  function collectVideos(data) {
    const out = [];
    const seen = new Set();
    let continuation = null;
    const stack = [data];
    while (stack.length) {
      const node = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) {
        for (let i = node.length - 1; i >= 0; i--) stack.push(node[i]);
        continue;
      }
      // Skip Shorts shelves entirely.
      if (node.reelShelfRenderer || node.shortsLockupViewModel || node.reelItemRenderer) continue;
      const v = node.videoRenderer
        ? fromVideoRenderer(node.videoRenderer)
        : node.lockupViewModel
        ? fromLockup(node.lockupViewModel)
        : null;
      if (v) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          out.push(v);
        }
        continue;
      }
      if (node.continuationItemRenderer) {
        const cmd =
          node.continuationItemRenderer.continuationEndpoint &&
          node.continuationItemRenderer.continuationEndpoint.continuationCommand;
        if (cmd && cmd.token) continuation = cmd.token;
        continue;
      }
      const keys = Object.keys(node);
      for (let i = keys.length - 1; i >= 0; i--) {
        const val = node[keys[i]];
        if (val && typeof val === 'object') stack.push(val);
      }
    }
    return { videos: out, continuation };
  }

  function searchUrl(topic) {
    return '/results?search_query=' + encodeURIComponent(topic);
  }

  /** Fetch the first page of search results for a topic (browser only). */
  async function fetchSearch(topic, fetchImpl) {
    const f = fetchImpl || fetch;
    const res = await f(searchUrl(topic), { credentials: 'same-origin' });
    const html = await res.text();
    const data = extractInitialData(html);
    if (!data) throw new Error('No ytInitialData in search page');
    const page = collectVideos(data);
    return { ...page, config: extractConfig(html) };
  }

  /** Fetch the next page of search results using YouTube's own web endpoint. */
  async function fetchMore(token, config, fetchImpl) {
    const f = fetchImpl || fetch;
    const url = '/youtubei/v1/search?prettyPrint=false' + (config.apiKey ? '&key=' + config.apiKey : '');
    const body = {
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: config.clientVersion,
          hl: config.hl,
          gl: config.gl,
          visitorData: config.visitorData || undefined,
        },
      },
      continuation: token,
    };
    const res = await f(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-YouTube-Client-Name': '1',
        'X-YouTube-Client-Version': config.clientVersion,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    return collectVideos(json);
  }

  const api = { textOf, extractInitialData, extractConfig, collectVideos, fetchSearch, fetchMore, searchUrl, VIDEO_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TV = root.TV || {};
  root.TV.ytdata = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
