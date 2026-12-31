# Contributing

Bug reports, songs, translations and code are all welcome, in English or French. Comments in the code are in French, because that is the language the game was born in; new comments may be in English.

## Songs

One line per song in `data/songs.txt`, columns separated by `|`:

| Column | Meaning |
| --- | --- |
| year | Year of the **original** single, not of a compilation or a remaster |
| artist, title | As written on the original release |
| zones | Where it was a hit, separated by commas: `INT` (worldwide), `FR`, `CH` (French-speaking Switzerland), `CHD` (German-speaking Switzerland), `BE`, `QC`, `DE`, `IT`, `ES`, `PT`, `LATAM`, `BO`, `UK`, `US`, `NL`, `JA`… |
| `e` | An evergreen: still heard so much today that people born later know it. Otherwise empty |
| genre | Optional: only if it differs from the artist's usual genre |
| language | Optional two-letter code: only if it cannot be guessed from the zones |

The game looks the song up on Deezer and discards live versions, remixes and covers. Please play your songs once to check that the right version comes out. `data/classical.txt` and `data/countries.txt` start with a description of their own columns.

## Translations

All interface texts are in `data/translations.txt`, one line per text: `français ¦ Deutsch ¦ English ¦ español`. `{0}`, `{1}`… stand for the variable parts and must be kept. The manuals are in `manual/texts.py`.

## Code

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first: it is short. Then:

```sh
python3 tools/build.py                          # after each change in web/ or data/
cd server && go build -o ../dist/blindtest . && cd ..
node --test tests/test_core.mjs                 # 1 second: catalogue, answer checking, song choice
pip install playwright && playwright install chromium
python3 tests/test_game.py dist/blindtest       # 5 minutes: whole games with simulated phones
```

- No framework and no dependency at run time: the program must stay a single file that works offline, apart from the music.
- The host page decides, the server only relays, the phone only displays. The solution must never be sent to a phone before the reveal.
- Format with `npx prettier@3 --write web` and `gofmt -w server`.
- A new text on screen needs its line in `data/translations.txt`.
- Never commit API keys, signing keys or the results of real games.

By contributing you agree that your work is published under the project's licence, GPL v3 or later.
