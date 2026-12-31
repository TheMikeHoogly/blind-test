/* =====================================================================
   MODE TÉLÉPHONES : chacun joue sur son smartphone, sur le même Wi-Fi.
   Le programme « Blind Test » (serveur local) relaie les messages ; CETTE page
   décide de tout : chansons, équilibre, corrections et points (mêmes règles que le mode tactile).
   Sans ce programme (page ouverte par double-clic), le mode téléphones est simplement masqué.
   ===================================================================== */
const AVATARS = [
  '🦊',
  '🐼',
  '🐸',
  '🦁',
  '🐙',
  '🦄',
  '🐧',
  '🐯',
  '🐨',
  '🐵',
  '🐻',
  '🐰',
  '🦉',
  '🐺',
  '🐲',
  '🐳',
  '🦋',
  '🐝',
  '🦖',
  '🤖',
  '👻',
  '👽',
  '🎃',
  '🧙',
];
/* Réactions envoyées depuis les téléphones */
const EMOS = ['👏', '😂', '😱', '🔥', '❤️', '🎉'];
/* Nombre avec son signe : +2, −1 */
const sgn = (x) => (x < 0 ? '−' : '+') + fmt(Math.abs(x));
/* État du mode téléphones */
const NET = {
  on: false,
  info: null,
  ip: null,
  players: new Map(),
  es: null,
  last: 0,
  out: {},
  busy: false,
  seen: 0,
  lobby: true,
};
/* Joue-t-on avec les téléphones ? */
function phoneMode() {
  return NET.on && $('set-play').value === 'phone';
}
/* Interroge le programme : version, adresses du réseau local */
async function netInfo() {
  const r = await fetch('/api/host/info', { cache: 'no-store' });
  if (!r.ok) throw 0;
  const j = await r.json();
  if (j.app !== 'blindtest') throw 0;
  return j;
}
/* Active le mode téléphones si la page est servie par le programme */
async function netInit() {
  $('set-play').querySelector('[value=phone]').disabled = true;
  if (location.protocol !== 'http:') return;
  try {
    NET.info = await netInfo();
  } catch (e) {
    return;
  }
  NET.on = true;
  $('set-play').querySelector('[value=phone]').disabled = false;
  $('phone-tabs').classList.remove('hidden');
  $('btn-quit-srv').classList.remove('hidden');
  $('btn-quit-srv').title = 'Version ' + NET.info.version;
  const s = lsGet('bt_setup', null);
  if (!s || !s.set || !s.set.phoneMig) {
    $('set-play').value = 'phone';
  } // première ouverture avec le serveur : téléphones par défaut
  $('tab-phone').onclick = () => {
    $('set-play').value = 'phone';
    netModeUI();
    saveSetup();
    updateAnalysis();
  };
  $('tab-local').onclick = () => {
    $('set-play').value = 'auto';
    netModeUI();
    saveSetup();
    updateAnalysis();
  };
  $('set-play').addEventListener('change', netModeUI);
  $('btn-join').onclick = () => {
    netQR();
    $('join-ov').classList.remove('hidden');
  };
  $('join-ov').onclick = (e) => {
    if (e.target.id === 'join-ov' || e.target.closest('[data-close]')) $('join-ov').classList.add('hidden');
  };
  $('btn-quit-srv').onclick = async () => {
    if (!confirm(i18n('Arrêter le Blind Test ? Les téléphones seront déconnectés.'))) return;
    try {
      await fetch('/api/host/quit', { method: 'POST' });
    } catch (e) {}
    NET.es && NET.es.close();
    NET.stopped = true;
    document.body.innerHTML =
      '<main><h1>Blind Test est arrêté.</h1><p class="sub">Vous pouvez fermer cet onglet.</p></main>';
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kick]');
    if (!b) return;
    const p = NET.players.get(b.dataset.kick);
    if (p && confirm(i18n(`Retirer ${p.calc.name} de la partie ?`)))
      fetch('/api/host/kick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ID: p.id }),
      });
  });
  ['btn-play', 'btn-replay', 'btn-fwd'].forEach((id) =>
    $(id).addEventListener('click', () => setTimeout(phonePushAll, 0)),
  );
  window.addEventListener('beforeunload', (e) => {
    if (!NET.stopped && GAME && GAME.phone && !GAME.over && !NET.lobby) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  netQR();
  netModeUI();
  netConnect();
  setInterval(phoneRing, 200);
  setInterval(() => {
    if (K && K.el && GAME && GAME.phone && !GAME.over) phonePushAll();
  }, 4000); // recale les paroles des téléphones
  setInterval(async () => {
    if (NET.stopped) return;
    try {
      const i = await netInfo();
      if (JSON.stringify(i.addrs) !== JSON.stringify(NET.info.addrs)) {
        NET.info = i;
        netQR();
      }
    } catch (e) {}
  }, 8000); // changement de Wi-Fi en cours de route
  setInterval(() => {
    if (!NET.stopped && Date.now() - NET.last > 25000) netConnect();
  }, 5000);
}
/* Montre le salon (QR code) ou les fiches « sur cet écran » */
function netModeUI() {
  const on = phoneMode();
  document.body.classList.toggle('phonemode', on);
  $('an-det').open = !on;
  if (on) netQR();
  $('phone-lobby').classList.toggle('hidden', !on);
  $('local-players').classList.toggle('hidden', on);
  $('tab-phone').classList.toggle('btn-v', on);
  $('tab-local').classList.toggle('btn-v', NET.on && !on);
  document.querySelectorAll('.only-phone').forEach((x) => x.classList.toggle('hidden', !on));
  document.querySelectorAll('.not-phone').forEach((x) => x.classList.toggle('hidden', on));
}
/* QR code et adresse à taper */
function netQR() {
  const A = NET.info.addrs,
    a = A.find((x) => x.ip === NET.ip) || A[0];
  let h;
  if (!a)
    h = '<p class="wa">Aucun réseau trouvé. Connectez cet appareil au Wi-Fi : le QR code apparaîtra tout seul.</p>';
  else {
    const q = qrcode(0, 'M');
    q.addData(a.url);
    q.make();
    h = `<div class="qr" role="img" aria-label="QR code vers ${esc(a.url)}">${q.createSvgTag({ cellSize: 8, margin: 24, scalable: true })}</div><div class="qr-url">${esc(a.url.replace('http://', ''))}</div>`;
  }
  document.querySelectorAll('.qr-box').forEach((x) => (x.innerHTML = h));
  $('qr-net').innerHTML =
    A.length > 1
      ? `<label for="sel-ip">Réseau : </label><select id="sel-ip">${A.map((x) => `<option value="${esc(x.ip)}" ${x === a ? 'selected' : ''}>${esc(x.name)} — ${esc(x.ip)}</option>`).join('')}</select>`
      : '';
  if ($('sel-ip'))
    $('sel-ip').onchange = (e) => {
      NET.ip = e.target.value;
      netQR();
    };
  $('qr-help').innerHTML =
    `<li>Le téléphone doit être sur le <b>même Wi-Fi</b> que cet appareil (pas en 4G/5G, pas sur un réseau « invité »).</li>` +
    (NET.info.os === 'windows'
      ? "<li>Windows a demandé d'autoriser l'accès au réseau ? Il faut cliquer <b>Autoriser</b>. Si vous avez refusé : Sécurité Windows → Pare-feu → « Autoriser une application » → cochez BlindTest, en privé et en public.</li>"
      : NET.info.os === 'darwin'
        ? "<li>Si le Mac demande d'accepter les <b>connexions entrantes</b>, cliquez Autoriser (ou Réglages Système → Réseau → Coupe-feu).</li>"
        : '') +
    (A.length > 1 ? '<li>Cet appareil a plusieurs réseaux : essayez-en un autre dans la liste ci-dessus.</li>' : '') +
    "<li>Dernier recours : activez le partage de connexion d'un téléphone et connectez-y cet appareil et les autres téléphones.</li>";
}
/* Page toujours à jour : à chaque (re)connexion et à chaque retour sur l'onglet, on compare avec le programme ; s'il a changé, on recharge.
   Une seule fois par version, pour ne jamais tourner en boucle. */
const BTV = '__BTV__';
let BTNEW = null;
/* Programme mis à jour pendant que la page est ouverte : elle se recharge, mais jamais en pleine partie */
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
/* Recharge la page si le moment s'y prête */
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
const freshBusy = () => !!(GAME && !GAME.over && !NET.lobby); // jamais pendant une partie : au retour au salon ou à la revanche
/* Reçoit les messages des téléphones (EventSource), avec reconnexion automatique */
function netConnect() {
  if (NET.es) NET.es.close();
  NET.last = Date.now();
  const es = (NET.es = new EventSource('/api/host/events'));
  es.onopen = fresh;
  es.onmessage = (e) => {
    if (es !== NET.es) return;
    NET.last = Date.now();
    const m = JSON.parse(e.data);
    netMsg(m);
  };
}
/* Message du programme : arrivée, départ, action d'un joueur */
function netMsg(m) {
  if (m.t === 'replaced') {
    NET.es.close();
    NET.stopped = true;
    NET.on = false;
    toast("Le jeu a été ouvert dans une autre fenêtre : c'est elle qui commande maintenant.");
    netModeUI();
    return;
  }
  if (m.t === 'all') {
    const ids = new Set(m.players.map((p) => p.id));
    [...NET.players.keys()].forEach((id) => {
      if (!ids.has(id)) NET.players.delete(id);
    });
    m.players.forEach(netSet);
    netChanged();
    phonePushAll();
  } else if (m.t === 'player') {
    const nw = !NET.players.has(m.player.id);
    netSet(m.player);
    if (nw) {
      toast(
        `${NET.players.get(m.player.id).calc.av} ${esc(NET.players.get(m.player.id).calc.name)} a rejoint la partie`,
      );
      fxSound && GAME && fxSound('top');
    }
    netChanged();
    phonePushAll();
  } else if (m.t === 'online') {
    const p = NET.players.get(m.id);
    if (p) {
      p.online = m.online;
      if (!m.online) p.offAt = Date.now();
      netChanged(true);
      if (m.online) {
        const x = phoneState(p);
        if (x) {
          NET.out[p.id] = x;
          netFlush();
        }
      }
    }
  } else if (m.t === 'left') {
    const p = NET.players.get(m.id);
    if (p) {
      NET.players.delete(m.id);
      toast(`${esc(p.calc.name)} a quitté la partie`);
      netChanged();
      phonePushAll();
    }
  } else if (m.t === 'act') phoneAct(m.id, m.msg || {});
}
/* Crée ou met à jour un joueur */
function netSet(v) {
  let p = NET.players.get(v.id);
  if (!p) {
    p = { id: v.id, n: NET.seen++ };
    NET.players.set(v.id, p);
  }
  if (p.online !== false && !v.online) p.offAt = Date.now();
  p.online = v.online;
  const js = JSON.stringify(v.profile);
  if (js !== p.js) {
    p.js = js;
    p.calc = netProfile(v.profile || {}, p);
    p.dirty = true;
  }
}
/* Le profil vient d'un téléphone : tout est vérifié avant d'entrer dans les calculs */
function netProfile(q, p) {
  const int = (x) => {
      const v = parseInt(x, 10);
      return isNaN(v) ? null : v;
    },
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const birth = clamp(int(q.birth) ?? NOW - 30, NOW - 99, NOW - 4);
  let res = (Array.isArray(q.res) ? q.res : [])
    .slice(0, 8)
    .filter((r) => r && typeof r.c === 'string' && Object.prototype.hasOwnProperty.call(REGIONS, r.c))
    .map((r, j) => {
      const from = clamp(int(r.from) ?? birth, birth, NOW),
        to = int(r.to);
      return { c: r.c, from, to: to == null ? null : clamp(to, from, NOW) };
    });
  if (!res.length) res = [{ c: 'CH-R', from: birth, to: null }];
  let name =
    String(q.name || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 18) || 'Joueur';
  const raw = name,
    used = new Set([...NET.players.values()].filter((x) => x !== p && x.calc).map((x) => x.calc.name.toLowerCase()));
  if (used.has(name.toLowerCase())) {
    let k = 2;
    while (used.has((name + ' ' + k).toLowerCase())) k++;
    name += ' ' + k;
  }
  return {
    id: p.id,
    uid: /^[a-z0-9]{8,32}$/.test(q.uid || '') ? q.uid : null,
    raw,
    done: q.done === true,
    av: AVATARS.includes(q.av) ? q.av : AVATARS[p.n % AVATARS.length],
    name,
    birth,
    res,
    level: lvNorm(q.level),
    genres: [...new Set(Array.isArray(q.genres) ? q.genres : [])].filter((g) => GENRE_KEYS.includes(g)),
    hue: Math.round(p.n * 137.5 + 200) % 360,
  };
}
/* présent = connecté, ou écran éteint depuis moins de 3 min ; au-delà, le joueur ne pèse plus dans l'équilibre (son score l'attend) */
const present = (p) => p.online || Date.now() - (p.offAt || 0) < 180000;
/* Joueurs présents, au format attendu par l'équilibrage */
function netPlayers() {
  return [...NET.players.values()]
    .filter(present)
    .map((p) => ({ ...p.calc, res: p.calc.res.map((r) => ({ ...r })), genres: p.calc.genres.slice() }));
}
/* Met à jour la liste du salon */
function netChanged(onlineOnly) {
  const l = [...NET.players.values()];
  $('phone-count').textContent = l.length
    ? `${l.length} joueur${l.length > 1 ? 's' : ''} :`
    : 'En attente des joueurs…';
  $('phone-list').innerHTML = l
    .map(
      (p) =>
        `<span class="ppl${p.online ? '' : ' off'}" style="--pc:${p.calc.hue}"><span class="av">${p.calc.av}</span><b>${esc(p.calc.name)}</b> <span class="small">${NOW - p.calc.birth} ans · ${esc(p.calc.res.map((r, j) => REGIONS[r.c].label + (j ? ` (${r.from})` : '')).join(' → '))} · ${p.calc.level === 'auto' ? '✨ Auto ' + LVI[lvEff(p.calc)].ic : LVI[p.calc.level].ic + ' ' + LVI[p.calc.level].l}${p.calc.genres.length ? ` · ♥ ${esc(GENRES.find((g) => g[0] === p.calc.genres[0])[1])}` : ''}${p.calc.done ? '' : ' · <i>parcours à compléter</i>'}${p.online ? '' : ' · déconnecté'}</span><button class="btn-s" data-kick="${esc(p.id)}" title="Retirer ce joueur" aria-label="Retirer ${esc(p.calc.name)}">✕</button></span>`,
    )
    .join('');
  if (GAME && GAME.phone && !NET.lobby && !GAME.over) phoneBoard();
  if (!onlineOnly && phoneMode() && !$('scr-setup').classList.contains('hidden')) updateAnalysis();
}

/* ---------- Partie ---------- */
const phoneIdx = (id) => (GAME ? GAME.players.findIndex((p) => p.id === id) : -1);
/* Entre deux chansons : nouveaux venus, départs, profils modifiés → l'équilibre est recalculé pour le groupe présent */
function phoneRoster() {
  if (!GAME || !GAME.phone) return;
  const st = GAME.st,
    arrs = () =>
      [GAME.players, GAME.scores, GAME.cards, GAME.byField, GAME.hcap, GAME.bal.E, GAME.bal.K, GAME.stat].concat(
        GAME.kpts ? [GAME.kpts] : [],
      );
  let ch = false;
  for (let i = GAME.players.length - 1; i >= 0; i--) {
    const net = NET.players.get(GAME.players[i].id);
    if (net && present(net)) continue;
    if (net) net.saved = { score: GAME.scores[i], cards: GAME.cards[i], by: GAME.byField[i], stat: GAME.stat[i] };
    arrs().forEach((a) => a.splice(i, 1));
    ch = true;
  }
  const n0 = GAME.players.length,
    avg = n0 ? GAME.bal.E.reduce((a, b) => a + b, 0) / n0 : 0,
    low = n0 ? Math.min(...GAME.scores) : 0;
  GAME.players.forEach(lvLock);
  netPlayers().forEach((q0) => {
    const q = lvLock(q0),
      net = NET.players.get(q.id),
      i = phoneIdx(q.id);
    if (i < 0) {
      GAME.players.push(q);
      const sv = net.saved;
      net.saved = null;
      GAME.scores.push(sv ? sv.score : low);
      GAME.cards.push(
        sv ? sv.cards : [{ year: q.birth, artist: q.name, title: 'Naissance', birth: true, starter: true }],
      );
      GAME.byField.push(sv ? sv.by : { year: 0, artist: 0, title: 0 });
      GAME.stat.push(sv ? sv.stat : phoneStat());
      GAME.hcap.push(1);
      GAME.bal.E.push(avg);
      if (GAME.kpts) GAME.kpts.push(0);
      ch = true;
    } // un retardataire part du score le plus bas
    else if (net.dirty) {
      GAME.players[i] = q;
      const b = GAME.cards[i].find((c) => c.birth);
      if (b) b.year = q.birth;
      ch = true;
    }
    net.dirty = false;
  });
  if (!ch || !GAME.players.length) return;
  const P = GAME.players,
    S = allSongs(),
    an = analyzeGroup(P, S, st.n, st.fair, st.mode, st.herit, st.lang),
    bp = buildPool(an, st.fair);
  if (bp.pool.length) GAME.pool = bp.pool;
  GAME.mode = an.mode;
  GAME.bal.langT = an.langT;
  GAME.bal.classT = an.classT;
  GAME.bal.nP = P.length;
  GAME.hcap = st.bonus === 2 ? simulateGame(P, S, st.n, st.fair, st.mode, st.herit, st.lang).H : P.map(() => 1);
  if (st.end === 'songs')
    GAME.maxSongs = Math.min(st.n, GAME.log.length + GAME.pool.filter((x) => !GAME.bal.used.has(x.s.id)).length);
}
/* Action d'un joueur sur son téléphone : choix, stop, prêt, emoji, défi */
function phoneAct(id, m) {
  if (m.t === 'emo') return phoneEmo(id, m.e);
  const c = GAME && GAME.cur,
    i = phoneIdx(id);
  if (!GAME || !GAME.phone || GAME.over || !c || i < 0) return;
  if (m.t === 'next') return phoneReady(c, id);
  if (m.t === 'par') return phoneDefiAnswer(id, m);
  if (m.t === 'sync') {
    if (
      K &&
      K.el &&
      K.c === c &&
      K.preview &&
      K.off == null &&
      Number.isInteger(m.i) &&
      K.lines[m.i] &&
      K.lines[m.i].txt
    )
      karaSyncTo(m.i);
    return;
  }
  if (!c.tp || !c.tp[i] || m.t !== 'sel') return;
  const tp = c.tp[i];
  if (c.state !== 'listen' || !c.armed || m.r !== c.rid || tp.locked || c.userPaused) return; // en pause, le téléphone renverra ses choix à la reprise
  if (c.until && Date.now() > c.until[i] + 700) return; // son délai après le stop est passé (0,7 s de marge pour le Wi-Fi)
  const pos = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : null),
    txt = (v) => (typeof v === 'string' ? v.slice(0, 60) : '');
  tp.slot = pos(m.slot, GAME.cards[i].length + 1);
  const a = pos(m.a, tp.pa.length),
    t = pos(m.ti, tp.pt.length);
  tp.artist = a == null ? null : tp.pa[a];
  tp.title = t == null ? null : tp.pt[t];
  tp.artistTxt = txt(m.at);
  tp.titleTxt = txt(m.tt);
  tp.chg = Date.now();
  phoneFull(c);
  if (m.lock === true && c.stopBy == null && (lvDone(tp, c.write) || c.lockN > 0)) phoneLock(i); // après un stop, on peut terminer sans avoir tout trouvé
  phoneBoard();
}
/* Personne n'ose stopper, mais tous ont répondu : quelques secondes pour changer d'avis ou risquer le stop, puis on révèle */
const FULL_MS = 4000;
/* Tous ont répondu sans que personne ose stopper : on révèle après 4 s */
function phoneFull(c) {
  clearTimeout(c.fullT);
  const all = () =>
    GAME &&
    GAME.cur === c &&
    c.state === 'listen' &&
    c.lockN < 1 &&
    !c.userPaused &&
    c.tp.every((t, k) => {
      const x = NET.players.get(GAME.players[k] && GAME.players[k].id);
      return lvDone(t, c.write) || (x && !x.online);
    });
  if (!all()) return;
  c.fullT = setTimeout(() => {
    if (!all()) return;
    c.full3 = true;
    goReveal();
  }, FULL_MS);
}
/* Le premier qui a mis l'année, l'artiste et le titre peut stopper la manche, en touchant STOP : c'est un pari, jamais automatique. Les autres ont encore quelques secondes selon leur niveau,
   puis ce qu'ils ont choisi compte. */
