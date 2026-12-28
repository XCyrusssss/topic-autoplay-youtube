# Topic Autoplay for YouTube

**Search a topic once and YouTube stays on it.**

Search "iron man edits" and Topic Autoplay locks that topic. The Up next column and the end screen only show videos that match, and when a video ends the next on-topic video plays instead of whatever YouTube picks. Click Home or the YouTube logo and the lock ends, so YouTube is back to normal until your next search.

Built for Brave, and it should work the same in other Chromium browsers like Chrome and Edge. No account, no API key, nothing leaves your browser.

<p align="center">
  <img src="docs/demo.gif" alt="Animated walkthrough: searching iron man edits locks the topic, Up next drops a scene pack, a trailer and songs, the next edit plays when the video ends, and going Home ends the lock" width="900">
</p>
<p align="center"><sub>A 22-second animated walkthrough of how it behaves, not a screen recording. <a href="docs/demo.mp4">Full-quality MP4</a>.</sub></p>

<p>
  <img src="docs/popup-dark.png" alt="The Topic Autoplay popup in dark mode, locked to iron man edits" width="300">
  <img src="docs/popup-light.png" alt="The Topic Autoplay popup in light mode" width="300">
</p>

## Install in Brave

1. Download `topic-autoplay-1.3.0.zip` from the [latest release](../../releases/latest) (or build it, see below) and unzip it. You get a folder called `topic-autoplay`.
2. Open `brave://extensions` in the address bar.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the `topic-autoplay` folder.
5. Pin it: click the puzzle icon in the toolbar, then the pin next to Topic Autoplay.

Keep the folder where it is. Brave loads the extension from it every time it starts.

To update, replace the folder's contents with the new version and click the reload arrow on the extension's card in `brave://extensions`. From 1.2.0 on, YouTube tabs that are already open pick up the new version by themselves. Coming from 1.0 or 1.1, refresh your YouTube tabs once after the update.

## Use it

1. Search anything on YouTube, for example `iron man edits`. A small note in the corner confirms the lock, with **Undo** if you didn't mean it.
2. Play any video. The Up next column only shows matches, with your locked topic and the next five matches at the top.
3. When the video ends, the next match plays. Already watched videos are skipped until you've seen them all.
4. Done with the topic? Go to the YouTube home page. The lock ends and everything is back to normal, with **Lock again** in the corner if you clicked Home by mistake. Your next search starts a new lock.

| Shortcut | What it does |
| --- | --- |
| `Alt+Shift+L` | Turn the lock on or off |
| `Alt+Shift+N` | Play the next on-topic video now |

Change them at `brave://extensions/shortcuts`.

### Settings in the popup

- **Locked topic**: type a new topic and press Enter, or tap a recent one.
- **How close a match**
  - *Loose*: any title that shares a main word with your topic, edit or not.
  - *Balanced* (default): the subject has to match, like "iron man", "ironman" or "Tony Stark". If your topic asks for edits ("edit", "AMV", "montage", "velocity", "tribute"), only real edits count: the title or channel has to say it's an edit, and scene packs, free clips, twixtor clips, trailers, teasers, reactions, interviews and reviews are skipped.
  - *Strict*: the subject and the kind of video both have to match, so a trailer won't sneak in.
- **Also counts as**: extra names for this topic, like `mark 85`. Well-known aliases (Iron Man and Tony Stark, Goku and Kakarot, CR7 and Ronaldo) are built in, and the popup shows which ones it already knows.
- **Never show**: words that always hide a video, like `reaction` or `trailer`.
- **Where it applies**: autoplay, Up next, end screen, home feed, extra shelves in search, Shorts, whether going Home ends the lock (on by default), and whether new searches change the topic. Turn off **Going Home ends the lock** if you want the home feed filtered to your topic instead.

## How it works

- **Following searches.** On a `/results?search_query=` page the query becomes the topic.
- **Matching.** The topic is split into a *subject* ("iron man") and a *style* ("edits"). A title matches when the subject appears as a phrase, squashed together (`#ironmanedit`), as a known alias, or as all its words close together in any order ("Thanos vs Iron Man"). See `src/lib/matcher.js`.
- **Filtering.** A stylesheet hides Up next, end screen and home items until the script has checked them, so off-topic videos never flash in. Matches get a `data-tv-ok` attribute and show. YouTube reuses page elements when you navigate, so each item is checked again whenever its link or title changes.
- **Autoplay.** The extension reads the same search results page YouTube shows you (the `ytInitialData` inside it) and loads more pages the way YouTube's own site does. When the video ends it catches the `ended` event before YouTube's player does and opens the next unwatched match without reloading the page. If YouTube autoplays something off topic anyway, it moves on to a match.
- **It leaves alone** your own playlists (YouTube Mixes are overridden), looping videos, ads and anything you click yourself.

## Limits

- Matching is by title and channel name. An edit with a vague title like "Tony 4K" can be missed. Add words to **Also counts as** for those.
- YouTube changes its page layout from time to time. When it does, the selectors in `src/content/main.js` and `src/content/content.css` may need a small update.
- With the home feed filter on, the home page can look sparse. The row of matches at the top fills it in.

## Privacy

Topic Autoplay only runs on `www.youtube.com`. Its permissions are storage (your settings) and scripting, which it uses only to put its updated scripts into YouTube tabs that were already open when you update it. It stores your topic, settings and watched list in the browser's local extension storage. It sends nothing anywhere: the only requests it makes are to YouTube's own search page, from your YouTube tab, exactly like searching yourself.

## Develop

```
npm install       # only for the tests (jsdom)
npm test          # matcher, YouTube data reader, and the page script on a stand-in YouTube page
npm run build     # makes dist/topic-autoplay-1.3.0.zip
```

```
src/
  manifest.json
  background.js          shortcuts, toolbar badge
  lib/matcher.js         topic matching
  lib/aliases.js         built-in alias groups
  lib/ytdata.js          reads YouTube search results and loads more pages
  lib/settings.js        defaults and storage
  content/main.js        filtering, autoplay, the panel on watch pages
  content/bridge.js      runs in YouTube's page to open videos without a reload
  content/content.css
  popup/                 the toolbar popup
demo/                    source of the demo clip (Remotion)
```

## Contributing

Bug reports and ideas are welcome in [Issues](../../issues). If YouTube changes its layout and something stops being filtered, a screenshot and the video's title help a lot. Run `npm test` before you open a pull request.

## License

MIT. See [LICENSE](LICENSE).
