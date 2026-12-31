/* =====================================================================
   DONNÉES : catalogue, lieux de vie, genres.
   Les longues listes sont des fichiers texte (dossier data/) insérés ici par tools/build.py.
   ===================================================================== */
/* Base de chansons : année de sortie du single original | artiste | titre | zones où ce fut un tube | e = classique encore très diffusé */
const SONGS_RAW = /*__SONGS_RAW__*/ '';

/* Musique classique (27.12.2026) : année de l'œuvre|compositeur|titre|recherche|mots à retrouver (a/b = l'un ou l'autre).
   Les services nomment ces œuvres en anglais ou en allemand, avec l'interprète comme artiste : recherche à part (classicRate). */
const CLASSIC_RAW = /*__CLASSIC_RAW__*/ '';

/* Profils musicaux : poids d'exposition à chaque zone de la base (1 = tout le monde l'entendait) */
const PROFILES = {
  CHR: { CH: 1, CHD: 0.3, FR: 0.9, INT: 1, BE: 0.4, QC: 0.2, DE: 0.3, IT: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  CHD: { CH: 1, CHD: 1, DE: 0.9, INT: 1, FR: 0.3, IT: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  CHI: { CH: 1, CHD: 0.3, IT: 0.9, INT: 1, FR: 0.3, DE: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  FR: { FR: 1, INT: 1, BE: 0.5, QC: 0.2, IT: 0.3, CH: 0.2, US: 0.4, UK: 0.45, JA: 0.5 },
  BE: { BE: 1, FR: 0.9, INT: 1, NL: 0.6, DE: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  QC: { QC: 1, FR: 0.6, US: 0.8, INT: 0.9, UK: 0.4, JA: 0.5 },
  CAEN: { US: 0.9, QC: 0.3, INT: 1, UK: 0.5, JA: 0.5 },
  DE: { DE: 1, INT: 1, CH: 0.2, NL: 0.3, IT: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  AT: { DE: 1, INT: 1, CH: 0.2, IT: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  IT: { IT: 1, INT: 1, FR: 0.3, ES: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  ES: { ES: 1, LATAM: 0.6, INT: 1, IT: 0.3, FR: 0.2, US: 0.4, UK: 0.45, JA: 0.5 },
  PT: { PT: 1, INT: 1, ES: 0.4, LATAM: 0.4, FR: 0.3, US: 0.4, UK: 0.45, JA: 0.5 },
  UK: { UK: 1, INT: 1, US: 0.6, JA: 0.7 },
  US: { US: 1, INT: 0.95, UK: 0.5, LATAM: 0.3, JA: 0.5 },
  NL: { NL: 1, INT: 1, BE: 0.5, DE: 0.5, UK: 0.4, US: 0.45, JA: 0.5 },
  LUX: { FR: 0.8, DE: 0.7, BE: 0.5, INT: 1, US: 0.4, UK: 0.45, JA: 0.5 },
  MON: { FR: 1, INT: 1, IT: 0.4, US: 0.4, UK: 0.45, JA: 0.5 },
  LIE: { DE: 1, CH: 0.7, CHD: 0.9, INT: 1, US: 0.4, UK: 0.45, JA: 0.5 },
  AND: { ES: 0.8, FR: 0.7, INT: 1, US: 0.4, UK: 0.45, JA: 0.5 },
  MAL: { UK: 0.7, IT: 0.6, INT: 1, US: 0.4, JA: 0.4 },
  NORD: { INT: 1, UK: 0.6, US: 0.5, DE: 0.3, JA: 0.45 },
  CEUR: { INT: 0.95, DE: 0.5, UK: 0.4, IT: 0.3 },
  BALK: { INT: 0.9, IT: 0.3, DE: 0.3 },
  EST: { INT: 0.7 },
  TURK: { INT: 0.8, DE: 0.3 },
  LATAM: { LATAM: 1, ES: 0.5, INT: 0.9, US: 0.7, BO: 0.3, UK: 0.4, JA: 0.7 },
  BOL: { BO: 1, LATAM: 1, ES: 0.5, INT: 0.9, US: 0.7, UK: 0.4, JA: 0.7 },
  BR: { LATAM: 0.5, INT: 0.9, PT: 0.2, US: 0.6, UK: 0.4, JA: 0.7 },
  CARIBEN: { US: 0.7, UK: 0.5, INT: 0.9, LATAM: 0.3, JA: 1 },
  CARIBFR: { FR: 0.7, INT: 0.8, US: 0.5, LATAM: 0.3, JA: 0.8 },
  DOM: { FR: 0.9, INT: 0.9, US: 0.4, UK: 0.3, JA: 0.7 },
  AFRFR: { FR: 0.7, INT: 0.8, BE: 0.3, US: 0.4, JA: 0.7 },
  AFREN: { INT: 0.85, UK: 0.4, US: 0.5, JA: 0.7 },
  AFRPT: { INT: 0.8, LATAM: 0.3, PT: 0.6, US: 0.4, JA: 0.6 },
  MAGH: { FR: 0.7, INT: 0.8, ES: 0.2, US: 0.35, JA: 0.5 },
  ARAB: { INT: 0.65 },
  LEV: { FR: 0.6, INT: 0.8 },
  ISR: { INT: 0.9, US: 0.5, FR: 0.3, JA: 0.4 },
  ASIEEST: { INT: 0.6 },
  SEA: { INT: 0.75, US: 0.4 },
  PHIL: { INT: 0.9, US: 0.8, JA: 0.5 },
  SASIA: { INT: 0.5 },
  OCE: { INT: 1, UK: 0.8, US: 0.8, JA: 0.6 },
  PACIF: { INT: 0.8, US: 0.5, UK: 0.3, JA: 0.6 },
  OTHER: { INT: 0.8, US: 0.4, UK: 0.4, JA: 0.4 },
};
/* Pays : code | nom | continent | profil  (codes historiques CH-R, LATAM… conservés pour les parties enregistrées) */
const COUNTRIES_RAW = /*__COUNTRIES_RAW__*/ '';
/* langue(s) parlée(s) selon le profil du pays */
const PROFILE_LANG = {
  CHR: { fr: 1 },
  CHD: { de: 1 },
  CHI: { it: 1 },
  FR: { fr: 1 },
  BE: { fr: 1 },
  QC: { fr: 1 },
  CAEN: { en: 1 },
  DE: { de: 1 },
  AT: { de: 1 },
  IT: { it: 1 },
  ES: { es: 1 },
  PT: { pt: 1 },
  UK: { en: 1 },
  US: { en: 1 },
  NL: { nl: 1 },
  LUX: { fr: 0.6, de: 0.4 },
  MON: { fr: 1 },
  LIE: { de: 1 },
  AND: { es: 0.6, fr: 0.4 },
  MAL: { en: 0.6, it: 0.4 },
  NORD: { xx: 1 },
  CEUR: { xx: 1 },
  BALK: { xx: 1 },
  EST: { xx: 1 },
  TURK: { xx: 1 },
  LATAM: { es: 1 },
  BOL: { es: 1 },
  BR: { pt: 1 },
  CARIBEN: { en: 1 },
  CARIBFR: { fr: 1 },
  DOM: { fr: 1 },
  AFRFR: { fr: 1 },
  AFREN: { en: 1 },
  AFRPT: { pt: 1 },
  MAGH: { fr: 0.7, xx: 0.3 },
  ARAB: { xx: 1 },
  LEV: { fr: 0.5, xx: 0.5 },
  ISR: { xx: 1 },
  ASIEEST: { xx: 1 },
  SEA: { xx: 1 },
  PHIL: { en: 1 },
  SASIA: { xx: 1 },
  OCE: { en: 1 },
  PACIF: { en: 1 },
  OTHER: { xx: 1 },
};
/* code → {label, cont, w: part de chaque zone musicale, lang: langues parlées} */
const REGIONS = {};
for (const line of COUNTRIES_RAW.trim().split('\n')) {
  if (line.startsWith('#')) continue;
  const [k, label, cont, prof] = line.split('|');
  REGIONS[k] = { label, cont, w: PROFILES[prof], lang: PROFILE_LANG[prof] || { xx: 1 } };
}

/* Genre musical de chaque artiste (une chanson peut forcer le sien en 6e colonne : année|artiste|titre|zones|e|genre) */
const GENRES = [
  ['pop', 'Pop'],
  ['rock', 'Rock'],
  ['hard', 'Hard rock / Métal'],
  ['chanson', 'Chanson / Variété'],
  ['rap', 'Rap / Hip-hop'],
  ['dance', 'Électro / Dance'],
  ['disco', 'Disco / Funk'],
  ['soul', 'R&B / Soul'],
  ['jazz', 'Jazz / Swing'],
  ['reggae', 'Reggae / Ska'],
  ['latino', 'Latino'],
  ['retro', "Rock'n'roll / Crooners"],
  ['folk', 'Folk / Country'],
  ['classique', 'Classique'],
  ['monde', 'Musiques du monde'],
];
/* artiste (en minuscules) → genre */
const ARTIST_GENRE = (() => {
  const m = {},
    G = {
      pop: "10cc|77 Bombay Street|ABBA|Adele|Alaska y Dinarama|Alejandro Sanz|Alex Warren|Amir|Andreas Bourani|Angèle|Annalisa|Ava Max|Axelle Red|BTS|Backstreet Boys|Band Aid|Baschi|Bastian Baker|Benson Boone|Billie Eilish|Bobby McFerrin|Britney Spears|Bruno Mars|Carly Rae Jepsen|Chanel|Chappell Roan|Cher|Cyndi Lauper|Céline Dion|David Bisbal|David Hasselhoff|Desireless|Dexys Midnight Runners|Dua Lipa|Duncan Laurence|Ed Sheeran|Elton John|Enrique Iglesias|Eros Ramazzotti|Eurythmics|Falco|Frankie Goes to Hollywood|Gims & Vianney|Gjon's Tears|Glass Animals|Gold|Gorillaz|Gotye|Hanson|Harry Styles|Hooverphonic|Images|Indila|Irene Cara|James Blunt|Jeanne Mas|Justin Bieber|Justin Timberlake|Kate Bush|Katy Perry|Kelly Clarkson|Kendji Girac|Kim Wilde|Kylie Minogue|La Oreja de Van Gogh|Lady Gaga|Lady Gaga & Bradley Cooper|Lady Gaga & Bruno Mars|Larusso|Laura Pausini|Lena|Leona Lewis|Lewis Capaldi|Lio|Lo & Leduc|Loreen|Louane|Loïc Nottet|Luca Hänni|Madonna|Mariah Carey|Mark Forster|Maroon 5|Massiel|Max Giesinger|Mecano|Michael Jackson|Mika|Miley Cyrus|Mimicat|Mylène Farmer|Nelly Furtado|Nemo|Nena|Olivia Rodrigo|PSY|Pablo Alborán|Pet Shop Boys|Peter Schilling|Pharrell Williams|ROSÉ & Bruno Mars|Rick Astley|Rihanna|Robbie Williams|Roxette|Sabrina Carpenter|Santa|Shawn Mendes & Camila Cabello|Sia|Sinéad O'Connor|Spice Girls|Steps|Stromae|Take That|Tate McRae|Taylor Swift|Tears for Fears|The Black Eyed Peas|The Buggles|The Kid LAROI & Justin Bieber|The Weeknd|Tones And I|Trio|USA for Africa|Vanessa Paradis|Wet Wet Wet|Wham!|a-ha",
      rock: "4 Non Blondes|Alanis Morissette|Amaral|Arctic Monkeys|Avril Lavigne|Axel Bauer|Blondie|Blur|Bon Jovi|Bruce Springsteen|Bryan Adams|Coldplay|David Bowie|Die Toten Hosen|Dire Straits|Duncan Dhu|Eagles|El Canto del Loco|Enanitos Verdes|Estopa|Fleetwood Mac|Florence + The Machine|Golden Earring|Green Day|Gölä|Herbert Grönemeyer|Hombres G|Héroes del Silencio|Imagine Dragons|Indochine|John Lennon|Johnny Hallyday|Journey|Joy Division|Juli|K's Choice|Kyo|Les Rita Mitsouko|Los Bravos|Los Prisioneros|Louise Attaque|Madness|Maná|Miguel Ríos|Måneskin|Nirvana|Noir Désir|Oasis|Patent Ochsner|Pink Floyd|Plastic Bertrand|Polo Hofer|Procol Harum|Pulp|Queen|Queen & David Bowie|R.E.M.|Radio Futura|Rod Stewart|Rui Veloso|Santana|Slade|Soda Stereo|Status Quo|Stephan Eicher|Survivor|Téléphone|The Animals|The Beatles|The Cranberries|The Doors|The Jam|The Killers|The Kinks|The Police|The Rolling Stones|The Smiths|The Stone Roses|The Verve|Tokio Hotel|Toto|U2|UHF|Xutos & Pontapés|Zebda|Züri West|Los Fabulosos Cadillacs",
      hard: "AC/DC|Europe|Evanescence|Guns N' Roses|Led Zeppelin|Rammstein|Scorpions|Van Halen",
      chanson:
        'Adamo|Adriano Celentano|Alain Souchon|Andrea Bocelli & Sarah Brightman|Calogero|Camilo Sesto|Charles Aznavour|Charles Trenet|Christophe|Christophe Maé|Clara Luciani|Claude François|Cookie Dingler|Dalida|Dalida & Alain Delon|Daniel Balavoine|Domenico Modugno|Début de Soirée|France Gall|Francis Cabrel|Françoise Hardy|Garou|Garou, Daniel Lavoie & Patrick Fiori|Georges Brassens|Gigliola Cinquetti|Gilbert Montagné|Gérard Lenorman|Helene Fischer|Henri Salvador|Jacques Brel|Jacques Dutronc|Jane Birkin & Serge Gainsbourg|Jean-Jacques Goldman|Joe Dassin|Julio Iglesias|Lolita|Lys Assia|Mani Matter|Michel Delpech|Michel Fugain & Le Big Bazar|Michel Polnareff|Michel Sardou|Mina|Mocedades|Nicole|Nino Bravo|Nino Ferrer|Patricia Kaas|Patrick Bruel|Paulo de Carvalho|Peter & Sloane|Renato Carosone|Renaud|Robert Charlebois|Salvador Sobral|Serge Gainsbourg & Brigitte Bardot|Sheila|Toto Cutugno|Udo Jürgens|Umberto Tozzi|Vianney|Zaho de Sagazan|Zaz|Édith Piaf',
      rap: "113|Alliance Ethnik|Apache 207|Aya Nakamura|Bigflo & Oli|Black M|Coolio|Dave & Central Cee|Diam's|Die Fantastischen Vier|Drake|Eminem|Fugees|IAM|Jul|K-Maro|Kanye West|Kendrick Lamar|Lil Nas X|MC Hammer|MC Solaar|Macklemore & Ryan Lewis|Manau|Maître Gims|Nina Chuba|Orelsan|Outkast|PNL|Peter Fox|Post Malone|Run-DMC|Ski Aggu|Soolking|Stormzy|Vanilla Ice|Wiz Khalifa",
      dance:
        '2 Unlimited|Ace of Base|Alan Walker|Aqua|Avicii|Bob Sinclar|Buraka Som Sistema|Calvin Harris & Dua Lipa|Calvin Harris & Ellie Goulding|Corona|DJ BoBo|Daft Punk|David Guetta|Dr. Alban|Eiffel 65|Gala|Haddaway|Kraftwerk|LMFAO|Lasgo|Lost Frequencies|Major Lazer & DJ Snake|Martin Garrix|Milk Inc.|Modern Talking|Modjo|O-Zone|Righeira|Robert Miles|Robin Schulz|Scatman John|Snap!|Technotronic|The Chainsmokers|Vengaboys|Yello',
      disco:
        'Bee Gees|Boney M.|Carl Douglas|Gloria Gaynor|Mark Ronson|Patrick Hernandez|Patrick Juvet|Prince|Ray Parker Jr.|Village People',
      soul: "Amel Bent|Amy Winehouse|Aretha Franklin|Ben E. King|Beyoncé|Bill Withers|Craig David|Destiny's Child|Duffy|Gnarls Barkley|Marvin Gaye|Otis Redding|Ray Charles|SZA|Selah Sue|Stefanie Heinzmann|Stevie Wonder|TLC|The Jackson 5|Tragédie|Usher|Vaya Con Dios|Whitney Houston",
      latino:
        'Aventura|Azul Azul|Bad Bunny|Bad Bunny & Jhay Cortez|Bizarrap & Shakira|Carlos Vives|Chayanne|Daddy Yankee|Don Omar|Elvis Crespo|Gloria Estefan|J Balvin|Juanes|Kaoma|Karol G & Shakira|Las Ketchup|Los del Río|Lou Bega|Luis Fonsi|Luis Miguel|Michel Teló|Proyecto Uno|Ricky Martin|Rosalía|Selena|Shakira',
      retro:
        'Bill Haley & His Comets|Bing Crosby|Chuck Berry|Cliff Richard|Dean Martin|Elvis Presley|Frank Sinatra|Louis Armstrong|Nancy Sinatra|Ritchie Valens|Roy Orbison|The Archies|The Beach Boys|The Righteous Brothers|The Ronettes|Tom Jones',
      folk: 'Bob Dylan|Don McLean|José Afonso|Les Cowboys Fringants|Morgan Wallen|Scott McKenzie|Simon & Garfunkel|The Mamas & The Papas|Tracy Chapman',
      monde:
        'Amália Rodrigues|Deolinda|Gipsy Kings|Harry Belafonte|Los Kjarkas|Madredeus|Master KG|Rema & Selena Gomez',
    };
  /* ajout 02.12.2026 */ const X = {
    chanson:
      'Gilbert Bécaud|Hugues Aufray|Sylvie Vartan|Mike Brant|Daniel Guichard|Il était une fois|Pierre Bachelet|Licence IV|Fredericks Goldman Jones|Roch Voisine|Florent Pagny|Lara Fabian|Hélène Ségara|Isabelle Boulay|Raphaël|Bénabar|Grégoire|Claudio Capéo|Kids United|Vitaa & Slimane|Slimane',
    pop: "Laurent Voulzy|Étienne Daho|Partenaire Particulier|Elsa|Niagara|Zazie|Ophélie Winter|Pascal Obispo|Star Academy|Lorie|Jenifer|Christophe Willem|Cœur de pirate|Shy'm|Tal|Christine and the Queens|Fréro Delavega|Pierre de Maere|Juliette Armanet|Les Forbans",
    rock: 'Alain Bashung|Superbus',
    hard: 'Trust',
    rap: "Sexion d'Assaut|Kamini|Soprano|Vegedream",
    soul: 'Corneille|Dadju',
    dance: 'Yannick',
    monde: 'Magic System|Sinsemilia',
  };
  for (const g in X) G[g] += '|' + X[g];
  for (const g in G) G[g].split('|').forEach((a) => (m[a.toLowerCase()] = g));
  return m;
})();