function phoneLock(i) {
  const c = GAME.cur,
    tp = c.tp[i],
    P = GAME.players[i];
  tp.locked = true;
  tp.rank = ++c.lockN;
  tp.at = Date.now();
  fxSound('top');
  if (c.lockN === 1) {
    c.firstBy = P.name;
    c.first = i;
    const now = Date.now(),
      G = c.tp.map((t, k) => (t.locked ? 0 : lvGrace(t, GAME.players[k], c)));
    c.stopAt = now;
    c.tp.forEach((t) => (t.miss = lvMissing(t, c.write)));
    phoneSplash(`✋ STOP !<small>${P.av} ${esc(P.name)}</small>`, 1100);
    c.grace = Math.max(...G);
    if (c.grace > 0) {
      c.until = G.map((g) => now + g * 1000);
      c.g = G;
      $('g-msg').innerHTML =
        `✋ <b>${P.av} ${esc(P.name)}</b> a répondu à tout !<br>Encore ${c.grace} s pour ${GAME.players
          .filter((p, k) => G[k] > 0)
          .map((p) => p.av + ' ' + esc(p.name))
          .join(', ')}`;
      startCountdown(c.grace);
      phonePushAll();
      graceTimers(c);
      return;
    }
  }
  phoneTryEnd(c);
}
/* À la fin du délai de chaque joueur : son écran se ferme, et on révèle si tout le monde a fini */
function graceTimers(c) {
  [...new Set(c.until)]
    .filter((u) => u > Date.now() && u < CD_END)
    .forEach((u) =>
      setTimeout(
        () => {
          if (GAME && GAME.cur === c && c.state === 'listen' && !c.userPaused) {
            phonePushAll();
            phoneTryEnd(c);
          }
        },
        u - Date.now() + 60,
      ),
    );
}
/* Plus personne ne peut répondre → on révèle */
function phoneTryEnd(c) {
  if (c.userPaused) return;
  if (c.stopBy != null || c.state !== 'listen' || c.lockN < 1) return;
  const now = Date.now();
  const on = (k) => {
    const x = NET.players.get(GAME.players[k] && GAME.players[k].id);
    return !x || x.online;
  }; // un téléphone absent ne fait pas attendre
  if (c.until && c.tp.some((t, k) => !t.locked && c.until[k] > now && on(k))) return;
  const P = GAME.players[c.first];
  stopCountdown();
  c.stopBy = c.firstBy;
  $('g-msg').innerHTML = `✋ <b>${P ? P.av + ' ' + esc(P.name) : esc(c.firstBy)}</b> a stoppé la manche !`;
  phonePushAll();
  setTimeout(() => {
    if (GAME && GAME.cur === c && c.state === 'listen') goReveal();
  }, 1000); // le temps de voir le STOP et de recevoir le dernier choix de chaque téléphone
}
/* Points du mode téléphones : ceux du mode tactile, plus le pari du STOP.
   3 bonnes réponses sur 3 : +2 ; une faute : −1 (il reste 1 point) ; moins de 2 bonnes : 0 point pour la chanson et −2.
   Stopper n'est rentable qu'en étant plutôt sûr de soi, et au hasard on perd toujours (sim/stop.py, sim/bot.py). */
