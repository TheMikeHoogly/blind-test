/* ===================== PARTIE ===================== */
let GAME = null;
/* Les trois choses à trouver */
const FIELDS = ['year', 'artist', 'title'];
const FIELD_LABEL = { year: 'Année', artist: 'Artiste', title: 'Titre' };
/* Nombre à la française, une décimale au plus : 2,5 */
const fmt = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
/* Siècle en chiffres romains et étiquette de décennie : 1984 → « 80s », 1808 → « XIXᵉ » */
const century = (y) => (({ 17: 'XVII', 18: 'XVIII', 19: 'XIX' })[Math.floor(y / 100) + 1] || '') + 'ᵉ',
  decLab = (y) => (y < 1900 ? century(y) : String(Math.floor(y / 10) * 10).slice(2) + 's');
/* Teinte (0–360) de chaque décennie, la même partout dans le jeu */
function decHue(y) {
  if (y < 1900) return 45;
  const d = Math.floor(y / 10) * 10;
  return { 1940: 28, 1950: 12, 1960: 330, 1970: 32, 1980: 300, 1990: 200, 2000: 160, 2010: 255, 2020: 350 }[d] ?? 220;
}
/* Carte d'une chanson gagnée, dans une frise */
function cardMini(c, isNew) {
  if (c.birth)
    return `<div class="hcard mini birth" title="Naissance de ${esc(c.artist)} (${c.year})"><span class="d">🎂</span><span class="y">${c.year}</span><span class="t">naissance</span></div>`;
  return `<div class="hcard mini${isNew ? ' new' : ''}" style="--h:${decHue(c.year)}" title="${esc(c.artist)} — ${esc(c.title)} (${c.year})"><span class="d">${decLab(c.year)}</span><span class="y">${c.year}</span><span class="t">${esc(c.title)}</span></div>`;
}
/* Grande carte de la révélation */
function cardBig(s, img) {
  return `<div class="hcard big" style="--h:${decHue(s.year)}">${img ? `<img src="${esc(img)}" alt="">` : ''}<span class="dec">${decLab(s.year)}</span><div class="artist" style="position:relative">${esc(s.artist)}</div><div class="y" style="position:relative">${s.year}</div><div class="title" style="position:relative">${esc(s.title)}</div></div>`;
}

