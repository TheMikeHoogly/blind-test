/* =====================================================================
   CONSOLE DU TÉLÉPHONE. Elle affiche l'état reçu de l'écran du jeu (ST) et renvoie les choix du joueur (SEL) ;
   elle ne connaît ni la solution ni les points avant la révélation.
   ===================================================================== */
/* Listes préparées par tools/build.py : lieux, genres */
const DATA = /*__DATA__*/ {};
const $ = (id) => document.getElementById(id);
/* Texte → HTML sans danger */
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/* Nombre à la française : 2,5 */
const fmt = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
const NOW = new Date().getFullYear();
/* Teinte de chaque décennie (comme sur l'écran du jeu) */
const decHue = (y) =>
  y < 1900
    ? 45
    : ({ 1940: 28, 1950: 12, 1960: 330, 1970: 32, 1980: 300, 1990: 200, 2000: 160, 2010: 255, 2020: 350 }[
        Math.floor(y / 10) * 10
      ] ?? 220);
const AVATARS = /*__AVATARS__*/ [],
  EMOS = /*__EMOS__*/ [];
/* Nombre avec son signe */
const sgn = (x) => (x < 0 ? '−' : '+') + fmt(Math.abs(x));
/* Profil gardé sur le téléphone */
const KEY = 'bt_moi';
let ME = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
})();
/* Enregistre le profil */
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(ME));
  } catch (e) {}
}
ME.p = Object.assign(
  {
    name: '',
    d: '',
    m: '',
    y: '',
    res: [{ c: 'CH-R', from: '', to: '' }],
    genres: [],
    level: 'auto',
    av: AVATARS[Math.floor(Math.random() * AVATARS.length)],
  },
  ME.p || {},
);

if (!/^[a-z0-9]{8,32}$/.test(ME.uid || '')) {
  ME.uid = [...Array(3)].map(() => Math.random().toString(36).slice(2, 8).padEnd(6, '0')).join('');
  save();
} // reconnaît ce téléphone d'une soirée à l'autre, pour les statistiques

let NS = null;
/* Empêche l'écran de s'éteindre pendant la partie */
function awake() {
  try {
    if (!NS) NS = new NoSleep();
    const r = NS.enable();
    if (r && r.catch) r.catch(() => {});
  } catch (e) {}
} // évite que l'écran s'éteigne pendant la partie
document.addEventListener('click', () => {
  if (ME.id && !(NS && NS.isEnabled)) awake();
});
/* Vibration, si le téléphone sait le faire */
function buzz(p) {
  try {
    navigator.vibrate && navigator.vibrate(p);
  } catch (e) {}
}

/* ================= Profil ================= */
let FORM = null; // brouillon en cours de saisie, sinon null
const LVI = /*__LVI__*/ {},
  LVK = ['auto', ...Object.keys(LVI)];
/* Nom, aide et description des niveaux */
const lvName = (k) => (k === 'auto' ? '✨ Auto' : LVI[k].ic + ' ' + LVI[k].l);
if (!LVK.includes(ME.p.level)) ME.p.level = 'auto';
const HINTS = {
  dec: 'la 1re lettre de chaque mot',
  fac: 'la 1re lettre',
  moy: 'la longueur des mots',
  mel: 'aucun indice',
};
const lvHelp = (k) =>
  ST && ST.write ? HINTS[k] : LVI[k].n + ' propositions' + (k === 'mel' ? ' qui se ressemblent' : '');
const lvText = (k) =>
  k === 'auto'
    ? `S'adapte à tes réponses et au classement.${ST && ST.eff ? ` En ce moment : ${lvName(ST.eff)}, ${ST.write ? lvHelp(ST.eff) : ST.np + ' propositions'}.` : ''}`
    : `${lvHelp(k)[0].toUpperCase() + lvHelp(k).slice(1)}.`;
