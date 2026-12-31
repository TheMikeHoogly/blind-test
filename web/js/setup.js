/* =====================================================================
   RÉGLAGES : joueurs « sur cet écran », options de la partie, aperçu de l'équilibre.
   ===================================================================== */
document.getElementById('langs').innerHTML = langBar();
const $ = (id) => document.getElementById(id);
/* Texte → HTML sans danger */
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
let toastTimer;
/* Message bref en bas de l'écran ; actions : [[libellé, fonction], …] */
function toast(html, actions) {
  const t = $('toast');
  t.innerHTML = '<span>' + html + '</span>';
  t.classList.remove('hidden');
  (actions || []).forEach(([label, fn]) => {
    const b = document.createElement('button');
    b.className = 'btn-s';
    b.textContent = label;
    b.onclick = () => {
      t.classList.add('hidden');
      fn();
    };
    t.appendChild(b);
  });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), actions ? 7000 : 4500);
}

const CONT_ORDER = ['Europe', 'Afrique', 'Amériques', 'Asie', 'Océanie', 'Autre'];
/* Liste déroulante des lieux de vie, par continent */
const COUNTRY_OPTS = CONT_ORDER.map(
  (c) =>
    `<optgroup label="${c}">` +
    Object.entries(REGIONS)
      .filter(([k, v]) => v.cont === c)
      .sort((a, b) => a[1].label.localeCompare(b[1].label, 'fr'))
      .map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`)
      .join('') +
    '</optgroup>',
).join('');
let PLAYERS = []; // {name, age, res:[{c,from,to}]}

/* Fiche vide d'un joueur « sur cet écran » */
function defaultPlayer(i) {
  return { name: 'Joueur ' + (i + 1), age: '', res: [{ c: 'CH-R', from: '', to: '' }] };
}
/* Boutons des genres préférés, numérotés dans l'ordre choisi */
function genreChips(p) {
  const r = p.genres || [];
  return (
    GENRES.map(([k, lab]) => {
      const i = r.indexOf(k);
      return `<button class="btn-s gchip${i >= 0 ? ' on' : ''}" data-g="${k}">${i >= 0 ? `<b>${i + 1}</b>` : ''}${esc(lab)}</button>`;
    }).join('') +
    (r.length ? `<button class="btn-s gchip" data-g="_clear" title="Effacer le classement">✕ effacer</button>` : '')
  );
}
/* Dessine les fiches des joueurs « sur cet écran » */
function renderPlayers() {
  const n = Math.max(1, Math.min(8, parseInt($('nb-players').value, 10) || 1));
  while (PLAYERS.length < n) PLAYERS.push(defaultPlayer(PLAYERS.length));
  PLAYERS.length = n;
  $('players').innerHTML = PLAYERS.map(
    (p, i) => `
   <div class="player-card" data-i="${i}">
     <div class="row">
       <input class="p-name" value="${esc(p.name)}" style="font-weight:700;width:200px" aria-label="Nom">
       <label>Âge</label><input type="number" class="p-age" min="5" max="99" value="${esc(p.age)}" placeholder="ans">
       <label>Niveau</label><select class="p-level" title="Le niveau règle le nombre de propositions">${['auto', ...LVK].map((l) => `<option value="${l}">${l === 'auto' ? "✨ Auto (s'adapte)" : LVI[l].ic + ' ' + LVI[l].l + ' : ' + LVI[l].n + ' propositions'}</option>`).join('')}</select>
       <span class="small">Touche de buzz : <b>${i + 1}</b></span>
     </div>
     <div class="small" style="margin-top:8px">Pays où il/elle a vécu :</div>
     ${p.res
       .map(
         (r, j) => `
       <div class="res-row" data-j="${j}">
         <select class="r-c">${COUNTRY_OPTS}</select>
         <input type="number" class="r-from" style="width:120px" placeholder="${j === 0 ? 'dès naissance' : 'de (année)'}" value="${esc(r.from)}">
         <div class="to-wrap"><input type="number" class="r-to" placeholder="à (vide = auj.)" value="${esc(r.to)}" style="width:130px"></div>
         <button class="btn-s r-del" title="Supprimer" ${p.res.length < 2 ? 'disabled' : ''}>✕</button>
       </div>`,
       )
       .join('')}
     <button class="btn-s r-add">+ Ajouter un pays</button>
     <div class="small" style="margin-top:10px">Genres préférés — cliquez dans l'ordre (1 = préféré), recliquez pour retirer ; facultatif :</div>
     <div class="gchips">${genreChips(p)}</div>
   </div>`,
  ).join('');
  document.querySelectorAll('.player-card').forEach((card) => {
    const i = +card.dataset.i,
      p = PLAYERS[i];
    card.querySelectorAll('.res-row').forEach((row) => {
      row.querySelector('.r-c').value = p.res[+row.dataset.j].c;
    });
    card.querySelector('.p-level').value = lvNorm(p.level);
    card.addEventListener('input', (e) => readCard(card));
    card.addEventListener('change', (e) => readCard(card));
    card.querySelector('.r-add').onclick = () => {
      readCard(card);
      const last = p.res[p.res.length - 1];
      p.res.push({ c: last.c, from: last.to || '', to: '' });
      if (!last.to) last.to = '';
      renderPlayers();
    };
    card.querySelector('.gchips').onclick = (e) => {
      const b = e.target.closest('.gchip');
      if (!b) return;
      const g = b.dataset.g;
      p.genres = p.genres || [];
      if (g === '_clear') p.genres = [];
      else {
        const k = p.genres.indexOf(g);
        if (k >= 0) p.genres.splice(k, 1);
        else p.genres.push(g);
      }
      card.querySelector('.gchips').innerHTML = genreChips(p);
      saveSetup();
      updateAnalysis();
    };
    card.querySelectorAll('.r-del').forEach(
      (b) =>
        (b.onclick = () => {
          readCard(card);
          p.res.splice(+b.closest('.res-row').dataset.j, 1);
          renderPlayers();
        }),
    );
  });
  updateAnalysis();
}
/* Lit une fiche et enregistre */
function readCard(card) {
  const p = PLAYERS[+card.dataset.i];
  p.name = card.querySelector('.p-name').value.trim() || 'Joueur ' + (+card.dataset.i + 1);
  p.age = card.querySelector('.p-age').value;
  p.level = card.querySelector('.p-level').value;
  card.querySelectorAll('.res-row').forEach((row) => {
    const r = p.res[+row.dataset.j];
    r.c = row.querySelector('.r-c').value;
    r.from = row.querySelector('.r-from').value;
    r.to = row.querySelector('.r-to').value;
  });
  saveSetup();
  updateAnalysis();
}
/* Convertit la saisie en joueurs « calculables », avec messages d'erreur */
function buildPlayers() {
  if (phoneMode()) {
    const l = netPlayers();
    return { players: l, errs: l.length ? [] : ['Aucun joueur : scannez le QR code avec un téléphone.'] };
  }
  const errs = [],
    out = [];
  PLAYERS.forEach((p, i) => {
    const age = parseInt(p.age, 10);
    if (!(age >= 5 && age <= 99)) {
      errs.push(`${p.name} : âge manquant.`);
      return;
    }
    const birth = NOW - age;
    const res = p.res.map((r, j) => {
      let from = parseInt(r.from, 10),
        to = r.to === '' ? null : parseInt(r.to, 10);
      if (!from) from = j === 0 ? birth : NaN;
      return { c: r.c, from, to };
    });
    res.forEach((r, j) => {
      if (isNaN(r.from)) errs.push(`${p.name} : année de début manquante (pays ${j + 1}).`);
      else if (r.to != null && r.to < r.from) errs.push(`${p.name} : période ${j + 1} à l'envers.`);
      else if (r.from < birth - 1) errs.push(`${p.name} : période ${j + 1} commence avant la naissance (${birth}).`);
    });
    out.push({
      name: p.name,
      birth,
      res,
      level: lvNorm(p.level),
      genres: (p.genres || []).filter((g) => GENRE_KEYS.includes(g)),
    });
  });
  return { players: out, errs };
}
/* Catalogue complet, avec les chansons ajoutées par l'utilisateur */
function allSongs() {
  const base = parseSongs(SONGS_RAW).concat(parseClassic(CLASSIC_RAW));
  const custom = parseSongs($('custom-csv').value || '');
  const ids = new Set(base.map((s) => s.id));
  return base.concat(custom.filter((s) => !ids.has(s.id)));
}
/* Réglages de la partie, lus dans la page (voir les #set-… de host.html) */
function settings() {
  return {
    src: $('set-src').value,
    n: parseInt($('set-n').value, 10) || 10,
    tol: +$('set-tol').value,
    start: $('set-start').value,
    fair: +$('set-fair').value,
    timer: +$('set-timer').value,
    entry: $('set-entry').value,
    end: $('set-end').value,
    auto: +$('set-auto').value,
    listen: +$('set-listen').value,
    norepeat: $('set-norepeat').value === '1',
    mode: $('set-mode').value,
    herit: +$('set-herit').value,
    lang: +$('set-lang').value,
    taste: +$('set-taste').value,
    kara: $('set-kara').value,
    defi: $('set-defi').value === '1',
    play: $('set-play').value,
    stop: $('set-stop').value,
    stop2: $('set-stop').value,
    input: $('set-input').value,
    malus: +$('set-malus').value,
    last2: +$('set-last2').value,
    phoneMig: NET.on || (lsGet('bt_setup', {}).set || {}).phoneMig ? 1 : 0,
    fx: $('set-fx').value,
    visu: $('set-visu').value,
    visusrc: $('set-visusrc').value,
    mixMig: 1,
    catchup: +$('set-catchup').value,
    bonus: +$('set-bonus').value,
  };
}
/* Joueurs et réglages gardés d'une partie à l'autre (localStorage) */
function saveSetup() {
  lsSet('bt_setup', { players: PLAYERS, nb: $('nb-players').value, set: settings(), csv: $('custom-csv').value });
}
/* Relit joueurs et réglages, y compris ceux des anciennes versions */
function loadSetup() {
  const s = lsGet('bt_setup', null);
  if (!s) return;
  PLAYERS = s.players || [];
  $('nb-players').value = s.nb || PLAYERS.length || 2;
  $('custom-csv').value = s.csv || '';
  if (s.set) {
    if (s.set.src) $('set-src').value = s.set.src;
    if (s.set.visusrc === 'mic' && !s.set.src) s.set.visusrc = 'auto';
    $('set-n').value = s.set.n;
    $('set-tol').value = s.set.tol;
    $('set-start').value = s.set.start;
    $('set-fair').value = s.set.fair;
    if (s.set.timer != null) $('set-timer').value = String(s.set.timer);
    if (s.set.entry) $('set-entry').value = s.set.entry;
    if (s.set.end) $('set-end').value = s.set.end;
    if (s.set.auto != null) $('set-auto').value = String(s.set.auto);
    if (s.set.listen != null) $('set-listen').value = String(s.set.listen);
    $('set-norepeat').value = s.set.norepeat ? '1' : '0';
    if (s.set.mode) $('set-mode').value = s.set.mode;
    if (s.set.herit != null)
      $('set-herit').value = String(Math.min(0.2, s.set.herit) >= 0.15 ? 0.2 : s.set.herit > 0 ? 0.1 : 0);
    if (s.set.lang != null) $('set-lang').value = String({ 0.6: 0.7, 0.8: 0.9 }[s.set.lang] ?? s.set.lang);
    if (s.set.taste != null) $('set-taste').value = String(s.set.taste);
    if (s.set.kara != null) $('set-kara').value = String(s.set.kara) === '0' ? '0' : 'kara';
    $('set-defi').value = s.set.defi === true ? '1' : '0';
    if (s.set.play) $('set-play').value = s.set.play;
    if (s.set.stop2 != null) $('set-stop').value = String(s.set.stop2);
    if (s.set.input) $('set-input').value = s.set.input;
    if (s.set.malus != null) $('set-malus').value = String(s.set.malus);
    if (s.set.last2 != null) $('set-last2').value = String(s.set.last2);
    if (s.set.fx != null) $('set-fx').value = String(s.set.fx);
    if (s.set.visu) $('set-visu').value = s.set.visu;
    if (s.set.visusrc) $('set-visusrc').value = s.set.visusrc === 'display' && !s.set.mixMig ? 'mix' : s.set.visusrc;
    /* 03.12.2026 : « son de cet appareil » devient « musique + micro » une fois */ if (s.set.catchup != null)
      $('set-catchup').value = String(s.set.catchup);
    $('set-bonus').value = String(+s.set.bonus || 0);
  }
}