/* Lance la partie : crée GAME, prépare l'écran, puis enchaîne sur la première chanson */
async function startGame() {
  const { players, errs } = buildPlayers();
  if (errs.length) {
    toast(errs[0]);
    return;
  }
  const demo = $('chk-demo').checked;
  if (!demo && isPreviewSrc()) {
    const el = pvEl();
    el.muted = true;
    el.play().catch(() => {});
    el.pause();
    el.muted = false;
  } // débloque la lecture (geste)
  if (!demo && !isPreviewSrc()) {
    const err = await FULL.ready();
    if (err) {
      toast(err);
      return;
    }
  }
  const st = settings();
  saveSetup();
  TASTE.w = st.taste;
  visuStart(st);
  const plist = st.norepeat ? lsGet('bt_played', []) : [],
    played = new Map(plist.map((id, k) => [id, (k + 1) / plist.length])); // id → récence (1 = la plus récente)
  const songsAll = allSongs(),
    an = analyzeGroup(players, songsAll, st.n, st.fair, st.mode, st.herit, st.lang),
    bp = buildPool(an, st.fair);
  if (bp.pool.length < 1) {
    toast('Aucune chanson adaptée trouvée. Vérifiez les pays et âges.');
    return;
  }
  const hcap =
    st.bonus === 2
      ? simulateGame(players, songsAll, st.n, st.fair, st.mode, st.herit, st.lang).H
      : players.map(() => 1);
  const maxSongs = st.end === 'songs' ? Math.min(st.n, bp.pool.length) : bp.pool.length;
  GAME = {
    players,
    st,
    demo,
    mode: an.mode,
    hcap,
    pool: bp.pool,
    bal: newBalanceState(players.length, played, st.herit, an.langT, an.classT),
    maxSongs,
    scores: players.map(() => 0),
    cards: players.map(() => []),
    byField: players.map(() => ({ year: 0, artist: 0, title: 0 })),
    log: [],
    cur: null,
    playing: false,
    lastWinner: null,
  };
  GAME.sing = st.kara !== '0' && lsGet('bt_sing', true);
  singUI();
  langUI();
  GAME.phone = phoneMode();
  GAME.touch = GAME.phone || touchWanted(st, players.length); // téléphones : mêmes règles que le mode tactile, les consoles sont ailleurs
  if (GAME.phone) {
    NET.lobby = false;
    NET.players.forEach((p) => {
      p.dirty = false;
      p.saved = null;
    });
  }
  document.body.classList.toggle('touchmode', GAME.touch);
  $('g-players').classList.toggle('tgrid', GAME.touch && !GAME.phone);
  $('g-players').classList.toggle('pboard', !!GAME.phone);
  birthCards();
  if (GAME.touch) touchBind();
  else if (st.play === 'touch')
    toast(`Trop de joueurs pour une console chacun sur cet écran (max ${touchMax()}) : mode TOP classique.`);
  $('g-goal').textContent = st.end === 'cards' ? `Premier à ${st.n} cartes` : `${maxSongs} chansons`;
  $('scr-setup').classList.add('hidden');
  $('scr-end').classList.add('hidden');
  $('scr-game').classList.remove('hidden');
  document.body.classList.add('ingame');
  $('g-dbl').classList.add('hidden');
  renderPlayersGame();
  fxCelebrate('start');
  if (GAME.phone) {
    const g = GAME;
    GAME.stat = players.map(phoneStat);
    phonePushAll();
    await phoneCount();
    if (GAME !== g || g.over) return;
  }
  nextSong();
}
/* Retient les 600 dernières chansons jouées, pour ne pas les répéter d'une soirée à l'autre */
function playedPush(id) {
  const l = lsGet('bt_played', []).filter((x) => x !== id);
  l.push(id);
  lsSet('bt_played', l.slice(-600));
}
/* La partie est-elle terminée (nombre de chansons, ou premier à n cartes) ? */
function gameOver() {
  if (GAME.st.end === 'cards')
    return GAME.players.some((p, i) => wonCount(i) >= GAME.st.n) || GAME.log.length >= GAME.pool.length;
  return GAME.log.length >= GAME.maxSongs;
}
/* Dessine les joueurs pendant la partie (mode TOP ; sinon voir renderTouch) */
function renderPlayersGame(newCardFor) {
  if (GAME.touch) return renderTouch();
  const c = GAME.cur;
  $('g-players').innerHTML = GAME.players
    .map((p, i) => {
      const rank = c && c.order ? c.order.indexOf(i) : -1;
      const done = rank >= 0;
      const cards = GAME.cards[i].slice().sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
      const listening = c && c.state === 'listen';
      return `<div class="pl">
      <div class="pl-head">
        <div><div class="pl-name">${esc(p.name)}</div><div class="pl-meta">touche ${i + 1}${GAME.hcap[i] > 1 ? ' · points ×' + fmt(GAME.hcap[i]) : ''}</div></div>
        <div class="pl-score"><b>${fmt(GAME.scores[i])}</b><small>${wonCount(i)} carte${wonCount(i) > 1 ? 's' : ''}</small></div>
      </div>
      ${listening ? `<button class="topbtn${done ? ' done' : ''}" data-i="${i}" ${done ? 'disabled' : ''}>${done ? '✔ TOP n° ' + (rank + 1) : 'TOP'}<span class="k">${done ? '' : '[' + (i + 1) + ']'}</span></button>` : ''}
      <div class="timeline">${cards.map((cd) => cardMini(cd, newCardFor === i && cd === GAME.cards[i][GAME.cards[i].length - 1])).join('')}</div>
    </div>`;
    })
    .join('');
  document.querySelectorAll('.topbtn').forEach((b) => (b.onclick = () => pressTop(+b.dataset.i)));
}

