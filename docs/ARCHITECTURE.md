# How Blind Test works

```text
            host screen (computer or Android)                         phones (same Wi-Fi)
  ┌──────────────────────────────────────────────┐          ┌──────────────────────────────┐
  │ web/host.html: picks songs, plays the music, │          │ web/phone.html: shows the    │
  │ checks the answers, keeps the score          │          │ state, sends the choices     │
  └───────────────▲───────────────┬──────────────┘          └───────▲──────────────┬───────┘
      events (SSE)│               │ push: one state per phone       │ events (SSE) │ act: a choice
              ┌───┴───────────────▼─────────────────────────────────┴──────────────▼───┐
              │ server/: a small Go program that relays messages and serves the pages  │
              └────────────────────────────────────────────────────────────────────────┘
```

Three rules hold everything together:

1. **The host page decides everything.** The server does not know the rules of the game.
2. **A phone receives a complete state each time**, never a difference. It can be reloaded, lose the network or join late, and it is right again at the next message.
3. **The solution never reaches a phone before the reveal.** `phoneState()` in `net.js` is the only place that decides what a phone may see.

## Files

| Folder | Content |
| --- | --- |
| `data/` | Songs, classical works, places, translations: plain text, one item per line |
| `web/` | The two pages. `tools/build.py` turns each into one self-contained HTML file |
| `server/` | The Go program (standard library only), with the pages embedded |
| `android/` | Android app: starts the same Go program and shows both pages |
| `packaging/` | Icons, and the Mac application description |
| `manual/` | One-page manual in four languages, printed to PDF |
| `tests/` | Quick tests of the core, and whole games in a real browser |
| `tools/` | Build, translations, release |

### Scripts of the host page (`web/js/`), in loading order

| File | Role |
| --- | --- |
| `i18n.js` | Translates texts as they appear on the page; the code itself is written in French |
| `data.js` | Places, genres and lists from `data/` |
| `core.js` | Pure logic, no page access: who knows which song, what to play next, is the answer right |
| `music.js` | Finds the original version of a song on Deezer and plays it |
| `visuals.js` | Sound analysis and visuals |
| `levels.js` | Difficulty: number of choices, how misleading they are, automatic level |
| `net.js` | Everything about phones: lobby, states, votes, podium |
| `stats.js` | Statistics over all recorded games |
| `setup.js` | Settings and preview of the game balance |
| `game.js` | A round from start to end: `startGame` → `nextSong` → `goReveal` → `commitRound` → `endGame` |
| `touch.js` | The answer consoles, on a shared touch screen; also the scoring used with phones |
| `effects.js`, `visuals-ui.js` | Sounds, confetti; choice of the visuals |
| `lyrics-sync.js`, `karaoke.js` | Lyrics: finding, timing, display, challenge |
| `share.js` | Manual and sharing windows |
| `events.js` | Connects the buttons and starts the page |

They are plain scripts sharing one scope, not modules, so that the page also works by double-click, without the server.

### Main objects

- `GAME`: the current game (`players`, `st` = settings, `scores`, `cards`, `log`, `cur`).
- `GAME.cur`: the current round. `s` = song, `track` = what Deezer found, `state` = `listen` then `reveal`, `tp[i]` = what player *i* chose, `tres[i]` = what it earned.
- `NET.players`: the phones. On the phone, `ST` = state received, `SEL` = the player's choices.

## Choosing the songs

`familiarity(player, song)` estimates from 0 to 1 how well a player knows a song: was it a hit where they lived, how old were they (people remember best what they heard between 13 and 30), do they speak the language, do they like the genre, is it an evergreen?

`analyzeGroup` then compares two strategies by simulation: play only songs that *everyone* knows, or let each player in turn have *their* songs. `pickNext` chooses song after song, watching the expected score of each player, decades, languages and artists already played.

## Scoring

Year placed correctly, artist, title: 1 point each. Hitting STOP is a bet: +2 if all three are right, −1 with two right answers, and no points and −2 below that. After a STOP the others get a few more seconds, longer if they have more left to find. The last song can count double.

## Protocol

| Route | Who | Purpose |
| --- | --- | --- |
| `/blindtest.html`, `/j` | host, phones | The two pages |
| `/manual/fr` (`de`, `en`, `es`) | everyone | The manual, the same page as the PDF |
| `/app.apk` | everyone | The Android app, if the program knows one |
| `/api/join`, `/api/act`, `/api/leave` | phones | Join or update a profile, send a choice, leave |
| `/api/events` | phones | Stream of states |
| `/api/host/events`, `/api/host/push` | host | Stream of actions; states to deliver |
| `/api/host/info`, `kick`, `quit`, `games`, `game`, `game-del` | host | Addresses, administration, recorded games |

`/api/host/*` only answers the computer itself, and refuses requests coming from other websites. Each phone has a random key. Nothing is encrypted: it is meant for a home network, not for the internet.

Recorded games are kept in `BlindTest/parties.json`, in the user's settings folder. Returning phones are recognised by a hash of their network address when the system can see it.

## Adding a music source

`music.js` calls `FULL`, an optional provider of complete tracks, which is `null` in this repository. To write one for your own use, put `source.js` and `translations.txt` (which may be empty), and optionally `manual.html`, in a folder outside the repository and build with `python3 tools/build.py --plugin FOLDER`. The script runs right after `music.js` and defines:

```js
SRC_INFO.mysource = { label: 'My source', cache: 'bt_cache_mysource' };
FULL = {
  id: 'mysource',
  note: 'Text shown under the choice of source',
  setup(select, box) {},            // add an <option> to the list, fill the settings box
  async ready() {},                 // null if everything is ready, otherwise the message to show
  async resolve(song) {},           // {src: 'mysource', name, artists, img, dur} or null
  async play(track, ms) {}, async pause() {}, async resume() {},
  async position() {}, async seek(ms) {},   // milliseconds
  volume(percent) {}, duck(ms) {},  // duck: lower the volume for a moment
  async activate() {}, async repair() {},   // after the browser has blocked the sound
  watch({ c, k, early, finish, busy }) {},  // called twice a second: call finish() at the end of the track
};
```

Check the service's rules first. When this was written (December 2026), [Spotify's developer policy](https://developer.spotify.com/policy) ruled out games and music quizzes, and [Apple's search API](https://performance-partners.apple.com/search-api) reserved its previews for promoting its store. That is why neither is included. Never publish a personal API key.
