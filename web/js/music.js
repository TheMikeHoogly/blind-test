/* =====================================================================
   MUSIQUE : trouver la version originale d'une chanson et la jouer.
   ===================================================================== */
/* Lecture et écriture dans localStorage, sans jamais planter (navigation privée, stockage plein…) */
function lsGet(k, d) {
  try {
    const v = localStorage.getItem(k);
    return v == null ? d : JSON.parse(v);
  } catch (e) {
    return d;
  }
}
function lsSet(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
}
/* Dans l'app Android : pas de bouton « plein écran », l'app occupe déjà tout l'écran */
const IN_APP = /BlindTestApp/.test(navigator.userAgent);
if (IN_APP) ['btn-full', 'visu-fs'].forEach((id) => document.getElementById(id).classList.add('hidden'));
/* Trouve la version ORIGINALE d'un titre : écarte remix, live, acoustique, reprises,
   ré-enregistrements ; préfère l'album/single de l'année d'origine et l'artiste d'origine en premier. */
const VERSION_RX =
  /\b(reloaded|aufnahmen?|versi[oó]n|remix(es)?|mix|rmx|rework|re-?edit|extended|club|dub|vip|bootleg|mash-?up|live|acoustic|unplugged|demo|instrumental|sped|slowed|reprise|orchestral|symphonic|piano|session|re-?recorded|taylor'?s version|karaok\w*|cover|tribute|remake|lullaby|8-bit|a cappella|version|edit)\b/i;
const OK_SUFFIX_RX =
  /\b(remaster(ed)?|radio edit|single version|single edit|original|mono|stereo|from .* soundtrack|feat\.?|with)\b/i;
/* Sépare un titre de son complément : « Song - Remastered 2011 (Live) » → {base, suf} */
function splitName(n) {
  const m = n.match(/^(.*?)\s+-\s+(.*)$/);
  let base = m ? m[1] : n,
    suf = m ? m[2] : '';
  const par = [...base.matchAll(/[\(\[]([^\)\]]*)[\)\]]/g)].map((x) => x[1]).join(' ');
  return { base: base.replace(/[\(\[][^\)\]]*[\)\]]/g, '').trim(), suf: (suf + ' ' + par).trim() };
}
/* Ce texte annonce-t-il une autre version (live, remix…) que le titre cherché ? */
function badVersion(text, songTitle) {
  if (!text) return false;
  const cleaned = text.replace(OK_SUFFIX_RX, ' ');
  return VERSION_RX.test(cleaned) && !VERSION_RX.test(songTitle);
}
/* Note d'une version candidate (null = pas la bonne chanson). t = {name, artists:[…], album, compilation, rel (année, 0 = inconnue), bonus} */
function scoreCandidate(s, pa, t) {
  const isOrig = (a) => judgeText(a, pa, 'artist') || judgeText(pa, a, 'artist');
  if (!t.artists.some(isOrig)) return null;
  const { base, suf } = splitName(t.name);
  const tS = Math.max(
    bestSim(base, s.title, true),
    judgeText(base, s.title, 'title') ? 1 : 0,
    judgeText(t.name, s.title, 'title') ? 0.95 : 0,
  );
  if (tS < 0.7) return null;
  const extra = t.artists.filter((a) => !isOrig(a) && !normBase(s.artist).includes(normBase(a))).length;
  let sc = tS * 10;
  if (badVersion(suf, s.title))
    sc -= 9; // « - Remix », « (Live) », « Acoustic »…
  else if (
    suf &&
    suf
      .replace(OK_SUFFIX_RX, ' ')
      .replace(/\b(feat|ft|with)\b.*$/i, '')
      .replace(/\b(19|20)\d\d\b|[^a-zà-ÿ]/gi, '').length > 2 &&
    !normBase(s.title).includes(normBase(suf))
  )
    sc -= 1.5; // autre mention inconnue : on préfère la version sans
  if (badVersion(t.album || '', s.title)) sc -= 5; // album de remix / live / unplugged
  if (t.compilation) sc -= 2;
  if (!isOrig(t.artists[0])) sc -= 3; // remixeur ou repreneur en premier
  sc -= extra * 1.5; // artiste ajouté (remix)
  if (t.rel) sc -= Math.min(Math.abs(t.rel - s.year), 25) * 0.25; // proche de l'année d'origine
  return sc + (t.bonus || 0);
}
/* Œuvres classiques : le compositeur et les mots de l'œuvre doivent se retrouver dans le titre, l'album ou les artistes ; puis la plus écoutée.
   t = {name, album, artists:[…], sec, pop (0..1)}, k = rang dans les résultats */
const CLASSIC_BAD =
  /\b(remix|karaoke|lofi|lo fi|lullaby|lullabies|8 bit|cover|tribute|relax\w*|sleep|sleeping music|ringtone|metal|electro\w*|techno|trap|beats?|jazz|ukulele|music box|slowed|sped|rain|excerpt|extrait|arr|arranged|transcr\w*|guitar|epic|dubstep|rock|instrumental|instru|cats|dogs|baby|babies|kids|x tended|extended)\b/;
