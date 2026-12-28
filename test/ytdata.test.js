const test = require('node:test');
const assert = require('node:assert/strict');
const yt = require('../src/lib/ytdata.js');
const fx = require('./fixtures/make-fixtures.js');

test('reads ytInitialData and config out of a search page', () => {
  const html = fx.searchHtml();
  const data = yt.extractInitialData(html);
  assert.ok(data && data.contents);
  const cfg = yt.extractConfig(html);
  assert.equal(cfg.apiKey, 'TESTKEY');
  assert.equal(cfg.clientVersion, '2.20261201.01.00');
  assert.equal(cfg.gl, 'IN');
});

test('handles a "};" inside a title without cutting the JSON short', () => {
  const html = '<script>var ytInitialData = {"a":"x};y","b":{"c":1}};</script>';
  assert.deepEqual(yt.extractInitialData(html), { a: 'x};y', b: { c: 1 } });
});

test('collects regular videos in order and skips Shorts', () => {
  const { videos, continuation } = yt.collectVideos(fx.searchPage());
  const ids = videos.map((v) => v.id);
  assert.deepEqual(ids, ['IRONEDIT001', 'SONGVID0001', 'IRONEDIT002', 'IRONEDIT003', 'IRONTRL0001', 'LIVEVIDEO01']);
  assert.equal(continuation, 'TOKEN_PAGE_2');
  assert.equal(videos.find((v) => v.id === 'IRONEDIT003').channel, 'Edits HQ');
  assert.equal(videos.find((v) => v.id === 'LIVEVIDEO01').live, true);
});

test('fetchSearch and fetchMore talk to YouTube the way the web app does', async () => {
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.startsWith('/results')) return { text: async () => fx.searchHtml() };
    return { json: async () => fx.continuationPage() };
  };
  const first = await yt.fetchSearch('iron man edits', fakeFetch);
  assert.equal(calls[0].url, '/results?search_query=iron%20man%20edits');
  assert.equal(first.videos.length, 6);
  const more = await yt.fetchMore(first.continuation, first.config, fakeFetch);
  assert.match(calls[1].url, /^\/youtubei\/v1\/search\?prettyPrint=false&key=TESTKEY$/);
  const body = JSON.parse(calls[1].init.body);
  assert.equal(body.continuation, 'TOKEN_PAGE_2');
  assert.equal(body.context.client.clientName, 'WEB');
  assert.deepEqual(more.videos.map((v) => v.id), ['IRONEDIT004', 'CATVIDEO001', 'IRONEDIT005']);
});
