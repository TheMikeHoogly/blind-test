/* ===================== ÉVÉNEMENTS ===================== */
$('nb-players').oninput = () => {
  renderPlayers();
  saveSetup();
};
$('set-src').addEventListener('change', () => {
  applySource();
  saveSetup();
});
$('btn-test-preview').onclick = async () => {
  try {
    const s = parseSongs("1988|Bobby McFerrin|Don't Worry, Be Happy|INT")[0];
    const tr = await previewResolve(s);
    if (!tr) throw new Error('chanson introuvable');
    await pvPlay(tr, 0);
    toast(`Lecture de test : ${esc(tr.artists)} – ${esc(tr.name)} (5 s)`);
    setTimeout(() => PV.el && PV.el.pause(), 5000);
  } catch (e) {
    toast('Test impossible : ' + esc(e.message));
  }
};
[
  'set-n',
  'set-tol',
  'set-start',
  'set-fair',
  'set-timer',
  'set-entry',
  'set-end',
  'set-auto',
  'set-listen',
  'set-norepeat',
  'set-mode',
  'set-herit',
  'set-lang',
  'set-taste',
  'set-kara',
  'set-defi',
  'set-play',
  'set-stop',
  'set-input',
  'set-malus',
  'set-last2',
  'set-fx',
  'set-visu',
  'set-visusrc',
  'set-catchup',
  'set-bonus',
  'custom-csv',
].forEach((id) =>
  $(id).addEventListener('change', () => {
    saveSetup();
    updateAnalysis();
  }),
);
$('btn-start').onclick = startGame;
$('btn-play').onclick = pauseToggle;
$('btn-replay').onclick = () => {
  if (!GAME.demo && GAME.cur && GAME.cur.track) {
    mPlay(GAME.cur.track, GAME.cur.start);
    setPlaying(true);
    GAME.cur.elapsed = 0;
    GAME.cur.hadPos = false;
    if (GAME.cur.ended) {
      GAME.cur.ended = false;
      startSongWatch();
    }
  }
};
$('btn-fwd').onclick = async () => {
  if (GAME.cur) GAME.cur.elapsed = (GAME.cur.elapsed || 0) + 15000;
  if (!GAME.demo) {
    const p = await mPosition();
    mSeek(p + 15000);
  }
};
$('btn-stay').onclick = () => {
  stopNextCountdown();
  if (GAME && GAME.phone && GAME.cur) {
    GAME.cur.stay = true;
    phoneReadyUI(GAME.cur);
    phonePushAll();
  }
};
$('btn-sing').onclick = singToggle;
$('btn-defi').onclick = defiToggle;
$('btn-lang').onclick = langToggle;
$('btn-visu-demo').onclick = visuDemo;
$('visu-fs').onclick = () => {
  const w = $('visu-wrap');
  if (document.fullscreenElement) document.exitFullscreen();
  else w.requestFullscreen && w.requestFullscreen();
};
$('visu-src').onclick = async () => {
  const order = (DEMO ? [] : ['mix'])
    .concat(isPreviewSrc() && !DEMO ? ['player'] : [])
    .concat(['mic', 'display', 'sim']);
  const cur = VISU_SRC_ACTIVE || 'sim';
  const nx = order[(order.indexOf(cur) + 1) % order.length];
  $('set-visusrc').value = nx;
  saveSetup();
  await visuEnsureSource(nx);
  visuStatus();
};
$('vol').oninput = (e) => mVolume(+e.target.value);
$('btn-reveal').onclick = () => goReveal();
$('btn-do-reveal').onclick = () => doReveal();
$('btn-badver').onclick = () => {
  const c = GAME.cur;
  if (!c || !c.track) return;
  banTrack(c.s, c.track.uri);
  $('btn-badver').classList.add('hidden');
  toast(
    `Noté : « ${esc(c.track.name)} » (${esc(c.track.album)}) ne sera plus utilisée ; une autre version sera cherchée.`,
  );
};
$('btn-next').onclick = () => {
  if (GAME.cur && GAME.cur.state === 'reveal') commitRound();
};
$('m-ok').onclick = () => modalOk();
$('m-cancel').onclick = () => modalCancel();
['m-year', 'm-artist', 'm-title'].forEach((id, k, arr) =>
  $(id).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (k < 2) $(arr[k + 1]).focus();
      else modalOk();
    }
    if (e.key === 'Escape') $('m-cancel').click();
  }),
);
document.querySelectorAll('[data-main]').forEach((x) => $('set-main').appendChild(x)); // réglages essentiels en tête
$('btn-full').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
};
$('btn-quit').onclick = () => {
  if (confirm(i18n('Terminer la partie maintenant ?'))) endGame();
};
$('btn-again').onclick = startGame;
$('btn-setup').onclick = () => {
  NET.lobby = true;
  phonePushAll();
  $('scr-end').classList.add('hidden');
  $('scr-setup').classList.remove('hidden');
  updateAnalysis();
  freshGo();
};
document.addEventListener('keydown', (e) => {
  if (!GAME || $('scr-game').classList.contains('hidden') || MODAL_FOR != null) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName)) return;
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= GAME.players.length && GAME.cur && GAME.cur.state === 'listen' && !GAME.touch) {
    e.preventDefault();
    pressTop(n - 1);
  } else if (e.key === 'Enter' && GAME.cur && GAME.cur.state === 'reveal') {
    e.preventDefault();
    $('btn-next').click();
  } else if (e.key === ' ' && GAME.cur && GAME.cur.state === 'listen') {
    e.preventDefault();
    $('btn-play').click();
  }
});

(async function init() {
  loadSetup();
  if (FULL) FULL.setup($('set-src'), $('full-block'));
  applySource();
  await netInit();
  await gamesLoad();
  phonePushAll();
  renderPlayers();
  {
    const q = new URLSearchParams(location.search),
      dm = q.get('demo') || ''; // ?demo=visu  ou  ?demo=visu.mic / visu.display / visu.sim
    if (dm.startsWith('visu')) {
      const src = dm.split('.')[1] || q.get('src') || 'sim';
      $('set-visusrc').value = ['mic', 'display', 'sim'].includes(src) ? src : 'sim';
      visuDemo();
    }
  }
})();
