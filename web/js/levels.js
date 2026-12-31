/* =====================================================================
   NIVEAUX D'AIDE
   Toute la table répond de la même façon (toucher ou écrire) et une bonne réponse vaut autant pour tous.
   Le niveau règle l'aide de chacun : nombre et ressemblance des propositions (ou indices). Le temps laissé après le stop
   d'un autre n'en dépend plus : il suit ce qui reste à trouver et le rythme de chacun.
   ===================================================================== */
const LVK = ['dec', 'fac', 'moy', 'mel'];
/* Niveaux : icône, nom, nombre de propositions */
const LVI = {
  dec: { ic: '🐣', l: 'Découverte', n: 3 },
  fac: { ic: '🟢', l: 'Facile', n: 4 },
  moy: { ic: '🟠', l: 'Moyen', n: 6 },
  mel: { ic: '🔴', l: 'Mélomane', n: 8 },
};
const lvNorm = (x) => (x === 'auto' || LVK.includes(x) ? x : 'auto'); // anciens profils (facile, difficile, expert) → Auto
/* Clé d'un joueur dans GAME.lv */
const lvKey = (p) => p.id || p.name;
/* ---------- Auto ----------
   On estime ce que le joueur sait vraiment (k), en retirant la part de chance : avec 3 propositions, le hasard donne déjà 1 sur 3.
   Puis on choisit le nombre de propositions qui amène chacun à la même réussite (LV_T), avec un coup de pouce à qui est en bas
   du classement, et un peu plus de piment pour qui est en tête. Un cran à la fois, quand l'écart se confirme deux chansons de suite.
   Valeurs calées sur des parties réellement jouées. */
const LV_N = [3, 4, 5, 6, 8],
  LV_OF = ['dec', 'fac', 'moy', 'moy', 'mel']; // jamais 2 : le hasard donnerait déjà la moitié des réponses
const LV_T = 0.55,
  LV_RANK = 0.1,
  LV_KEEP = 0.95; // réussite visée ; effet du classement ; mémoire d'une chanson à l'autre