function phoneScore(c) {
  c.tres.forEach((r, i) => {
    const core = (r.slotOk ? 1 : 0) + (r.artistOk ? 1 : 0) + (r.titleOk ? 1 : 0),
      x = c.dbl ? 2 : 1;
    r.core = core;
    if (c.first === i && c.tp[i].locked) {
      if (!GAME.st.malus) {
        if (core >= 2) r.bonus = core === 3 ? 1 : 0.5;
      } else if (core === 3) r.bonus = 2;
      else {
        r.fail = true;
        if (core < 2) {
          r.pts = -2;
          return;
        }
        r.bonus = -1;
      }
    }
    r.pts = (r.val + r.bonus) * GAME.hcap[i] * x;
  });
}
/* Compteurs d'un joueur pour les prix de fin de partie */
const phoneStat = () => ({ stops: 0, fails: 0, perfect: 0, streak: 0, best: 0 });
/* Met ces compteurs à jour après une manche */
function phoneStats(c) {
  c.tres.forEach((r, i) => {
    const s = GAME.stat[i];
    if (c.first === i) {
      if (r.fail || r.core < 2) s.fails++;
      else s.stops++;
    }
    if (r.core === 3) s.perfect++;
    s.streak = r.core >= 2 ? s.streak + 1 : 0;
    s.best = Math.max(s.best, s.streak);
  });
  c.revAt = Date.now();
  c.ready = new Set();
}
/* Début d'une manche ; la dernière chanson peut compter double */
function phoneArm(c) {
  c.dbl = !!GAME.st.last2 && GAME.st.end === 'songs' && GAME.maxSongs > 1 && GAME.log.length + 1 >= GAME.maxSongs;
  $('g-dbl').classList.toggle('hidden', !c.dbl);
  if (c.dbl) phoneSplash('✨ ×2<small>Dernière chanson : points doublés !</small>', 1500);
}
/* Phrase de la révélation : stop réussi ou raté */
function phoneVerdict(c) {
  const f = c.first != null ? GAME.players[c.first] : null,
    r = f ? c.tres[c.first] : null,
    all = c.tres.map((x, i) => (x.core === 3 ? i : -1)).filter((i) => i >= 0 && i !== c.first);
  $('rv-verdict').innerHTML = f
    ? r.fail
      ? `💥 Stop raté pour <b>${f.av} ${esc(f.name)}</b> : ${r.core} sur 3, ${r.core === 2 ? '−1' : '0 point et −2'}`
      : r.core === 3
        ? `⚡ Stop parfait de <b>${f.av} ${esc(f.name)}</b> !`
        : `✋ Stop de <b>${f.av} ${esc(f.name)}</b> : ${r.core} sur 3`
    : c.full3
      ? "👌 Tout le monde a répondu, personne n'a osé le stop"
      : "⏱ Personne n'a stoppé";
  if (all.length)
    $('rv-verdict').innerHTML +=
      `<div class="small">Aussi 3 sur 3 : ${all.map((i) => esc(GAME.players[i].name)).join(', ')}</div>`;
  phoneReadyUI(c);
}
/* « Suite » : quand plus de la moitié des téléphones connectés l'ont demandé, on enchaîne sans toucher l'ordinateur */
function phoneNeed() {
  const n = GAME.players.filter((p) => {
    const x = NET.players.get(p.id);
    return x && x.online;
  }).length;
  return Math.floor(n / 2) + 1;
}
/* Un joueur est prêt pour la suite */
function phoneReady(c, id) {
  if (c.userPaused || c.state !== 'reveal' || !c.ready || !phoneVote() || Date.now() - c.revAt < 1200) return;
  c.ready.add(id);
  phoneReadyUI(c);
  phoneBoard();
  phonePushAll();
  if (c.ready.size >= phoneNeed()) commitRound();
}
/* « Prêt » entre deux chansons, pour ne pas attendre le compte à rebours. Après la dernière, le podium vient tout seul,
   sauf en mode Sing (on chante jusqu'au bout) ou avec le réglage « révéler et attendre ». */