/* Manche suivante : choisit la chanson, la trouve, la lance. Prépare aussi la suivante pour éviter l'attente */
async function nextSong() {
  stopCountdown();
  stopNextCountdown();
  stopSongWatch();
  karaStop();
  $('g-left').textContent = '';
  $('pnl-reveal').classList.add('hidden');
  $('pnl-listen').classList.remove('hidden');
  phoneRoster();
  if (GAME.phone && !GAME.players.length) return endGame();
  if (GAME.log.length && gameOver()) return endGame();
  const item = pickNext(GAME.pool, GAME.bal, { catchup: GAME.st.catchup, scores: GAME.scores });
  if (!item) return endGame();
  commitPick(GAME.bal, item);
  if (GAME.log.length) visuNextMode();
  GAME.cur = {
    item,
    s: item.s,
    track: null,
    rid: Date.now() + '-' + GAME.log.length,
    state: 'listen',
    order: [],
    answers: GAME.players.map(() => null),
    marks: null,
    start: 0,
  };
  if (GAME.touch) touchInitRound(GAME.cur);
  touchRevealLabel();
  $('g-round').textContent =
    `Chanson ${GAME.log.length + 1}` + (GAME.phone && GAME.st.end === 'songs' ? ` sur ${GAME.maxSongs}` : '');
  $('g-goal').classList.toggle('hidden', !!GAME.phone && GAME.st.end === 'songs');
  $('g-count').textContent = '';
  $('btn-reveal').disabled = false;
  renderPlayersGame();
  $('g-msg').textContent = 'Recherche de la chanson…';
  if (!GAME.demo) {
    let tr = null;
    try {
      tr = await mResolve(item.s);
    } catch (e) {
      toast(SRC_INFO[MUSIC.src].label + ' : ' + e.message);
    }
    if (!tr) {
      toast(`Introuvable sur ${SRC_INFO[MUSIC.src].label}, on passe : ${esc(item.s.artist)} – ${esc(item.s.title)}`);
      GAME.maxSongs = Math.min(
        GAME.maxSongs,
        GAME.log.length + GAME.pool.filter((x) => !GAME.bal.used.has(x.s.id)).length,
      );
      return nextSong();
    }
    GAME.cur.track = tr;
    if (GAME.touch) {
      lvFeat(GAME.cur);
      if (!GAME.phone) renderPlayersGame();
    }
    karaPrefetch(item.s, tr);
    syncPrepare(GAME.cur);
    const so = GAME.st.start;
    let pos = so === 'rand' ? (20 + Math.random() * 40) * 1000 : +so * 1000;
    if (tr.dur && pos > tr.dur - 30000) pos = 0;
    if (isClassic(item.s)) pos = 0; // classique : le thème est presque toujours au début
    if (isPreview(tr)) pos = 0; // extrait : déjà choisi par le service (≈ refrain)
    GAME.cur.start = pos;
    try {
      await mPlay(tr, pos);
      setPlaying(true);
      startSongWatch();
      $('g-msg').textContent =
        '🎵 Écoutez… année, artiste, titre ?' + (GAME.sing ? '  ·  🎤 karaoké à la révélation' : '');
    } catch (e) {
      audioFixPrompt(tr, pos, e);
    }
    const nx = pickNext(GAME.pool, GAME.bal, { catchup: GAME.st.catchup, scores: GAME.scores });
    if (nx) mResolve(nx.s).catch(() => {});
  } else {
    $('g-msg').textContent = '(mode test : pas de son) — année, artiste, titre ?';
    setPlaying(true);
    startSongWatch();
  }
}
/* Lecture bloquée : un clic (geste) suffit souvent à réautoriser le son ; sinon extrait Deezer de secours pour cette chanson */
function audioFixPrompt(tr, pos, err) {
  const c = GAME.cur;
  $('g-msg').innerHTML =
    `<span class="wa">🔇 Le son est bloqué (${esc((err && err.message) || 'lecture impossible')}).</span><br>
    <button class="btn-p" id="btn-audio-fix" style="margin-top:8px">🔊 Autoriser le son et relancer</button>
    ${!isPreview(tr) ? '<button class="btn-s" id="btn-audio-dz" style="margin-top:8px">Jouer l\'extrait Deezer à la place</button>' : ''}`;
  const ok = () => {
    setPlaying(true);
    startSongWatch();
    $('g-msg').textContent = '🎵 Écoutez… année, artiste, titre ?';
  };
  $('btn-audio-fix').onclick = async () => {
    $('g-msg').textContent = '🔧 Réactivation du son…';
    if (!isPreview(tr)) await FULL.activate();
    try {
      if (PV.ctx && PV.ctx.state === 'suspended') await PV.ctx.resume();
      if (FX.ctx && FX.ctx.state === 'suspended') await FX.ctx.resume();
      if (AUD.ctx && AUD.ctx.state === 'suspended') await AUD.ctx.resume();
    } catch (e) {}
    try {
      if (!isPreview(tr)) await FULL.repair();
      await mPlay(tr, pos);
      if (GAME.cur === c) ok();
    } catch (e2) {
      if (GAME.cur === c) audioFixPrompt(tr, pos, e2);
    }
  };
  const dz = $('btn-audio-dz');
  if (dz)
    dz.onclick = async () => {
      const keep = MUSIC.src;
      MUSIC.src = 'deezer';
      let t2 = null;
      try {
        t2 = await previewResolve(c.s);
      } catch (e) {}
      MUSIC.src = keep;
      if (!t2) {
        toast("Pas d'extrait Deezer pour cette chanson.");
        return;
      }
      c.track = t2;
      c.start = 0;
      try {
        await pvPlay(t2, 0);
        ok();
        syncPrepare(c);
      } catch (e3) {
        audioFixPrompt(t2, 0, e3);
      }
    };
}
/* Note que la musique joue (ou non) et met l'écran à jour */
function setPlaying(on) {
  GAME.playing = on;
  if (GAME.phone && K) setTimeout(phonePushAll, 0);
  $('disc').classList.toggle('spin', on);
  updatePlayBtn(on);
}
/* Bouton pause / reprendre et disque qui tourne */
function updatePlayBtn(on) {
  const pz = !!(GAME && GAME.cur && GAME.cur.userPaused);
  $('btn-play').textContent = pz ? '▶ Reprendre' : on || (GAME && (CD_END > 0 || NX)) ? '⏸ Pause' : '▶ Lecture';
  $('disc').classList.toggle('spin', !!on);
  if (GAME) GAME.playing = !!on;
}

