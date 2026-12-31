/* ===================== MODE TACTILE : tout le monde joue en même temps =====================
   Une console par joueur sur l'écran tactile (comme Hitster) :
   ① placer la chanson dans SA frise : toucher le ＋ AVANT / ENTRE / APRÈS ses cartes ;
   ② « Qui chante ? » et « Quel titre ? » : 4 propositions chacun (dans un ordre différent pour chaque joueur) ;
   ③ « ✓ Je valide ». Révélation quand tout le monde a validé, ou à la fin du temps (ce qui est choisi compte).
   Bien placé = la carte rejoint sa frise + 1 point ; bon artiste + 1 ; bon titre + 1 ;
   ⚡ +½ au premier qui valide avec au moins 2 bonnes réponses. Chacun commence avec une carte de sa meilleure période.
   Les touches simultanées sont gérées par « pointer events » (chaque doigt est indépendant). */
function touchMax() {
  const cols = Math.max(1, Math.min(4, Math.floor((innerWidth - 28) / 340))),
    rows = innerHeight >= 640 ? 2 : 1;
  return Math.max(2, Math.min(6, cols * rows));
} // au-delà de 6, on ne voit plus assez bien sa console
/* L'écran du jeu est-il tactile ? */
function isTouchScreen() {
  return (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
}
/* Faut-il une console par joueur sur cet écran ? */
function touchWanted(st, n) {
  const m = st.play || 'auto';
  return (m === 'touch' || (m === 'auto' && isTouchScreen())) && n >= 1 && n <= touchMax();
}
/* Nombre de colonnes pour n consoles */
function touchCols(n) {
  const maxc = Math.max(1, Math.min(4, Math.floor((innerWidth - 28) / 340)));
  if (n <= 1) return 1;
  if (n === 4) return Math.min(maxc, maxc >= 4 ? 4 : 2);
  return Math.min(maxc, n <= 3 ? n : Math.ceil(n / 2));
}
/* carte de départ de chacun : une chanson bien connue de SA meilleure période (hors partie) */
/* première carte de chaque joueur = son année de naissance (repère de sa frise ; ne compte pas comme carte gagnée) */
function birthCards() {
  GAME.players.forEach((p, i) =>
    GAME.cards[i].push({ year: p.birth, artist: p.name, title: 'Naissance', birth: true, starter: true }),
  );
}
/* Cartes gagnées (sans la carte de naissance) */
const wonCount = (i) => GAME.cards[i].filter((c) => !c.birth).length;
/* Prépare la manche : tirage des propositions de chacun (voir levels.js) */
function touchInitRound(c) {
  c.lockN = 0;
  lvRound(c);
}
/* Cartes d'un joueur, par année */
function sortedCards(i) {
  return GAME.cards[i].slice().sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
}
/* Années permises à l'emplacement k de la frise : [de, à] */
function slotRange(i, k) {
  const cs = sortedCards(i);
  return [k > 0 ? cs[k - 1].year : -Infinity, k < cs.length ? cs[k].year : Infinity];
}
/* Même chose, en mots : « entre 1984 et 1991 » */
function slotLabel(i, k) {
  const [a, b] = slotRange(i, k);
  return a === -Infinity
    ? b === Infinity
      ? "n'importe où"
      : `avant ${b}`
    : b === Infinity
      ? `après ${a}`
      : `entre ${a} et ${b}`;
}
/* Console d'un joueur : frise, propositions, bouton de validation */
function touchConsoleHTML(i) {
  const c = GAME.cur,
    p = GAME.players[i],
    tp = c && c.tp ? c.tp[i] : null,
    res = c && c.tres ? c.tres[i] : null;
  const listening = c && c.state === 'listen' && tp,
    cs = sortedCards(i).filter(
      (cd) => !(res && c.applied && !cd.birth && cd.year === c.s.year && cd.title === c.s.title),
    );
  const hue = Math.round((i * 360) / GAME.players.length + 200) % 360;
  let tl = '';
  if (listening) {
    for (let k = 0; k <= cs.length; k++) {
      tl +=
        tp.slot === k
          ? `<button class="tslot sel" data-act="slot" data-i="${i}" data-k="${k}">?</button>`
          : `<button class="tslot" data-act="slot" data-i="${i}" data-k="${k}" ${tp.locked ? 'disabled' : ''} title="${esc(slotLabel(i, k))}">＋</button>`;
      if (k < cs.length) tl += cardMini(cs[k]);
    }
  } else if (res) {
    // révélation : la carte à sa vraie place
    const y = c.s.year,
      nc = { year: y, artist: c.s.artist, title: c.s.title };
    let put = false;
    cs.forEach((cd) => {
      if (!put && y < cd.year) {
        tl += cardMini(nc).replace('hcard mini', 'hcard mini ' + (res.slotOk ? 'tnew' : 'tbad'));
        put = true;
      }
      tl += cardMini(cd);
    });
    if (!put) tl += cardMini(nc).replace('hcard mini', 'hcard mini ' + (res.slotOk ? 'tnew' : 'tbad'));
  } else tl = cs.map((cd) => cardMini(cd)).join('');
  const opt = (kind, list, perm, sel) =>
    perm
      .map((j) => {
        const v = list[j];
        let cls = 'topt';
        let mark = '';
        if (res) {
          if (j === 0) cls += ' ok';
          else if (sel === j) cls += ' ko';
          if (sel === j) {
            cls += ' mine';
            mark = j === 0 ? '✔ ' : '✘ ';
          }
        } else if (sel === j) cls += ' sel'; // « mine » = le choix du joueur
        return `<button class="${cls}" data-act="${kind}" data-i="${i}" data-j="${j}" ${!listening || tp.locked ? 'disabled' : ''}>${mark}${esc(v)}</button>`;
      })
      .join('');
  let qs = '';
  if (c && c.opts && tp) {
    if (!c.write)
      qs = `<div class="tq"><div class="lab">🎤 Qui chante ?</div>${opt('artist', c.opts.artists, tp.pa, tp.artist)}</div>
      <div class="tq"><div class="lab">🎵 Quel titre ?</div>${opt('title', c.opts.titles, tp.pt, tp.title)}</div>`;
    else {
      // on tape : clavier intégré à la console (plusieurs joueurs en même temps)
      const fields = [
          ['artist', '🎤 Artiste'],
          ['title', '🎵 Titre'],
        ],
        hint = (f) => lvHint(c.s[f], tp.lev);
      const cls = (f) => {
        if (!res) return tp.active === f && listening && !tp.locked ? ' act' : '';
        return res[f + 'Ok'] ? ' ok' : ' ko';
      };
      /* vrais champs de saisie : on touche un champ → il prend le clavier (celui de Windows, ou un clavier branché) ; le dernier qui touche a la priorité */
      qs = `<div class="tfields">${fields.map(([f, l]) => `<label class="tfield${cls(f)}"><span class="l">${l}</span><input class="tfin" data-i="${i}" data-f="${f}" value="${esc(tp[f + 'Txt'] || '')}" ${!listening || tp.locked ? 'disabled' : ''} autocomplete="off" spellcheck="false" autocapitalize="words" placeholder="${esc(hint(f) || 'touchez pour écrire')}">${res && !res[f + 'Ok'] ? `<span class="l">→ ${esc(c.s[f])}</span>` : ''}</label>`).join('')}</div>`;
    }
  }
  const hint = listening
    ? tp.slot == null
      ? '👆 Touchez un ＋ pour placer la chanson dans votre frise'
      : '📍 ' + slotLabel(i, tp.slot)
    : '';
  const foot = listening
    ? `<button class="tc-lock${tp.locked ? ' done' : ''}" data-act="lock" data-i="${i}" ${tp.locked || tp.slot == null ? 'disabled' : ''}>${tp.locked ? '✓ Validé — n° ' + tp.rank : '✓ Je valide'}</button>`
    : res
      ? `<div class="tc-res">${res.slotOk ? '📍✔' : '📍✘'} ${res.artistOk ? '🎤✔' : '🎤✘'} ${res.titleOk ? '🎵✔' : '🎵✘'}${res.bonus ? ' ⚡' : ''}<span class="pts">+${fmt(res.pts)}</span>${res.slotOk ? ' 🃏' : ''}</div>`
      : '';
  return `<div class="tc${tp && tp.locked && listening ? ' locked' : ''}" data-i="${i}" style="--pc:${hue}">
    <div class="tc-head"><span class="nm">${esc(p.name)}</span><span class="tlevs" title="Le niveau se choisit avant la partie"><span class="tlev on" style="padding:4px 9px">${lvNorm(p.level) === 'auto' ? '✨' + (tp ? LVI[tp.lev].ic : '') : LVI[lvNorm(p.level)].ic}</span></span><span class="cc">${wonCount(i)} carte${wonCount(i) > 1 ? 's' : ''}${GAME.hcap[i] > 1 ? ' · ×' + fmt(GAME.hcap[i]) : ''}</span><span class="sc">${fmt(GAME.scores[i])}</span></div>
    <div class="tc-tl">${tl}</div><div class="tc-hint">${hint}</div>${listening || res ? qs : ''}${foot}</div>`;
}
/* Dessine toutes les consoles, ou envoie leur état aux téléphones */
function renderTouch() {
  if (GAME.phone) {
    const c = GAME.cur;
    if (c && c.state === 'reveal' && !c.applied) return; // points pas encore comptés : on attend pour ne pas montrer l'ancien score
    phoneBoard();
    phonePushAll();
    return;
  }
  const g = $('g-players'),
    fk = tfocusSave();
  g.classList.add('tgrid');
  g.style.setProperty('--cols', touchCols(GAME.players.length));
  g.innerHTML = GAME.players.map((p, i) => touchConsoleHTML(i)).join('');
  g.querySelectorAll('.tc-tl').forEach((tl) => {
    const s = tl.querySelector('.tslot.sel, .tnew, .tbad');
    if (s) tl.scrollLeft = Math.max(0, s.offsetLeft - tl.clientWidth / 2);
  });
  if (GAME.cur && GAME.cur.state === 'listen') tfocusRestore(fk);
}
/* Garde puis remet le curseur quand une console est redessinée pendant qu'on écrit */
function tfocusSave() {
  const a = document.activeElement;
  return a && a.classList && a.classList.contains('tfin')
    ? { i: a.dataset.i, f: a.dataset.f, s: a.selectionStart, e: a.selectionEnd }
    : null;
}
function tfocusRestore(k) {
  if (!k) return;
  const a = document.querySelector(`#g-players .tfin[data-i="${k.i}"][data-f="${k.f}"]`);
  if (a && !a.disabled) {
    a.focus({ preventScroll: true });
    try {
      a.setSelectionRange(k.s, k.e);
    } catch (e) {}
  }
}
/* Redessine une seule console */
function renderTouchOne(i) {
  const old = document.querySelector(`#g-players .tc[data-i="${i}"]`);
  if (!old) return renderTouch();
  const fk = tfocusSave();
  const sl = old.querySelector('.tc-tl').scrollLeft;
  const t = document.createElement('div');
  t.innerHTML = touchConsoleHTML(i);
  const nw = t.firstElementChild;
  old.replaceWith(nw);
  nw.querySelector('.tc-tl').scrollLeft = sl;
  tfocusRestore(fk);
}
/* touches : chaque doigt suivi séparément (pointerId) → plusieurs joueurs peuvent toucher en même temps */
const TPTR = new Map();
/* Un seul écouteur pour toutes les consoles : plusieurs doigts peuvent jouer en même temps */
function touchBind() {
  const g = $('g-players');
  if (g.__tb) return;
  g.__tb = true;
  g.addEventListener('pointerdown', (e) => {
    if (!GAME || !GAME.touch) return;
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    e.preventDefault();
    TPTR.set(e.pointerId, b);
    b.classList.add('press');
  }); // preventDefault : un toucher sur un bouton ne vole pas le clavier de celui qui écrit
  const up = (e) => {
    const b = TPTR.get(e.pointerId);
    if (!b) return;
    TPTR.delete(e.pointerId);
    b.classList.remove('press');
    if (e.type !== 'pointerup') return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && b.contains(el)) touchAct(b);
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  g.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.classList.contains('tfin')) return;
    const c = GAME && GAME.cur;
    if (!c || !c.tp) return;
    const tp = c.tp[+t.dataset.i];
    if (!tp || tp.locked) return;
    tp[t.dataset.f + 'Txt'] = t.value;
  });
  g.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!t.classList || !t.classList.contains('tfin')) return;
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      const all = [...t.closest('.tc').querySelectorAll('.tfin:not([disabled])')],
        k = all.indexOf(t);
      if (k < all.length - 1) all[k + 1].focus();
      else {
        t.blur();
        touchLock(+t.dataset.i);
      }
    }
    if (e.key === 'Escape') t.blur();
  });
  g.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!t.classList || !t.classList.contains('tfin')) return;
    g.querySelectorAll('.tc.kbd').forEach((x) => x.classList.remove('kbd'));
    t.closest('.tc').classList.add('kbd');
  });
  g.addEventListener('focusout', (e) => {
    const t = e.target;
    if (t.classList && t.classList.contains('tfin'))
      setTimeout(() => {
        const a = document.activeElement;
        if (!a || !a.classList || !a.classList.contains('tfin'))
          g.querySelectorAll('.tc.kbd').forEach((x) => x.classList.remove('kbd'));
      }, 0);
  });
}
/* Un joueur touche sa console */
function touchAct(b) {
  const c = GAME && GAME.cur;
  const act = b.dataset.act,
    i = +b.dataset.i;
  if (!c || c.state !== 'listen' || !c.tp) return;
  const tp = c.tp[i];
  if (tp.locked) return;
  if (act === 'slot') {
    const k = +b.dataset.k;
    tp.slot = tp.slot === k ? null : k;
    fxSound('top');
  } else if (act === 'artist') {
    const j = +b.dataset.j;
    tp.artist = tp.artist === j ? null : j;
  } else if (act === 'title') {
    const j = +b.dataset.j;
    tp.title = tp.title === j ? null : j;
  } else if (act === 'lock') {
    return touchLock(i);
  }
  renderTouchOne(i);
  /* Facile : les 3 choix faits (place + artiste + titre) → validé automatiquement (0,7 s pour changer d'avis) */
  clearTimeout(tp.autoT);
  if (!c.write && tp.slot != null && tp.artist != null && tp.title != null) {
    const btn = document.querySelector(`#g-players .tc[data-i="${i}"] .tc-lock`);
    if (btn) btn.textContent = '✓ Validation…';
    tp.autoT = setTimeout(() => {
      if (
        GAME &&
        GAME.cur === c &&
        c.state === 'listen' &&
        !tp.locked &&
        tp.slot != null &&
        tp.artist != null &&
        tp.title != null
      )
        touchLock(i);
    }, 700);
  }
}
/* Un joueur valide ses choix */
function touchLock(i) {
  const c = GAME.cur,
    tp = c && c.tp && c.tp[i];
  if (!tp || tp.locked || tp.slot == null || c.state !== 'listen') return;
  tp.locked = true;
  tp.rank = ++c.lockN;
  tp.at = Date.now();
  fxSound('top');
  if (c.lockN === 1 && GAME.st.timer > 0) startCountdown(GAME.st.timer);
  renderTouchOne(i);
  if (c.tp.every((t) => t.locked)) {
    stopCountdown();
    goReveal();
  }
}
/* Compte les points de la manche → c.tres[i] = {slotOk, artistOk, titleOk, core, pts, …} */
function touchJudge(c) {
  const y = c.s.year;
  c.tres = c.tp.map((tp, i) => {
    let slotOk = false;
    if (tp.slot != null) {
      const [a, b] = slotRange(i, tp.slot);
      slotOk = y >= a && y <= b;
    }
    const lev = tp.lev;
    let artistOk, titleOk;
    if (!c.write) {
      artistOk = tp.artist === 0;
      titleOk = tp.title === 0;
    } else {
      const r = judgeAnswer({ year: '', artist: tp.artistTxt, title: tp.titleTxt }, c.s, 1);
      artistOk = !!r.artist || (c.guests || []).some((a) => judgeText(tp.artistTxt, a, 'artist'));
      titleOk = !!r.title;
    } // tolérant aux fautes ; artiste tapé dans le titre accepté
    const good = (slotOk ? 1 : 0) + (artistOk ? 1 : 0) + (titleOk ? 1 : 0),
      val = good; // une bonne réponse vaut autant pour tous
    return {
      where: tp.slot != null ? slotLabel(i, tp.slot) : '',
      slotOk,
      artistOk,
      titleOk,
      lev,
      base: good,
      val,
      rank: tp.locked ? tp.rank : 0,
      bonus: 0,
      pts: 0,
    };
  });
  const fast = c.tres
    .map((r, i) => ({ r, i }))
    .filter((o) => o.r.rank > 0 && o.r.base >= 2)
    .sort((a, b) => a.r.rank - b.r.rank)[0];
  if (GAME.phone) return phoneScore(c);
  if (fast) fast.r.bonus = 0.5;
  c.tres.forEach((r, i) => {
    r.pts = (r.val + r.bonus) * GAME.hcap[i];
  });
}
/* Texte du bouton « révéler » */
function touchRevealLabel() {
  const b = $('btn-reveal');
  if (b) b.textContent = GAME && GAME.touch ? '✓ Révéler et compter les points' : 'Révéler maintenant';
}
/* Résumé de la manche sous la carte */
function touchRenderSummary() {
  const c = GAME.cur,
    R = c.tres,
    win = R.map((r, i) => (r.slotOk ? i : -1)).filter((i) => i >= 0);
  const pts = R.map((r, i) => `${esc(GAME.players[i].name)} <b style="color:var(--acc)">+${fmt(r.pts)}</b>`).join(
    ' · ',
  );
  if (GAME.phone) phoneVerdict(c);
  else
    $('rv-verdict').innerHTML =
      (win.length
        ? `🃏 Carte bien placée par <b>${win.map((i) => esc(GAME.players[i].name)).join(', ')}</b>`
        : "Personne n'a bien placé la carte.") +
      `<div class="small" style="margin-top:4px">Points comptés : ${pts}</div>`;
  $('rv-rows').innerHTML = R.map(
    (
      r,
      i,
    ) => `<div class="arow${r.slotOk ? ' win' : ''}"><div class="n">${r.rank || '–'}</div><div><div class="who">${esc(GAME.players[i].name)} <span class="pts" style="color:var(--acc)">+${fmt(r.pts)}</span>${r.bonus ? ' ⚡' : ''}</div>
    <div class="marks"><span class="mk ${r.slotOk ? 'ok' : 'ko'}">${r.slotOk ? '✔' : '✘'} ${c.tp[i].slot != null ? esc(slotLabel(i, c.tp[i].slot)) : 'pas placée'}</span><span class="mk ${r.artistOk ? 'ok' : 'ko'}">${r.artistOk ? '✔' : '✘'} ${c.tp[i].artist != null ? esc(c.opts.artists[c.tp[i].artist]) : 'artiste ?'}</span><span class="mk ${r.titleOk ? 'ok' : 'ko'}">${r.titleOk ? '✔' : '✘'} ${c.tp[i].title != null ? esc(c.opts.titles[c.tp[i].title]) : 'titre ?'}</span></div></div></div>`,
  ).join('');
  $('rv-hint').classList.add('hidden');
  $('btn-do-reveal').classList.add('hidden');
  $('btn-next').classList.remove('hidden');
  $('btn-badver').classList.toggle('hidden', !c.track);
  if (NX) showNext();
  else $('btn-next').textContent = nextLabel();
}
/* Ajoute les points et les cartes, une seule fois par manche */
function touchCommit(c) {
  if (c.applied) return c.applied; // déjà compté à la révélation
  const names = [];
  c.tres.forEach((r, i) => {
    GAME.scores[i] += r.pts;
    const b = GAME.byField[i];
    b.year += r.slotOk ? 1 : 0;
    b.artist += r.artistOk ? 1 : 0;
    b.title += r.titleOk ? 1 : 0;
    if (r.slotOk) {
      GAME.cards[i].push({ year: c.s.year, artist: c.s.artist, title: c.s.title });
      names.push(GAME.players[i].name);
    }
  });
  if (GAME.phone) phoneStats(c);
  lvAfter(c);
  statRound(
    c,
    c.tres.map((r) => [r.slotOk ? 1 : 0, r.artistOk ? 1 : 0, r.titleOk ? 1 : 0]),
  );
  c.applied = {
    label: names.length ? names.join(', ') : '—',
    any: names.length > 0,
    pts: c.tres.reduce((a, r) => a + r.pts, 0),
  };
  return c.applied;
}
