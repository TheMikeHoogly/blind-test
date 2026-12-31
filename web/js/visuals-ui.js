/* ---- Visualisation : branchement au jeu ---- */
let VISU_OK = null,
  VISU_SRC_ACTIVE = null,
  VISU_TICK = null,
  VISU_ALT = null;
/* mode suivant à chaque nouvelle chanson (option « alterner ») */
function visuNextMode() {
  if (!VISU_ALT || !VISU.running) return;
  VISU_ALT.i = (VISU_ALT.i + 1) % VISU_ALT.list.length;
  VISU.setMode(VISU_ALT.list[VISU_ALT.i]);
  visuStatus();
}
/* Noms des sources de son de la visualisation */
const SRC_LABEL = {
  mic: '🎤 micro',
  display: '🔊 son de cet appareil',
  sim: '✨ simulation',
  player: '🎵 musique du jeu',
  mix: '🎵+🎤 musique + micro',
  auto: 'automatique',
};
/* Ouvre la source de son demandée ; à défaut, le micro, puis la simulation */
async function visuEnsureSource(kind) {
  if (kind === 'auto') kind = DEMO ? 'mic' : 'mix'; // musique (pure ou onglet partagé) + micro
  if (kind === 'player' && (!isPreviewSrc() || DEMO)) kind = 'mic'; // morceau complet : son protégé, pas de « musique pure »
  if (kind === 'mix' && DEMO) kind = 'mic';
  if (VISU_SRC_ACTIVE === kind && (kind === 'sim' || AUD.src === kind)) return;
  try {
    await audioStart(kind);
    VISU_SRC_ACTIVE = kind;
  } catch (e) {
    VISU_SRC_ACTIVE = 'sim';
    await audioStart('sim');
    toast(`Son pour la visualisation indisponible (${esc(e.message || e.name)}) : visualisation simulée.`);
  }
}
/* Démarre la visualisation choisie dans les réglages */
async function visuStart(st) {
  const wrap = $('visu-wrap');
  if (st.visu === 'none') {
    wrap.classList.add('hidden');
    $('disc').classList.remove('hidden');
    return;
  }
  if (VISU_OK === null) {
    try {
      VISU.init($('visu-gl'), $('visu-2d'));
      VISU_OK = true;
    } catch (e) {
      VISU_OK = false;
      toast('Visualisation impossible sur ce navigateur : ' + esc(e.message));
    }
  }
  if (!VISU_OK) {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');
  $('disc').classList.add('hidden');
  const srcP = visuEnsureSource(st.visusrc); // lancé tout de suite (dans le clic) pour garder le droit au micro
  VISU_ALT =
    st.visu === 'alt'
      ? { list: VISU.modes().map((m) => m[0]), i: Math.floor(Math.random() * VISU.modes().length) }
      : null;
  VISU.start(VISU_ALT ? VISU_ALT.list[VISU_ALT.i] : st.visu, () => !!(GAME && GAME.playing));
  clearInterval(VISU_TICK);
  VISU_TICK = setInterval(visuStatus, 500);
  await srcP;
}
/* Ligne d'état sous la visualisation */
function visuStatus() {
  if (!VISU.running) return;
  const v = VISU.state();
  let txt =
    v.label +
    ' · ' +
    (SRC_LABEL[v.src] || v.src) +
    (v.src === 'mix' ? ' <span class="small">(' + esc(AUD.status) + ')</span>' : '');
  if (AUD.ctx && AUD.ctx.state !== 'running')
    txt += ' · <span class="wa">🔇 cliquez dans la page pour activer l\'écoute</span>';
  else if (v.src !== 'sim' && v.silentFor > 6 && (DEMO || (GAME && GAME.playing)))
    txt += ' · <span class="wa">aucun son capté — volume ? autre source ?</span>';
  $('visu-status').innerHTML = txt;
}
/* Arrête la visualisation */
function visuStop() {
  VISU.stop && VISU.running && VISU.stop();
  clearInterval(VISU_TICK);
}

/* ---- Démo : défilement plein écran des visualisations ---- */
let DEMO = null;
/* Essai de la visualisation avant la partie */
async function visuDemo() {
  if (VISU_OK === null) {
    try {
      VISU.init($('visu-gl'), $('visu-2d'));
      VISU_OK = true;
    } catch (e) {
      VISU_OK = false;
      toast('Visualisation impossible : ' + esc(e.message));
      return;
    }
  }
  if (!VISU_OK) return;
  const wrap = $('visu-wrap'),
    ov = document.createElement('div');
  ov.id = 'visu-demo';
  ov.style.cssText = 'position:fixed;inset:0;z-index:30;background:#000;display:flex;flex-direction:column';
  const title = document.createElement('div');
  title.style.cssText =
    'position:absolute;top:18px;left:0;right:0;text-align:center;z-index:2;font-size:1.6rem;font-weight:800;letter-spacing:.02em;text-shadow:0 2px 12px #000;pointer-events:none;transition:opacity .6s';
  const hint = document.createElement('div');
  hint.style.cssText =
    'position:absolute;top:58px;left:0;right:0;text-align:center;z-index:2;font-size:.85rem;color:#aab;pointer-events:none';
  hint.textContent = '← → changer de mode · Échap pour quitter · son : ' + (SRC_LABEL[$('set-visusrc').value] || '');
  const close = document.createElement('button');
  close.textContent = '✕ Quitter';
  close.style.cssText = 'position:absolute;top:14px;right:14px;z-index:3';
  ov.append(title, hint, close);
  document.body.appendChild(ov);
  DEMO = {
    wrap,
    parent: wrap.parentNode,
    next: wrap.nextSibling,
    ov,
    i: 0,
    timer: null,
    modes: VISU.modes().map((m) => m[0]),
    title,
  };
  ov.appendChild(wrap);
  wrap.classList.remove('hidden');
  wrap.style.cssText = 'height:100%;margin:0;border-radius:0;border:0;flex:1';
  const show = (i) => {
    DEMO.i = (i + DEMO.modes.length) % DEMO.modes.length;
    const m = DEMO.modes[DEMO.i];
    VISU.setMode(m);
    const lab = VISU.modes()[DEMO.i][1];
    title.style.opacity = 0;
    setTimeout(() => {
      title.textContent = lab;
      title.style.opacity = 1;
    }, 250);
    clearTimeout(DEMO.timer);
    DEMO.timer = setTimeout(() => show(DEMO.i + 1), 14000);
  };
  DEMO.show = show;
  const srcP = visuEnsureSource($('set-visusrc').value);
  VISU.start(DEMO.modes[0], () => true);
  show(0);
  clearInterval(VISU_TICK);
  VISU_TICK = setInterval(visuStatus, 500);
  close.onclick = visuDemoStop;
  await srcP;
}
/* Fin de l'essai */
function visuDemoStop() {
  if (!DEMO) return;
  clearTimeout(DEMO.timer);
  VISU.stop();
  clearInterval(VISU_TICK);
  DEMO.wrap.style.cssText = '';
  DEMO.wrap.classList.add('hidden');
  DEMO.parent.insertBefore(DEMO.wrap, DEMO.next);
  DEMO.ov.remove();
  DEMO = null;
}
document.addEventListener('keydown', (e) => {
  if (!DEMO) return;
  if (e.key === 'Escape') visuDemoStop();
  else if (e.key === 'ArrowRight') DEMO.show(DEMO.i + 1);
  else if (e.key === 'ArrowLeft') DEMO.show(DEMO.i - 1);
});
