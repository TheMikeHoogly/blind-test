"""Textes du mode d'emploi, une page A4 par langue. Clé : code de langue -> (nom du fichier PDF, textes du modèle)."""

X = '<code>xattr -cr "/Applications/Blind Test.app"</code>'
li = lambda *a: "".join(f"<li>{x}</li>" for x in a)
p = lambda *a: "".join(f"<p>{x}</p>" for x in a)
T = {
    "fr": (
        "Mode_d_emploi_FR.pdf",
        dict(
            slogan="Un appareil joue la musique, chacun répond sur son téléphone.",
            need="1 PC, 1 Mac ou 1 téléphone Android<br>1 téléphone par joueur<br>le même Wi-Fi pour tous",
            s1="Installer, une seule fois",
            andt="Android, sans ordinateur",
            pc=li(
                "Clic droit sur <b>BlindTest_Windows.zip</b>, « Extraire tout ».",
                "Double-clic sur <b>BlindTest.exe</b>.",
                "Écran bleu : <b>Informations complémentaires</b>, <b>Exécuter quand même</b>.",
                "Pare-feu : <b>Autoriser</b>. Laissez la fenêtre noire ouverte.",
            ),
            mac=li(
                "Double-clic sur <b>BlindTest_Mac.zip</b>, glissez <b>Blind Test</b> dans Applications.",
                "Ouvrez-le. Le Mac refuse : OK.",
                "Réglages Système, <b>Confidentialité et sécurité</b>, tout en bas : <b>Ouvrir quand même</b>.",
                "Connexions entrantes : <b>Autoriser</b>.",
            ),
            **{
                "and": li(
                    "Sur le téléphone, ouvrez <b>BlindTest_Android.apk</b>.",
                    "Autorisez cette source, puis <b>Installer</b>.",
                    "Ouvrez <b>Blind Test</b>. En bas, deux onglets : <b>Écran du jeu</b> et <b>Je joue</b>.",
                    "Pas de Wi-Fi ? Activez le <b>partage de connexion</b> : les autres s'y connectent.",
                )
            },
            warn="Ces avertissements sont normaux : le jeu n'a pas de signature payante. Un iPhone peut jouer, mais pas héberger la partie.",
            s2="Lancer une partie",
            go=li(
                "Choisissez votre <b>langue</b> en haut. Musique : gardez <b>Deezer</b> (extraits de 30 s, sans compte), puis « Tester le son ».",
                "Chacun <b>scanne le QR code</b> et indique son prénom, sa date de naissance et son parcours (pays, goûts).",
                "Touchez <b>Commencer la partie</b>. Sur une télé : bouton « Plein écran ».",
            ),
            s3="Jouer",
            play=li(
                "Placez l'<b>année</b> dans votre frise, avant ou après vos cartes.",
                "Choisissez l'<b>artiste</b> et le <b>titre</b>. Chaque bonne réponse vaut 1 point.",
                "Sûr de vous ? Touchez <b>STOP</b>. Tout juste : +2. Une faute : −1. Plus de fautes : 0 point et −2 !",
            ),
            lv0="Niveau, choisi avant la partie",
            lv1="Propositions",
            l1="Découverte",
            l2="Facile",
            l3="Moyen",
            l4="Mélomane",
            l4n="8, qui se ressemblent",
            tips="En <b>✨ Auto</b>, l'aide suit vos réussites. Après un stop, il vous reste 5 à 18 s. Pour chanter : <b>Sing</b>.",
            s4="Un souci ?",
            help=p(
                "<b>Un téléphone ne se connecte pas :</b> même Wi-Fi pour tous (ni 4G/5G, ni réseau invité), VPN coupé, pare-feu autorisé.",
                f"<b>Le Mac dit « endommagé » :</b> dans Terminal, collez {X}",
                "<b>Android :</b> gardez l'app ouverte à l'écran pendant toute la partie, et branchez le chargeur si possible.",
            ),
        ),
    ),
    "de": (
        "Anleitung_DE.pdf",
        dict(
            slogan="Ein Gerät spielt die Musik, alle antworten auf dem eigenen Handy.",
            need="1 PC, 1 Mac oder 1 Android-Handy<br>1 Handy pro Person<br>dasselbe WLAN für alle",
            s1="Einmal installieren",
            andt="Android, ohne Computer",
            pc=li(
                "Rechtsklick auf <b>BlindTest_Windows.zip</b>, «Alle extrahieren».",
                "Doppelklick auf <b>BlindTest.exe</b>.",
                "Blauer Bildschirm: <b>Weitere Informationen</b>, <b>Trotzdem ausführen</b>.",
                "Firewall: <b>Zulassen</b>. Das schwarze Fenster offen lassen.",
            ),
            mac=li(
                "Doppelklick auf <b>BlindTest_Mac.zip</b>, <b>Blind Test</b> in «Programme» ziehen.",
                "Öffnen. Der Mac lehnt ab: OK.",
                "Systemeinstellungen, <b>Datenschutz &amp; Sicherheit</b>, ganz unten: <b>Dennoch öffnen</b>.",
                "Eingehende Verbindungen: <b>Erlauben</b>.",
            ),
            **{
                "and": li(
                    "Auf dem Handy <b>BlindTest_Android.apk</b> öffnen.",
                    "Diese Quelle zulassen, dann <b>Installieren</b>.",
                    "<b>Blind Test</b> öffnen. Unten zwei Tabs: <b>Spielbildschirm</b> und <b>Ich spiele</b>.",
                    "Kein WLAN? <b>Hotspot</b> einschalten, die anderen verbinden sich damit.",
                )
            },
            warn="Diese Warnungen sind normal: Das Spiel hat keine kostenpflichtige Signatur. Mit dem iPhone kann man mitspielen, aber kein Spiel hosten.",
            s2="Spiel starten",
            go=li(
                "Oben die <b>Sprache</b> wählen. Musik: bei <b>Deezer</b> bleiben (Ausschnitte von 30 s, ohne Konto), dann «Ton testen».",
                "Alle <b>scannen den QR-Code</b> und geben Vorname, Geburtsdatum und Weg (Länder, Geschmack) ein.",
                "<b>Spiel starten</b> antippen. Am Fernseher: «Vollbild».",
            ),
            s3="Spielen",
            play=li(
                "Das <b>Jahr</b> in die Zeitleiste einordnen, vor oder nach euren Karten.",
                "<b>Interpret</b> und <b>Titel</b> wählen. Jede richtige Antwort gibt 1 Punkt.",
                "Sicher? <b>STOPP</b> antippen. Alles richtig: +2. Ein Fehler: −1. Mehr Fehler: 0 Punkte und −2!",
            ),
            lv0="Stufe, vor dem Spiel gewählt",
            lv1="Vorschläge",
            l1="Entdecken",
            l2="Leicht",
            l3="Mittel",
            l4="Musikfan",
            l4n="8, die sich ähneln",
            tips="Mit <b>✨ Auto</b> passt sich die Hilfe eurem Erfolg an. Nach einem Stopp bleiben 5 bis 18 s. Zum Mitsingen: <b>Sing</b>.",
            s4="Ein Problem?",
            help=p(
                "<b>Ein Handy verbindet sich nicht:</b> dasselbe WLAN für alle (nicht 4G/5G, kein Gastnetz), VPN aus, Firewall erlaubt.",
                f"<b>Der Mac meldet «beschädigt»:</b> im Terminal einfügen: {X}",
                "<b>Android:</b> Die App während des ganzen Spiels auf dem Bildschirm offen lassen, wenn möglich am Ladegerät.",
            ),
        ),
    ),
    "en": (
        "Manual_EN.pdf",
        dict(
            slogan="One device plays the music, everyone answers on their phone.",
            need="1 PC, 1 Mac or 1 Android phone<br>1 phone per player<br>the same Wi-Fi for all",
            s1="Install, just once",
            andt="Android, no computer",
            pc=li(
                "Right-click <b>BlindTest_Windows.zip</b>, “Extract all”.",
                "Double-click <b>BlindTest.exe</b>.",
                "Blue screen: <b>More info</b>, then <b>Run anyway</b>.",
                "Firewall: <b>Allow</b>. Leave the black window open.",
            ),
            mac=li(
                "Double-click <b>BlindTest_Mac.zip</b>, drag <b>Blind Test</b> to Applications.",
                "Open it. The Mac refuses: OK.",
                "System Settings, <b>Privacy &amp; Security</b>, at the bottom: <b>Open Anyway</b>.",
                "Incoming connections: <b>Allow</b>.",
            ),
            **{
                "and": li(
                    "On the phone, open <b>BlindTest_Android.apk</b>.",
                    "Allow this source, then <b>Install</b>.",
                    "Open <b>Blind Test</b>. Two tabs at the bottom: <b>Game screen</b> and <b>I play</b>.",
                    "No Wi-Fi? Turn on the <b>hotspot</b>: the others connect to it.",
                )
            },
            warn="These warnings are normal: the game has no paid signature. An iPhone can play, but cannot host the game.",
            s2="Start a game",
            go=li(
                "Choose your <b>language</b> at the top. Music: keep <b>Deezer</b> (30 s clips, no account), then “Test the sound”.",
                "Everyone <b>scans the QR code</b> and enters first name, date of birth and story (countries, tastes).",
                "Tap <b>Start the game</b>. On a TV: “Full screen” button.",
            ),
            s3="Play",
            play=li(
                "Place the <b>year</b> in your timeline, before or after your cards.",
                "Choose the <b>artist</b> and the <b>title</b>. Each right answer is worth 1 point.",
                "Are you sure? Tap <b>STOP</b>. All right: +2. One mistake: −1. More mistakes: 0 points and −2!",
            ),
            lv0="Level, chosen before the game",
            lv1="Options",
            l1="Discovery",
            l2="Easy",
            l3="Medium",
            l4="Music buff",
            l4n="8 look-alikes",
            tips="With <b>✨ Auto</b>, the help follows your results. After a stop, you have 5 to 18 s left. To sing along: <b>Sing</b>.",
            s4="A problem?",
            help=p(
                "<b>A phone cannot connect:</b> same Wi-Fi for all (not 4G/5G, not a guest network), VPN off, firewall allowed.",
                f"<b>The Mac says “damaged”:</b> in Terminal, paste {X}",
                "<b>Android:</b> keep the app open on screen for the whole game, and plug in the charger if you can.",
            ),
        ),
    ),
    "es": (
        "Instrucciones_ES.pdf",
        dict(
            slogan="Un dispositivo pone la música y cada uno responde en su teléfono.",
            need="1 PC, 1 Mac o 1 teléfono Android<br>1 teléfono por jugador<br>el mismo Wi-Fi para todos",
            s1="Instalar, una sola vez",
            andt="Android, sin ordenador",
            pc=li(
                "Clic derecho en <b>BlindTest_Windows.zip</b>, «Extraer todo».",
                "Doble clic en <b>BlindTest.exe</b>.",
                "Pantalla azul: <b>Más información</b> y <b>Ejecutar de todas formas</b>.",
                "Firewall: <b>Permitir</b>. Dejad abierta la ventana negra.",
            ),
            mac=li(
                "Doble clic en <b>BlindTest_Mac.zip</b>, arrastrad <b>Blind Test</b> a Aplicaciones.",
                "Abridlo. El Mac lo rechaza: OK.",
                "Ajustes del Sistema, <b>Privacidad y seguridad</b>, abajo del todo: <b>Abrir igualmente</b>.",
                "Conexiones entrantes: <b>Permitir</b>.",
            ),
            **{
                "and": li(
                    "En el teléfono, abrid <b>BlindTest_Android.apk</b>.",
                    "Permitid esta fuente y <b>Instalar</b>.",
                    "Abrid <b>Blind Test</b>. Abajo, dos pestañas: <b>Pantalla del juego</b> y <b>Yo juego</b>.",
                    "¿Sin Wi-Fi? Activad el <b>punto de acceso</b>: los demás se conectan a él.",
                )
            },
            warn="Estos avisos son normales: el juego no tiene firma de pago. Con un iPhone se puede jugar, pero no alojar la partida.",
            s2="Empezar una partida",
            go=li(
                "Elegid vuestro <b>idioma</b> arriba. Música: dejad <b>Deezer</b> (extractos de 30 s, sin cuenta) y «Probar el sonido».",
                "Cada uno <b>escanea el código QR</b> e indica nombre, fecha de nacimiento y recorrido (países, gustos).",
                "Tocad <b>Empezar la partida</b>. En una tele: botón «Pantalla completa».",
            ),
            s3="Jugar",
            play=li(
                "Colocad el <b>año</b> en vuestra línea del tiempo, antes o después de vuestras cartas.",
                "Elegid el <b>artista</b> y el <b>título</b>. Cada respuesta correcta vale 1 punto.",
                "¿Seguros? Tocad <b>STOP</b>. Todo bien: +2. Un fallo: −1. Más fallos: 0 puntos y −2.",
            ),
            lv0="Nivel, elegido antes de la partida",
            lv1="Opciones",
            l1="Descubrir",
            l2="Fácil",
            l3="Medio",
            l4="Melómano",
            l4n="8, parecidas",
            tips="Con <b>✨ Auto</b>, la ayuda sigue vuestros aciertos. Tras un stop quedan de 5 a 18 s. Para cantar: <b>Sing</b>.",
            s4="¿Algún problema?",
            help=p(
                "<b>Un teléfono no se conecta:</b> el mismo Wi-Fi para todos (ni 4G/5G, ni red de invitados), VPN apagada, firewall permitido.",
                f"<b>El Mac dice «dañado»:</b> en Terminal, pegad {X}",
                "<b>Android:</b> mantened la app abierta en pantalla toda la partida y, si podéis, con el cargador.",
            ),
        ),
    ),
}
