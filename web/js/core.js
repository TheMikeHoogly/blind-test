/* =====================================================================
   NOYAU : quelle chanson pour quel groupe, et la réponse est-elle juste ?
   Aucun accès à la page ni au réseau : ces fonctions se testent seules (voir module.exports à la fin).

   Joueur : {name, birth, res: [{c: lieu, from, to}], genres: [du préféré au moins aimé]}.
   Familiarité : 0 (inconnue) à 1 (tube de sa jeunesse, chez lui). Tout l'équilibrage en découle :
   scoreSongs → analyzeGroup (stratégie) → buildPool (chansons possibles) → pickNext (une par une).
   ===================================================================== */
const NOW = new Date().getFullYear();
/* Culture générale : un grand classique (« e ») est aussi entendu bien après sa sortie (parents, radio, films, pub) */
const CULTURE = { factor: 0.7 };

/* Langue d'une chanson : déduite des zones (FR/QC → fr, DE/CHD → de, IT → it, ES/LATAM/BO → es, PT → pt, sinon anglais),
   avec des exceptions pour les tubes en anglais d'artistes francophones/germanophones, et l'inverse. */
const LANG_OVERRIDE = (() => {
  const m = {};
  const add = (l, titles) => titles.split('|').forEach((t) => (m[t.trim().toLowerCase()] = l));
  add(
    'en',
    "Lady (Hear Me Tonight)|One More Time|Get Lucky|Love Generation|When Love Takes Over|Titanium|Grace Kelly|Born to Be Alive|Freed from Desire|Pump Up the Jam|Are You With Me|Nah Neh Nah|Not an Addict|Mad About You|Walk on Water|Something|Raggamuffin|Rhythm Inside|Oh Yeah|The Race|Somebody Dance with Me|Everybody|Chihuahua|Lucky|My Man Is a Mean Man|She Got Me|The Code|Up in the Sky|Looking for Freedom|Daddy Cool|You're My Heart, You're My Soul|Wind of Change|Prayer in C|Satellite|The Rhythm of the Night|Blue (Da Ba Dee)|That's Amore|Livin' la Vida Loca|Whenever, Wherever|Hips Don't Lie|Waka Waka (This Time for Africa)|El Condor Pasa (If I Could)|Black Is Black|Animals|Arcade|Radar Love|Boom, Boom, Boom, Boom!!|No Limit|Rivers of Babylon|Time to Say Goodbye|Dynamite|APT.",
  );
  add(
    'fr',
    "Refrain|Ça plane pour moi|Voyage, voyage|Joe le taxi|Je t'aime... moi non plus|Poupée de cire, poupée de son|La Mer|La Vie en rose",
  );
  add(
    'es',
    'Bamboléo|Danza Kuduro|La Bamba|Macarena|Despacito|Bailando|Mi Gente|Gasolina|La Tortura|La camisa negra|Aserejé|Hey|Mi Tierra|Suavemente|Obsesión|Con Calma|Dákiti',
  );
  add(
    'it',
    "Nel blu dipinto di blu|Tu vuò fà l'americano|Azzurro|Ti amo|L'italiano|Zitti e buoni|La solitudine|Vamos a la playa|Gloria",
  );
  add('pt', 'Lambada|Ai Se Eu Te Pego|Amar Pelos Dois|Kalemba (Wegue Wegue)');
  add('de', '99 Luftballons|Ein bißchen Frieden|Rock Me Amadeus|Autobahn|Major Tom (Völlig losgelöst)|Da Da Da');
  add('xx', 'Dragostea din tei|Gangnam Style|Jerusalema');
  return m;
})();
/* Langue d'une chanson, quand le catalogue ne la donne pas */
function songLang(s) {
  const o = LANG_OVERRIDE[s.title.toLowerCase()];
  if (o) return o;
  const t = s.tags;
  if (t.includes('FR') || t.includes('QC')) return 'fr';
  if (t.includes('CHD') || t.includes('DE')) return 'de';
  if (t.includes('IT')) return 'it';
  if (t.includes('PT')) return 'pt';
  if (t.includes('ES') || t.includes('LATAM') || t.includes('BO')) return 'es';
  return 'en';
}
/* Lit le catalogue (data/songs.txt, ou la liste collée par l'utilisateur : « | » ou « ; » comme séparateur) → [{id, year, artist, title, tags, ever, lang, genre}] */
function parseSongs(raw) {
  const out = [];
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const p = t.split(t.includes('|') ? '|' : ';').map((x) => x.trim());
    const year = parseInt(p[0], 10);
    if (!year || !p[1] || !p[2]) continue;
    const tags = (p[3] || 'INT').toUpperCase().split(/[ ,]+/).filter(Boolean);
    const so = {
      id: (year + '|' + p[1] + '|' + p[2]).toLowerCase(),
      year,
      artist: p[1],
      title: p[2],
      tags,
      ever: (p[4] || '').toLowerCase() === 'e',
    };
    so.lang = /^[a-z]{2}$/.test(p[6] || '') ? p[6] : songLang(so);
    so.genre = songGenre(so, p[5]);
    out.push(so);
  }
  return out;
}

