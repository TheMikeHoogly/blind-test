# 🎧 Blind Test

**A music quiz for a room full of friends: one screen plays the songs, everyone answers on their own phone.**

[Français](README.fr.md) · [How it works inside](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

![The shared screen during a round](docs/images/round.png)

Name the artist and the title, and place the year on your own timeline. The first player who dares hit **STOP** wins a bonus, or loses points if they were bluffing.

- **Fair for everyone.** The game picks songs from each player's age, the countries they have lived in and the genres they like. A grandmother from Bolivia and a teenager from Lausanne both get their share of songs they know.
- **Nothing to install for the players.** They scan a QR code; the phone only needs to be on the same Wi-Fi.
- **Difficulty that adapts.** 3 to 8 choices depending on the player, adjusted as the game goes.
- **About 3,500 songs** from the 1930s to today, plus 129 classical works. You can add your own.
- **Karaoke**, music-driven visuals, a podium, and statistics across all your games.
- **Four languages:** English, French, German, Spanish.
- **Private.** No account, no server on the internet. Names, dates of birth and scores stay on your computer.

<p align="center"><img src="docs/images/phone.png" width="240" alt="A player's phone"> &nbsp; <img src="docs/images/lobby.png" width="560" alt="The lobby with its QR code"></p>

## Play

Download the latest version from the [Releases](../../releases) page. Each package contains a one-page manual.

| | |
| --- | --- |
| **Windows** | Unzip, double-click `BlindTest.exe`, and allow it through the firewall. |
| **Mac** | Unzip and open `Blind Test.app`. The app is not notarised by Apple, so the first time you have to allow it in *System Settings → Privacy & Security*. |
| **Android** | Install the `.apk`. The phone then hosts the game: no computer needed. |

Then scan the QR code and start.

## Build it yourself

You need Python 3, Node and Go 1.24. There are no packages to install.

```sh
python3 tools/build.py          # assembles the two web pages
cd server && go run .           # starts the game and opens it in your browser
```

`tools/release.sh` builds the packages for Windows, Mac and Android, and the PDF manuals.

## Add songs

Add a line to [`data/songs.txt`](data/songs.txt) and send a pull request:

```text
1983|Eurythmics|Sweet Dreams (Are Made of This)|INT|e|pop
```

Year of the original single, artist, title, where it was a hit, `e` if everybody still knows it today, genre. [CONTRIBUTING.md](CONTRIBUTING.md) explains the codes.

## Music and licence

The program contains no music. It plays the 30-second previews that Deezer offers without an account, for **private, non-commercial use**. If you want to use it in a bar, at a public event or in a product, ask the rights holders first. Spotify and Apple Music are left out on purpose: [their developer rules do not allow this kind of game](docs/ARCHITECTURE.md#adding-a-music-source).

Copyright © 2026 TheMikeHoogly and contributors. Blind Test is free software: you may use, study, share and change it under the [GNU General Public License, version 3 or later](LICENSE). If you distribute a modified version, share its source code under the same licence. It comes without any warranty. Included components are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