const phoneLast = () =>
  GAME.st.end === 'songs'
    ? GAME.log.length + 1 >= GAME.maxSongs
    : GAME.players.some((p, i) => wonCount(i) >= GAME.st.n);
/* Le bouton « Prêt » a-t-il un sens maintenant ? */
const phoneVote = () => !!(GAME.sing || !GAME.st.auto || !phoneLast());
/* Nombre de joueurs prêts */
function phoneReadyUI(c) {
  $('rv-ready').textContent = !phoneVote()
    ? c.stay
      ? '⏸ En pause'
      : ''
    : `👍 Prêts : ${c.ready ? c.ready.size : 0} sur ${phoneNeed()} téléphone${phoneNeed() > 1 ? 's' : ''} nécessaire${phoneNeed() > 1 ? 's' : ''}`;
}
/* ---------- Karaoké et défi « paroles » sur les téléphones ---------- */
function phoneDefiAsk(d, box) {
  d.ans = new Map();
  box.innerHTML = `<div class="dh">🎯 N'oubliez pas les paroles ! <b id="kd-cd"></b></div>
    <div class="dl">${d.ws.map((x, j) => (d.mask.includes(j) ? '<span class="kblank">' + esc(x) + '</span>' : esc(x))).join(' ')}</div>
    <div class="row"><span class="res" id="kd-res">📱 Écrivez la suite sur vos téléphones : +1 point</span></div>`;
  box.classList.remove('hidden');
  fxSound('top');
  phonePushAll();
}
/* Réponse au défi des paroles : le premier juste gagne */
function phoneDefiAnswer(id, m) {
  const d = K && K.defi;
  if (!d || !d.open || d.done || !d.ans || m.i !== d.i || typeof m.a !== 'string') return;
  const o = d.ans.get(id);
  if (o && o.n >= (+m.n || 0)) return; // messages arrivés dans le désordre
  d.ans.set(id, { a: m.a.slice(0, 80), n: +m.n || 0 });
  const w = GAME.players.filter((p) => {
      const x = d.ans.get(p.id);
      return x && x.a.trim();
    }),
    r = K.el.querySelector('#kd-res');
  if (r)
    r.textContent = w.length
      ? '✍️ ' + w.map((p) => p.av + ' ' + p.name).join(' · ')
      : '📱 Écrivez la suite sur vos téléphones : +1 point';
}
/* La chanson a chanté la réponse : tous ceux qui l'avaient marquent 1 point */
function phoneDefiEnd() {
  const d = K && K.defi;
  if (!d || d.done) return;
  d.done = true;
  d.won = [];
  GAME.kpts = GAME.kpts || GAME.players.map(() => 0);
  GAME.players.forEach((p, i) => {
    const x = d.ans.get(p.id);
    if (x && x.a.trim() && karaJudge(x.a, d.answer)) {
      d.won.push(p.id);
      GAME.scores[i] += 1;
      GAME.kpts[i]++;
    }
  });
  karaDefiReveal(null);
  const w = GAME.players.filter((p) => d.won.includes(p.id));
  K.el.querySelector('#kd-res').innerHTML = w.length
    ? `<span class="ok">✔ +1 point : ${w.map((p) => p.av + ' ' + esc(p.name)).join(' · ')}</span>`
    : `Personne cette fois : « ${esc(d.answer)} »`;
  if (w.length) fxCelebrate('defi');
  phoneBoard();
  phonePushAll();
  const k = K;
  setTimeout(() => {
    if (K === k && d.open) karaDefiClose();
  }, 4000);
}
/* Paroles à montrer sur le téléphone, sans les mots cachés du défi */
function phoneKara(p) {
  if (!K || !K.el || K.c !== GAME.cur) return null;
  const d = K.defi,
    hide = d && !d.shown ? d.i : -1,
    r2 = (x) => Math.round(x * 100) / 100;
  if (!K.lines.length) return K.plain ? { plain: K.plain } : null;
  const o = {
    sync: !(K.preview && K.off == null),
    t: karaClock(),
    play: !!GAME.playing && !K.paused,
    lines: K.lines.map((l, i) => [
      r2(l.t),
      i === hide
        ? karaWords(l.txt)
            .map((x, j) => (d.mask.includes(j) ? '＿＿' : x))
            .join(' ')
        : l.txt,
    ]),
  };
  if (d && d.open && d.ws) {
    const mine = d.ans && d.ans.get(p.id);
    o.defi = {
      i: d.i,
      at: K.lines[d.i].t,
      words: d.ws.map((x, j) => (d.mask.includes(j) && !d.shown ? null : x)),
      n: d.mask.length,
      a: mine ? mine.a : '',
      done: !!d.done,
      ok: !!(d.won && d.won.includes(p.id)),
      answer: d.done ? d.answer : null,
    };
  }
  return o;
}
let SPL = null;
/* Grand message au centre de l'écran */
function phoneSplash(html, ms) {
  const e = $('splash');
  e.innerHTML = `<div>${html}</div>`;
  e.classList.remove('hidden');
  e.firstChild.getBoundingClientRect();
  clearTimeout(SPL);
  SPL = setTimeout(() => e.classList.add('hidden'), ms);
}
/* 3, 2, 1… */
async function phoneCount() {
  for (const n of ['3', '2', '1']) {
    if (!GAME || GAME.over) break;
    phoneSplash(n, 850);
    fxSound('top');
    await new Promise((z) => setTimeout(z, 900));
  }
}
/* Fait flotter un emoji sur le grand écran */
function phoneEmo(id, e) {
  const p = NET.players.get(id),
    now = Date.now();
  if (!p || !Number.isInteger(e) || !EMOS[e] || now - (p.emoAt || 0) < 350 || $('emos').childElementCount > 30) return;
  p.emoAt = now;
  const x = document.createElement('span');
  x.style.left = (NET.lobby ? 62 + Math.random() * 30 : 6 + Math.random() * 84) + 'vw'; // au salon : jamais devant le QR code
  x.innerHTML = `${EMOS[e]}<small>${esc(p.calc.name)}</small>`;
  $('emos').appendChild(x);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  x.animate(
    calm
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
          { transform: 'translateY(0) scale(.4)', opacity: 0 },
          { transform: 'translateY(-12vh) scale(1.15)', opacity: 1, offset: 0.2 },
          { transform: `translate(${Math.random() * 60 - 30}px,-52vh)`, opacity: 0 },
        ],
    { duration: 2600, easing: 'ease-out' },
  ).onfinish = () => x.remove();
}
/* Anneau de temps de l'écran commun */
function phoneRing() {
  const c = GAME && GAME.cur;
  if (!c || !GAME.phone || GAME.over || c.state !== 'listen') return;
  const lim = (GAME.st.listen || 0) * 1000,
    g = CD_END > 0,
    left = g ? Math.max(0, CD_END - nowP(c)) : Math.max(0, lim - (c.elapsed || 0)),
    tot = g ? (c.grace || 5) * 1000 : lim,
    s = Math.ceil(left / 1000);
  const show = c.armed && (g || lim > 0);
  $('ring-t').textContent = c.userPaused ? '⏸' : show ? s : '♪';
  $('ring-c').style.strokeDashoffset = show ? 326.7 * (1 - Math.min(1, left / tot)) : 0;
  $('g-ring').classList.toggle('hot', show && s <= 5);
  if (show && s <= 5 && s > 0 && c.tickS !== s && GAME.playing) {
    c.tickS = s;
    fxSound('tick');
  }
}
/* Écran final */
function phoneAwards() {
  const B = GAME.byField,
    S = GAME.stat,
    P = GAME.players,
    out = [];
  const add = (ic, t, val, unit, min = 1) => {
    const v = P.map((_, i) => val(i)),
      m = Math.max(0, ...v);
    if (m < min) return;
    const w = P.filter((_, i) => v[i] === m);
    if (w.length > 2) return;
    out.push({ ic, t, who: w.map((p) => p.name).join(' et '), ids: w.map((p) => p.id), d: unit(m) });
  };
  const pl = (n, a, b) => `${n} ${n > 1 ? b : a}`;
  add(
    '⚡',
    'Gâchette',
    (i) => S[i].stops,
    (n) => pl(n, 'stop réussi', 'stops réussis'),
  );
  add(
    '📅',
    'Machine à remonter le temps',
    (i) => B[i].year,
    (n) => pl(n, 'année bien placée', 'années bien placées'),
  );
  add(
    '🎤',
    "Oreille d'or",
    (i) => B[i].artist,
    (n) => pl(n, 'artiste trouvé', 'artistes trouvés'),
  );
  add(
    '🎵',
    'Roi des titres',
    (i) => B[i].title,
    (n) => pl(n, 'titre trouvé', 'titres trouvés'),
  );
  if (GAME.kpts)
    add(
      '🎶',
      'Mémoire des paroles',
      (i) => GAME.kpts[i],
      (n) => pl(n, 'défi réussi', 'défis réussis'),
    );
  add(
    '🔥',
    'En feu',
    (i) => S[i].best,
    (n) => `${n} chansons réussies à la suite`,
    3,
  );
  add(
    '💥',
    'Trop pressé',
    (i) => S[i].fails,
    (n) => pl(n, 'stop raté', 'stops ratés'),
  );
  return out;
}
/* Podium et prix de fin de partie */
function phonePodium() {
  const R = phoneRank(),
    top = R.slice(0, 3),
    H = [210, 150, 105],
    ord = [1, 0, 2].filter((k) => top[k]);
  $('podium').classList.remove('hidden');
  $('awards').classList.remove('hidden');
  $('podium').innerHTML = ord
    .map((k) => {
      const r = top[k],
        p = GAME.players[r.i];
      return `<div class="pod" style="--pc:${p.hue}"><div class="av">${p.av}</div><div class="who">${esc(p.name)}</div><div class="blk" style="height:${H[r.pos - 1] || 105}px;animation-delay:${[1.1, 0.6, 0.1][k]}s">${['🥇', '🥈', '🥉'][r.pos - 1] || ''}<small>${fmt(r.score)} pts</small></div></div>`;
    })
    .join('');
  GAME.awards = phoneAwards();
  $('awards').innerHTML = GAME.awards
    .map(
      (a) =>
        `<div class="aw"><i>${a.ic}</i><span class="small">${a.t}</span><b>${esc(a.who)} <span class="small">${a.d}</span></b></div>`,
    )
    .join('');
}
/* Effet du parcours, montré au joueur : combien de chansons il connaît sans doute, et de quelles années (sans citer de titre) */
function phoneFit(p) {
  const w = settings().taste,
    key = p.js + w;
  if (p.fitKey === key) return p.fit;
  TASTE.w = w;
  const S = allSongs().filter((s) => !isClassic(s) || p.calc.genres.includes('classique')),
    Y = S.filter((s) => familiarity(p.calc, s) >= 0.5)
      .map((s) => s.year)
      .sort((a, b) => a - b);
  p.fitKey = key;
  p.fit = { n: Y.length, tot: S.length, a: Y[Math.floor(Y.length * 0.1)], b: Y[Math.floor(Y.length * 0.9)] };
  return p.fit;
}
/* Classement, avec les ex æquo */
function phoneRank() {
  const o = GAME.players
    .map((p, i) => ({ i, id: p.id, name: p.name, score: GAME.scores[i], nc: wonCount(i) }))
    .sort((a, b) => b.score - a.score || b.nc - a.nc);
  let pos = 0;
  o.forEach((r, k) => {
    if (!k || r.score !== o[k - 1].score || r.nc !== o[k - 1].nc) pos = k + 1;
    r.pos = pos;
  });
  return o;
}
/* Tout ce qu'un téléphone doit afficher. La solution n'y figure jamais avant la révélation */
function phoneState(p) {
  const B = {
    t: 'state',
    name: p.calc.name,
    av: p.calc.av,
    hue: p.calc.hue,
    eff: lvEff(p.calc),
    np: lvCount(p.calc),
    lk: lvLive() && phoneIdx(p.id) >= 0,
    write: (GAME && !GAME.over && !NET.lobby ? GAME.st : settings()).input === 'write',
  };
  if (!GAME || !GAME.phone || NET.lobby)
    return {
      ...B,
      phase: 'lobby',
      fit: phoneFit(p),
      stats: stPhone(p),
      names: [...NET.players.values()].map((x) => x.calc.av + ' ' + x.calc.name),
    };
  const i = phoneIdx(p.id),
    c = GAME.cur;
  const rank = () =>
    phoneRank().map((r) => ({
      pos: r.pos,
      name: GAME.players[r.i].av + ' ' + r.name,
      score: r.score,
      me: r.id === p.id,
      pts: c && c.tres && c.tres[r.i] ? c.tres[r.i].pts : 0,
    }));
  if (GAME.over)
    return {
      ...B,
      phase: 'end',
      stats: stPhone(p),
      awards: (GAME.awards || []).filter((a) => a.ids.includes(p.id)).map((a) => ({ ic: a.ic, t: a.t, d: a.d })),
      rank: rank(),
      score: i >= 0 ? GAME.scores[i] : null,
    };
  if (i >= 0 && !c) return { ...B, phase: 'ready', n: 1 };
  if (i < 0 || !c || !c.tp || !c.tp[i]) return { ...B, phase: 'wait' };
  const tp = c.tp[i],
    S = {
      ...B,
      lev: tp.lev,
      write: c.write,
      r: c.rid,
      n: GAME.log.length + 1,
      score: GAME.scores[i],
      hcap: GAME.hcap[i],
      stop: GAME.st.stop,
      malus: GAME.st.malus,
      dbl: !!c.dbl,
      streak: GAME.stat[i].streak,
    };
  const cards = () =>
    sortedCards(i).map((x) => ({ year: x.year, title: x.birth ? '' : x.title, birth: x.birth ? 1 : undefined }));
  if (c.state === 'listen') {
    if (!c.armed) return { ...S, phase: 'ready' };
    const lim = (GAME.st.listen || 0) * 1000,
      now = nowP(c),
      out = c.until && !tp.locked && c.until[i] <= now,
      left = c.until ? Math.max(0, c.until[i] - now) : lim ? Math.max(0, lim - (c.elapsed || 0)) : null;
    return {
      ...S,
      phase: c.stopBy != null || out ? 'stop' : 'listen',
      by: c.stopBy || c.firstBy || null,
      wait: !!out && c.stopBy == null,
      left,
      total: c.until ? c.g[i] * 1000 : lim,
      first: c.firstBy || null,
      grace: !!c.until,
      paused: !!c.userPaused,
      cards: cards(),
      ...(c.write
        ? { ha: lvHint(c.s.artist, tp.lev), ht: lvHint(c.s.title, tp.lev) }
        : { artists: tp.pa.map((j) => c.opts.artists[j]), titles: tp.pt.map((j) => c.opts.titles[j]) }),
      sel: {
        slot: tp.slot,
        a: tp.artist == null ? null : tp.pa.indexOf(tp.artist),
        ti: tp.title == null ? null : tp.pt.indexOf(tp.title),
        at: tp.artistTxt,
        tt: tp.titleTxt,
        lock: tp.locked,
      },
    };
  }
  if (c.tres && c.tres[i]) {
    const r = c.tres[i];
    return {
      ...S,
      phase: 'reveal',
      vote: phoneVote(),
      next: NX && !c.userPaused ? NX_LEFT * 1000 : null,
      paused: !!c.userPaused,
      last: phoneLast(),
      kara: phoneKara(p),
      by: c.firstBy || null,
      song: {
        year: c.s.year,
        artist: c.full || c.s.artist,
        title: c.s.title,
        img: c.track && /^https:\/\//.test(c.track.img || '') ? c.track.img : null,
      },
      ready: c.ready ? c.ready.size : 0,
      need: phoneNeed(),
      voted: !!(c.ready && c.ready.has(p.id)),
      cards: cards().filter((x) => !(r.slotOk && !x.birth && x.year === c.s.year && x.title === c.s.title)),
      res: {
        slot: r.slotOk,
        artist: r.artistOk,
        title: r.titleOk,
        bonus: r.bonus,
        fail: !!r.fail,
        first: c.first === i,
        core: r.core,
        ca: c.write ? tp.artistTxt : tp.artist == null ? '' : c.opts.artists[tp.artist],
        ct: c.write ? tp.titleTxt : tp.title == null ? '' : c.opts.titles[tp.title],
        pts: r.pts,
        where: r.where,
      },
      rank: rank(),
    };
  }
  return null; // entre deux chansons : le téléphone garde l'écran de résultat
}
/* Envoie son état à chaque téléphone */
function phonePushAll() {
  if (!NET.on) return;
  NET.players.forEach((p) => {
    const s = phoneState(p);
    if (s) NET.out[p.id] = s;
  });
  netFlush();
}
/* Envoi groupé : un seul à la fois, seul le dernier état de chacun compte */
async function netFlush() {
  if (NET.busy || NET.stopped) return;
  NET.busy = true;
  while (Object.keys(NET.out).length) {
    const o = NET.out;
    NET.out = {};
    try {
      const r = await fetch('/api/host/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ States: o }),
      });
      if (!r.ok) throw 0;
    } catch (e) {
      NET.out = { ...o, ...NET.out };
      await new Promise((z) => setTimeout(z, 800));
      if (NET.stopped) break;
    }
  }
  NET.busy = false;
}
/* Écran commun : classement en direct, qui a répondu à quoi (sans montrer les réponses) */
function phoneBoard() {
  const g = $('g-players'),
    c = GAME.cur;
  g.classList.remove('tgrid');
  g.classList.add('pboard');
  g.classList.toggle('many', GAME.players.length > 12);
  const old = new Map([...g.children].map((e) => [e.dataset.id, e.getBoundingClientRect()])),
    R = phoneRank();
  g.innerHTML = R.map((q) => {
    const i = q.i,
      p = GAME.players[i],
      tp = c && c.tp ? c.tp[i] : null,
      r = c && c.tres ? c.tres[i] : null,
      net = NET.players.get(p.id),
      easy = !(c && c.write),
      live = tp && c.state === 'listen',
      S = GAME.stat ? GAME.stat[i] : null;
    const dot = (on, l) => `<span class="pd${on ? ' on' : ''}">${l}</span>`,
      rr = (ok, l) => `<span class="pd ${ok ? 'ok' : 'ko'}">${l}${ok === 0.5 ? '½' : ok ? '✔' : '✘'}</span>`;
    const mid = r
      ? rr(r.slotOk, '📅') +
        rr(r.artistOk, '🎤') +
        rr(r.titleOk, '🎵') +
        `<b class="ppts${r.pts < 0 ? ' neg' : ''}">${sgn(r.pts)}${r.fail ? ' 💥' : r.bonus ? ' ⚡' : ''}</b>`
      : live
        ? dot(tp.slot != null, '📅') +
          dot(easy ? tp.artist != null : tp.artistTxt.trim().length > 1, '🎤') +
          dot(easy ? tp.title != null : !!tp.titleTxt.trim(), '🎵')
        : '';
    return `<div class="pt${live && tp.locked ? ' stop' : ''}${net && net.online ? '' : ' off'}" data-id="${esc(p.id)}" style="--pc:${p.hue}"><div class="pth"><span class="nm">${p.av} ${esc(p.name)}</span><span class="sc">${fmt(GAME.scores[i])}</span></div>
      <div class="ptm">${q.score > 0 ? ['🥇 ', '🥈 ', '🥉 '][q.pos - 1] || q.pos + 'ᵉ · ' : ''}${tp ? LVI[tp.lev].ic + ' ' : ''}${wonCount(i)} carte${wonCount(i) > 1 ? 's' : ''}${GAME.hcap[i] > 1 ? ' · ×' + fmt(GAME.hcap[i]) : ''}${S && S.streak >= 2 ? ' · 🔥 ' + S.streak + ' de suite' : ''}${net ? (net.online ? '' : ' · 📵 absent') : ' · parti'}${r && c.ready && c.ready.has(p.id) ? ' · <span class="rdy">👍</span>' : ''}</div><div class="ptd">${live && tp.locked ? '<b>✋ STOP</b>' : mid}</div></div>`;
  }).join('');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    for (const e of g.children) {
      const a = old.get(e.dataset.id);
      if (!a) continue;
      const b = e.getBoundingClientRect(),
        x = a.left - b.left,
        y = a.top - b.top;
      if (Math.abs(x) + Math.abs(y) > 4)
        e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], {
          duration: 700,
          easing: 'cubic-bezier(.2,.9,.3,1)',
        });
    }
}