/* Œuvres classiques : connues de tous les âges, sans langue (« in » = instrumental ou opéra) */
function parseClassic(raw) {
  return raw
    .trim()
    .split('\n')
    .filter((l) => !l.startsWith('#'))
    .map((l) => {
      const [y, artist, title, q, must] = l.split('|');
      return {
        id: (y + '|' + artist + '|' + title).toLowerCase(),
        year: +y,
        artist,
        title,
        tags: ['INT'],
        ever: true,
        lang: 'in',
        genre: 'classique',
        q,
        must,
      };
    });
}
/* Musique classique : traitée à part (part réservée, pas de langue, pas de karaoké) */
const isClassic = (x) => x.genre === 'classique';
/* Part de classique dans la partie : aucune si personne ne l'a choisi ; sinon selon son rang dans les goûts, et assez pour qu'un seul amateur en ait sa part */
function classicShare(players) {
  if (!TASTE.w) return 0;
  const s = players.map((p) => {
    const l = p.genres || [],
      i = l.indexOf('classique');
    return i < 0 ? 0 : l.length === 1 ? 0.6 : i === 0 ? 0.4 : i === 1 ? 0.25 : 0.15;
  });
  return Math.max(s.reduce((a, b) => a + b, 0) / s.length, 0.4 * Math.min(0.38, Math.max(...s)));
}
/* Langues d'un joueur : années vécues dans chaque langue (à partir de 3 ans), normalisées */
function playerLangs(p) {
  const L = {};
  let tot = 0;
  for (const r of p.res) {
    const to = r.to == null || r.to === '' ? NOW : r.to,
      yrs = Math.max(0.5, to - Math.max(r.from, p.birth + 3));
    const lg = (REGIONS[r.c] && REGIONS[r.c].lang) || { xx: 1 };
    for (const k in lg) {
      L[k] = (L[k] || 0) + yrs * lg[k];
      tot += yrs * lg[k];
    }
  }
  for (const k in L) L[k] /= tot;
  return L;
}
/* Comprendre la langue aide à trouver artiste et titre : anglais non maternel ×0,9, autre langue non parlée ×0,75 */
function langFactor(p, s) {
  const L = p.langs || (p.langs = playerLangs(p));
  if (s.lang === 'in' || (L[s.lang] || 0) >= 0.15) return 1;
  return s.lang === 'en' ? 0.9 : 0.75;
}
/* Part visée de chaque langue dans la partie : pour chaque joueur, `native` dans sa/ses langue(s), le reste en anglais ; moyenne du groupe */
function langTargets(players, native) {
  if (!native) return null;
  const T = {};
  for (const p of players) {
    const L = p.langs || (p.langs = playerLangs(p));
    let nat = 0;
    for (const k in L) {
      if (k === 'xx') continue;
      T[k] = (T[k] || 0) + L[k] * native;
      nat += L[k] * native;
    }
    T.en = (T.en || 0) + (1 - nat);
  }
  for (const k in T) T[k] /= players.length;
  return T;
}
/* ===== Goûts musicaux =====
   Chaque joueur peut classer les genres (1 = préféré). Effets, réglables (TASTE.w : 0 ignoré, 1 normal, 2 fort) :
   - on connaît mieux les chansons des genres qu'on aime → familiarité un peu plus forte ;
   - la partie favorise les genres aimés par le groupe (moyenne des goûts), sans abandonner la variété. */