/* Aperçu avant de jouer : stratégie, équilibre attendu, langues, genres et décennies d'une partie simulée */
function updateAnalysis() {
  const { players, errs } = buildPlayers();
  const box = $('analysis');
  if (errs.length) {
    $('an-sum').textContent = '';
    const h = '<span class="wa">À compléter :</span><br>' + errs.map(esc).join('<br>');
    if (box.innerHTML !== h) box.innerHTML = h;
    return;
  }
  const st = settings(),
    songs = allSongs();
  TASTE.w = st.taste;
  const sim = simulateGame(players, songs, st.n, st.fair, st.mode, st.herit, st.lang),
    an = sim.an;
  const cy = commonYears(players);
  const ranges = [];
  cy.forEach((y) => {
    const l = ranges[ranges.length - 1];
    if (l && l[1] === y - 1) l[1] = y;
    else ranges.push([y, y]);
  });
  const lab = (c) => (REGIONS[c] ? REGIONS[c].label : c);
  let html = `<div>Écart d'âge : <b>${an.gap} ans</b> · Pays en commun : <b>${an.shared.length ? an.shared.map(lab).map(esc).join(', ') : 'aucun'}</b></div>`;
  html += `<div>Période où tous avaient 10–40 ans : <b>${ranges.length ? ranges.map((r) => (r[0] === r[1] ? r[0] : r[0] + '–' + r[1])).join(', ') : 'aucune'}</b></div>`;
  html += `<div style="margin-top:6px">Chansons connues de tous : <b>${an.common.length}</b> sur ${songs.length}. `;
  if (an.mode === 'commun')
    html += `Stratégie : <b class="ok">chansons communes</b> — chaque chanson est équitable à elle seule.`;
  else
    html += `Stratégie : <b class="wa">chacun son tour</b> — peu de vécu commun, donc chaque chanson peut avantager quelqu'un, mais la partie alterne pour que chacun ait autant de « ses » chansons.`;
  html += `</div>`;
  const EE = st.bonus === 1 ? sim.EB : st.bonus === 2 ? sim.EH : sim.E,
    mxE = Math.max(0.01, ...EE),
    sumE = EE.reduce((a, b) => a + b, 0) || 1;
  html += `<div style="margin-top:8px">Part des points attendue sur une partie simulée de ${sim.picks.length} chansons${st.bonus === 1 ? ' (avec points pondérés)' : st.bonus === 2 ? ' (avec handicaps)' : ''}, avant rattrapage :</div>`;
  html += players
    .map(
      (p, i) =>
        `<div class="fam"><span>${esc(p.name)} (${an.ages[i]} ans)${st.bonus === 2 && sim.H[i] > 1 ? ' ×' + String(sim.H[i]).replace('.', ',') : ''}</span><div class="bar"><i style="width:${Math.round((EE[i] / mxE) * 100)}%"></i></div><span>${Math.round((EE[i] / sumE) * 100)}%</span></div>`,
    )
    .join('');
  const imb = imbalance(EE);
  $('an-sum').innerHTML =
    players.length < 2
      ? ''
      : imb <= 0.15
        ? '— <b class="ok">très équilibrée</b>'
        : imb <= 0.35
          ? '— <b class="ok">équilibrée</b>'
          : '— <b class="wa">écart important entre joueurs</b>';
  if (imb > 0.35)
    html += `<div class="wa" style="margin-top:4px">Déséquilibre résiduel : le vécu musical est trop différent pour être compensé par le seul choix des chansons.${st.bonus === 2 ? '' : ' Choisissez « handicap par joueur » dans Points.'}${st.catchup ? ' Le rattrapage aidera en cours de partie.' : ''}</div>`;
  const LN = {
    fr: 'français',
    en: 'anglais',
    de: 'allemand',
    it: 'italien',
    es: 'espagnol',
    pt: 'portugais',
    nl: 'néerlandais',
    in: 'classique',
    xx: 'autres',
  };
  const lc = {};
  sim.picks.forEach((x) => {
    lc[x.s.lang] = (lc[x.s.lang] || 0) + 1;
  });
  html += `<div style="margin-top:6px">Langues de la partie simulée : <b>${Object.entries(lc)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => LN[k] + ' ' + v)
    .join(' · ')}</b></div>`;
  {
    const GL = Object.fromEntries(GENRES),
      gc = {};
    sim.picks.forEach((x) => {
      gc[x.s.genre] = (gc[x.s.genre] || 0) + 1;
    });
    html += `<div style="margin-top:6px">Genres de la partie simulée : <b>${Object.entries(gc)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => esc(GL[k] || k) + ' ' + v)
      .join(
        ' · ',
      )}</b>${players.some((p) => p.genres.length) ? '' : ' <span class="small">(classez vos genres préférés dans les fiches joueurs)</span>'}</div>`;
  }
  {
    const np = sim.picks.filter((x) => x.prime > 0).length,
      na = sim.picks.filter((x) => x.prime === players.length).length;
    html += `<div style="margin-top:6px">Meilleure période des joueurs (${PRIME_AGE[0]}–${PRIME_AGE[1]} ans) : <b class="${np / Math.max(1, sim.picks.length) >= 0.75 ? 'ok' : 'wa'}">${np} sur ${sim.picks.length}</b> chansons${players.length > 1 ? ` (dont ${na} dans celle de tous)` : ''}.</div>`;
  }
  const nOld = sim.picks.filter((x) => x.old).length,
    cutoff = Math.min(...players.map((p) => p.birth)) + 8;
  html += `<div style="margin-top:6px">Culture générale : <b>${nOld}</b> chanson${nOld > 1 ? 's' : ''} sur ${sim.picks.length} sortie${nOld > 1 ? 's' : ''} avant ${cutoff} (avant que le plus âgé ait 8 ans) — des classiques que chacun a entendus par ses parents, la radio, les films ou la pub.</div>`;
  const dec = {};
  sim.picks.forEach((x) => {
    const d = Math.floor(x.s.year / 10) * 10;
    dec[d] = (dec[d] || 0) + 1;
  });
  const decs = Object.keys(dec).map(Number).sort();
  const mx = Math.max(1, ...Object.values(dec));
  if (decs.length)
    html +=
      '<div class="small" style="margin-top:8px">Décennies de la partie simulée :</div><div class="hist">' +
      decs
        .map(
          (d) =>
            `<div style="height:${Math.round((dec[d] / mx) * 100)}%" title="${dec[d]} chansons"><span>${decLab(d)}</span></div>`,
        )
        .join('') +
      '</div><div style="height:22px"></div>';
  if (st.play !== 'classic' && !phoneMode()) {
    const mx = touchMax(),
      on = touchWanted(st, players.length);
    html += `<div style="margin-top:6px">Façon de jouer : <b>${on ? '👆 tous en même temps, une console par joueur' : 'TOP + réponses écrites'}</b>${on ? ` (jusqu'à ${mx} joueurs sur cet écran)` : st.play === 'touch' || isTouchScreen() ? ` <span class="wa">(écran : ${mx} consoles max)</span>` : ' (écran non tactile détecté)'}.</div>`;
  }
  if (sim.picks.length < st.n)
    html += `<div class="wa">Seulement ${sim.picks.length} chansons adaptées à ce groupe : ajoutez des chansons (CSV) ou choisissez moins de chansons.</div>`;
  if (box.innerHTML !== html) box.innerHTML = html;
}

/* Source de musique choisie : note explicative et bloc de réglages du greffon éventuel */
function applySource() {
  if (!$('set-src').value) $('set-src').value = 'deezer'; // réglage d'une ancienne version
  MUSIC.src = $('set-src').value;
  const pv = isPreviewSrc();
  $('full-block').classList.toggle('hidden', pv);
  $('btn-test-preview').classList.toggle('hidden', !pv);
  $('src-note').innerHTML = pv
    ? 'Extraits de 30 s choisis par Deezer (en général le refrain) : aucun compte, aucun abonnement, rien à installer. La visualisation analyse directement la musique.'
    : FULL.note;
  $('set-start').disabled = pv;
  $('set-start').title = pv ? 'Sans objet avec les extraits de 30 s' : '';
}