/* Texte simplifié pour comparer les œuvres classiques */
const classicNorm = (s) =>
  ' ' +
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() +
  ' ';
/* Note d'un résultat pour une œuvre classique ; null si le compositeur ou les mots attendus manquent */
function classicRate(s, t, k) {
  const n = classicNorm(t.name),
    all = classicNorm([t.name, t.album, ...t.artists].join(' ')),
    w = s.must.split(' ').map((x) => x.split('/'));
  if (
    !all.includes(' ' + classicNorm(s.q).trim().slice(0, 4)) ||
    !w.every((o) => o.some((x) => all.includes(' ' + x + ' ')))
  )
    return null;
  const inName = w.filter((o) => o.some((x) => n.includes(' ' + x + ' '))).length;
  if (!inName) return null;
  return (
    (inName / w.length) * 4 +
    t.pop * 5 -
    k * 0.12 -
    (CLASSIC_BAD.test(all) && !CLASSIC_BAD.test(classicNorm(s.q)) ? 6 : 0) -
    (t.sec < 50 ? 5 : 0)
  );
}
/* ===== Extraits de 30 s sans compte (Deezer) =====
   API publique appelée en JSONP (elle n'autorise pas les requêtes directes d'une page web).
   Les extraits sont lisibles par Web Audio (CORS) → la visualisation peut analyser la vraie musique du jeu.

   GREFFON « MORCEAUX COMPLETS » : FULL peut être rempli par un module facultatif (voir docs/ARCHITECTURE.md) qui joue
   des chansons entières depuis un autre service. Il vaut null dans la version publique : le jeu n'utilise que Deezer. */