/* Borne x entre a et b */
const lvClamp = (x, a, b) => Math.max(a, Math.min(b, x));
/* Dernière trace d'un joueur dans les parties enregistrées : ce qu'il sait (k), son besoin de temps (sl) */
function lvPast(p) {
  try {
    const { find, keys } = stPeople(GAMES.list),
      k = find({ uid: p.uid, name: p.raw || p.name, birth: p.birth });
    if (k != null)
      for (let g = GAMES.list.length - 1; g >= 0; g--) {
        const i = keys[g].indexOf(k);
        if (i < 0) continue;
        const o = GAMES.list[g].players[i];
        if (typeof o.k === 'number') return { k: o.k, sl: o.sl || 0, w: 8 };
        if (Number.isInteger(o.alv) && LVK[o.alv]) return { k: [0.2, 0.38, 0.48, 0.55][o.alv], sl: 0, w: 4 };
      }
  } catch (e) {}
  const age = NOW - p.birth;
  return { k: age <= 10 ? 0.15 : age >= 65 ? 0.25 : 0.42, sl: 0, w: 4 };
}
/* Position idéale sur l'échelle LV_N (nombre à virgule) pour une connaissance k et une réussite visée T */
function lvIdeal(k, T) {
  const g = (T - k) / (1 - k),
    n = g <= 1 / 8 ? 8 : lvClamp(1 / g, LV_N[0], 8);
  let i = 0;
  while (i < LV_N.length - 2 && n > LV_N[i + 1]) i++;
  return i + Math.log(n / LV_N[i]) / Math.log(LV_N[i + 1] / LV_N[i]);
}
/* État du niveau Auto d'un joueur ; au départ, d'après ses parties précédentes */
function lvAuto(p) {
  GAME.lv = GAME.lv || new Map();
  const m = GAME.lv,
    key = lvKey(p);
  if (!m.has(key)) {
    const o = lvPast(p);
    m.set(key, { a: o.k * o.w, b: (1 - o.k) * o.w, i: Math.round(lvIdeal(o.k, LV_T)), sl: o.sl });
  }
  return m.get(key);
}
/* Réussite estimée (0..1) */
const lvK = (a) => a.a / (a.a + a.b);
/* Une partie est-elle en cours ? */
const lvLive = () => GAME && !GAME.over && GAME.players && !NET.lobby;
/* Le niveau se choisit avant la partie : on garde celui du début, même si quelqu'un change son profil ou quitte puis revient */
function lvLock(q) {
  const m = (GAME.lvl = GAME.lvl || new Map()),
    ks = [q.id, q.uid, stName(q.raw || q.name) + '|' + q.birth].filter(Boolean),
    k = ks.find((x) => m.has(x)),
    l = k ? m.get(k) : lvNorm(q.level);
  ks.forEach((x) => m.set(x, l));
  return l === q.level ? q : { ...q, level: l };
}
/* Nombre de propositions et niveau (couleur, ressemblance, indices) en ce moment */
const lvRung = (p) => (lvLive() ? lvAuto(p).i : Math.round(lvIdeal(lvPast(p).k, LV_T)));
/* Niveau réellement appliqué */
const lvEff = (p) => {
  const l = lvNorm(p.level);
  return l !== 'auto' ? l : LV_OF[lvRung(p)];
};
/* Nombre de propositions d'un joueur */
const lvCount = (p) => {
  const l = lvNorm(p.level);
  return l !== 'auto' ? LVI[l].n : LV_N[lvRung(p)];
};
/* Après chaque chanson (points déjà comptés) */
function lvAfter(c) {
  const S = GAME.scores.map((s, i) => s + (c.tres[i].pts || 0)),
    n = S.length,
    mean = S.reduce((x, y) => x + y, 0) / n,
    half = Math.max(4, (Math.max(...S) - Math.min(...S)) / 2),
    played = GAME.log.length + 1;
  GAME.players.forEach((p, i) => {
    const a = lvAuto(p),
      r = c.tres[i],
      t = c.tp[i],
      g = c.write ? 0.03 : 1 / (t.n || 4);
    a.was = a.i;
    a.a *= LV_KEEP;
    a.b *= LV_KEEP;
    [r.artistOk, r.titleOk].forEach((ok) => {
      const k = lvClamp(lvK(a), 0.05, 0.95),
        q = ok ? k / (k + (1 - k) * g) : 0;
      a.a += q;
      a.b += 1 - q;
    });
    lvPace(c, a, t, i);
    if (lvNorm(p.level) !== 'auto') return; // niveau choisi à la main : on apprend, sans rien changer
    const T = LV_T - (played >= 3 && n > 1 ? LV_RANK * lvClamp((S[i] - mean) / half, -1, 1) : 0),
      d = lvIdeal(lvK(a), T) - a.i;
    const w = Math.abs(d) > 0.7 ? Math.sign(d) : 0; // il faut que l'écart se confirme deux chansons de suite
    if (w && w === a.w) {
      a.i = lvClamp(a.i + w, 0, LV_N.length - 1);
      a.w = 0;
    } else a.w = w;
    if (played >= 4 && n > 2 && S.filter((x) => x > S[i]).length >= Math.ceil((n * 2) / 3)) a.i = Math.min(a.i, 1); // dernier tiers du classement : 4 propositions au plus
  });
}
/* Besoin de temps : +2 s à qui n'a pas pu finir après un stop (il avait commencé), −1 s à qui finit à l'aise ; de 0 à 6 s */
function lvPace(c, a, t, i) {
  if (!c.until || c.first === i) return;
  if (t.locked) a.sl = Math.max(0, a.sl - (c.until[i] - t.at >= 3000 ? 1 : 0));
  else if (lvMissing(t, c.write) < 3) a.sl = Math.min(6, a.sl + 2);
}
/* Leurres classés du plus au moins ressemblant (langue, époque, genre), puis choisis selon le niveau */
function lvRank(s) {
  const pa = primaryArtist(s.artist).toLowerCase(),
    sim = (x) =>
      (x.lang === s.lang ? 0 : 3) +
      Math.abs(x.year - s.year) / 4 +
      (x.genre === s.genre ? 0 : 1.2) +
      Math.random() * 1.5;
  const L = allSongs()
    .filter((x) => isClassic(x) === isClassic(s) && primaryArtist(x.artist).toLowerCase() !== pa)
    .map((x) => ({ x, sc: sim(x) }))
    .sort((a, b) => a.sc - b.sc);
  const uniq = (key, no) => {
    const seen = new Set([no]),
      o = [];
    for (const { x } of L) {
      const k = key(x);
      if (k && !seen.has(k)) {
        seen.add(k);
        o.push(x);
      }
    }
    return o;
  };
  return {
    artists: uniq((x) => primaryArtist(x.artist).toLowerCase(), pa).map((x) => x.artist),
    titles: uniq((x) => normBase(x.title), normBase(s.title)).map((x) => x.title),
  };
}
/* Tire les fausses réponses dans une liste triée de la plus ressemblante à la moins ressemblante : plus le niveau est haut, plus elles se ressemblent */
function lvPick(list, lev, count) {
  const n = (count || LVI[lev].n) - 1,
    len = list.length,
    [a, b] = { dec: [len * 0.45, len * 0.8], fac: [3, 34], moy: [0, 14], mel: [0, n] }[lev];
  let z = list.slice(Math.floor(a), Math.max(Math.floor(a) + n, Math.floor(b)));
  if (z.length < n) z = list.slice(0, Math.max(n, 20));
  z = z.slice();
  for (let i = z.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [z[i], z[j]] = [z[j], z[i]];
  }
  return z.slice(0, n);
}
/* Prépare une manche : c.opts = toutes les propositions utilisées (n° 0 = la bonne), tp.pa / tp.pt = celles de chaque joueur, mélangées */
function lvRound(c) {
  const R = lvRank(c.s),
    write = GAME.st.input === 'write';
  c.write = write;
  c.opts = { artists: [c.s.artist], titles: [c.s.title] };
  const mine = (k, lev, n) => {
    const ix = [0];
    lvPick(R[k], lev, n).forEach((v) => {
      let j = c.opts[k].indexOf(v);
      if (j < 0) j = c.opts[k].push(v) - 1;
      ix.push(j);
    });
    for (let i = ix.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ix[i], ix[j]] = [ix[j], ix[i]];
    }
    return ix;
  };
  c.rank = R;
  c.tp = GAME.players.map((p) => {
    const lev = lvEff(p),
      n = lvCount(p);
    return {
      lev,
      n,
      slot: null,
      artist: null,
      title: null,
      locked: false,
      rank: 0,
      pa: mine('artists', lev, n),
      pt: mine('titles', lev, n),
      artistTxt: '',
      titleTxt: '',
      active: 'artist',
    };
  });
}
/* Chansons à plusieurs voix : on entend Sia sur « Titanium » de David Guetta. Une fois le morceau trouvé, le service donne tous les interprètes :
   on les ajoute à la bonne réponse, et on retire des fausses quiconque chante dessus. */