const TASTE = { w: 1 };
const GENRE_KEYS = GENRES.map((g) => g[0]);
/* Genre d'une chanson : celui du catalogue, sinon celui de l'artiste (ARTIST_GENRE), sinon pop */
function songGenre(s, forced) {
  const f = (forced || '').trim().toLowerCase();
  if (GENRE_KEYS.includes(f)) return f;
  return ARTIST_GENRE[s.artist.toLowerCase()] || ARTIST_GENRE[primaryArtist(s.artist).toLowerCase()] || 'pop';
}
/* 1 = genre préféré … 0,45 = 12e ; genre non classé (si le joueur en a classé d'autres) = 0,3 ; aucun classement = 0,6 (neutre) */
function genrePref(p, g) {
  if (!p.genres || !p.genres.length) return 0.6;
  const i = p.genres.indexOf(g);
  if (i < 0) return 0.3;
  return 1 - (0.55 * i) / (GENRE_KEYS.length - 1);
}
/* Effet des goûts sur la familiarité : jusqu'à −50 % pour un genre que le joueur n'a pas choisi */
function genreFactor(p, s) {
  return TASTE.w ? 1 - Math.min(0.5, TASTE.w * 0.3 * (1 - genrePref(p, s.genre || 'pop'))) : 1;
}
/* Poids selon l'âge à l'écoute : c'est entre ~13 et 30 ans qu'on retient le mieux les chansons */
function ageW(a) {
  if (a < 5) return 0;
  if (a < 10) return 0.4;
  if (a < 13) return 0.8;
  if (a <= 30) return 1;
  if (a <= 40) return 0.8;
  if (a <= 55) return 0.6;
  return 0.5;
}

/* Exposition d'un joueur à un tube de la zone `tag` pendant l'année `y` (0..1) : lieu de vie cette année-là × âge */
function exposure(p, tag, y) {
  let best = 0;
  for (const r of p.res) {
    const to = r.to == null || r.to === '' ? NOW : r.to;
    if (y < r.from || y > to) continue;
    const w = (REGIONS[r.c] && REGIONS[r.c].w[tag]) || 0;
    if (w > best) best = w;
  }
  return best * ageW(y - p.birth);
}

/* Familiarité d'un joueur avec une chanson (0..1) : l'année de sortie et les 2 suivantes ;
   pour les classiques, une exposition plus tardive compte aussi (rediffusions). */
function familiarity(p, s) {
  let f = 0;
  const k = [1, 0.95, 0.85];
  for (const t of s.tags) {
    for (let i = 0; i < 3; i++) {
      const y = s.year + i;
      if (y > NOW) break;
      f = Math.max(f, exposure(p, t, y) * k[i]);
    }
    if (s.ever) for (let y = s.year + 3; y <= NOW; y++) f = Math.max(f, exposure(p, t, y) * CULTURE.factor);
  }
  if (s.lang) f *= langFactor(p, s);
  f *= genreFactor(p, s);
  return Math.round(f * 100) / 100;
}

/* Artiste principal : « David Guetta feat. Sia » → « David Guetta » */
function primaryArtist(a) {
  return a.split(/\s+(?:&|feat\.?|ft\.?|featuring|x|et|and)\s+|,\s*/i)[0];
}

/* Meilleure période d'un joueur : de 12 à 32 ans (celle dont on connaît le mieux les chansons).
   Pour un enfant, dont cette période n'a pas encore commencé : de 5 ans à aujourd'hui. */
const PRIME_AGE = [12, 32],
  PRIME_SHARE = 0.8;
/* Première et dernière année de la meilleure période d'un joueur */
function primeWindow(p) {
  let a = p.birth + PRIME_AGE[0],
    b = Math.min(NOW, p.birth + PRIME_AGE[1]);
  if (b - a < 5) {
    a = p.birth + 5;
    b = NOW;
  }
  return [a, b];
}
/* Note chaque chanson pour le groupe : f = familiarité de chacun, mn = la plus faible, prime = nombre de joueurs dans leur meilleure période, gp = goûts */
function scoreSongs(players, songs) {
  /* « d'avant » = sortie avant que le plus âgé ait 8 ans : personne ne l'a vécue à sa sortie */
  const cutoff = Math.min(...players.map((p) => p.birth)) + 8;
  const win = players.map(primeWindow);
  return songs.map((s) => {
    const f = players.map((p) => familiarity(p, s));
    const mn = Math.min(...f),
      mx = Math.max(...f);
    const prime = win.reduce((n, w) => n + (s.year >= w[0] && s.year <= w[1] ? 1 : 0), 0);
    const prefs = players.map((p) => genrePref(p, s.genre || 'pop')),
      gp = (0.5 * prefs.reduce((a, b) => a + b, 0)) / prefs.length + 0.5 * Math.max(...prefs); // le genre préféré d'un joueur compte même si l'autre ne l'a pas classé
    return { s, f, mn, score: mn - 0.5 * (mx - mn), old: s.year < cutoff, prime, gp };
  });
}