/* Parcours : des étapes dans l'ordre, chacune « à partir de telle année » ; la fin d'une étape est le début de la suivante */
function steps(f) {
  const r = f.res.map((x, j) => ({ c: x.c, from: j ? x.from : '' }));
  return [r[0], ...r.slice(1).sort((a, b) => (+a.from || 9999) - (+b.from || 9999))];
}
/* Résumé du parcours : « Suisse → Bolivie (1990) · 2 genres » */
function profileSummary(f) {
  const g = f.genres.length;
  return `${steps(f)
    .map((r, j) => (DATA.regions[r.c] || [''])[0] + (j ? ` (${r.from || '?'})` : ''))
    .join(' → ')} · ${g ? g + ' genre' + (g > 1 ? 's' : '') : 'aucun genre choisi'}`;
}
/* Étape 1 : prénom et date de naissance */
function showForm(msg) {
  if (!FORM) FORM = JSON.parse(JSON.stringify(ME.p));
  const f = FORM,
    edit = !!ME.id;
  $('app').innerHTML = `
  ${langBar()}<h1>🎧 Blind Test</h1><p class="mut">${edit ? 'Ton profil' : "Ton prénom, ta date de naissance, et c'est parti !"}</p>
  <div class="card">
    <label for="f-name" style="margin-top:0">Prénom</label><input id="f-name" maxlength="18" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" value="${esc(f.name)}">
    <label id="l-dob">Date de naissance</label>
    <div class="dob" role="group" aria-labelledby="l-dob"><input id="f-d" aria-label="Jour" inputmode="numeric" maxlength="2" placeholder="JJ" value="${esc(f.d)}"><input id="f-m" aria-label="Mois" inputmode="numeric" maxlength="2" placeholder="MM" value="${esc(f.m)}"><input id="f-y" aria-label="Année" inputmode="numeric" maxlength="4" placeholder="AAAA" value="${esc(f.y)}"></div>
    <label>Ton personnage</label><div class="avs" id="f-av"></div>
  </div>
  <div class="err" id="f-err" role="alert">${esc(msg || '')}</div>
  <button class="big" id="f-ok">${edit ? 'Enregistrer' : 'Rejoindre la partie'}</button>
  ${edit ? `<p class="mut" style="text-align:center">Version ${BTV.split('-')[0]}</p>` + '<button id="f-path" style="width:100%;margin-top:12px">🎯 Mon parcours musical</button><div style="display:flex;gap:10px;margin-top:12px"><button id="f-cancel" style="flex:1">Annuler</button><button id="f-leave" style="flex:1">Quitter la partie</button></div>' : ''}`;
  const av = () => {
    $('f-av').innerHTML = AVATARS.map(
      (a) =>
        `<button type="button" data-a="${a}" class="${f.av === a ? 'on' : ''}" aria-pressed="${f.av === a}">${a}</button>`,
    ).join('');
  };
  av();
  $('f-av').onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (b) {
      f.av = b.dataset.a;
      av();
    }
  };
  $('f-name').oninput = (e) => (f.name = e.target.value);
  const next = { 'f-d': 'f-m', 'f-m': 'f-y' };
  [
    ['f-d', 'd'],
    ['f-m', 'm'],
    ['f-y', 'y'],
  ].forEach(
    ([id, k]) =>
      ($(id).oninput = (e) => {
        e.target.value = e.target.value.replace(/\D/g, '');
        f[k] = e.target.value;
        if (next[id] && f[k].length === 2) $(next[id]).focus();
      }),
  );
  ['f-name', 'f-d', 'f-m', 'f-y'].forEach(
    (id, k, a) =>
      ($(id).onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (k < 3) $(a[k + 1]).focus();
          else submit();
        }
      }),
  );
  $('f-ok').onclick = submit;
  if (edit) {
    $('f-path').onclick = () => {
      FORM = null;
      showPath();
    };
    $('f-cancel').onclick = () => {
      FORM = null;
      draw(true);
    };
    $('f-leave').onclick = async () => {
      const o = { id: ME.id, key: ME.key };
      forget();
      try {
        await post('leave', o);
      } catch (e) {}
      showForm('Tu as quitté la partie.');
    };
  }
}
/* ---------- Parcours musical : où, quand, quels goûts, quel niveau ---------- */
function showPath(first, msg) {
  if (!FORM) {
    FORM = JSON.parse(JSON.stringify(ME.p));
    FORM.res = steps(FORM);
  }
  const f = FORM,
    y = +f.y;
  $('app').innerHTML = `<div class="dbl hidden" id="f-live">🎵 Une chanson est en cours !</div>
  <h1>🎯 Ton parcours musical</h1><p class="mut">On connaît surtout les tubes des endroits où l'on vivait à l'époque. Plus ton parcours est juste, plus le choix des chansons est équitable.</p>
  <div class="card"><b>📍 Où as-tu vécu ?</b>
    ${f.res.map((r, j) => `<div class="stp" data-j="${j}"><div class="stl">${j ? `<span>À partir de</span><input data-k="from" aria-label="Année d'arrivée" inputmode="numeric" maxlength="4" placeholder="année" value="${esc(r.from)}"><button type="button" data-del="${j}" aria-label="Retirer cette étape">✕</button>` : `<span>Dès ma naissance (${y})</span>`}</div><select data-k="c" aria-label="Lieu">${DATA.opts}</select></div>`).join('')}
    <button type="button" id="f-add" ${f.res.length > 7 ? 'disabled' : ''} style="width:100%">+ Ensuite, j'ai vécu ailleurs</button></div>
  <div class="card"><b>🎶 Tes genres préférés</b><p class="mut">Touche-les dans l'ordre, le préféré d'abord. Laisse vide si tu aimes de tout.</p><div class="chips" id="f-gen"></div></div>
  <div class="card"><b>🎚️ Ton niveau</b>${lvLocked() ? '<p class="mut">🔒 Bloqué pendant la partie : tu pourras le changer à la fin.</p>' : ''}<div class="levs" id="f-lev" style="margin-top:8px"></div></div>
  <div class="err" id="f-err" role="alert">${esc(msg || '')}</div>
  <button class="big" id="f-ok">Enregistrer mon parcours</button><button id="f-later" style="width:100%;margin-top:10px">${first ? 'Plus tard' : 'Annuler'}</button>`;
  liveNote();
  const gen = () =>
    ($('f-gen').innerHTML = DATA.genres
      .map(([k, l]) => {
        const i = f.genres.indexOf(k);
        return `<button type="button" data-g="${k}" class="${i >= 0 ? 'on' : ''}" aria-pressed="${i >= 0}">${i >= 0 ? i + 1 + '. ' : ''}${esc(l)}</button>`;
      })
      .join(''));
  const lev = () =>
    ($('f-lev').innerHTML = LVK.map(
      (k) =>
        `<button type="button" data-l="${k}" class="${f.level === k ? 'on' : ''}" aria-pressed="${f.level === k}" ${lvLocked() ? 'disabled' : ''}>${lvName(k)} <span class="mut">${k === 'auto' ? "conseillé, s'adapte à tes réponses" : lvHelp(k)}</span></button>`,
    ).join(''));
  gen();
  lev();
  $('f-gen').onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    const k = f.genres.indexOf(b.dataset.g);
    if (k >= 0) f.genres.splice(k, 1);
    else f.genres.push(b.dataset.g);
    gen();
  };
  $('f-lev').onclick = (e) => {
    const b = e.target.closest('[data-l]');
    if (b && !lvLocked()) {
      f.level = b.dataset.l;
      lev();
    }
  };
  document.querySelectorAll('.stp').forEach((row) => {
    const r = f.res[+row.dataset.j];
    row.querySelector('select').value = r.c;
    row.querySelectorAll('[data-k]').forEach(
      (x) =>
        (x.oninput = () => {
          if (x.dataset.k === 'from') x.value = x.value.replace(/\D/g, '');
          r[x.dataset.k] = x.value;
        }),
    );
  });
  document.querySelectorAll('[data-del]').forEach(
    (b) =>
      (b.onclick = () => {
        f.res.splice(+b.dataset.del, 1);
        showPath(first);
      }),
  );
  $('f-add').onclick = () => {
    f.res.push({ c: f.res[f.res.length - 1].c, from: '' });
    showPath(first);
    const l = [...document.querySelectorAll('.stp input')].pop();
    if (l) l.focus();
  };
  $('f-later').onclick = () => {
    FORM = null;
    draw(true);
  };
  $('f-ok').onclick = async () => {
    const bad = f.res.findIndex((r, j) => j && !(/^\d{4}$/.test(r.from) && +r.from >= y && +r.from <= NOW));
    if (bad > 0) {
      $('f-err').textContent = `Étape ${bad + 1} : écris une année entre ${y} et ${NOW}.`;
      document.querySelector(`.stp[data-j="${bad}"] input`).focus();
      return;
    }
    $('f-ok').disabled = true;
    const p = JSON.parse(JSON.stringify(f));
    p.res = steps(p);
    p.done = true;
    try {
      await join(p);
      ME.p = p;
      save();
      FORM = null;
      draw(true);
    } catch (e) {
      $('f-err').textContent = e.user || 'Le jeu ne répond pas. Réessaie.';
      $('f-ok').disabled = false;
    }
  };
  window.scrollTo(0, 0);
}
/* Niveau en un toucher : au salon et à la fin d'une partie. Pendant la partie il est bloqué (l'ordinateur ignore aussi tout changement) */
const lvLocked = () => !!(ST && ST.lk);
/* Choix du niveau (hors partie) */
function levBar() {
  return `<div class="card" id="lv"><b>🎚️ Mon niveau${ST && ST.phase === 'end' ? ' pour la prochaine partie' : ''}</b> <span class="mut" style="display:inline">🔒 fixé une fois la partie lancée</span><div class="lvb" role="group" aria-label="Mon niveau">${LVK.map((k) => `<button data-lv="${k}" class="${ME.p.level === k ? 'on' : ''}" aria-pressed="${ME.p.level === k}">${lvName(k)}</button>`).join('')}</div><p class="mut" style="margin-bottom:0">${lvText(ME.p.level)}</p></div>`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-lv]');
  if (!b || b.dataset.lv === ME.p.level || lvLocked()) return;
  const old = ME.p.level,
    show = () => {
      const x = $('lv');
      if (x) x.outerHTML = levBar();
    };
  ME.p.level = b.dataset.lv;
  show();
  buzz(30);
  try {
    await join();
    save();
  } catch (x) {
    ME.p.level = old;
    show();
    setDown(true);
  }
});
/* Statistiques personnelles */
function statCard() {
  const s = ST && ST.stats;
  if (!s) return '';
  const r = (a, b) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
  return `<details class="card" id="sc" ${ST.phase === 'end' ? 'open' : ''}><summary style="padding:0"><b>📊 Mes stats</b> <span class="mut" style="display:inline">${s.g} partie${s.g > 1 ? 's' : ''}${s.m ? ` · ${s.w} victoire${s.w > 1 ? 's' : ''}` : ''}</span></summary><div style="margin-top:8px">
  ${r('Points par chanson', s.pps.toFixed(1).replace('.', ','))}${r('📅 Années placées', s.y)}${r('🎤 Artistes trouvés', s.a)}${r('🎵 Titres trouvés', s.t)}${s.st ? r('✋ Stops réussis', `${s.ok} sur ${s.st}`) : ''}${s.best > 1 ? r('🔥 Meilleure série', s.best) : ''}${s.dec ? r('💪 Meilleure époque', `${esc(s.dec.l)} (${s.dec.p} %)`) : ''}${s.gen ? r('💪 Meilleur genre', `${esc(s.gen.l)} (${s.gen.p} %)`) : ''}
  ${s.vs.length ? `<p class="mut" style="margin:12px 0 2px">Face à face : qui termine devant</p>${s.vs.map((v) => r('Moi – ' + esc(v.n), `${v.a} – ${v.b}`)).join('')}` : ''}</div></details>`;
}
/* Prévient que la chanson joue pendant qu'on modifie son profil */
function liveNote() {
  const n = $('f-live');
  if (n) n.classList.toggle('hidden', !(ST && ST.phase === 'listen'));
}
/* Résumé du parcours, au salon */
function pathCard() {
  const k = ST && ST.fit;
  return `<div class="card" style="${ME.p.done ? '' : 'border:2px solid var(--acc2)'}"><b>🎯 Ton parcours musical</b><p class="mut">${esc(profileSummary(ME.p))}</p>${k && k.n ? `<p>Tu connais sans doute <b>${k.n}</b> chansons sur ${k.tot}, surtout de <b>${k.a} à ${k.b}</b>.</p>` : ''}<button id="b-path" style="width:100%;${ME.p.done ? '' : 'background:var(--acc2);font-weight:750'}">${ME.p.done ? 'Modifier' : 'Compléter : lieux, années, goûts'}</button></div>`;
}
document.addEventListener('click', (e) => {
  if (e.target.id === 'b-path') showPath();
  if (e.target.id === 'b-man') manualOpen();
  if (e.target.id === 'b-man-x') $('man').remove();
});
/* Le mode d'emploi par-dessus la console ; il survit aux mises à jour de l'écran */
function manualOpen() {
  const d = document.createElement('div');
  d.id = 'man';
  d.innerHTML = `<button id="b-man-x">Fermer</button><iframe title="Mode d'emploi" src="/manual/${LANG}#play"></iframe>`;
  document.body.appendChild(d);
}
/* Quitte la partie et oublie l'identité du téléphone */
function forget() {
  delete ME.id;
  delete ME.key;
  save();
  if (ES) ES.close();
  ES = null;
  ST = null;
  FORM = null;
}
/* Déjà venu ? L'ordinateur reconnaît le téléphone (adresse MAC), sinon la personne (prénom et année de naissance) */
async function knownAsk(body) {
  try {
    return (await post('known', body)).profile;
  } catch (e) {
    return null;
  }
}
/* Profil reconnu par le programme (téléphone déjà venu) */
function knownProfile(k) {
  const res = (Array.isArray(k.res) ? k.res : [])
    .filter((r) => r && DATA.regions[r.c])
    .map((r, j) => ({ c: r.c, from: j ? String(r.from || '') : '' }));
  return {
    name: String(k.name || '').slice(0, 18),
    d: '',
    m: '',
    y: String(k.birth || ''),
    seen: true,
    res: res.length ? res : [{ c: 'CH-R', from: '', to: '' }],
    genres: (Array.isArray(k.genres) ? k.genres : []).filter((g) => DATA.genres.some((x) => x[0] === g)),
    level: LVK.includes(k.level) ? k.level : 'auto',
    av: AVATARS.includes(k.av) ? k.av : AVATARS[0],
    done: !!k.done,
  };
}
/* Reprend l'identifiant connu, pour que les statistiques suivent */
const knownUid = (k) => {
  if (/^[a-z0-9]{8,32}$/.test(k.uid || '')) ME.uid = k.uid;
};
/* « Re-bonjour » : propose le profil reconnu */
async function hello() {
  const k = await knownAsk({});
  if (!k || ME.id || (FORM && (FORM.name || FORM.d))) return;
  const p = knownProfile(k);
  if (!p.name || !p.y) return;
  $('app').innerHTML =
    `<h1>🎧 Blind Test</h1><div class="card" style="text-align:center"><div style="font-size:3.4rem">${p.av}</div><h2 style="margin:6px 0">Re-bonjour ${esc(p.name)} !</h2><p class="mut">${esc(profileSummary(p))}</p></div>
    <div class="err" id="f-err" role="alert"></div><button class="big" id="k-yes">C'est moi, je joue !</button><button id="k-no" style="width:100%;margin-top:12px">Ce n'est pas moi</button>`;
  $('k-yes').onclick = async () => {
    awake();
    $('k-yes').disabled = true;
    const old = ME.uid;
    knownUid(k);
    try {
      await join(p);
      ME.p = p;
      save();
      FORM = null;
      if (!ES) connect();
      if (p.done) draw(true);
      else showPath(true);
    } catch (e) {
      ME.uid = old;
      $('f-err').textContent = e.user || 'Le jeu ne répond pas. Vérifie que tu es sur le même Wi-Fi.';
      $('k-yes').disabled = false;
    }
  };
  $('k-no').onclick = () => {
    knownAsk({ forget: true });
    FORM = null;
    showForm();
  };
}
/* Contrôle l'étape 1 → [champ, message] ou null */
function checkForm(f) {
  if (!f.name.trim()) return ['f-name', 'Écris ton prénom.'];
  const d = +f.d,
    m = +f.m,
    y = +f.y;
  if (f.seen && !f.d && !f.m && y >= NOW - 99 && y <= NOW - 4) return null; // reconnu : le jour et le mois ne sont jamais venus jusqu'à l'ordinateur
  if (!(d >= 1 && d <= 31)) return ['f-d', 'Vérifie le jour de naissance.'];
  if (!(m >= 1 && m <= 12)) return ['f-m', 'Vérifie le mois de naissance.'];
  if (!(y >= NOW - 99 && y <= NOW - 4)) return ['f-y', "Écris l'année de naissance en 4 chiffres."];
  if (new Date(y, m - 1, d).getDate() !== d) return ['f-d', "Cette date n'existe pas."];
  return null;
}
/* seule l'année de naissance part vers l'ordinateur ; le jour et le mois restent sur le téléphone */
const sendable = (p) => ({
  name: p.name.trim(),
  birth: +p.y,
  res: steps(p).map((r, j, a) => ({ c: r.c, from: j ? r.from : p.y, to: a[j + 1] ? a[j + 1].from : '' })),
  done: !!p.done,
  genres: p.genres,
  level: p.level,
  av: p.av,
  uid: ME.uid,
});
/* Valide l'étape 1 */
async function submit() {
  const f = FORM,
    bad = checkForm(f);
  if (bad) {
    $('f-err').textContent = bad[1];
    $(bad[0]).focus();
    return;
  }
  awake();
  $('f-ok').disabled = true;
  try {
    const p = JSON.parse(JSON.stringify(f));
    p.name = p.name.trim();
    if (!ME.id && !p.done) {
      const k = await knownAsk({ name: p.name, birth: +p.y });
      if (k) {
        const o = knownProfile(k);
        if (o.done) Object.assign(p, { res: o.res, genres: o.genres, level: o.level, av: o.av, done: true });
        knownUid(k);
      }
    }
    await join(p);
    ME.p = p;
    save();
    FORM = null;
    if (!ES) connect();
    if (p.done) draw(true);
    else showPath(true);
  } catch (e) {
    $('f-err').textContent = e.user || 'Le jeu ne répond pas. Vérifie que tu es sur le même Wi-Fi.';
    $('f-ok').disabled = false;
  }
}
/* POST JSON vers le programme, 6 s au plus */
async function post(path, body) {
  const c = new AbortController(),
    t = setTimeout(() => c.abort(), 6000);
  try {
    const r = await fetch('/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: c.signal,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(j.error || r.status);
      e.status = r.status;
      if (r.status === 409) e.user = j.error;
      throw e;
    }
    return j;
  } finally {
    clearTimeout(t);
  }
}
/* Rejoint la partie (ou met son profil à jour) */
async function join(p) {
  const j = await post('join', { id: ME.id || '', key: ME.key || '', profile: sendable(p || ME.p) });
  const nw = j.id !== ME.id;
  ME.id = j.id;
  ME.key = j.key;
  save();
  if (nw && ES) {
    ES.close();
    ES = null;
    connect();
  }
}

