# 🎧 Blind Test

**Un quiz musical entre amis : un écran joue les chansons, chacun répond sur son téléphone.**

[English](README.md) · [Fonctionnement interne](docs/ARCHITECTURE.md) · [Contribuer](CONTRIBUTING.md) · [Versions](CHANGELOG.md)

![L'écran commun pendant une manche](docs/images/round.png)

Trouvez l'artiste et le titre, et placez l'année dans votre frise. Le premier qui ose appuyer sur **STOP** gagne un bonus, ou perd des points s'il bluffait.

- **Équitable.** Le jeu choisit les chansons selon l'âge de chacun, les pays où il a vécu et ses genres préférés. Une grand-mère bolivienne et un ado lausannois ont chacun leur part de chansons connues.
- **Rien à installer pour les joueurs.** Ils scannent un QR code ; il suffit d'être sur le même Wi-Fi.
- **Une difficulté qui s'adapte.** De 3 à 8 propositions selon le joueur, ajustées au fil de la partie.
- **Environ 3500 chansons**, des années 1930 à aujourd'hui, et 129 œuvres classiques. Vous pouvez ajouter les vôtres.
- **Karaoké**, visualisation de la musique, podium, et statistiques sur toutes vos parties.
- **Quatre langues :** français, allemand, anglais, espagnol.
- **Privé.** Pas de compte, pas de serveur sur Internet. Prénoms, dates de naissance et scores restent sur votre ordinateur.

## Jouer

Téléchargez la dernière version dans les [Releases](../../releases). Chaque paquet contient un mode d'emploi d'une page.

| | |
| --- | --- |
| **Windows** | Décompressez, double-cliquez sur `BlindTest.exe` et autorisez-le dans le pare-feu. |
| **Mac** | Décompressez et ouvrez `Blind Test.app`. L'app n'est pas validée par Apple : la première fois, il faut l'autoriser dans *Réglages → Confidentialité et sécurité*. |
| **Android** | Installez l'`.apk`. Le téléphone héberge alors la partie : pas besoin d'ordinateur. |

Scannez ensuite le QR code, et c'est parti.

## Construire soi-même

Il faut Python 3, Node et Go 1.24, sans aucun paquet à installer.

```sh
python3 tools/build.py          # assemble les deux pages
cd server && go run .           # démarre le jeu et l'ouvre dans le navigateur
```

`tools/release.sh` construit les paquets Windows, Mac et Android, et les modes d'emploi en PDF.

## Musique et licence

Le programme ne contient aucune musique. Il joue les extraits de 30 secondes que Deezer propose sans compte, pour un **usage privé et non commercial**. Pour un bar, un événement public ou un produit, demandez d'abord l'accord des ayants droit. Spotify et Apple Music sont absents exprès : [leurs règles pour les développeurs excluent ce type de jeu](docs/ARCHITECTURE.md#adding-a-music-source).

Copyright © 2026 TheMikeHoogly et les contributeurs. Blind Test est un logiciel libre : vous pouvez l'utiliser, l'étudier, le partager et le modifier selon la [licence publique générale GNU, version 3 ou ultérieure](LICENSE). Si vous distribuez une version modifiée, partagez aussi son code source sous la même licence. Il est fourni sans aucune garantie. Composants inclus : [THIRD_PARTY.md](THIRD_PARTY.md).