/* ===== Équilibrage à l'échelle de la partie =====
   Part attendue des points de chaque joueur sur une chanson : celui qui la connaît le mieux buzze
   en général le premier (part ∝ familiarité²), et personne ne trouve si tout le monde la connaît peu. */
function expShare(f) {
  const mx = Math.max(...f);
  if (mx <= 0) return f.map(() => 0);
  const sq = f.map((x) => x * x),
    t = sq.reduce((a, b) => a + b, 0);
  return sq.map((x) => (mx * x) / t);
}
/* Pays où tous les joueurs ont vécu */
function sharedCountries(players) {
  const sets = players.map((p) => new Set(p.res.map((r) => r.c)));
  return [...sets[0]].filter((c) => sets.every((st) => st.has(c)));
}
/* Choix de la stratégie :
   - « commun » : assez de chansons que tous connaissent → chaque chanson est équitable à elle seule ;
   - « tournant » : peu de vécu commun (grands écarts d'âge, pays différents) → chaque chanson peut
     favoriser quelqu'un, mais la partie alterne pour que chacun ait autant de « ses » chansons. */
function imbalance(E) {
  const m = E.reduce((a, b) => a + b, 0) / E.length;
  return m > 0 ? (Math.max(...E) - Math.min(...E)) / m : 0;
}
/* Analyse le groupe et choisit la stratégie. n : nombre de chansons ; fair : familiarité minimale ; herit : part de chansons « d'avant » ; langNative : part visée dans la langue des joueurs */
function analyzeGroup(players, songs, n, fair, forced, herit, langNative) {
  const classT = classicShare(players);
  const scored = scoreSongs(players, classT ? songs : songs.filter((s) => !isClassic(s)));
  const common = scored.filter((x) => x.mn >= fair && x.score > 0 && !isClassic(x.s));
  const ages = players.map((p) => NOW - p.birth);
  const gap = Math.max(...ages) - Math.min(...ages);
  const an = {
    scored,
    classT,
    common,
    gap,
    ages,
    shared: sharedCountries(players),
    langT: langTargets(players, langNative),
  };
  if (players.length < 2) an.mode = 'commun';
  else if (forced && forced !== 'auto') an.mode = forced;
  else {
    /* on simule les deux stratégies et on garde la plus équilibrée (à égalité, « commun ») */
    const a = runSim({ ...an, mode: 'commun' }, players.length, n, fair, herit),
      b = runSim({ ...an, mode: 'tournant' }, players.length, n, fair, herit);
    const ia = imbalance(a.E) + (a.picks.length < n ? 0.3 : 0),
      ib = imbalance(b.E) + (b.picks.length < n ? 0.3 : 0);
    /* « commun » seulement si ces chansons couvrent aussi les langues du groupe, avec de la marge pour plusieurs parties */
    const nl = {};
    common.forEach((x) => {
      nl[x.s.lang] = (nl[x.s.lang] || 0) + 1;
    });
    const langOk =
      !an.langT || Object.keys(an.langT).every((l) => an.langT[l] < 0.05 || (nl[l] || 0) >= 6 * n * an.langT[l]);
    an.mode = common.length >= n && langOk && ia <= ib + 0.1 ? 'commun' : 'tournant';
    an.imb = { commun: ia, tournant: ib };
  }
  return an;
}
/* Joue une partie « à blanc », avec un hasard fixe pour que l'aperçu ne change pas à chaque affichage */
function runSim(an, nPlayers, n, fair, herit) {
  const bp = buildPool(an, fair);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const st = newBalanceState(nPlayers, null, herit, an.langT, an.classT),
    picks = [];
  for (let k = 0; k < n; k++) {
    const x = pickNext(bp.pool, st, { rnd });
    if (!x) break;
    commitPick(st, x);
    picks.push(x);
  }
  return { bp, picks, E: st.E };
}
/* Points pondérés : plus la chanson était « loin » de vous, plus elle rapporte (1 à 3) */
function bonusPoints(f, i) {
  const mx = Math.max(...f);
  return Math.min(3, Math.max(1, Math.round(mx / Math.max(f[i], 0.01))));
}
/* Chansons parmi lesquelles la partie tire (variété et classique) */
function buildPool(an, fair) {
  const cl = an.scored.filter((x) => isClassic(x.s));
  if (!cl.length) return buildPoolPop(an, fair);
  const r = buildPoolPop({ ...an, scored: an.scored.filter((x) => !isClassic(x.s)) }, fair);
  return { ...r, pool: r.pool.concat(cl) }; // le classique a sa propre part, réglée dans pickNext
}
/* Idem, sans le classique, selon la stratégie choisie */
function buildPoolPop(an, fair) {
  if (an.mode === 'commun') {
    let th = fair,
      pool;
    for (;;) {
      pool = an.scored.filter((x) => x.mn >= th && x.score > 0);
      if (pool.length >= 20 || th <= 0.2) break;
      th = Math.round((th - 0.05) * 100) / 100;
    }
    /* classiques d'avant connus de tous (culture générale), même un peu sous le seuil */
    const ids = new Set(pool.map((x) => x.s.id));
    an.scored.forEach((x) => {
      if (x.old && x.s.ever && x.mn >= Math.min(th, 0.45) && !ids.has(x.s.id)) pool.push(x);
    });
    return { pool, floor: th };
  }
  /* tournant : bien connue d'au moins un joueur, et pas totalement inconnue des autres si possible */
  /* Pas de minimum exigé de chacun : un seul enfant ou un seul invité venu d'ailleurs éliminait sinon presque toutes les
     chansons de la majorité (on n'entendait plus que de l'anglais récent). pickNext favorise ce que le plus grand nombre connaît. */
  return { pool: an.scored.filter((x) => Math.max(...x.f) >= 0.6), floor: 0 };
}
/* Chaque joueur doit avoir au moins un quart de « ses » chansons (ownSong) dans la partie */
const OWN_SHARE = 0.25;
const ownSong = (st, x, i) => st.mx[i] > 0 && x.f[i] >= 0.75 * st.mx[i];
/* État de l'équilibrage, tenu à jour chanson après chanson par commitPick et lu par pickNext */
function newBalanceState(nPlayers, played, herit, langT, classT) {
  return {
    classT: classT || 0,
    nClass: 0,
    E: new Array(nPlayers).fill(0),
    K: new Array(nPlayers).fill(0),
    mx: [],
    mxPool: null,
    used: new Set(),
    usedArtists: new Set(),
    decCount: {},
    played: played || new Set(),
    herit: herit || 0,
    nPicks: 0,
    nOld: 0,
    langT: langT || null,
    langCount: {},
    primeT: PRIME_SHARE,
    nPrime: 0,
    nP: nPlayers,
    genreCount: {},
  };
}
/* Choisit la prochaine chanson : garde l'écart des points attendus minimal, varie les décennies,
   évite les artistes répétés et — option « rattrapage » — aide un peu ceux qui sont derrière au score. */