function lvGuests(s, tr) {
  if (!tr || isClassic(s)) return [];
  const m = String(tr.name || '').match(/[([]?\b(?:feat\.?|ft\.?|featuring|with|avec)\s+([^)\]]+)/i),
    own = ' ' + normBase(s.artist) + ' ',
    title = ' ' + normBase(s.title) + ' ';
  const flat = (x) => normBase(x).replace(/ /g, ''),
    mine = new Set([s.artist, ...s.artist.split(/\s+&\s+|,\s*/)].map(flat));
  const l = [
      ...String(tr.artists || '').split(/\s+&\s+|,\s*/),
      ...(m ? m[1].replace(/\s+-\s+.*$/, '').split(/\s*(?:,|&|\band\b|\bet\b)\s*/i) : []),
    ].map((x) => x.trim()),
    seen = new Set(),
    out = [];
  l.forEach((x) => {
    const k = normBase(x);
    if (
      k.length < 2 ||
      seen.has(k) ||
      mine.has(flat(x)) ||
      own.includes(' ' + k + ' ') ||
      k.includes(normBase(s.artist)) ||
      title.includes(' ' + k + ' ') ||
      /^(various|divers)/.test(k)
    )
      return;
    seen.add(k);
    out.push(x);
  });
  return out.slice(0, 3);
}
/* Le nom cite-t-il plusieurs interprètes ? */
const lvDuo = (a) => / & |, /.test(a);
/* Chansons à plusieurs voix : tous les interprètes vont dans la bonne réponse, et aucun dans les fausses */
function lvFeat(c) {
  c.guests = lvGuests(c.s, c.track);
  if (c.guests.length) {
    const l = [c.s.artist, ...c.guests];
    c.full = l.slice(0, -1).join(', ') + ' & ' + l[l.length - 1];
  }
  if (!c.tp || c.write || !c.opts) return;
  if (c.full) c.opts.artists[0] = c.full;
  const on = [primaryArtist(c.s.artist), ...c.s.artist.split(/\s+&\s+|,\s*/), ...c.guests]
      .map(normBase)
      .filter((x) => x.length > 1),
    sings = (a) => {
      const k = ' ' + normBase(a) + ' ';
      return on.some((x) => k.includes(' ' + x + ' '));
    };
  const free = c.rank.artists.slice(0, 120).filter((a) => !sings(a)),
    idx = (a) => {
      let j = c.opts.artists.indexOf(a);
      if (j < 0) j = c.opts.artists.push(a) - 1;
      return j;
    };
  c.tp.forEach((t) => {
    const pick = (ok) => {
      const l = free.filter((a) => ok(a) && !t.pa.some((j) => c.opts.artists[j] === a)).slice(0, 14);
      return l.length ? idx(l[Math.floor(Math.random() * l.length)]) : null;
    };
    t.pa.forEach((j, k) => {
      if (j && sings(c.opts.artists[j])) {
        const n = pick(() => true);
        if (n != null) t.pa[k] = n;
      }
    });
    if (lvDuo(c.opts.artists[0]) && !t.pa.some((j) => j && lvDuo(c.opts.artists[j]))) {
      const n = pick(lvDuo),
        w = t.pa.map((j, k) => (j ? k : -1)).filter((k) => k >= 0);
      if (n != null && w.length) t.pa[w[Math.floor(Math.random() * w.length)]] = n;
    } // la bonne réponse ne doit pas être la seule à plusieurs noms
  });
}
/* Indices quand tout le monde écrit : Découverte = 1re lettre de chaque mot ; Facile = 1re lettre ; Moyen = longueur des mots ; Mélomane = rien */
function lvHint(text, lev) {
  if (lev === 'mel') return '';
  let first = true;
  return text
    .replace(/\s*[([].*?[)\]]\s*/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => {
      let seen = false;
      return [...w]
        .map((ch) => {
          if (!/[\p{L}\p{N}]/u.test(ch)) return ch;
          const show = !seen && (lev === 'dec' || (lev === 'fac' && first));
          seen = true;
          first = false;
          return show ? ch.toUpperCase() : '·';
        })
        .join('');
    })
    .join('  ');
}
/* Secondes laissées à un joueur après le stop d'un autre : selon ce qu'il lui reste à trouver et à lire, plus son besoin de temps.
   Et personne n'est coupé avant LV_FLOOR secondes de musique, même si quelqu'un trouve en trois secondes. */
const LV_FLOOR = 15,
  LV_MAX = 18;
/* Nombre de réponses encore vides (0 à 3) */
const lvMissing = (t, write) =>
  (t.slot == null) +
  (write ? t.artistTxt.trim().length < 2 : t.artist == null) +
  (write ? !t.titleTxt.trim() : t.title == null);
/* Délai laissé après le stop d'un autre joueur : plus il reste à trouver, plus il est long */
function lvGrace(t, p, c) {
  if (GAME.st.stop !== 'lv') return +GAME.st.stop || 0;
  const sl = lvAuto(p).sl,
    g = 5 + lvMissing(t, c.write) * (c.write ? 3.5 : 1.5 + 0.15 * t.n) + sl;
  return Math.round(lvClamp(Math.max(g, LV_FLOOR + sl - (c.armAt ? (Date.now() - c.armAt) / 1000 : 99)), 5, LV_MAX));
}
/* Toutes les réponses sont-elles données ? */
const lvDone = (tp, write) =>
  tp.slot != null &&
  (write ? tp.artistTxt.trim().length > 1 && tp.titleTxt.trim().length > 0 : tp.artist != null && tp.title != null);