/* ---- TOP ----
   Le TOP compte au moment du clic (c'est lui qui fixe l'ordre) ; le joueur écrit ensuite ses réponses
   pendant le temps qui reste, avec au moins WRITE_MIN après son TOP. À la fin du temps, ce qui est écrit est pris tel quel. */
let MODAL_FOR = null,
  MODAL_AT = 0,
  MODAL_TICK = null,
  CD = null,
  CD_END = 0;
/* Temps d'écriture garanti après son TOP (ms) */
const WRITE_MIN = 10000;
/* Temps qui reste à la manche (ms), Infinity s'il n'y a pas de limite */
function gameTimeLeft() {
  const c = GAME && GAME.cur;
  if (!c) return Infinity;
  if (c.revealPending) return 0; // temps écoulé
  let L = Infinity;
  if (CD_END) L = Math.min(L, CD_END - nowP(GAME.cur)); // compte à rebours après le 1er TOP
  if (GAME.st.listen) L = Math.min(L, GAME.st.listen * 1000 - (c.elapsed || 0)); // durée d'écoute
  return L;
}
/* Heure limite pour écrire sa réponse */
function modalDeadline() {
  const L = gameTimeLeft();
  return Math.max(MODAL_AT + WRITE_MIN, Date.now() + (isFinite(L) ? Math.max(0, L) : 1e9));
}
/* Le joueur i appuie sur TOP */
function pressTop(i) {
  const c = GAME && GAME.cur;
  if (!c || c.state !== 'listen' || c.order.includes(i) || MODAL_FOR != null) return;
  c.order.push(i);
  c.answers[i] = { year: '', artist: '', title: '' };
  fxSound('top');
  if (c.order.length === 1 && GAME.st.timer > 0) startCountdown(GAME.st.timer);
  renderPlayersGame();
  if (GAME.st.entry === 'screen') {
    MODAL_FOR = i;
    MODAL_AT = Date.now();
    $('m-who').textContent = `${GAME.players[i].name} — TOP n° ${c.order.length} — vos réponses`;
    ['m-year', 'm-artist', 'm-title'].forEach((id) => ($(id).value = ''));
    $('modal').classList.remove('hidden');
    setTimeout(() => $('m-year').focus(), 30);
    clearInterval(MODAL_TICK);
    MODAL_TICK = setInterval(modalTick, 200);
    modalTick();
  } else afterTopChange();
}
/* Compte à rebours de la fenêtre de réponse */
function modalTick() {
  if (MODAL_FOR == null) return;
  const left = modalDeadline() - Date.now(),
    el = $('m-time');
  if (left > 5e8) {
    el.textContent = '⏱ prenez votre temps';
    el.style.color = 'var(--mut)';
    return;
  }
  const sec = Math.max(0, Math.ceil(left / 1000));
  el.textContent = `⏱ ${sec} s pour écrire`;
  el.style.color = sec <= 5 ? 'var(--bad)' : 'var(--warn)';
  if (left <= 0) modalOk(); // temps écoulé : on garde ce qui est écrit
}
/* Enregistre la réponse écrite */
function modalOk() {
  const i = MODAL_FOR;
  if (i == null) return;
  const c = GAME.cur;
  if (c.answers[i])
    c.answers[i] = {
      year: $('m-year').value.trim(),
      artist: $('m-artist').value.trim(),
      title: $('m-title').value.trim(),
    };
  closeModal();
  renderPlayersGame();
  afterTopChange();
}
/* Annule son TOP */
function modalCancel() {
  // retirer son TOP
  const i = MODAL_FOR;
  if (i == null) return;
  const c = GAME.cur;
  const k = c.order.indexOf(i);
  if (k >= 0) c.order.splice(k, 1);
  c.answers[i] = null;
  closeModal();
  renderPlayersGame();
  afterTopChange();
}
/* Ferme la fenêtre de réponse */
function closeModal() {
  MODAL_FOR = null;
  clearInterval(MODAL_TICK);
  MODAL_TICK = null;
  $('modal').classList.add('hidden');
  document.activeElement && document.activeElement.blur();
}
/* Après un TOP : révèle si tout le monde a répondu ou si le temps est écoulé */
function afterTopChange() {
  const c = GAME.cur;
  if (!c || c.state !== 'listen') return;
  if (c.revealPending || c.order.length === GAME.players.length) {
    stopCountdown();
    goReveal();
  }
}
/* Pause : tout s'arrête, musique, délai après un stop, chanson suivante et téléphones. À la reprise, les heures d'échéance sont décalées d'autant. */
const nowP = (c) => (c && c.userPaused ? c.pausedAt : Date.now());
/* Y a-t-il quelque chose à mettre en pause ? */
const pausable = (c) => !!c && (GAME.playing || CD_END > 0 || !!NX);
/* Pause et reprise : musique, délais et chronomètres s'arrêtent ensemble */
function pauseToggle() {
  const c = GAME.cur;
  if (c && !c.userPaused && pausable(c)) {
    c.userPaused = true;
    c.pausedAt = Date.now();
    c.pausedMusic = GAME.playing;
    if (!GAME.demo) mPause();
    setPlaying(false);
  } else {
    const music = !(c && c.userPaused) || c.pausedMusic;
    if (c) pauseEnd(c);
    if (music) {
      if (!GAME.demo) mResume();
      setPlaying(true);
    }
  }
  updatePlayBtn(GAME.playing);
  if (GAME.phone) {
    phoneRing();
    phonePushAll();
  }
}
/* Fin de pause : décale toutes les échéances de la durée de la pause */
function pauseEnd(c) {
  if (!c.userPaused) return;
  const d = Date.now() - c.pausedAt;
  c.userPaused = false;
  if (CD_END) CD_END += d;
  if (c.armAt) c.armAt += d;
  if (c.stopAt) c.stopAt += d;
  if (c.revAt) c.revAt += d;
  if (c.until) {
    c.until = c.until.map((x) => x + d);
    graceTimers(c);
  }
}
/* Compte à rebours affiché, puis révélation */
function startCountdown(sec) {
  stopCountdown();
  CD_END = Date.now() + sec * 1000;
  const tick = () => {
    if (GAME && GAME.cur && GAME.cur.userPaused) return;
    const t = Math.ceil((CD_END - Date.now()) / 1000);
    $('g-count').textContent = t > 0 ? t + ' s' : '';
    if (t <= 0) {
      stopCountdown();
      goReveal();
    }
  };
  tick();
  CD = setInterval(tick, 250);
}
/* Arrête le compte à rebours */
function stopCountdown() {
  if (CD) clearInterval(CD);
  CD = null;
  CD_END = 0;
  $('g-count').textContent = '';
}