function pickNext(pool, st, opts = {}) {
  const rnd = opts.rnd || Math.random;
  if (!st.split || st.split.of !== pool)
    st.split = { of: pool, pop: pool.filter((x) => !isClassic(x.s)), cl: pool.filter((x) => isClassic(x.s)) };
  if (st.split.cl.length) {
    const late = st.classT * (st.nPicks + st.nClass + 1) - st.nClass; // retard du classique, en chansons
    const left = st.split.cl.filter((x) => !st.used.has(x.s.id));
    if (left.length && (late >= 1 || rnd() < late * 0.6)) {
      const w = left.map((x) => {
        const pr = st.played.has(x.s.id) ? (st.played.get ? st.played.get(x.s.id) : 1) : 0;
        return (pr ? 0.05 * (1.05 - pr) : 1) * (st.usedArtists.has(primaryArtist(x.s.artist).toLowerCase()) ? 0.15 : 1);
      });
      let r = rnd() * w.reduce((a, b) => a + b, 0),
        i = 0;
      while (i < w.length - 1 && (r -= w[i]) > 0) i++;
      return left[i];
    }
    pool = st.split.pop;
  }
  const catchup = opts.catchup || 0,
    scores = opts.scores || null;
  const curImb = Math.max(...st.E) - Math.min(...st.E);
  let meanSc = 0,
    spread = 1;
  if (scores) {
    meanSc = scores.reduce((a, b) => a + b, 0) / scores.length;
    spread = Math.max(1, Math.max(...scores) - Math.min(...scores));
  }
  /* Chacun doit reconnaître au moins une chanson sur quatre : ses chansons = celles qu'il connaît presque aussi bien que sa préférée
     (un enfant de 8 ans n'en connaît aucune « très bien », on compare donc à son propre maximum). */
  const np = st.E.length;
  if (st.K.length !== np) st.K = st.E.map((_, i) => st.K[i] ?? st.nPicks * OWN_SHARE);
  if (st.mxPool !== pool || st.mx.length !== np) {
    st.mxPool = pool;
    st.mx = st.E.map((_, i) => pool.reduce((m, x) => Math.max(m, x.f[i] || 0), 0));
  }
  const owed = st.K.map((k) => np > 2 && k < OWN_SHARE * (st.nPicks + 1) - 0.5);
  const cands = [];
  for (const x of pool) {
    if (st.used.has(x.s.id)) continue;
    const e = expShare(x.f);
    const E2 = st.E.map((v, i) => v + e[i]);
    const imb = Math.max(...E2) - Math.min(...E2);
    const mean = x.f.reduce((a, b) => a + b, 0) / x.f.length;
    const nP = x.f.length,
      know = x.f.reduce((a, v) => a + (v >= 0.45 ? 1 : 0), 0) / nP; // part des joueurs qui la connaissent bien
    /* plus on est nombreux, plus on vise la majorité ; l'équilibre (surtout utile à 2 ou 3) ne doit pas donner toute la partie à un seul joueur */
    let v = mean + 0.6 * x.mn + (nP > 2 ? 0.9 * know : 0) - 1.6 * Math.min(1, 2 / nP) * (imb - curImb);
    for (let i = 0; i < np; i++) if (owed[i] && ownSong(st, x, i)) v += 1.3;
    if (scores && catchup) v += catchup * e.reduce((a, ei, i) => a + (ei * (meanSc - scores[i])) / spread, 0);
    v -= 0.25 * (st.decCount[Math.floor(x.s.year / 10)] || 0);
    if (st.usedArtists.has(primaryArtist(x.s.artist).toLowerCase())) v -= 1;
    if (st.played.has(x.s.id)) {
      const pr = st.played.get ? st.played.get(x.s.id) : 1;
      v -= 1.5 + 2.2 * pr;
    } // déjà jouée : fortement évitée, d'autant plus si c'était récent (pr = 1 la plus récente)
    /* part visée de chansons « d'avant » (culture générale) */
    const share = st.nPicks ? st.nOld / st.nPicks : 0;
    if (st.langT) {
      const lg = x.s.lang || 'en',
        tg = st.langT[lg] || 0,
        late = tg * (st.nPicks + 1) - (st.langCount[lg] || 0);
      v += 1.8 * Math.max(-2, Math.min(2, late)) - (tg < 0.05 ? 0.9 : 0);
    } // retard de cette langue, en chansons : la part visée est tenue tout au long de la partie
    /* au moins 80 % des chansons dans la meilleure période d'au moins un joueur (idéalement de tous) */
    {
      const ps = st.nPicks ? st.nPrime / st.nPicks : 1,
        below = ps < st.primeT;
      if (x.prime > 0) v += (below ? 1.6 : 0.2) + (0.5 * x.prime) / st.nP;
      else v -= below ? 2.4 : 0.6;
    }
    /* goûts du groupe (0,6 = neutre) et un peu de variété des genres */
    if (TASTE.w) {
      v += TASTE.w * 1.4 * ((x.gp ?? 0.6) - 0.6);
      v -= 0.25 * (st.genreCount[x.s.genre] || 0);
    }
    if (st.herit > 0) {
      if (x.old) v += share < st.herit ? 0.9 : -0.5;
    } else if (x.old) v -= 0.9;
    cands.push({ x, v });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.v - a.v);
  const top = cands.slice(0, 12),
    w = top.map((c, i) => Math.exp((c.v - top[0].v) * 2.6)),
    tot = w.reduce((a, b) => a + b, 0); // tirage parmi les 12 meilleures : plus de variété d'une partie à l'autre
  let r = rnd() * tot,
    i = 0;
  while (i < top.length - 1 && (r -= w[i]) > 0) i++;
  return top[i].x;
}
/* Enregistre une chanson choisie dans l'état de l'équilibrage */
function commitPick(st, x) {
  st.used.add(x.s.id);
  st.usedArtists.add(primaryArtist(x.s.artist).toLowerCase());
  const d = Math.floor(x.s.year / 10);
  st.decCount[d] = (st.decCount[d] || 0) + 1;
  if (isClassic(x.s)) st.nClass++;
  else {
    st.nPicks++;
    if (x.old) st.nOld++;
    if (x.prime > 0) st.nPrime++;
    {
      const lg = x.s.lang || 'en';
      st.langCount[lg] = (st.langCount[lg] || 0) + 1;
    }
  }
  if (st.genreCount) st.genreCount[x.s.genre] = (st.genreCount[x.s.genre] || 0) + 1;
  const e = expShare(x.f);
  st.E = st.E.map((v, i) => v + e[i]);
  if (st.mx.length === st.E.length) st.K = st.E.map((_, i) => (st.K[i] || 0) + (ownSong(st, x, i) ? 1 : 0));
}
/* Handicap « golf » : multiplicateur par joueur (1 à 3, par pas de 0,5) pour égaliser les points attendus */
function handicaps(E) {
  const m = E.reduce((a, b) => a + b, 0) / E.length;
  return E.map((e) => Math.min(3, Math.max(1, Math.round((2 * m) / Math.max(e, 0.01)) / 2)));
}
/* Simulation d'une partie (pour l'analyse affichée avant de jouer) */
function simulateGame(players, songs, n, fair, forced, herit, langNative) {
  const an = analyzeGroup(players, songs, n, fair, forced, herit, langNative);
  const r = runSim(an, players.length, n, fair, herit);
  const EB = players.map(() => 0);
  r.picks.forEach((x) => {
    const e = expShare(x.f);
    e.forEach((v, i) => (EB[i] += v * bonusPoints(x.f, i)));
  });
  const H = handicaps(r.E),
    EH = r.E.map((e, i) => e * H[i]);
  return { an, bp: r.bp, picks: r.picks, E: r.E, EB, H, EH };
}
/* ---- Correction des réponses ---- */
function normBase(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`´]/g, "'")
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9' ]/g, ' ')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
/* Articles ignorés à la correction : « Beatles » vaut « The Beatles » */
const ARTICLES = /\b(the|a|an|le|la|les|l|un|une|des|die|der|das|el|los|las|il|lo)\b/g;
/* Écritures acceptées d'un nom ou d'un titre : sans parenthèses, sans « feat. », sans article… */
function variants(s, isTitle) {
  const v = new Set();
  const raw = s || '';
  const noPar = raw.replace(/\(.*?\)|\[.*?\]/g, ' ');
  const noFeat = raw.replace(/\s+(feat\.?|ft\.?|featuring)\s.*$/i, '');
  for (const x of [raw, noPar, noFeat, raw.replace(/[()\[\]]/g, ' ')]) {
    const b = normBase(x);
    if (!b) continue;
    v.add(b.replace(/ /g, ''));
    v.add(b.replace(ARTICLES, ' ').replace(/\s+/g, '').trim());
  }
  if (isTitle) {
    const m = raw.match(/^(.*?)[,:]\s/);
    if (m && m[1].length > 3) v.add(normBase(m[1]).replace(/ /g, ''));
  }
  v.delete('');
  return [...v];
}
/* Distance de Levenshtein (nombre de lettres à changer) */
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length,
    n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j),
    cur = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}
/* Ressemblance de deux textes (0..1) */
function sim(a, b) {
  const L = Math.max(a.length, b.length);
  return L ? 1 - lev(a, b) / L : 1;
}
/* Meilleure ressemblance entre toutes les écritures de la réponse et de la solution */
function bestSim(answer, target, isTitle) {
  const A = variants(answer, isTitle),
    T = variants(target, isTitle);
  let best = 0;
  for (const a of A) for (const t of T) best = Math.max(best, sim(a, t));
  return best;
}
/* Ressemblance exigée selon la longueur : une faute de frappe est pardonnée, pas un autre mot */
function needSim(len) {
  return len <= 4 ? 0.75 : len <= 8 ? 0.78 : 0.8;
}
/* Mots significatifs d'un texte */
function toks(x) {
  return normBase(x)
    .replace(ARTICLES, ' ')
    .split(' ')
    .filter((w) => w.length > 1);
}
/* Le mot est-il dans la liste, à une faute de frappe près ? */
function tokIn(w, list) {
  return list.some((v) => v === w || (Math.min(v.length, w.length) >= 4 && sim(v, w) >= 0.8));
}
/* Artiste : on accepte aussi un nom plus complet ("Carlos Santana" pour "Santana")
   ou le nom principal seul ("Gaga" pour "Lady Gaga", "Mars" pour "Bruno Mars") */
function artistTokensOk(answer, target) {
  const A = toks(answer),
    T = toks(target);
  if (!A.length || !T.length) return false;
  const tLen = T.join('').length;
  if (tLen >= 4 && T.every((w) => tokIn(w, A)) && A.length <= T.length + 2) return true;
  const last = T[T.length - 1];
  if (A.every((w) => tokIn(w, T)) && tokIn(last, A) && A.join('').length >= 4) return true;
  return false;
}
/* Une réponse écrite est-elle juste ? kind : 'artist' ou 'title' */
function judgeText(answer, target, kind) {
  const a = normBase(answer).replace(/ /g, '');
  if (a.length < 2) return false;
  const targets = [target];
  if (kind === 'artist')
    for (const part of target.split(/\s+(?:&|feat\.?|ft\.?|featuring|x|et|and|y)\s+|,\s*/i))
      if (part && part !== target) targets.push(part);
  for (const t of targets) {
    if (bestSim(answer, t, kind === 'title') >= needSim(a.length)) return true;
    if (kind === 'artist' && artistTokensOk(answer, t)) return true;
  }
  return false;
}
/* Correction d'une réponse complète, tolérante aux champs inversés
   (artiste tapé dans « titre » ou l'inverse) et aux réponses groupées (« Ricky Martin - La copa de la vida »). */
function judgeAnswer(a, s, tol) {
  const parts = [];
  for (const v of [a.artist, a.title, a.year]) {
    if (!v) continue;
    parts.push(v);
    v.split(/\s+[-–—\/|]\s+|\s*[,;]\s*/).forEach((x) => {
      if (x && x !== v) parts.push(x);
    });
  }
  const textParts = parts.filter((x) => !/^\s*\d{2,4}\s*$/.test(x));
  let yearPts = a.year ? yearScore(a.year, s.year, tol) : 0;
  parts.forEach((x) => {
    const m = x.match(/\b(1[6-9]|20)\d\d\b/);
    if (m) yearPts = Math.max(yearPts, yearScore(m[0], s.year, tol));
  });
  return {
    year: yearPts,
    artist: textParts.some((x) => judgeText(x, s.artist, 'artist')),
    title: textParts.some((x) => judgeText(x, s.title, 'title')),
  };
}
/* Année écrite sur 2 ou 4 chiffres : « 84 » → 1984 */
function parseYear(s) {
  const m = String(s || '').match(/\d{2,4}/);
  if (!m) return null;
  let y = parseInt(m[0], 10);
  if (m[0].length === 2) y = y > NOW % 100 ? 1900 + y : 2000 + y;
  return y;
}
/* points pour l'année : exacte = 1 ; réglage « ±1 » → à 1 an près = ½ point ; réglage « ±2 » → à 2 ans près = 1 point */
function yearScore(answer, year, tol) {
  const y = parseYear(answer);
  if (y == null) return 0;
  const d = Math.abs(y - year);
  if (d === 0) return 1;
  if (tol === 1 && d === 1) return 0.5;
  if (tol >= 2 && d <= tol) return 1;
  return 0;
}

/* Période où tous les joueurs étaient à un âge « réceptif » quelque part */
function commonYears(players) {
  const yrs = [];
  for (let y = 1950; y <= NOW; y++) {
    if (
      players.every(
        (p) =>
          ageW(y - p.birth) >= 0.8 && p.res.some((r) => y >= r.from && y <= (r.to == null || r.to === '' ? NOW : r.to)),
      )
    )
      yrs.push(y);
  }
  return yrs;
}
if (typeof module !== 'undefined')
  module.exports = {
    yearScore,
    songGenre,
    genrePref,
    TASTE,
    songLang,
    playerLangs,
    langTargets,
    judgeAnswer,
    handicaps,
    bonusPoints,
    imbalance,
    parseSongs,
    familiarity,
    analyzeGroup,
    buildPool,
    pickNext,
    commitPick,
    newBalanceState,
    simulateGame,
    expShare,
    judgeText,
    parseYear,
    commonYears,
    ageW,
    primaryArtist,
  };