/* ================= Liaison avec l'ordinateur ================= */
/* Page toujours à jour : à chaque (re)connexion et à chaque retour sur l'onglet, on compare avec le programme ; s'il a changé, on recharge.
   Une seule fois par version, pour ne jamais tourner en boucle. */
const BTV = '__BTV__';
let BTNEW = null;
/* Programme mis à jour : la console se recharge entre deux chansons */
async function fresh() {
  if (location.protocol !== 'http:') return;
  let v;
  try {
    v = (await (await fetch('/api/ping', { cache: 'no-store' })).json()).v;
  } catch (e) {
    return;
  }
  if (v && v !== BTV) {
    BTNEW = v;
    freshGo();
  }
}
/* Recharge si le moment s'y prête */
function freshGo() {
  if (!BTNEW || freshBusy()) return;
  try {
    if (sessionStorage.getItem('bt_v') === BTNEW) return;
    sessionStorage.setItem('bt_v', BTNEW);
  } catch (e) {
    return;
  }
  location.reload();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) fresh();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) fresh();
});
const freshBusy = () => !!(FORM && ME.id); // il modifie son profil : on attend qu'il ait fini
setInterval(freshGo, 1500);
let ES = null,
  LAST = 0,
  ST = null,
  DOWN = false,
  RETRY = null;