let FULL = null;
/* Sources connues : nom affiché et clé du cache des recherches */
const SRC_INFO = { deezer: { label: 'Deezer', cache: 'bt_cache_dz' } };
const MUSIC = { src: 'deezer' };
const isPreviewSrc = () => !FULL || MUSIC.src !== FULL.id;
const isPreview = (tr) => !!(tr && tr.src && (!FULL || tr.src !== FULL.id)); // cette piste est-elle un extrait ?
/* Appel JSONP : la réponse arrive par une balise <script> */
function jsonp(url, ms = 9000) {
  return new Promise((res, rej) => {
    const cb = '__bt' + Math.random().toString(36).slice(2),
      s = document.createElement('script');
    const done = () => {
      delete window[cb];
      s.remove();
      clearTimeout(t);
    };
    window[cb] = (d) => {
      done();
      res(d);
    };
    s.onerror = () => {
      done();
      rej(new Error('réseau'));
    };
    const t = setTimeout(() => {
      done();
      rej(new Error('délai dépassé'));
    }, ms);
    s.src = url + (url.includes('?') ? '&' : '?') + 'output=jsonp&callback=' + cb;
    document.head.appendChild(s);
  });
}
/* Trouve l'extrait Deezer de la version originale d'une chanson (résultat gardé en cache) */
async function previewResolve(s) {
  const src = 'deezer',
    key = SRC_INFO.deezer.cache,
    cache = lsGet(key, {}),
    banned = new Set(lsGet('bt_bad', []));
  if (cache[s.id] && !banned.has(cache[s.id].uri)) return cache[s.id];
  const pa = primaryArtist(s.artist),
    cleanT = s.title.replace(/[()"]/g, ' ').replace(/\s+/g, ' ').trim();
  if (isClassic(s)) {
    let best = null,
      list = [];
    try {
      list = ((await jsonp('https://api.deezer.com/search?limit=40&q=' + encodeURIComponent(s.q))).data || []).map(
        (t) => ({
          uri: 'dz:' + t.id,
          id: t.id,
          name: t.title || '',
          artists: t.artist.name,
          album: (t.album && t.album.title) || '',
          img: (t.album && (t.album.cover_xl || t.album.cover_big)) || '',
          rel: 0,
          dur: 30000,
          full: (t.duration || 0) * 1000,
          preview: t.preview,
          src,
          pop: Math.min(1, (t.rank || 0) / 800000),
        }),
      );
    } catch (e) {}
    list.forEach((t, k) => {
      if (!t.preview || banned.has(t.uri)) return;
      const sc = classicRate(
        s,
        { name: t.name, album: t.album, artists: [t.artists], sec: t.full / 1000, pop: t.pop },
        k,
      );
      if (sc != null && (!best || sc > best.sc)) best = { ...t, sc };
    });
    if (best) {
      delete best.sc;
      delete best.pop;
      cache[s.id] = best;
      lsSet(key, cache);
    }
    return best;
  }
  let best = null;
  const seen = new Set();
  const consider = (c, t) => {
    if (seen.has(c.uri) || banned.has(c.uri) || !c.preview) return;
    seen.add(c.uri);
    const sc = scoreCandidate(s, pa, t);
    if (sc == null) return;
    if (!best || sc > best.sc) best = { sc, ...c };
  };
  for (const q of [`artist:"${pa}" track:"${cleanT}"`, `${cleanT} ${pa}`]) {
    let d;
    try {
      d = await jsonp('https://api.deezer.com/search?limit=20&q=' + encodeURIComponent(q));
    } catch (e) {
      continue;
    }
    for (const t of (d && d.data) || []) {
      if (t.type && t.type !== 'track') continue;
      const name = t.title || '',
        alb = (t.album && t.album.title) || '';
      consider(
        {
          uri: 'dz:' + t.id,
          id: t.id,
          name,
          artists: t.artist.name,
          album: alb,
          img: (t.album && (t.album.cover_xl || t.album.cover_big)) || '',
          rel: 0,
          dur: 30000,
          full: (t.duration || 0) * 1000,
          preview: t.preview,
          src,
        },
        {
          name,
          artists: [t.artist.name],
          album: alb,
          compilation:
            /\b(best of|hits|greatest|compil|collection|anthology|essentials?|gold|the very best)\b/i.test(alb) &&
            !badVersion(alb, ''),
          rel: 0,
          bonus: Math.min(1.5, (t.rank || 0) / 600000),
        },
      ); // popularité Deezer : l'original est presque toujours le plus écouté
    }
    if (best && best.sc > 8.5) break;
  }
  if (best) {
    delete best.sc;
    cache[s.id] = best;
    lsSet(key, cache);
  }
  return best;
}
/* Lecteur des extraits (élément <audio> ; graphe Web Audio créé seulement si la visualisation l'écoute) */
const PV = { el: null, ctx: null, node: null, vol: 0.8 };
/* Élément <audio> unique des extraits, créé à la première utilisation */
function pvEl() {
  if (!PV.el) {
    PV.el = new Audio();
    PV.el.crossOrigin = 'anonymous';
    PV.el.preload = 'auto';
    PV.el.volume = PV.vol;
  }
  return PV.el;
}
/* Branche l'extrait sur Web Audio, pour que la visualisation puisse l'analyser */
function pvGraph() {
  // une seule fois par élément (règle Web Audio)
  if (!PV.node) {
    PV.ctx = new (window.AudioContext || window.webkitAudioContext)();
    PV.node = PV.ctx.createMediaElementSource(pvEl());
    PV.node.connect(PV.ctx.destination);
  }
  if (PV.ctx.state === 'suspended') PV.ctx.resume().catch(() => {});
  return PV;
}
/* Joue un extrait. L'adresse est redemandée à chaque fois : celles de Deezer expirent */
async function pvPlay(tr, posMs) {
  const el = pvEl();
  let url = tr.preview;
  try {
    const d = await jsonp('https://api.deezer.com/track/' + tr.id, 6000);
    if (d && d.preview) url = d.preview;
  } catch (e) {} // liens Deezer temporaires : on les rafraîchit
  if (!url) throw new Error("pas d'extrait disponible");
  if (PV.ctx && PV.ctx.state === 'suspended') PV.ctx.resume().catch(() => {});
  if (el.src !== url) {
    el.src = url;
  }
  el.currentTime = Math.max(0, (posMs || 0) / 1000);
  await el.play();
}
/* Aiguillage : mêmes appels pour toutes les sources */
/* Commandes communes à toutes les sources de musique : mResolve, mPlay, mPause, mResume, mPosition, mSeek, mVolume */
const mResolve = (s) => (isPreviewSrc() ? previewResolve(s) : FULL.resolve(s));
/* La chanson en cours est-elle un extrait (true) ou un morceau complet (false) ? */
const curPreview = () => {
  const t = typeof GAME !== 'undefined' && GAME && GAME.cur && GAME.cur.track;
  return t ? isPreview(t) : isPreviewSrc();
};
async function mPlay(tr, pos) {
  return isPreview(tr) ? pvPlay(tr, pos) : FULL.play(tr, pos);
}
async function mPause() {
  if (curPreview()) {
    if (PV.el) PV.el.pause();
    return;
  }
  return FULL.pause();
}
async function mResume() {
  if (curPreview()) {
    if (PV.el && PV.el.src)
      try {
        await PV.el.play();
      } catch (e) {}
    return;
  }
  return FULL.resume();
}
async function mPosition() {
  return curPreview() ? (PV.el ? PV.el.currentTime * 1000 : 0) : FULL.position();
}
async function mSeek(ms) {
  if (curPreview()) {
    if (PV.el) PV.el.currentTime = Math.min(ms / 1000, (PV.el.duration || 30) - 0.2);
    return;
  }
  return FULL.seek(ms);
}
function mVolume(pct) {
  PV.vol = pct / 100;
  if (PV.el) PV.el.volume = PV.vol;
  if (!isPreviewSrc()) FULL.volume(pct);
}
/* Bouton « mauvaise version » : on bannit cette piste et on cherchera une autre version la prochaine fois */
function banTrack(s, uri) {
  const b = lsGet('bt_bad', []);
  if (!b.includes(uri)) b.push(uri);
  lsSet('bt_bad', b);
  const key = SRC_INFO[MUSIC.src].cache,
    c = lsGet(key, {});
  delete c[s.id];
  lsSet(key, c);
}