/* ---- Fin de la chanson : détection et passage automatique ---- */
let TICK = null,
  NX = null,
  NX_LEFT = 0;
/* Arrête la surveillance de la chanson (voir startSongWatch) */
function stopSongWatch() {
  if (TICK) clearInterval(TICK);
  TICK = null;
}
/* Détection robuste de la fin de la chanson : temps écoulé (horloge), puis état du lecteur */
function startSongWatch() {
  stopSongWatch();
  const c = GAME.cur;
  c.elapsed = 0;
  c.ended = false;
  c.hadPos = false;
  c.userPaused = false;
  if (GAME.phone && !c.armed) {
    c.armed = true;
    c.armAt = Date.now();
    phoneArm(c);
    phonePushAll();
  } // la musique joue : les téléphones s'ouvrent
  let last = Date.now(),
    pending = false,
    k = 0;
  TICK = setInterval(() => {
    const now = Date.now(),
      dt = now - last;
    last = now;
    k++;
    if (!GAME || GAME.cur !== c || c.ended) return;
    if (!c.userPaused) c.elapsed += dt;
    const finish = (why) => {
      if (c.ended || GAME.cur !== c) return;
      c.ended = true;
      c.endReason = why;
      (window.__btLog = window.__btLog || []).push(
        `${c.s.title} : fin (${why}) à ${(c.elapsed / 1000).toFixed(1)} s, état ${c.state}`,
      );
      stopSongWatch();
      onSongEnd();
    };
    const early = c.elapsed < 4000; // les premières secondes, le lecteur peut encore montrer l'ancienne chanson
    const dur = GAME.demo ? window.BT_DEMO_DUR || 0 : (c.track && c.track.dur) || 0;
    const lim = c.state === 'listen' ? (GAME.st.listen ? GAME.st.listen * 1000 : 0) : c.karaLim || 0;
    if (lim && c.state === 'listen') {
      const left = Math.max(0, Math.ceil((lim - c.elapsed) / 1000));
      $('g-left').textContent = `⏱ ${left} s d'écoute`;
    }
    if (lim && c.elapsed >= lim) return finish('temps');
    if (dur && c.elapsed >= dur - c.start + 1500) return finish('durée');
    if (GAME.demo || pending || !c.track) return;
    if (isPreview(c.track)) {
      const el = PV.el;
      if (el && el.ended && !c.userPaused) return finish('fin extrait');
      return;
    }
    FULL.watch({
      c,
      k,
      early,
      finish,
      busy: (on) => {
        pending = on;
      },
    });
  }, 500);
}
/* La musique est finie : révèle, ou passe à la suite si c'est déjà fait */
function onSongEnd() {
  const c = GAME.cur;
  if (!c) return;
  $('g-left').textContent = '';
  if (!GAME.demo) mPause();
  setPlaying(false);
  if (c.state === 'listen' && GAME.phone && c.until && c.stopBy == null) return; // délai après un stop en cours : il va jusqu'au bout, même sans musique
  if (c.state === 'listen') {
    toast(GAME.st.listen ? `⏱ ${GAME.st.listen} s écoulées.` : '🎵 Fin de la chanson.');
    goReveal();
  } else if (c.state === 'reveal') {
    if (c.karaPhase && GAME.st.auto) {
      if (K && K.defi && K.defi.open) {
        if (GAME.phone) phoneDefiEnd();
        else if (!K.defi.shown) karaDefiReveal(K.defi.verdict);
        return;
      } // on attend « +1 … » / « Personne »
      toast('🎵 Chanson suivante…');
      setTimeout(() => {
        if (GAME && GAME.cur === c && c.state === 'reveal' && MODAL_FOR == null && !(K && K.defi && K.defi.open))
          commitRound();
      }, 1200);
    } // fin de l'extrait / du temps → on enchaîne
    else if (!(GAME.phone && (NX || c.stay))) startNextCountdown(GAME.sing ? 0 : 4); // Sing OFF : on enchaîne vite
  }
}
/* Après la révélation : chanson suivante automatique dans `sec` secondes */
function startNextCountdown(sec) {
  stopNextCountdown();
  if (!GAME.st.auto || !GAME.cur || GAME.cur.state !== 'reveal') return;
  NX_LEFT = sec || GAME.st.auto;
  showNext();
  $('btn-stay').classList.remove('hidden');
  NX = setInterval(() => {
    if (GAME.cur && GAME.cur.userPaused) return;
    NX_LEFT--;
    if (NX_LEFT <= 0) {
      stopNextCountdown();
      if (GAME.cur && GAME.cur.state === 'reveal') commitRound();
    } else showNext();
  }, 1000);
  if (GAME.phone) {
    phoneReadyUI(GAME.cur);
    phonePushAll();
  }
}
/* Texte du bouton « suivant » */
const nextLabel = () =>
  GAME && GAME.phone ? (phoneLast() ? 'Voir le podium →' : 'Chanson suivante →') : 'Valider et continuer →';