/* Reçoit l'état de la partie (EventSource) */
function connect() {
  clearTimeout(RETRY);
  if (ES) ES.close();
  if (!ME.id) return;
  LAST = Date.now();
  const es = (ES = new EventSource(`/api/events?id=${encodeURIComponent(ME.id)}&key=${encodeURIComponent(ME.key)}`));
  es.onopen = fresh;
  es.onmessage = (e) => {
    if (es !== ES) return;
    LAST = Date.now();
    setDown(false);
    let m;
    try {
      m = JSON.parse(e.data);
    } catch (x) {
      return;
    }
    if (m.t === 'kicked') {
      forget();
      showForm('Tu as été retiré de la partie. Tu peux la rejoindre à nouveau.');
      return;
    }
    if (m.t === 'state') {
      m.at = Date.now();
      const old = ST;
      ST = m;
      onState(old);
    }
  };
  es.onerror = () => {
    if (es !== ES) return;
    setDown(true);
    es.close();
    RETRY = setTimeout(retry, 1200);
  };
}
/* Reconnexion après une coupure */
async function retry() {
  if (!ME.id) return;
  try {
    await join();
    connect();
  } catch (e) {
    RETRY = setTimeout(retry, 2000);
  }
} // le serveur a pu redémarrer : on se réinscrit avec le même profil
setInterval(() => {
  if (ME.id && ES && Date.now() - LAST > 13000) {
    setDown(true);
    connect();
  }
}, 3000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && ME.id && Date.now() - LAST > 3000) connect();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted && ME.id) connect();
});
/* Bandeau « connexion perdue » */
function setDown(v) {
  if (DOWN === v) return;
  DOWN = v;
  const n = $('net');
  if (n) n.classList.toggle('hidden', !v);
}

/* ================= Console ================= */
let SEL = null,
  AUTO = null,
  SENDING = false,
  DIRTY = false;
