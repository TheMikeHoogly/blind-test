/* ---- Bouton 🎤 Sing : la chanson va jusqu'au bout avec le karaoké (ON), ou on enchaîne après le temps d'écoute (OFF) ---- */
function singUI() {
  const b = $('btn-sing');
  b.classList.toggle('on', !!(GAME && GAME.sing));
  b.textContent = GAME && GAME.sing ? '🎤 Sing' : '🎤 Sing OFF';
  const d = $('btn-defi'),
    on = !!(GAME && GAME.st.defi);
  d.classList.toggle('hidden', !(GAME && GAME.sing));
  d.classList.toggle('on', on);
  d.textContent = on ? '🎯 Défi' : '🎯 Défi OFF';
}
/* Langue des chansons, réglable en pleine partie : vaut dès la prochaine chanson */
const LANG_STEPS = [
  [0.7, '70 % dans vos langues'],
  [0.9, '90 % dans vos langues'],
  [0.4, 'plus international'],
  [0, 'toutes langues'],
];
/* Bouton 🗣️ : part de chansons dans la langue des joueurs */
function langUI() {
  const k = LANG_STEPS.find((x) => x[0] === (GAME ? GAME.st.lang : 0.7)) || LANG_STEPS[0];
  $('btn-lang').textContent = '🗣️ ' + (k[0] >= 0.7 ? Math.round(k[0] * 100) + ' %' : k[0] ? '🌍 40 %' : '🌍 tout');
  return k;
}
/* Change cette part, même en pleine partie */
function langToggle() {
  if (!GAME) return;
  const st = GAME.st,
    i = LANG_STEPS.findIndex((x) => x[0] === st.lang);
  st.lang = LANG_STEPS[(i + 1) % LANG_STEPS.length][0];
  $('set-lang').value = String(st.lang);
  saveSetup();
  const an = analyzeGroup(GAME.players, allSongs(), st.n, st.fair, st.mode, st.herit, st.lang),
    bp = buildPool(an, st.fair);
  if (bp.pool.length) GAME.pool = bp.pool;
  GAME.mode = an.mode;
  GAME.bal.langT = an.langT;
  toast('🗣️ Langue des chansons : ' + langUI()[1] + ', dès la prochaine chanson.');
}
/* Défi des paroles : au choix, même en pleine chanson. Coupé pendant une question : elle disparaît, sans point. */
function defiToggle() {
  if (!GAME) return;
  const on = (GAME.st.defi = !GAME.st.defi);
  $('set-defi').value = on ? '1' : '0';
  saveSetup();
  singUI();
  toast(on ? '🎯 Défi activé : complétez les paroles pendant le karaoké.' : '🎯 Défi désactivé : karaoké seul.');
  if (!K) return;
  if (on) {
    if (!K.defi) K.defiDone = false;
  } else {
    if (K.defi && K.defi.open) karaDefiClose();
    K.defi = null;
    K.defiDone = true;
    K.idx = -2;
    if (GAME.phone) phonePushAll();
  }
}
/* Sing OFF après la révélation : la musique finit seulement le temps d'écoute, puis chanson suivante (4 s pour voir la carte) */
function singOffAfterReveal(c) {
  c.karaPhase = false;
  c.karaLim = GAME.st.listen ? GAME.st.listen * 1000 : 0;
  if (GAME.phone && GAME.st.auto) {
    startNextCountdown();
    return;
  } // téléphones, sans Sing : on enchaîne tout seul, sans bouton
  if (c.ended) startNextCountdown(4);
}
/* Active ou non le karaoké pour la suite */
function singToggle() {
  if (!GAME) return;
  GAME.sing = !GAME.sing;
  lsSet('bt_sing', GAME.sing);
  singUI();
  toast(
    GAME.sing
      ? "🎤 Sing : les chansons continuent jusqu'au bout avec les paroles."
      : "⏭ Sing OFF : on enchaîne après le temps d'écoute.",
  );
  const c = GAME.cur;
  if (!c || c.state !== 'reveal') return;
  if (GAME.sing) {
    stopNextCountdown();
    karaStart(c);
  } else {
    karaStop();
    if (!GAME.demo) mPause();
    setPlaying(false);
    stopSongWatch();
    c.ended = true;
    startNextCountdown(3);
  }
  if (GAME.phone) {
    phoneReadyUI(c);
    phonePushAll();
  }
}

