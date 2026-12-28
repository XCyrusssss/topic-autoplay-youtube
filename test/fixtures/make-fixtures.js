/*
 * Builds small stand-ins for YouTube's search page data, shaped like the real
 * ytInitialData (videoRenderer, lockupViewModel, a Shorts shelf, ads-style
 * noise and a continuation token). YouTube itself is not reachable from the
 * build machine, so these mirror its structure for the tests.
 */
const run = (text) => ({ runs: [{ text }] });

function videoRenderer(id, title, channel, length = '3:12', extra = {}) {
  return {
    videoRenderer: {
      videoId: id,
      title: run(title),
      ownerText: run(channel),
      lengthText: { simpleText: length },
      navigationEndpoint: { watchEndpoint: { videoId: id } },
      ...extra,
    },
  };
}

function lockup(id, title, channel) {
  return {
    lockupViewModel: {
      contentId: id,
      contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
      metadata: {
        lockupMetadataViewModel: {
          title: { content: title },
          metadata: {
            contentMetadataViewModel: {
              metadataRows: [{ metadataParts: [{ text: { content: channel } }] }],
            },
          },
        },
      },
    },
  };
}

function searchPage() {
  return {
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    videoRenderer('IRONEDIT001', 'Iron Man Edit | Believer 4K', 'Stark Edits'),
                    videoRenderer('SONGVID0001', 'Arijit Singh Top Songs 2026', 'T-Series'),
                    {
                      reelShelfRenderer: {
                        items: [{ reelItemRenderer: { videoId: 'IRONSHORT01', headline: { simpleText: 'Iron Man edit #shorts' } } }],
                      },
                    },
                    videoRenderer('IRONEDIT002', 'Tony Stark edit | After Dark', 'Marvel Cuts'),
                    videoRenderer('IRONSHRT002', 'Iron Man edit short', 'X', '0:30', {
                      navigationEndpoint: { reelWatchEndpoint: { videoId: 'IRONSHRT002' } },
                    }),
                    lockup('IRONEDIT003', '#ironmanedit Mark 85 suit up', 'Edits HQ'),
                    videoRenderer('IRONTRL0001', 'Iron Man 3 official trailer', 'Marvel'),
                    videoRenderer('LIVEVIDEO01', 'Iron Man edits 24/7 live', 'Live', '', {
                      lengthText: undefined,
                      badges: [{ metadataBadgeRenderer: { label: 'LIVE' } }],
                    }),
                  ],
                },
              },
              {
                continuationItemRenderer: {
                  continuationEndpoint: { continuationCommand: { token: 'TOKEN_PAGE_2' } },
                },
              },
            ],
          },
        },
      },
    },
  };
}

function continuationPage() {
  return {
    onResponseReceivedCommands: [
      {
        appendContinuationItemsAction: {
          continuationItems: [
            {
              itemSectionRenderer: {
                contents: [
                  videoRenderer('IRONEDIT004', 'Iron Man x Spider-Man edit', 'Web Edits'),
                  videoRenderer('CATVIDEO001', 'Funny cats compilation', 'Cats'),
                  videoRenderer('IRONEDIT005', 'IRONMAN | Phonk edit', 'Phonk Edits'),
                ],
              },
            },
          ],
        },
      },
    ],
  };
}

function searchHtml() {
  return (
    '<!doctype html><html><head><script>ytcfg.set({"INNERTUBE_API_KEY":"TESTKEY","INNERTUBE_CLIENT_VERSION":"2.20261201.01.00","VISITOR_DATA":"VD","HL":"en","GL":"IN"});</script></head><body>' +
    '<script nonce="x">var ytInitialData = ' +
    JSON.stringify(searchPage()) +
    ';</script></body></html>'
  );
}

module.exports = { searchPage, continuationPage, searchHtml };