/* Écrit-on les réponses, ou choisit-on parmi des propositions ? */
const typed = () => !!ST.write;
/* Nouvel état reçu : vibre, remet les choix à zéro à chaque chanson, redessine */
function onState(old) {
  if (ST.phase === 'listen' || ST.phase === 'stop') {
    if (!SEL || SEL.r !== ST.r) {
      clearTimeout(AUTO);
      TLX = null;
      SEL = Object.assign(
        { r: ST.r, slot: null, a: null, ti: null, at: '', tt: '', lock: false },
        ST.sel || {},
        kept(ST.r),
      );
      if (ST.phase === 'listen') buzz(60);
    }
    if (ST.phase === 'listen' && ST.grace && !(old && old.grace) && !SEL.lock && !typed() && complete()) {
      clearTimeout(AUTO);
      AUTO = setTimeout(() => {
        AUTO = null;
        lock();
      }, 3000);
    }
    if (ST.phase === 'stop' && !(old && old.phase === 'stop')) {
      clearTimeout(AUTO);
      if (!SEL.lock) {
        DIRTY = true;
        flush();
      }
      buzz([80, 60, 80]);
    }
  }
  if (
    old &&
    old.paused &&
    !ST.paused &&
    ST.phase === 'listen' &&
    SEL &&
    SEL.r === ST.r &&
    (SEL.slot != null || SEL.a != null || SEL.ti != null || SEL.at || SEL.tt)
  ) {
    DIRTY = true;
    flush();
  } // reprise : on renvoie ce qui a pu être touché juste avant la pause
  const same =
    old &&
    !!old.paused === !!ST.paused &&
    old.phase === ST.phase &&
    old.r === ST.r &&
    old.lev === ST.lev &&
    ((ST.phase === 'listen' && $('q-tl') && old.grace === ST.grace) || (ST.phase === 'reveal' && $('nx')));
  liveNote();
  if (FORM) return; // il modifie son profil : on n'efface pas sa saisie
  if (same) {
    header();
    nextBtn();
    karaZone();
    if ($('rk')) $('rk').innerHTML = rankHTML();
  } else draw(true);
}
/* Choix gardés si la page se recharge en pleine chanson */
function kept(r) {
  try {
    const k = JSON.parse(sessionStorage.getItem('bt_sel'));
    return k && k.r === r ? k : {};
  } catch (e) {
    return {};
  }
} // page rechargée en pleine manche : on retrouve ses choix
function keep() {
  try {
    sessionStorage.setItem('bt_sel', JSON.stringify(SEL));
  } catch (e) {}
}
/* Les trois réponses sont-elles données ? */
function complete() {
  const s = SEL;
  return s.slot != null && (typed() ? s.at.trim().length > 1 && s.tt.trim().length > 0 : s.a != null && s.ti != null);
}
/* Un choix a changé : on le garde et on l'envoie */
function changed() {
  if (ST && ST.paused) return;
  keep();
  DIRTY = true;
  flush();
  clearTimeout(AUTO);
  AUTO = null;
  if (!typed() && complete() && ST.grace)
    AUTO = setTimeout(() => {
      AUTO = null;
      lock();
    }, 900); // après le stop d'un autre seulement : stopper soi-même est un pari, il faut toucher STOP
  stopBtn();
}
/* Stop, ou « je m'arrête là » */
function lock() {
  if (!SEL || SEL.lock || ST.paused || !(complete() || ST.grace) || ST.phase !== 'listen') return;
  SEL.lock = true;
  keep();
  DIRTY = true;
  flush();
  buzz(120);
  draw(true);
}
/* L'ordinateur est déjà à une autre chanson : cet écran est périmé (connexion coupée un instant), on se rebranche */
function resync(r) {
  setTimeout(() => {
    if (ME.id && ST && ST.r === r) connect();
  }, 400);
}
let TT = null;
/* Envoi différé pendant la frappe */
function flushSoon() {
  clearTimeout(TT);
  TT = setTimeout(() => {
    DIRTY = true;
    flush();
  }, 120);
}
/* Envoie les choix, un envoi à la fois */
async function flush() {
  if (SENDING || !DIRTY || !SEL) return;
  SENDING = true;
  DIRTY = false;
  const r = SEL.r,
    m = { t: 'sel', ...SEL };
  try {
    const j = await post('act', { id: ME.id, key: ME.key, msg: m });
    if (j.r != null && j.r !== r) resync(r);
  } catch (e) {
    if (SEL.r === r) DIRTY = true;
    await new Promise((z) => setTimeout(z, 500));
  }
  SENDING = false;
  if (DIRTY && SEL && ST && (ST.phase === 'listen' || ST.phase === 'stop')) flush();
}
/* Carte de la frise */
function yearChip(c, cls) {
  return c.birth
    ? `<span class="yr birth" title="Ta naissance">${c.year}<small>🎂</small></span>`
    : `<span class="yr ${cls || ''}" style="--h:${decHue(c.year)}">${c.year}<small>${esc(c.title)}</small></span>`;
}
/* Emplacement en mots : « entre 1984 et 1991 » */
function slotText(k) {
  const c = ST.cards,
    a = k > 0 ? c[k - 1].year : null,
    b = k < c.length ? c[k].year : null;
  return a == null
    ? b == null
      ? "n'importe où"
      : 'avant ' + b
    : b == null
      ? 'après ' + a
      : a === b
        ? 'en ' + a
        : `entre ${a} et ${b}`;
}
/* Dessine la frise */
function drawTL() {
  const L = SEL.lock ? 'disabled' : '';
  let h = '';
  for (let k = 0; k <= ST.cards.length; k++) {
    h += `<button class="slot${SEL.slot === k ? ' sel' : ''}" data-k="${k}" aria-pressed="${SEL.slot === k}" aria-label="${esc(slotText(k))}" ${L}>${SEL.slot === k ? '🎵' : '＋'}</button>`;
    if (k < ST.cards.length) h += yearChip(ST.cards[k]);
  }
  $('q-tl').innerHTML = h;
  $('tl-t').textContent = SEL.slot != null ? slotText(SEL.slot) : '';
}
/* Tout doit tenir à l'écran : on resserre par étapes ; si ce n'est vraiment pas possible (texte agrandi…), un bouton signale la suite */
let TLX = null;
/* Resserre la console par étapes jusqu'à ce que tout tienne à l'écran, sans défilement */
function fitConsole() {
  const old = $('more');
  if (old) old.remove();
  const last = $('stop');
  if (!last || !$('q-tl')) {
    document.body.dataset.fit = 0;
    return;
  }
  const t = $('q-tl'),
    over = () => last.getBoundingClientRect().bottom + scrollY > innerHeight,
    steps = [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
      [1, 3],
    ]; // [frise en bande, resserrement]
  for (const [s, k] of steps) {
    t.classList.toggle('strip', !!s && ST.cards.length > 2);
    document.body.dataset.fit = k;
    if (!over()) break;
  }
  if (t.classList.contains('strip')) {
    const s = t.querySelector('.sel');
    t.scrollLeft =
      TLX != null
        ? TLX
        : s
          ? s.offsetLeft - t.clientWidth / 2 + s.offsetWidth / 2
          : (t.scrollWidth - t.clientWidth) / 2;
    t.onscroll = () => {
      TLX = t.scrollLeft;
    };
    if (SEL.slot == null) $('tl-t').textContent = '↔ fais glisser';
  }
  moreNote();
}
/* Si quelque chose dépasse malgré tout, un bouton le signale */
function moreNote() {
  const b = [...document.querySelectorAll('.opts button')].pop(),
    hid = b && !(SEL && SEL.lock) && b.getBoundingClientRect().bottom > innerHeight + 4;
  let m = $('more');
  if (!hid) {
    if (m) m.remove();
    return;
  }
  if (m) return;
  m = document.createElement('button');
  m.id = 'more';
  m.className = 'more';
  m.textContent = '⬇ Encore des choix plus bas';
  m.onclick = () => scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  document.body.appendChild(m);
}
window.addEventListener(
  'scroll',
  () => {
    if ($('q-a')) moreNote();
  },
  { passive: true },
);
window.addEventListener('resize', () => {
  if ($('q-tl')) fitConsole();
});
/* Dessine les propositions */
function drawOpts() {
  if (typed()) return;
  const L = SEL.lock ? 'disabled' : '';
  [
    ['q-a', 'a', ST.artists],
    ['q-t', 'ti', ST.titles],
  ].forEach(([id, k, list]) => {
    $(id).classList.toggle('many', list.length > 4);
    $(id).innerHTML = list
      .map(
        (v, j) =>
          `<button data-o="${k}" data-j="${j}" class="${SEL[k] === j ? 'sel' : ''}" aria-pressed="${SEL[k] === j}" ${L}>${esc(v)}</button>`,
      )
      .join('');
  });
}
/* Texte et état du bouton stop */
function stopBtn() {
  const b = $('stop');
  if (!b) return;
  const c = complete();
  b.disabled = !(c || ST.grace) || SEL.lock;
  b.classList.toggle('soft', !!ST.grace && !c && !SEL.lock);
  b.innerHTML = SEL.lock
    ? '✋ Réponse envoyée !'
    : ST.grace
      ? AUTO
        ? "👍 J'ai fini<i></i>"
        : c
          ? "👍 J'ai fini"
          : "👍 Je m'arrête là"
      : c
        ? '✋ STOP ! Je suis sûr' + (ST.malus ? '<small>tout juste +2 · une faute −1 · sinon 0 et −2</small>' : '')
        : `Encore : ${[SEL.slot == null ? "l'année" : '', (typed() ? SEL.at.trim().length < 2 : SEL.a == null) ? "l'artiste" : '', (typed() ? !SEL.tt.trim() : SEL.ti == null) ? 'le titre' : ''].filter(Boolean).join(', ')}`;
}
/* Score en haut de l'écran */
function header() {
  const n = $('hd-sc');
  if (n)
    n.innerHTML = `${fmt(ST.score || 0)} <small>pt${ST.score >= 2 ? 's' : ''}${ST.hcap > 1 ? ' · ×' + fmt(ST.hcap) : ''}</small>`;
}
/* Cadre commun de tous les écrans */
function shell(body) {
  if (ST && ST.hue != null) document.documentElement.style.setProperty('--pc', ST.hue);
  document.body.dataset.fit = 0;
  if ($('more')) $('more').remove();
  $('app').innerHTML =
    `<div class="top"><span class="nm">${(ST && ST.av) || ME.p.av} ${esc((ST && ST.name) || ME.p.name)}</span><span class="sc" id="hd-sc"></span><button id="b-me" aria-label="Mon profil">⚙️</button></div><div class="net${DOWN ? '' : ' hidden'}" id="net" role="status">Connexion perdue, on réessaie…</div>${body}`;
  $('b-me').onclick = () => showForm();
  if (ST && ST.score != null) header();
}
/* envois courts : « suite » et réactions sur le grand écran */
function say_(t, x) {
  post('act', { id: ME.id, key: ME.key, msg: Object.assign({ t }, x || {}) }).catch(() => {
    if (t === 'next' && ST) {
      ST.voted = false;
      nextBtn();
    }
  });
}
/* Barre de réactions */
const emoBar = () =>
  `<div class="emos" role="group" aria-label="Réagir sur le grand écran">${EMOS.map((e, i) => `<button data-e="${i}">${e}</button>`).join('')}</div>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-e]');
  if (b) {
    say_('emo', { e: +b.dataset.e });
    buzz(20);
  }
});
/* Fin de manche : « Prêt » pour enchaîner sans attendre ; après la dernière chanson, le podium vient tout seul */
function nextBtn() {
  const z = $('nx');
  if (!z) return;
  if (!ST.vote) {
    z.innerHTML = `<p style="text-align:center;font-weight:700;margin:12px 0" id="nx-t"></p>`;
    nextTick();
    return;
  }
  if (!$('b-next')) {
    z.innerHTML =
      '<button class="next" id="b-next"></button><p class="mut" style="text-align:center;margin:4px 0 0" id="nx-t"></p>';
    $('b-next').onclick = () => {
      ST.voted = true;
      nextBtn();
      say_('next');
    };
  }
  const b = $('b-next');
  b.classList.toggle('on', !!ST.voted);
  b.disabled = !!ST.voted;
  b.textContent = ST.voted
    ? `👍 Prêt · ${Math.max(1, ST.ready || 0)} sur ${ST.need}`
    : `👍 Prêt pour ${ST.last ? 'le podium' : 'la suite'}${ST.ready ? ` · ${ST.ready} sur ${ST.need}` : ''}`;
  nextTick();
}
/* Compte à rebours avant la chanson suivante */
function nextTick() {
  const e = $('nx-t');
  if (!e || !ST) return;
  const s = ST.next == null ? null : Math.max(0, Math.ceil((ST.next - (Date.now() - ST.at)) / 1000));
  const t =
    s == null
      ? ST.vote
        ? ''
        : "⏸ En pause sur l'écran du jeu"
      : `${ST.last ? 'Le podium' : 'Chanson suivante'} dans ${s} s`;
  if (e.textContent !== t) e.textContent = t;
}

/* ================= Karaoké et défi « paroles » ================= */
let KZ = null,
  PN = 0; // KZ : ce qui est affiché { mode, idx, defi }
/* Position actuelle dans les paroles */
const kTime = () => {
  const k = ST.kara;
  return k.t + (k.play ? (Date.now() - ST.at) / 1000 : 0);
};
/* Zone des paroles */
function karaZone() {
  const z = $('kz');
  if (!z) return;
  const k = ST.kara,
    mode = !k ? '' : k.plain ? 'plain' : k.sync ? 'sync' : 'list';
  if (!KZ || KZ.mode !== mode) {
    KZ = { mode, idx: null, defi: null };
    z.innerHTML = !k
      ? ''
      : `<div class="card kz"><b>🎤 Karaoké</b><div id="kd"></div>${mode === 'plain' ? `<div class="kpl">${esc(k.plain)}</div>` : mode === 'list' ? `<p class="mut">Touche la ligne que tu entends : les paroles défileront pour tous.</p><div class="kpl">${k.lines.map((l, i) => (l[1] ? `<button data-kl="${i}">${esc(l[1])}</button>` : '')).join('')}</div>` : '<div class="kls"><div class="kp"></div><div class="kc"></div><div class="kn"></div><div class="kn"></div></div>'}</div>`;
  } else KZ.idx = null; // recalage, ou mots dévoilés
  karaDefi();
  karaTick();
}
/* Défi des paroles */
function karaDefi() {
  const box = $('kd'),
    d = ST.kara && ST.kara.defi;
  if (!box) return;
  if (!d) {
    if (KZ.defi != null) {
      box.innerHTML = '';
      KZ.defi = null;
    }
    return;
  }
  const line = () => d.words.map((w) => (w == null ? '<span class="kb"></span>' : esc(w))).join(' ');
  if (d.done) {
    box.innerHTML = `<div class="kdf ${d.ok ? 'yes' : 'no'}"><b>${d.ok ? '✔ Bravo, +1 point !' : d.a ? '✘ Raté !' : '🎯 La réponse était'}</b><p class="kq">${line()}</p></div>`;
    if (KZ.defi !== 'fin') {
      KZ.defi = 'fin';
      buzz(d.ok ? [60, 40, 140] : 80);
    }
    return;
  }
  if (KZ.defi === d.i) return;
  KZ.defi = d.i;
  box.innerHTML = `<div class="kdf"><b>🎯 N'oublie pas les paroles ! <span id="kd-t"></span></b><p class="kq">${line()}</p><input id="kd-in" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="80" placeholder="La suite : ${d.n} mots" aria-label="La suite des paroles, ${d.n} mots"><p class="mut" id="kd-s">Écris-la avant que la chanson ne la chante : +1 point.</p></div>`;
  const x = $('kd-in');
  x.value = d.a || '';
  let tm;
  const go = () => say_('par', { i: d.i, a: x.value, n: (PN = Math.max(PN + 1, Date.now())) });
  x.oninput = () => {
    clearTimeout(tm);
    tm = setTimeout(go, 150);
    $('kd-s').textContent = '✓ Envoyé au fur et à mesure, tu peux encore corriger.';
  };
  x.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(tm);
      go();
      x.blur();
    }
  };
  buzz([80, 50, 80]);
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
/* Fait avancer les paroles */
function karaTick() {
  if (!KZ || KZ.mode !== 'sync' || !ST || !ST.kara || ST.kara.t == null) return;
  const c = document.querySelector('.kls');
  if (!c) return;
  const L = ST.kara.lines,
    t = kTime(),
    d = ST.kara.defi;
  let i = -1;
  while (i + 1 < L.length && L[i + 1][0] <= t) i++;
  const tx = (j) => (L[j] ? L[j][1] || '♪ ♪ ♪' : ''),
    E = c.children;
  if (KZ.idx !== i) {
    KZ.idx = i;
    E[0].textContent = tx(i - 1);
    E[1].innerHTML = i < 0 ? '🎤 Prépare-toi…' : `<span>${esc(tx(i))}</span>`;
    E[2].textContent = tx(i + 1);
    E[3].textContent = tx(i + 2);
  }
  if (i >= 0) {
    const dur = Math.max(
      0.9,
      Math.min(((L[i + 1] ? L[i + 1][0] : L[i][0] + 5) - L[i][0]) * 0.92, (L[i][1] || '').length / 11),
    );
    E[1].style.setProperty('--p', Math.max(0, Math.min(100, ((t - L[i][0]) / dur) * 100)).toFixed(0) + '%');
  }
  const e = $('kd-t');
  if (e && d) e.textContent = d.at > t ? `⏱ ${Math.ceil(d.at - t)} s` : '⏱ vite !';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-kl]');
  if (b) {
    say_('sync', { i: +b.dataset.kl });
    buzz(30);
  }
});
setInterval(() => {
  karaTick();
  nextTick();
}, 100);
/* Message centré */
const center = (ic, t, s) =>
  `<div class="center"><div class="ic">${ic}</div><h1>${t}</h1><p class="mut">${s || ''}</p></div>`;