/* ===================== KARAOKÉ =====================
   Paroles synchronisées de LRCLIB (base communautaire libre, sans clé), affichées après la révélation,
   par-dessus la visualisation : ligne en cours remplie mot à mot, balle qui rebondit, couleur = note dominante.
   Morceau complet : synchronisé sur sa position. Extrait de 30 s : on ignore où commence
   l'extrait → on clique une fois la ligne qu'on entend ; ce calage est mémorisé pour les parties suivantes.
   Défi « paroles manquantes » : la musique s'arrête avant une ligne dont la fin est masquée ; qui la complète gagne 1 point. */
const LYR_KEY = 'bt_lyr',
  LYROFF_KEY = 'bt_lyroff';
/* Karaoké en cours : {c: manche, lines, off: décalage de l'extrait, defi, …}, ou null */
let K = null;
/* Paroles au format LRC → [{t: secondes, txt}] */
function parseLRC(txt) {
  const out = [];
  for (const raw of (txt || '').split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of stamps) out.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), txt: text });
  }
  return out.sort((a, b) => a.t - b.t);
}
/* Cherche les paroles sur lrclib.net (synchronisées de préférence) ; résultat gardé en cache */
async function lyricsFetch(s, tr) {
  const cache = lsGet(LYR_KEY, {});
  if (cache[s.id] !== undefined) return cache[s.id];
  const pa = primaryArtist(s.artist),
    title = s.title.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const full = tr ? ((isPreview(tr) ? tr.full : tr.dur) || 0) / 1000 : 0;
  let best = null;
  try {
    const r = await fetch(
      'https://lrclib.net/api/search?artist_name=' +
        encodeURIComponent(pa) +
        '&track_name=' +
        encodeURIComponent(title),
    );
    const j = r.ok ? await r.json() : [];
    for (const x of j) {
      if (x.instrumental) continue;
      if (!(judgeText(x.artistName || '', pa, 'artist') || judgeText(pa, x.artistName || '', 'artist'))) continue;
      if (!(
        judgeText(splitName(x.trackName || '').base, s.title, 'title') || judgeText(x.trackName || '', s.title, 'title')
      ))
        continue;
      let sc = x.syncedLyrics ? 10 : x.plainLyrics ? 3 : -99;
      if (badVersion(x.trackName || '', s.title) || badVersion(x.albumName || '', s.title)) sc -= 4;
      if (full && x.duration) sc -= Math.min(6, Math.abs(x.duration - full) / 2); // même durée = même version
      if (!best || sc > best.sc)
        best = { sc, synced: x.syncedLyrics || '', plain: x.plainLyrics || '', dur: x.duration || 0 };
    }
  } catch (e) {
    return null;
  } // réseau : on réessaiera
  const val = best ? { synced: best.synced, plain: best.synced ? '' : best.plain, dur: best.dur } : false;
  cache[s.id] = val;
  const keys = Object.keys(cache);
  if (keys.length > 150) keys.slice(0, keys.length - 150).forEach((k) => delete cache[k]);
  lsSet(LYR_KEY, cache);
  return val;
}
/* Cherche les paroles pendant l'écoute, pour qu'elles soient prêtes à la révélation */
function karaPrefetch(s, tr) {
  if (GAME && GAME.st.kara !== '0') lyricsFetch(s, tr).catch(() => {});
}
/* Couleur des paroles selon la note dominante de la musique */
function karaColor() {
  let k = -1,
    m = 0.15;
  if (typeof AUD !== 'undefined' && AUD.I)
    for (let i = 0; i < 12; i++)
      if (AUD.I[i] > m) {
        m = AUD.I[i];
        k = i;
      }
  if (k < 0) return null;
  const c = NOTE_RGB[k];
  return `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
}
/* Clé du décalage mémorisé pour cette chanson */
function karaOffKey() {
  return K.c.s.id + '|' + (K.c.track ? K.c.track.src : '');
}
/* temps dans le morceau (secondes), ou null si pas encore calé */
function karaClock() {
  if (!K) return null;
  if (GAME.demo) {
    return K.off == null ? null : ((performance.now() - K.t0) / 1000) * (GAME.playing ? 1 : 0) + K.off + K.demoAcc;
  }
  if (K.preview) {
    return K.off == null || !PV.el ? null : PV.el.currentTime + K.off;
  }
  const now = performance.now();
  return K.base + (GAME.playing && !K.paused ? (now - K.baseAt) / 1000 : 0) + K.adj;
}
/* Démarre le karaoké de la manche ; false s'il n'y a pas de paroles */
async function karaStart(c) {
  karaStop();
  if (!GAME || !GAME.sing) return false;
  const ly = isClassic(c.s) ? null : await lyricsFetch(c.s, c.track);
  await new Promise((r) => setTimeout(r, 700)); // les paroles arrivent une fois la carte retournée
  if (!GAME || GAME.cur !== c || c.state !== 'reveal') return false;
  const preview = isPreview(c.track);
  if (!ly || (!ly.synced && !ly.plain)) {
    toast(
      isClassic(c.s) ? '🎻 On écoute la suite.' : '🎤 Pas de paroles trouvées pour cette chanson — on écoute la suite.',
    );
    await karaMusic(c, preview, null);
    return true;
  }
  K = {
    c,
    lines: parseLRC(ly.synced),
    plain: ly.plain,
    preview,
    off: null,
    adj: 0,
    base: 0,
    baseAt: performance.now(),
    t0: performance.now(),
    demoAcc: 0,
    idx: -2,
    raf: 0,
    poll: 0,
    defi: null,
    defiDone: !GAME.st.defi,
    paused: false,
    el: null,
    sel: -1,
  };
  if (GAME.demo) K.off = K.lines.length ? Math.max(0, K.lines[0].t - 3) : 0;
  else if (preview) {
    const o = lsGet(LYROFF_KEY, {})[karaOffKey()];
    if (typeof o === 'number')
      K.off = o; // calage fait à la main : prioritaire
    else if (c.autoSync && K.lines.length) {
      const r = await Promise.race([c.autoSync, new Promise((z) => setTimeout(() => z(null), 6000))]);
      if (r) {
        K.off = r.off;
        K.auto = true;
      }
    }
  } else K.off = 0;
  await karaMusic(c, preview, K);
  karaMount();
  if (GAME.phone) phonePushAll();
  if (!K.preview && !GAME.demo)
    K.poll = setInterval(async () => {
      if (!K || K.paused) return;
      const p = await mPosition();
      if (K && p > 0) {
        K.base = p / 1000;
        K.baseAt = performance.now();
      }
    }, 800);
  const loop = () => {
    if (!K) return;
    karaFrame();
    K.raf = requestAnimationFrame(loop);
  };
  K.raf = requestAnimationFrame(loop);
  return true;
}
/* La musique reprend après la révélation et va jusqu'au bout :
   Morceau complet → jusqu'à sa fin ; extrait → ses 30 s (rejoué depuis le début s'il était terminé). */
async function karaMusic(c, preview, k) {
  c.ended = false;
  c.userPaused = false;
  c.karaPhase = true;
  c.karaLim = preview ? 0 : GAME.st.listen ? GAME.st.listen * 1000 : 0; // morceau complet : encore « durée d'écoute » ; 0 = jusqu'à la fin
  if (!GAME.demo && c.track) {
    try {
      if (preview) {
        if (!PV.el || PV.el.ended || (PV.el.paused && PV.el.currentTime > 15)) await mPlay(c.track, 0);
        else if (PV.el.paused) await mResume();
        c.start = 0;
      } else {
        const pos = await mPosition();
        c.start = pos;
        if (k) {
          k.base = pos / 1000;
          k.baseAt = performance.now();
        }
        await mResume();
      }
    } catch (e) {}
  } else c.karaLim = 40000;
  setPlaying(true);
  startSongWatch();
}
/* Arrête le karaoké */
function karaStop() {
  if (!K) return;
  cancelAnimationFrame(K.raf);
  clearInterval(K.poll);
  if (K.el) K.el.remove();
  $('visu-wrap').classList.remove('kara-big');
  K = null;
  if (GAME && GAME.phone && !GAME.over) phonePushAll();
}
/* Crée le panneau des paroles */
function karaMount() {
  const el = document.createElement('div');
  el.className = 'kara';
  el.id = 'kara';
  const synced = K.lines.length > 0;
  el.innerHTML = `<div class="kara-top"><span class="kara-badge">🎤 Karaoké</span><span class="kinfo">${esc(K.c.s.artist)} — ${esc(K.c.s.title)}</span><span class="grow"></span>
    ${synced && K.auto ? `<span class="kinfo" title="Calage trouvé en analysant la voix de l'extrait ; s'il est faux, cliquez « ↺ caler »">· ⚙ calage auto</span>` : ''}${synced ? `<button data-k="minus" title="Les paroles sont en retard">−0,5 s</button><button data-k="plus" title="Les paroles sont en avance">+0,5 s</button><button data-k="sync" title="Choisir la ligne qu'on entend">↺ caler</button>` : ''}<button data-k="close" title="Masquer les paroles">✕</button></div>
    ${
      synced
        ? `<div class="kara-stage"><div class="kl prev"></div><div class="kl kcur"></div><div class="kl next"></div><div class="kl next2"></div></div><div class="kara-list hidden"></div>`
        : `<div class="kara-plain"><div class="kh" style="color:var(--kc);font-weight:700;margin-bottom:8px">Paroles (non synchronisées)</div>${esc(K.plain)}</div>`
    }
    <div class="kara-defi hidden"></div>`;
  const wrap = $('visu-wrap');
  if (!wrap.classList.contains('hidden')) {
    wrap.appendChild(el);
  } else {
    el.classList.add('solo');
    $('pnl-reveal').before(el);
  }
  K.el = el;
  el.querySelector('.kara-top').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.k;
    if (k === 'close') {
      karaStop();
      return;
    }
    if (k === 'minus' || k === 'plus') {
      const d = k === 'plus' ? -0.5 : 0.5;
      if (K.preview || GAME.demo) {
        if (K.off != null) {
          K.off += d;
          karaSaveOff();
        }
      } else K.adj += d;
    }
    if (k === 'sync') karaShowList();
    if (GAME.phone) phonePushAll();
  };
  if (synced && K.off == null) {
    karaShowList();
    if (GAME.phone) {
      const h = el.querySelector('.kara-list .kh');
      if (h) h.textContent = '🎤 Paroles (cliquez sur la ligne entendue pour les faire défiler)';
    }
  }
}
/* Mémorise le calage fait à la main */
function karaSaveOff() {
  if (K.preview) {
    const o = lsGet(LYROFF_KEY, {});
    o[karaOffKey()] = Math.round(K.off * 100) / 100;
    lsSet(LYROFF_KEY, o);
  }
}
/* Liste des lignes, pour caler d'un clic */
function karaShowList() {
  const L = K.el.querySelector('.kara-list');
  if (!L) return;
  const cur = karaClock();
  L.innerHTML =
    `<div class="kh">▶ Cliquez sur la ligne que vous entendez en ce moment</div>` +
    K.lines
      .map((l, i) =>
        l.txt
          ? `<div class="kli" data-i="${i}"><small>${Math.floor(l.t / 60)}:${String(Math.floor(l.t % 60)).padStart(2, '0')}</small>${esc(l.txt)}</div>`
          : '',
      )
      .join('');
  L.classList.remove('hidden');
  K.el.querySelector('.kara-stage').classList.add('hidden');
  /* on place la liste près de l'endroit probable : position actuelle si connue, sinon vers 30 % du morceau (début typique d'un extrait) */
  const guess = cur != null ? cur : K.lines.length ? K.lines[K.lines.length - 1].t * 0.3 : 0;
  let gi = K.lines.findIndex((l) => l.t >= guess && l.txt);
  if (gi < 0) gi = 0;
  const target = L.querySelector(`.kli[data-i="${gi}"]`);
  if (target) L.scrollTop = Math.max(0, target.offsetTop - L.clientHeight / 3);
  L.onclick = (e) => {
    const d = e.target.closest('.kli');
    if (d) karaSyncTo(+d.dataset.i);
  };
}
/* La ligne i est celle qu'on entend maintenant */
function karaSyncTo(i) {
  const t = K.lines[i].t;
  const react = 0.45; // temps de réaction : la ligne a commencé un peu avant le clic
  if (GAME.demo) {
    K.demoAcc = 0;
    K.t0 = performance.now();
    K.off = t + react;
  } else if (K.preview) {
    K.off = t - (PV.el ? PV.el.currentTime : 0) + react;
    karaSaveOff();
  } else {
    const raw = karaClock() - K.adj;
    K.adj = t + react - raw;
  }
  K.el.querySelector('.kara-list').classList.add('hidden');
  K.el.querySelector('.kara-stage').classList.remove('hidden');
  K.idx = -2;
  if (GAME.phone) phonePushAll();
}
/* Mots d'une ligne */
function karaWords(txt) {
  return txt.split(/\s+/).filter(Boolean);
}
/* rendu d'une ligne : mots en <span>, mots masqués du défi en blancs */
function karaLineHTML(i, withFill) {
  const l = K.lines[i];
  if (!l) return '';
  if (!l.txt) return '<span style="opacity:.6">♪ ♪ ♪</span>';
  const w = karaWords(l.txt),
    mask = K.defi && K.defi.i === i && !K.defi.shown ? K.defi.mask : null;
  return w
    .map((x, j) =>
      mask && mask.includes(j)
        ? `<span class="kblank${K.defi && K.defi.shown ? ' shown' : ''}">${esc(x)}</span>`
        : withFill
          ? `<span class="kw">${esc(x)}</span>`
          : esc(x),
    )
    .join(' ');
}
/* Ligne chantée au temps t */
function karaFindIdx(t) {
  let i = -1;
  for (let k = 0; k < K.lines.length; k++) {
    if (K.lines[k].t <= t) i = k;
    else break;
  }
  return i;
}
/* Une image du karaoké : ligne en cours, avancement, défi */
function karaFrame() {
  const el = K.el;
  if (!el || !K.lines.length) return;
  const col = karaColor();
  if (col) el.style.setProperty('--kc', col);
  const t = karaClock();
  if (t == null) return;
  if (!K.defiDone && !K.defi) karaPlanDefi(t);
  if (K.defi && !K.defi.asked && t >= K.lines[K.defi.i].t - defiLead()) karaAskDefi();
  karaDefiTick(t);
  const i = karaFindIdx(t);
  const st = el.querySelector('.kara-stage');
  if (!st || st.classList.contains('hidden')) return;
  const [pv, cu, n1, n2] = st.children;
  if (i !== K.idx) {
    K.idx = i;
    pv.innerHTML = i > 0 ? karaLineHTML(i - 1) : '';
    cu.innerHTML = i >= 0 ? karaLineHTML(i, true) + '<i class="kball"></i>' : '';
    n1.innerHTML = karaLineHTML(i + 1);
    n2.innerHTML = karaLineHTML(i + 2);
    const fit = (el, txt, maxc) =>
      el.style.setProperty('--ks', Math.max(0.55, Math.min(1, maxc / Math.max(1, (txt || '').length))).toFixed(3));
    fit(cu, K.lines[i] && K.lines[i].txt, 40);
    fit(n1, K.lines[i + 1] && K.lines[i + 1].txt, 60);
    cu.classList.remove('kin');
    void cu.offsetWidth;
    cu.classList.add('kin');
  }
  /* intro / pont : points de décompte avant la prochaine ligne chantée */
  const nx = K.lines[i + 1],
    gapLong = nx && (i < 0 || !K.lines[i].txt || nx.t - K.lines[i].t > 6);
  if (gapLong && nx.t - t <= 3.2 && nx.txt) {
    const left = nx.t - t,
      n = Math.min(3, Math.ceil(left));
    cu.innerHTML = `<span class="kdots">${[3, 2, 1].map((k) => `<span class="${k <= n ? 'on' : ''}"></span>`).join('')}</span>`;
    K.idx = -3;
    return;
  }
  if (i < 0) {
    if (!cu.innerHTML) cu.innerHTML = '<span class="kara-msg">🎤 Préparez-vous…</span>';
    return;
  }
  const l = K.lines[i];
  if (!l.txt) return;
  const words = cu.querySelectorAll('.kw, .kblank');
  if (!words.length) return;
  const nextT = nx ? nx.t : l.t + 5,
    chars = l.txt.length;
  const singDur = Math.max(0.9, Math.min((nextT - l.t) * 0.92, chars / 11));
  let sung = ((t - l.t) / singDur) * chars;
  let pos = 0,
    ball = null;
  const ws = karaWords(l.txt);
  words.forEach((sp, j) => {
    const len = (ws[j] || '').length + 1,
      f = Math.max(0, Math.min(1, (sung - pos) / len));
    if (sp.classList.contains('kw')) sp.style.setProperty('--p', (f * 100).toFixed(1) + '%');
    if (!ball && f < 1) ball = { sp, f };
    pos += len;
  });
  const b = cu.querySelector('.kball');
  if (b) {
    const tgt = ball || { sp: words[words.length - 1], f: 1 };
    const x = tgt.sp.offsetLeft + tgt.sp.offsetWidth * (0.15 + 0.7 * tgt.f);
    b.style.left = x + 'px';
    b.style.top = -0.42 - 0.5 * Math.sin(Math.PI * tgt.f) + 'em';
    b.style.opacity = ball ? 1 : 0.35;
  }
}
/* ---- Défi « paroles manquantes » ----
   La musique NE s'arrête PAS : la question arrive ~7 s avant la ligne choisie (fin masquée), avec un compte à rebours ;
   il faut taper ou chanter la suite AVANT que la chanson ne la chante. Quand la ligne passe, les mots se dévoilent.
   Le karaoké continue derrière : rien ne se décale, et une petite erreur de calage ne gâche pas le défi. */
const defiLead = () => (GAME && GAME.phone ? (K && K.preview ? 9 : 12) : 7); // écrire sur un téléphone prend plus de temps
/* Défi des paroles : choisit la ligne et les mots à cacher */
function karaPlanDefi(t) {
  const end = GAME.demo
    ? K.off + 38
    : K.preview
      ? K.off + ((PV.el && PV.el.duration) || 30)
      : K.c.karaLim
        ? K.base + K.c.karaLim / 1000
        : ((K.c.track && K.c.track.dur) || (K.base + 45) * 1000) / 1000;
  const cand = [];
  K.lines.forEach((l, i) => {
    const n = karaWords(l.txt).length;
    if (l.t > t + defiLead() + 1.5 && l.t < end - 3 && n >= 4 && n <= 14) cand.push(i);
  });
  if (!cand.length) {
    if (t > end - defiLead() - 5) K.defiDone = true;
    return;
  }
  const i = cand[Math.min(cand.length - 1, Math.floor(Math.random() * Math.min(3, cand.length)))];
  const n = karaWords(K.lines[i].txt).length,
    m = Math.min(4, Math.max(2, Math.round(n / 3)));
  K.defi = { i, mask: [...Array(m)].map((_, k) => n - m + k), asked: false, shown: false, open: false, verdict: null };
  K.idx = -2; // redessine (les blancs apparaissent déjà dans les lignes à venir)
}
/* Pose le défi */
function karaAskDefi() {
  const d = K.defi;
  d.asked = true;
  d.open = true;
  const ws = karaWords(K.lines[d.i].txt),
    answer = d.mask.map((j) => ws[j]).join(' ');
  d.ws = ws;
  d.answer = answer;
  const box = K.el.querySelector('.kara-defi');
  if (GAME.phone) return phoneDefiAsk(d, box);
  box.innerHTML = `<div class="dh">🎯 N'oubliez pas les paroles ! <b id="kd-cd"></b></div>
    <div class="dl">${ws.map((x, j) => (d.mask.includes(j) ? '<span class="kblank">' + esc(x) + '</span>' : esc(x))).join(' ')}</div>
    <div class="row"><input id="kd-in" placeholder="la suite (${d.mask.length} mots)…" autocomplete="off"><button class="btn-v btn-s" id="kd-check">Vérifier</button><span class="res" id="kd-res"></span></div>
    <div class="row tm">+1 point :${GAME.players.map((p, i) => `<button class="btn-s" data-pl="${i}">${esc(p.name)}</button>`).join('')}<button class="btn-s" data-pl="-1">personne ✕</button></div>`;
  box.classList.remove('hidden');
  const inp = box.querySelector('#kd-in');
  setTimeout(() => inp.focus(), 50);
  box.querySelector('#kd-check').onclick = () => {
    const ok = karaJudge(inp.value, answer);
    d.verdict = ok;
    karaDefiReveal(ok);
    fxSound(ok ? 'small' : 'none');
    if (!ok && d.waitMsg)
      setTimeout(() => {
        if (K && K.defi === d && d.open) karaDefiClose();
      }, 1800);
  }; // réponse tardive fausse : on ferme
  inp.addEventListener('keydown', (e) => {
    d.lastKey = performance.now();
    if (e.key === 'Enter') {
      e.preventDefault();
      box.querySelector('#kd-check').click();
    }
    e.stopPropagation();
  });
  inp.addEventListener('input', () => {
    d.lastKey = performance.now();
  });
  box.querySelectorAll('[data-pl]').forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.pl;
        if (i >= 0) {
          GAME.scores[i] += 1;
          GAME.kpts = GAME.kpts || GAME.players.map(() => 0);
          GAME.kpts[i]++;
          renderPlayersGame();
          toast(`🎤 +1 point pour ${esc(GAME.players[i].name)} !`);
          fxCelebrate('defi');
        }
        if (!d.shown) karaDefiReveal(null);
        setTimeout(() => karaDefiClose(), i >= 0 ? 900 : 250);
      }),
  );
}
/* Montre les mots cachés */
function karaDefiReveal(ok) {
  const d = K && K.defi;
  if (!d) return;
  const box = K.el.querySelector('.kara-defi');
  d.shown = true;
  K.idx = -2;
  box.querySelector('.dl').innerHTML = d.ws
    .map((x, j) => (d.mask.includes(j) ? `<span class="kblank shown">${esc(x)}</span>` : esc(x)))
    .join(' ');
  box.querySelector('#kd-res').innerHTML =
    ok == null
      ? `Réponse : « ${esc(d.answer)} »`
      : ok
        ? '<span class="ok">✔ Bravo, c\'est ça !</span>'
        : `<span class="ko">✘ Pas tout à fait…</span> c'était « ${esc(d.answer)} »`;
  const cd = box.querySelector('#kd-cd');
  if (cd) cd.textContent = '';
}
/* Termine le défi */
function karaDefiClose(nobody) {
  if (!K) return;
  const d = K.defi,
    c = K.c;
  if (nobody && d) toast(`🎤 Personne — c'était « ${esc(d.answer)} »`);
  K.el.querySelector('.kara-defi').classList.add('hidden');
  K.defiDone = true;
  K.idx = -2;
  if (d) d.open = false;
  if (GAME.phone) phonePushAll();
  if (c.ended && GAME.cur === c && c.state === 'reveal' && GAME.st.auto)
    setTimeout(() => {
      if (GAME && GAME.cur === c && c.state === 'reveal') commitRound();
    }, 600); // la chanson s'est finie pendant le défi
}
/* appelé à chaque image : compte à rebours, puis dévoilement quand la chanson chante la ligne */
function karaDefiTick(t) {
  const d = K.defi;
  if (!d || !d.open) return;
  const l = K.lines[d.i],
    left = l.t - t,
    cd = K.el.querySelector('#kd-cd');
  if (left > 0) {
    if (cd) cd.textContent = `⏱ ${Math.ceil(left)} s`;
    return;
  }
  const nx = K.lines[d.i + 1],
    singEnd = l.t + Math.max(0.9, Math.min(((nx ? nx.t : l.t + 5) - l.t) * 0.92, l.txt.length / 11));
  if (t < singEnd + 0.2) return;
  /* la chanson a chanté le dernier mot à deviner */
  if (GAME.phone) return phoneDefiEnd();
  if (d.verdict === true) {
    if (!d.keepT)
      d.keepT = setTimeout(() => {
        if (K && K.defi === d && d.open) karaDefiClose();
      }, 8000);
    return;
  } // trouvé : on laisse le temps de donner le point
  const inp = K.el.querySelector('#kd-in'),
    typing =
      inp &&
      inp.value.trim() &&
      d.verdict == null &&
      (performance.now() - (d.lastKey || 0) < 4000 ||
        (document.activeElement === inp && performance.now() - (d.lastKey || 0) < 8000));
  if (typing) {
    if (!d.waitMsg) {
      d.waitMsg = true;
      const r = K.el.querySelector('#kd-res');
      if (r) r.innerHTML = '⏳ on attend la réponse en cours…';
    }
    return;
  } // quelqu'un écrit : on n'interrompt pas
  d.shown = true;
  K.idx = -2;
  karaDefiClose(true); // personne n'a trouvé : on ferme tout de suite
}
/* Les mots écrits sont-ils les bons (à 75 %) ? */
function karaJudge(typed, answer) {
  const a = toks(answer),
    tt = toks(typed);
  if (!a.length) return true;
  const hit = a.filter((w) => tokIn(w, tt)).length;
  return hit / a.length >= 0.75 || sim(normBase(typed), normBase(answer)) >= 0.75;
}