/* Affiche les secondes restantes sur ce bouton */
function showNext() {
  $('btn-next').textContent = `${nextLabel()} (${NX_LEFT} s)`;
}
/* Annule l'enchaînement automatique */
function stopNextCountdown() {
  if (NX) clearInterval(NX);
  NX = null;
  $('btn-stay').classList.add('hidden');
  if ($('btn-next')) $('btn-next').textContent = nextLabel();
}

/* ---- Révélation ---- */
function goReveal() {
  const c = GAME.cur;
  if (c.state !== 'listen') return;
  pauseEnd(c);
  if (MODAL_FOR != null) {
    c.revealPending = true;
    modalTick();
    return;
  } // un joueur écrit encore : on attend sa saisie
  stopCountdown();
  c.state = GAME.st.entry === 'oral' && !GAME.touch ? 'collect' : 'reveal';
  if (GAME.touch) touchJudge(c);
  if (c.state === 'collect')
    c.order.forEach((i) => {
      c.answers[i] = { year: '', artist: '', title: '' };
    });
  renderPlayersGame();
  $('pnl-listen').classList.add('hidden');
  $('pnl-reveal').classList.remove('hidden');
  $('rv-flip').classList.remove('on');
  $('rv-card').innerHTML = cardBig(c.full ? { ...c.s, artist: c.full } : c.s, c.track && c.track.img);
  if (c.state === 'reveal') doReveal();
  else renderAnswers();
}
/* Corrige toutes les réponses écrites (mode TOP) */
function judgeAll() {
  const c = GAME.cur,
    s = c.s;
  c.marks = GAME.players.map((p, i) => {
    const a = c.answers[i];
    if (!a) return null;
    const auto = judgeAnswer(a, s, GAME.st.tol);
    const prev = (c.marks && c.marks[i] && c.marks[i].override) || {};
    return { auto, override: prev };
  });
}
/* Note d'une réponse : correction automatique, ou décision de l'arbitre */
function markOf(i, f) {
  const m = GAME.cur.marks[i];
  return Number(f in m.override ? m.override[f] : m.auto[f]) || 0;
} // 0, ½ (année à 1 an près) ou 1
/* Gagnant de la manche : le premier TOP avec au moins une bonne réponse */
function computeWinner() {
  const c = GAME.cur;
  for (const i of c.order) {
    const n = FIELDS.reduce((a, f) => a + markOf(i, f), 0);
    if (n > 0) return { i, n, pts: n * GAME.hcap[i] };
  }
  return null;
}
/* Révèle la chanson : carte, réponses, points, puis karaoké ou enchaînement */
function doReveal() {
  const c = GAME.cur;
  c.state = 'reveal';
  if (GAME.touch) {
    touchCommit(c);
    renderTouch();
    touchRenderSummary();
    setTimeout(() => $('rv-flip').classList.add('on'), 60);
    {
      const any = c.tres.some((r) => r.slotOk);
      setTimeout(() => {
        if (GAME && GAME.cur === c) fxCelebrate(any ? 'win' : 'none');
      }, 520);
    }
    if (GAME.sing) {
      karaStart(c).then((ok) => {
        if (!ok && c.ended && GAME.cur === c && c.state === 'reveal') startNextCountdown();
      });
      return;
    }
    singOffAfterReveal(c);
    return;
  }
  judgeAll();
  if (!GAME.demo) {
    /* la musique continue pendant la révélation */
  }
  setTimeout(() => $('rv-flip').classList.add('on'), 60);
  renderAnswers();
  {
    const w = computeWinner();
    setTimeout(() => {
      if (GAME && GAME.cur === c) fxCelebrate(w ? 'win' : 'none');
    }, 520);
  } // après le retournement de la carte
  if (GAME.sing) {
    karaStart(c).then((ok) => {
      if (!ok && c.ended && GAME.cur === c && c.state === 'reveal') startNextCountdown();
    });
    return;
  }
  singOffAfterReveal(c);
}
/* Tableau des réponses, corrigeable à la main */
function renderAnswers() {
  if (GAME.touch) return touchRenderSummary();
  const c = GAME.cur,
    collect = c.state === 'collect';
  const w = collect ? null : computeWinner();
  $('rv-verdict').innerHTML = collect
    ? "Saisissez les réponses de chacun, dans l'ordre des TOP, puis révélez."
    : !c.order.length
      ? "Personne n'a fait TOP."
      : w
        ? `🃏 <b>${esc(GAME.players[w.i].name)}</b> gagne la carte et marque <b>${fmt(w.pts)} point${w.pts > 1 ? 's' : ''}</b>${GAME.hcap[w.i] > 1 ? ` (${fmt(w.n)} × ${fmt(GAME.hcap[w.i])})` : ''}.`
        : "Personne n'a trouvé — la carte retourne dans la pioche.";
  const rows = c.order.map((i, k) => {
    const a = c.answers[i];
    if (collect)
      return `<div class="arow"><div class="n">${k + 1}</div><div><div class="who">${esc(GAME.players[i].name)}</div>
      <div class="agrid"><input data-i="${i}" data-f="year" placeholder="année" value="${esc(a.year)}"><input data-i="${i}" data-f="artist" placeholder="artiste" value="${esc(a.artist)}"><input data-i="${i}" data-f="title" placeholder="titre" value="${esc(a.title)}"></div></div></div>`;
    const isW = w && w.i === i,
      after = w && c.order.indexOf(w.i) < k;
    const chips = FIELDS.map((f) => {
      const v = a[f];
      const ok = markOf(i, f);
      return `<span class="mk ${v || ok || f in c.marks[i].override ? (ok === 0.5 ? 'half' : ok ? 'ok' : 'ko') : 'empty'}" data-i="${i}" data-f="${f}" title="${FIELD_LABEL[f]}${ok === 0.5 ? ' — à 1 an près : ½ point' : ''} — cliquer pour corriger">${ok === 0.5 ? '½' : ok ? '✔' : '✘'} ${v ? esc(v) : ok ? '<i>' + FIELD_LABEL[f].toLowerCase() + ' (dans un autre champ)</i>' : '<i>' + FIELD_LABEL[f].toLowerCase() + ' ?</i>'}</span>`;
    }).join('');
    return `<div class="arow${isW ? ' win' : ''}${after ? ' out' : ''}"><div class="n">${k + 1}</div><div><div class="who">${esc(GAME.players[i].name)}${isW ? ' 🃏' : ''}</div><div class="marks">${chips}</div></div></div>`;
  });
  const absent = GAME.players
    .map((p, i) => i)
    .filter((i) => !c.order.includes(i))
    .map(
      (i) =>
        `<div class="arow out"><div class="n">–</div><div class="who">${esc(GAME.players[i].name)} <span class="small">pas de TOP</span></div></div>`,
    );
  $('rv-rows').innerHTML = rows.join('') + absent.join('');
  $('btn-do-reveal').classList.toggle('hidden', !collect);
  $('btn-next').classList.toggle('hidden', collect);
  $('btn-badver').classList.toggle('hidden', collect || !c.track);
  $('btn-badver').textContent = '⚠ Pas la version originale';
  $('rv-hint').classList.toggle('hidden', collect);
  if (NX) showNext();
  else $('btn-next').textContent = nextLabel();
  if (collect) {
    document.querySelectorAll('#rv-rows input').forEach(
      (inp) =>
        (inp.oninput = () => {
          c.answers[+inp.dataset.i][inp.dataset.f] = inp.value;
        }),
    );
    const f = document.querySelector('#rv-rows input');
    f && f.focus();
  } else
    document.querySelectorAll('#rv-rows .mk').forEach(
      (m) =>
        (m.onclick = () => {
          const i = +m.dataset.i,
            f = m.dataset.f;
          const cur = markOf(i, f);
          c.marks[i].override[f] = f === 'year' ? (cur === 0 ? 0.5 : cur === 0.5 ? 1 : 0) : cur ? 0 : 1;
          renderAnswers();
          if (NX) startNextCountdown();
        }),
    );
}
/* Compte la manche et passe à la suivante */
function commitRound() {
  stopNextCountdown();
  const c = GAME.cur;
  if (GAME.touch) {
    const r = touchCommit(c);
    GAME.log.push({ s: c.s, winner: null, label: r.label, pts: r.pts });
    playedPush(c.s.id);
    c.state = 'done';
    c.tres = null;
    renderTouch();
    setTimeout(
      () => {
        if (gameOver()) endGame();
        else nextSong();
      },
      r.any ? 1100 : 300,
    );
    return;
  }
  const w = computeWinner();
  statRound(
    c,
    GAME.players.map((p, i) => (c.marks && c.marks[i] ? FIELDS.map((f) => markOf(i, f)) : [0, 0, 0])),
  );
  if (w) {
    GAME.scores[w.i] += w.pts;
    FIELDS.forEach((f) => {
      GAME.byField[w.i][f] += markOf(w.i, f);
    });
    GAME.cards[w.i].push({ year: c.s.year, artist: c.s.artist, title: c.s.title });
  }
  GAME.log.push({ s: c.s, winner: w ? w.i : null, pts: w ? w.pts : 0 });
  playedPush(c.s.id);
  c.state = 'done';
  renderPlayersGame(w ? w.i : undefined);
  setTimeout(
    () => {
      if (gameOver()) endGame();
      else nextSong();
    },
    w ? 1100 : 200,
  );
}
/* Fin de partie : podium, bilan, statistiques */
function endGame() {
  document.body.classList.remove('touchmode');
  $('g-players').classList.remove('tgrid');
  stopCountdown();
  stopNextCountdown();
  stopSongWatch();
  closeModal();
  karaStop();
  visuStop();
  if (!GAME.demo) mPause();
  $('scr-game').classList.add('hidden');
  $('scr-end').classList.remove('hidden');
  window.scrollTo(0, 0);
  GAME.over = true;
  document.body.classList.remove('ingame');
  if (GAME.phone) phonePodium();
  else {
    $('podium').classList.add('hidden');
    $('awards').classList.add('hidden');
  }
  $('g-players').classList.remove('pboard');
  $('join-ov').classList.add('hidden');
  if (GAME.phone) phonePushAll();
  setTimeout(() => fxCelebrate('end'), 250);
  stEnd();
  const order = GAME.players
    .map((p, i) => ({ p, i, sc: GAME.scores[i], nc: wonCount(i) }))
    .sort((a, b) => b.sc - a.sc || b.nc - a.nc);
  const medal = ['🥇', '🥈', '🥉'];
  let rank = 0,
    prev = null;
  $('tbl-end').innerHTML =
    '<tr><th></th><th>Joueur</th><th>Points</th><th>Cartes</th><th>Années</th><th>Artistes</th><th>Titres</th></tr>' +
    order
      .map((o, j) => {
        const key = o.sc + '|' + o.nc;
        if (key !== prev) {
          rank = j;
          prev = key;
        }
        const b = GAME.byField[o.i];
        return `<tr><td>${medal[rank] || rank + 1 + '.'}</td><td><b>${esc(o.p.name)}</b>${GAME.hcap[o.i] > 1 ? ' <span class="small">×' + fmt(GAME.hcap[o.i]) + '</span>' : ''}</td><td><b>${fmt(o.sc)}</b></td><td>${o.nc}</td><td>${fmt(b.year)}</td><td>${fmt(b.artist)}</td><td>${fmt(b.title)}</td></tr>`;
      })
      .join('');
  $('end-tl').innerHTML = order
    .map(
      (o) =>
        `<div><b>${esc(o.p.name)}</b><div class="timeline end-tl">${GAME.cards[o.i]
          .slice()
          .sort((a, b) => a.year - b.year)
          .map((c) => cardMini(c))
          .join('')}</div></div>`,
    )
    .join('');
  $('tbl-songs').innerHTML =
    '<tr><th>Année</th><th>Artiste</th><th>Titre</th><th>Carte gagnée par</th></tr>' +
    GAME.log
      .map(
        (l) =>
          `<tr><td>${l.s.year}</td><td>${esc(l.s.artist)}</td><td>${esc(l.s.title)}</td><td>${l.label != null ? esc(l.label) : l.winner != null ? esc(GAME.players[l.winner].name) + ' (+' + fmt(l.pts) + ')' : '—'}</td></tr>`,
      )
      .join('');
}