/* Classement */
function rankHTML() {
  return `<div class="card rank">${ST.rank.map((r, i) => `<div class="row${r.me ? ' me' : ''}"><span>${r.pos}. ${esc(r.name)}</span><span>${r.pts ? `<span class="${r.pts < 0 ? 'ko' : 'ok'}">${sgn(r.pts)}</span>&nbsp; ` : ''}<b>${fmt(r.score)}</b></span></div>`).join('')}</div>`;
}
/* Dessine l'écran selon la phase : lobby, listen, stop, reveal, end… */
function draw() {
  if (!ME.id) return showForm();
  if (FORM) return;
  if (!ST) return shell(center('📡', 'Connexion…', ''));
  const p = ST.phase;
  if (p === 'lobby')
    return shell(
      center(
        '🎉',
        'Tu es dans la partie !',
        ST.host === false
          ? "L'écran du jeu n'est pas ouvert."
          : "Attends que la partie soit lancée sur l'écran du jeu.",
      ) +
        (ST.names && ST.names.length
          ? `<div class="card"><p class="mut">${ST.names.length} joueur${ST.names.length > 1 ? 's' : ''} :</p><p>${ST.names.map(esc).join(' · ')}</p></div>`
          : '') +
        levBar() +
        pathCard() +
        statCard() +
        '<button id="b-man" style="width:100%">📖 Comment jouer ?</button>' +
        emoBar(),
    );
  if (p === 'wait') return shell(center('⏳', 'Tu entres à la prochaine chanson', 'La manche en cours se termine.'));
  if (p === 'ready') return shell(center('🎧', `Chanson ${ST.n}`, 'Prépare-toi, la musique arrive…'));
  if (p === 'listen' && ST.paused)
    return shell(center('⏸', 'Pause', 'La partie reprend bientôt, tes choix sont gardés.'));
  if (p === 'stop' && !SEL.lock)
    return shell(
      center(
        '✋',
        `${esc(ST.by)} a stoppé !`,
        ST.wait ? 'On laisse quelques secondes aux autres…' : 'On compte les points…',
      ),
    );
  if (p === 'listen' || p === 'stop') {
    shell(`<div class="bar" id="bar"><i></i></div>${ST.dbl ? '<div class="dbl">✨ Dernière chanson : points doublés !</div>' : ''}
      <div class="q"><h2><span>📅 L'année, dans ta frise</span><b id="tl-t"></b></h2><div class="tl" id="q-tl"></div></div>
      ${
        typed()
          ? `<div class="q"><h2>🎤 Qui chante ?</h2>${ST.ha ? `<p class="hint">${esc(ST.ha)}</p>` : ''}<input id="t-at" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="words" enterkeyhint="next" maxlength="60" placeholder="Artiste" aria-label="Artiste"></div>
        <div class="q"><h2>🎵 Quel titre ?</h2>${ST.ht ? `<p class="hint">${esc(ST.ht)}</p>` : ''}<input id="t-tt" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="60" placeholder="Titre" aria-label="Titre"></div>`
          : `<div class="q"><h2>🎤 Qui chante ?</h2><div class="opts" id="q-a"></div></div><div class="q"><h2>🎵 Quel titre ?</h2><div class="opts" id="q-t"></div></div>`
      }
      <button class="stop" id="stop"></button><p class="mut" style="text-align:center">${ST.grace && !SEL.lock ? `✋ <b>${esc(ST.first)}</b> a stoppé, mais tu as encore le temps de finir !` : ST.malus ? 'Sans stopper, ta réponse compte aussi.' : 'Le premier qui a tout rempli stoppe la manche.'}</p>`);
    drawTL();
    drawOpts();
    stopBtn();
    fitConsole();
    $('q-tl').onclick = (e) => {
      const b = e.target.closest('[data-k]');
      if (!b || SEL.lock) return;
      const k = +b.dataset.k;
      SEL.slot = SEL.slot === k ? null : k;
      drawTL();
      changed();
    };
    if (typed())
      ['at', 'tt'].forEach((k, i, a) => {
        const x = $('t-' + k);
        if (!x) return;
        x.value = SEL[k];
        x.disabled = SEL.lock;
        x.oninput = () => {
          SEL[k] = x.value;
          keep();
          flushSoon();
          stopBtn();
        };
        x.onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const n = $('t-' + a[i + 1]);
            if (n) n.focus();
            else x.blur();
          }
        };
      });
    else
      ['q-a', 'q-t'].forEach(
        (id) =>
          ($(id).onclick = (e) => {
            const b = e.target.closest('[data-o]');
            if (!b || SEL.lock) return;
            const k = b.dataset.o,
              j = +b.dataset.j;
            SEL[k] = SEL[k] === j ? null : j;
            drawOpts();
            changed();
          }),
      );
    $('stop').onclick = () => {
      clearTimeout(AUTO);
      AUTO = null;
      lock();
    };
    return;
  }
  if (p === 'reveal') {
    const s = ST.song,
      r = ST.res;
    let put = false,
      tl = '';
    const nc = { year: s.year, title: s.title };
    ST.cards.forEach((c) => {
      if (!put && s.year < c.year) {
        tl += yearChip(nc, r.slot ? 'new' : 'miss');
        put = true;
      }
      tl += yearChip(c);
    });
    if (!put) tl += yearChip(nc, r.slot ? 'new' : 'miss');
    const li = (ok, l, v) =>
      `<div class="row"><span>${l}</span><span class="${ok ? 'ok' : 'ko'}">${ok === 0.5 ? '½' : ok ? '✔' : '✘'} ${v}</span></div>`;
    const say = r.fail
      ? r.core === 2
        ? '💥 Stop raté : une faute, −1'
        : '💥 Stop raté : 0 point pour la chanson, et −2'
      : r.first
        ? r.core === 3
          ? '⚡ Stop parfait !'
          : '✋ Bon stop !'
        : ST.by
          ? `✋ Stop de ${esc(ST.by)}`
          : '⏱ Temps écoulé';
    shell(`<p style="text-align:center;font-weight:700">${say}</p><div class="song" style="--h:${decHue(s.year)}">${s.img ? `<img src="${esc(s.img)}" alt="" onerror="this.remove()">` : ''}<div class="a">${esc(s.artist)}</div><div class="y">${s.year}</div><div class="t">${esc(s.title)}</div></div>
      <div class="pts pop${r.pts < 0 ? ' neg' : ''}">${sgn(r.pts)} pt${Math.abs(r.pts) >= 2 ? 's' : ''}${r.bonus > 0 ? ' ⚡' : ''}</div>${ST.streak >= 2 ? `<p style="text-align:center;margin-top:0">🔥 ${ST.streak} chansons réussies à la suite</p>` : ''}
      <div id="kz"></div><div id="nx"></div>${emoBar()}
      <div class="card">${li(r.slot, '📅 Place dans la frise', r.slot ? 'bien placée' : r.where ? esc(r.where) : 'pas placée')}${li(r.artist, '🎤 Artiste', r.artist ? 'trouvé' : r.ca ? esc(r.ca) : 'pas répondu')}${li(r.title, '🎵 Titre', r.title ? 'trouvé' : r.ct ? esc(r.ct) : 'pas répondu')}</div>
      <div class="tl">${tl}</div><div id="rk">${rankHTML()}</div>`);
    KZ = null;
    nextBtn();
    karaZone();
    if (r.core === 3) buzz([60, 40, 60, 40, 160]);
    window.scrollTo(0, 0);
    return;
  }
  if (p === 'end') {
    const me = ST.rank.find((r) => r.me) || { pos: '–' };
    shell(
      center(
        me.pos === 1 ? '🏆' : me.pos === 2 ? '🥈' : me.pos === 3 ? '🥉' : '🎶',
        me.pos === 1 ? 'Tu as gagné !' : `Tu termines ${me.pos}ᵉ`,
        'Reste ici pour la prochaine partie.',
      ) +
        (ST.awards && ST.awards.length
          ? `<div style="text-align:center">${ST.awards.map((a) => `<span class="badge">${a.ic} ${esc(a.t)}</span>`).join('')}</div>`
          : '') +
        emoBar() +
        rankHTML() +
        levBar() +
        statCard(),
    );
  }
}
setInterval(() => {
  const b = $('bar');
  if (!b || !ST || ST.left == null) {
    if (b) b.classList.toggle('hidden', !ST || ST.left == null);
    return;
  }
  const l = ST.paused ? ST.left : Math.max(0, ST.left - (Date.now() - ST.at));
  b.firstChild.style.transform = `scaleX(${Math.min(1, l / (ST.total || 30000))})`;
}, 200);
draw();
if (ME.id) connect();
else if (!ME.p.name) hello();
