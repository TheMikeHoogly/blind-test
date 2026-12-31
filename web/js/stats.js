/* =====================================================================
   STATISTIQUES SUR TOUTES LES PARTIES
   Une partie finie (au moins 3 chansons, hors mode test) est enregistrée sur l'ordinateur :
   par le programme dans un fichier (GAMES.file), ou dans le navigateur si la page est ouverte sans lui.
   Une personne = même année de naissance ET (même téléphone OU même prénom). Tout se recalcule à partir des parties.
   ===================================================================== */
const GAMES = { list: [], file: null, view: 'group' };
const ST_MIN = 3; // en dessous, un pourcentage ne veut rien dire
/* Prénom sans accents ni majuscules, pour les comparaisons */
const stName = (s) =>
  String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
/* Lit les parties enregistrées */
async function gamesLoad() {
  if (NET.on) {
    try {
      const j = await (await fetch('/api/host/games', { cache: 'no-store' })).json();
      GAMES.list = Array.isArray(j.games) ? j.games : [];
      GAMES.file = j.file;
      return;
    } catch (e) {}
  }
  GAMES.list = lsGet('bt_games', []);
}
/* Appelé à chaque chanson comptée : r = pour chaque joueur, année / artiste / titre trouvés (0, ½ ou 1) */
function statRound(c, r) {
  if (!GAME || c.recorded) return;
  c.recorded = true;
  (GAME.hist = GAME.hist || []).push({
    y: c.s.year,
    g: c.s.genre || 'pop',
    a: c.s.artist,
    t: c.s.title,
    l: c.s.lang || '',
    tr: c.track ? [c.track.name || '', c.track.artists || ''] : null,
    ...(c.wrong ? { wr: c.wrong } : {}),
    st: c.stopAt && c.armAt ? Math.round((c.stopAt - c.armAt) / 100) / 10 : null,
    by: c.stopAt ? GAME.players[c.first] : null,
    r: r.map((x, i) => ({ p: GAME.players[i], v: x, d: statDetail(c, i, x) })),
  });
}
/* Détail d'une manche pour un joueur, pour régler la difficulté : [propositions, secondes avant sa dernière réponse, réponses manquantes au stop, à la fin, délai reçu, a terminé,
   et si l'artiste ou le titre est faux ou laissé vide : artiste choisi, titre choisi, artistes proposés, titres proposés] */
function statDetail(c, i, v) {
  const t = c.tp && c.tp[i];
  if (!t) return null;
  const s = t.chg && c.armAt ? Math.round((t.chg - c.armAt) / 100) / 10 : null;
  return [
    t.n || null,
    s,
    t.miss ?? null,
    lvMissing(t, c.write),
    c.g ? c.g[i] : null,
    t.locked ? 1 : 0,
    ...(!c.write && t.pa && !(v && v[1] && v[2])
      ? [
          t.artist == null ? null : c.opts.artists[t.artist],
          t.title == null ? null : c.opts.titles[t.title],
          t.pa.map((j) => c.opts.artists[j]),
          t.pt.map((j) => c.opts.titles[j]),
        ]
      : []),
  ];
}
/* Enregistre la partie qui vient de finir */
async function gameSave() {
  const h = GAME.hist || [];
  if (GAME.saved || GAME.demo || h.length < ST_MIN) return false;
  GAME.saved = true;
  const P = GAME.players,
    named = P.filter((p) => p.id || !/^Joueur \d+$/.test(p.name));
  if (!named.length) return false;
  const pos = new Map(phoneRank().map((r) => [r.i, r.pos])),
    S = GAME.stat || [],
    K = GAME.kpts || [];
  const g = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    at: new Date().toISOString(),
    src: GAME.demo ? 'test' : MUSIC.src,
    players: P.map((p, i) => ({
      uid: p.uid || null,
      name: p.raw || p.name,
      av: p.av || '🎵',
      birth: p.birth,
      lev: lvNorm(p.level),
      alv: GAME.lv && GAME.lv.has(lvKey(p)) ? LVK.indexOf(LV_OF[GAME.lv.get(lvKey(p)).i]) : null,
      ...(GAME.lv && GAME.lv.has(lvKey(p))
        ? { k: Math.round(lvK(GAME.lv.get(lvKey(p))) * 1000) / 1000, sl: GAME.lv.get(lvKey(p)).sl }
        : {}),
      score: Math.round(GAME.scores[i] * 100) / 100,
      pos: pos.get(i),
      h: GAME.hcap[i],
      ok: S[i] ? S[i].stops : 0,
      ko: S[i] ? S[i].fails : 0,
      best: S[i] ? S[i].best : 0,
      par: K[i] || 0,
    })),
    songs: h.map((s) => ({
      y: s.y,
      g: s.g,
      a: s.a,
      t: s.t,
      r: P.map((p) => {
        const x = s.r.find((o) => o.p === p || (p.id && o.p.id === p.id));
        return x ? x.v : null;
      }),
      d: P.map((p) => {
        const x = s.r.find((o) => o.p === p || (p.id && o.p.id === p.id));
        return (x && x.d) || null;
      }),
      st: s.st,
      tr: s.tr,
      ...(s.wr ? { wr: s.wr } : {}),
      by: s.by ? P.findIndex((p) => p === s.by || (p.id && p.id === s.by.id)) : null,
    })),
  };
  GAMES.list.push(g);
  GAME.savedId = g.id;
  if (NET.on) {
    try {
      const r = await fetch('/api/host/game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(g),
      });
      if (!r.ok) throw 0;
    } catch (e) {
      toast("⚠ Cette partie n'a pas pu être enregistrée dans les statistiques.");
    }
  } else lsSet('bt_games', GAMES.list.slice(-300));
  return true;
}
/* --- calculs --- */
function stPeople(games) {
  const byU = new Map(),
    byN = new Map(),
    P = new Map();
  let n = 0;
  const find = (p, used) => {
    const u = p.uid && byU.get(p.uid + '|' + p.birth),
      m = byN.get(stName(p.name) + '|' + p.birth);
    return u != null && !(used && used.has(u)) ? u : m != null && !(used && used.has(m)) ? m : null;
  };
  const keys = games.map((g) => {
    const used = new Set();
    return g.players.map((p) => {
      let k = find(p, used);
      if (k == null) k = n++;
      used.add(k);
      if (p.uid) byU.set(p.uid + '|' + p.birth, k);
      byN.set(stName(p.name) + '|' + p.birth, k);
      P.set(k, { k, name: p.name, av: p.av });
      return k;
    });
  });
  return { P, keys, find };
}
/* Totaux par personne */
function stCompute(games, only) {
  // only : tableau de clés → parties jouées par exactement ce groupe
  const { P, keys, find } = stPeople(GAMES.list),
    A = new Map(),
    used = [],
    want = only && [...only].sort().join();
  GAMES.list.forEach((g, gi) => {
    if (games && !games.includes(g)) return;
    const ks = keys[gi];
    if (want != null && [...ks].sort().join() !== want) return;
    used.push({ g, ks });
    g.players.forEach((p, i) => {
      const k = ks[i];
      let a = A.get(k);
      if (!a)
        A.set(
          k,
          (a = {
            k,
            games: 0,
            multi: 0,
            wins: 0,
            songs: 0,
            pts: 0,
            rec: null,
            y: 0,
            a: 0,
            t: 0,
            ok: 0,
            ko: 0,
            best: 0,
            par: 0,
            perf: 0,
            dec: {},
            gen: {},
            lev: {},
          }),
        );
      const mine = g.songs.map((s) => [s, s.r[i]]).filter((x) => x[1]);
      a.games++;
      if (g.players.length > 1) {
        a.multi++;
        if (p.pos === 1) a.wins++;
      }
      a.songs += mine.length;
      a.pts += p.score;
      a.ok += p.ok || 0;
      a.ko += p.ko || 0;
      a.par += p.par || 0;
      a.best = Math.max(a.best, p.best || 0);
      a.lev[p.lev] = (a.lev[p.lev] || 0) + 1;
      if (mine.length) {
        const pps = p.score / mine.length;
        if (!a.rec || pps > a.rec.pps) a.rec = { pps, score: p.score, at: g.at };
      }
      for (const [s, v] of mine) {
        a.y += v[0];
        a.a += v[1];
        a.t += v[2];
        const c = v[0] + v[1] + v[2];
        if (c >= 3) a.perf++;
        for (const [m, q] of [
          [a.dec, s.y < 1900 ? Math.floor(s.y / 100) * 100 : Math.floor(s.y / 10) * 10],
          [a.gen, s.g],
        ]) {
          const z = m[q] || (m[q] = [0, 0]);
          z[0] += c / 3;
          z[1]++;
        }
      }
    });
  });
  const rows = [...A.values()]
    .map((a) => ({ ...a, ...P.get(a.k) }))
    .sort(
      (x, y) =>
        y.wins / Math.max(1, y.multi) - x.wins / Math.max(1, x.multi) ||
        y.pts / Math.max(1, y.songs) - x.pts / Math.max(1, x.songs),
    );
  return { rows, used, find, P };
}
/* Face à face entre deux personnes */
function stDuel(used, k1, k2) {
  let a = 0,
    b = 0,
    n = 0;
  used.forEach(({ g, ks }) => {
    const i = ks.indexOf(k1),
      j = ks.indexOf(k2);
    if (i < 0 || j < 0) return;
    n++;
    const x = g.players[i].pos,
      y = g.players[j].pos;
    if (x < y) a++;
    else if (y < x) b++;
  });
  return { a, b, n };
}
/* Pourcentage */
const pct = (x, n) => (n ? Math.round((x / n) * 100) + ' %' : '–');
/* Nom d'un genre */
const stGenre = (g) => (GENRES.find((x) => x[0] === g) || [g, g])[1];
/* Meilleur genre ou décennie, avec assez de chansons pour que ce soit parlant */
const stBest = (m, lab) => {
  const l = Object.entries(m)
    .filter(([, v]) => v[1] >= ST_MIN)
    .sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]);
  return l.length && l[0][1][0] > 0 ? { l: lab(l[0][0]), p: Math.round((l[0][1][0] / l[0][1][1]) * 100) } : null;
};
/* Nom d'une décennie ou d'un siècle */
const stDec = (d) => (d < 1900 ? century(+d) + ' siècle' : d < 2000 ? `années ${String(d).slice(2)}` : `années ${d}`);
/* Date dans la langue du jeu */
const stDate = (s) =>
  new Date(s).toLocaleDateString({ de: 'de-CH', en: 'en-GB', es: 'es' }[LANG] || 'fr-CH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
/* Les personnes présentes, si toutes sont connues */
function stGroup() {
  const { find } = stPeople(GAMES.list),
    L = GAME && GAME.over && !NET.lobby ? GAME.players : phoneMode() ? netPlayers() : [];
  if (!L.length) return null;
  const ks = L.map((p) => find({ uid: p.uid, name: p.raw || p.name, birth: p.birth }));
  return ks.some((k) => k == null) || new Set(ks).size !== ks.length ? null : ks;
}

/* --- affichage --- */
function stTable(C) {
  return `<div class="stw"><table class="stt"><tr><th>Joueur</th><th>Parties</th><th>Victoires</th><th>Points par chanson</th><th>Années</th><th>Artistes</th><th>Titres</th><th>Stops réussis</th><th>Meilleure série</th><th>Paroles</th></tr>${C.rows.map((r, i) => `<tr><td><b>${r.av} ${esc(r.name)}</b></td><td>${r.games}</td><td><b>${r.multi ? r.wins : '–'}</b>${r.multi ? ` <small>${pct(r.wins, r.multi)}</small>` : ''}</td><td><b>${r.songs ? (r.pts / r.songs).toFixed(1).replace('.', ',') : '–'}</b></td><td>${pct(r.y, r.songs)}</td><td>${pct(r.a, r.songs)}</td><td>${pct(r.t, r.songs)}</td><td>${r.ok + r.ko ? `${r.ok} sur ${r.ok + r.ko}` : '–'}</td><td>${r.best || '–'}</td><td>${r.par || '–'}</td></tr>`).join('')}</table></div>`;
}
/* Tableau joueur × genre (ou décennie) */
function stGrid(C, field, lab, order) {
  const all = {};
  C.rows.forEach((r) => Object.entries(r[field]).forEach(([k, v]) => (all[k] = (all[k] || 0) + v[1])));
  const ks = Object.keys(all).sort(order || ((a, b) => all[b] - all[a]));
  if (!ks.length) return '';
  return `<div class="stw"><table class="stt grid"><tr><th></th>${C.rows.map((r) => `<th>${r.av} ${esc(r.name)}</th>`).join('')}</tr>${ks
    .map((k) => {
      const v = C.rows.map((r) => (r[field][k] && r[field][k][1] >= ST_MIN ? r[field][k][0] / r[field][k][1] : null)),
        m = Math.max(...v.map((x) => x ?? -1));
      return `<tr><td>${esc(lab(k))}</td>${v.map((x) => `<td class="${x != null && x === m && m > 0 ? 'mx' : ''}" style="--a:${x == null ? 0 : x.toFixed(2)}">${x == null ? '·' : Math.round(x * 100) + ' %'}</td>`).join('')}</tr>`;
    })
    .join('')}</table></div>`;
}
/* Faits marquants : records, écarts, séries */
function stFacts(C) {
  const F = [],
    R = C.rows,
    big = C.used.filter((u) => u.g.players.length > 1);
  const rec = R.filter((r) => r.rec).sort((a, b) => b.rec.pps - a.rec.pps)[0];
  if (rec) F.push(['🚀', 'Meilleure partie', `${rec.av} ${rec.name}, ${fmt(rec.rec.score)} pts`, stDate(rec.rec.at)]);
  const gap = (u) => {
    const s = u.g.players.map((p) => p.score).sort((a, b) => b - a);
    return s[0] - s[1];
  };
  if (big.length > 1) {
    const u = [...big].sort((a, b) => gap(a) - gap(b))[0],
      w = [...big].sort((a, b) => gap(b) - gap(a))[0],
      win = (x) =>
        x.g.players
          .filter((p) => p.pos === 1)
          .map((p) => p.name)
          .join(' et ');
    F.push([
      '🤏',
      'Fin la plus serrée',
      gap(u) === 0 ? `Égalité : ${win(u)}` : `${win(u)}, de ${fmt(gap(u))} pt`,
      stDate(u.g.at),
    ]);
    F.push(['🏔️', 'Plus grand écart', `${win(w)}, de ${fmt(gap(w))} pts`, stDate(w.g.at)]);
  }
  let bs = null;
  R.forEach((r) => {
    let n = 0,
      m = 0;
    big.forEach((u) => {
      const i = u.ks.indexOf(r.k);
      if (i < 0) return;
      n = u.g.players[i].pos === 1 ? n + 1 : 0;
      m = Math.max(m, n);
    });
    if (m > 1 && (!bs || m > bs.m)) bs = { r, m };
  });
  if (bs) F.push(['👑', "Victoires d'affilée", `${bs.r.av} ${bs.r.name}`, `${bs.m} parties`]);
  const cnt = {};
  C.used.forEach((u) =>
    u.g.songs.forEach((s) => {
      const v = s.r.filter(Boolean),
        k = s.a + ' – ' + s.t,
        z = cnt[k] || (cnt[k] = [0, 0]);
      v.forEach((x) => {
        z[0] += x[0] + x[1] + x[2];
        z[1]++;
      });
    }),
  );
  const kp = R.filter((r) => r.perf).sort((a, b) => b.perf - a.perf)[0];
  if (kp) F.push(['💯', 'Sans-faute', `${kp.av} ${kp.name}`, `${kp.perf} chanson${kp.perf > 1 ? 's' : ''} 3 sur 3`]);
  const px = R.filter((r) => r.ko).sort((a, b) => b.ko - a.ko)[0];
  if (px)
    F.push([
      '💥',
      'Trop pressé',
      `${px.av} ${px.name}`,
      `${px.ko} stop${px.ko > 1 ? 's' : ''} raté${px.ko > 1 ? 's' : ''}`,
    ]);
  return F.length
    ? `<div id="st-facts">${F.map((f) => `<div class="aw"><i>${f[0]}</i><span class="small">${f[1]}</span><b>${esc(f[2])} <span class="small">${esc(f[3])}</span></b></div>`).join('')}</div>`
    : '';
}
/* Tableau des face à face */
function stDuels(C) {
  const R = C.rows,
    o = [];
  for (let i = 0; i < R.length; i++)
    for (let j = i + 1; j < R.length; j++) {
      const d = stDuel(C.used, R[i].k, R[j].k);
      if (d.n)
        o.push([
          d.n,
          `<div class="duel"><span>${R[i].av} ${esc(R[i].name)}</span><b>${d.a} – ${d.b}</b><span>${R[j].av} ${esc(R[j].name)}</span></div>`,
        ]);
    }
  return o
    .sort((a, b) => b[0] - a[0])
    .slice(0, 12)
    .map((x) => x[1])
    .join('');
}
/* Ouvre la fenêtre des statistiques */
function stOpen() {
  const G = stGroup(),
    Cg = G ? stCompute(null, G) : null,
    ng = Cg ? Cg.used.length : 0;
  if (!ng) GAMES.view = 'all';
  else if (GAMES.view !== 'all') GAMES.view = 'group';
  const C = GAMES.view === 'group' ? Cg : stCompute(null),
    n = C.used.length,
    o = $('stats-ov');
  const H = (t, x) => (x ? `<h3>${t}</h3>${x}` : '');
  o.innerHTML = `<div class="panel stp"><div class="row" style="justify-content:space-between"><h2 style="margin:0">📊 Statistiques</h2><button data-sclose>Fermer</button></div>
    <div class="row" style="margin:12px 0">${ng ? `<button data-sv="group" class="${GAMES.view === 'group' ? 'btn-v' : ''}">Ce groupe (${ng})</button>` : ''}<button data-sv="all" class="${GAMES.view === 'all' ? 'btn-v' : ''}">Toutes les parties (${GAMES.list.length})</button></div>
    ${
      !n
        ? `<p>Aucune partie enregistrée pour l'instant. Une partie compte dès ${ST_MIN} chansons jouées.</p>`
        : stTable(C) +
          stFacts(C) +
          H('Face à face <span class="small">(qui termine devant)</span>', stDuels(C)) +
          H(
            'Réussite par époque',
            stGrid(
              C,
              'dec',
              (k) => 'Années ' + k,
              (a, b) => a - b,
            ),
          ) +
          H('Réussite par genre', stGrid(C, 'gen', stGenre)) +
          `<p class="small">Réussite : année, artiste et titre trouvés, en moyenne. Une égalité en tête compte comme victoire pour chacun. « · » : moins de ${ST_MIN} chansons.</p>` +
          H(
            'Parties',
            `<div class="stw"><table class="stt">${[...C.used]
              .reverse()
              .slice(0, 60)
              .map(
                ({ g }) =>
                  `<tr><td>${stDate(g.at)}</td><td>${g.songs.length} chansons</td><td>${[...g.players]
                    .sort((a, b) => a.pos - b.pos)
                    .map((p) => `${['🥇', '🥈', '🥉'][p.pos - 1] || ''} ${esc(p.name)} <b>${fmt(p.score)}</b>`)
                    .join(
                      ' · ',
                    )}</td><td><button class="btn-s" data-sdel="${esc(g.id)}" aria-label="Supprimer cette partie">✕</button></td></tr>`,
              )
              .join('')}</table></div>`,
          )
    }
    ${GAMES.file ? `<p class="small">Enregistré sur cet appareil : ${esc(GAMES.file)}</p>` : ''}</div>`;
  o.classList.remove('hidden');
}
document.addEventListener('click', async (e) => {
  const t = e.target;
  if (!t.closest) return;
  if (t.closest('[data-sopen]')) return stOpen();
  if (t.id === 'stats-ov' || t.closest('[data-sclose]')) return $('stats-ov').classList.add('hidden');
  const v = t.closest('[data-sv]');
  if (v) {
    GAMES.view = v.dataset.sv;
    return stOpen();
  }
  const d = t.closest('[data-sdel]');
  if (d && confirm(i18n("Supprimer cette partie des statistiques ? C'est définitif."))) {
    const id = d.dataset.sdel;
    if (NET.on) {
      try {
        const r = await fetch('/api/host/game-del', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ID: id }),
        });
        if (!r.ok) throw 0;
      } catch (x) {
        toast('Suppression impossible.');
        return;
      }
    }
    GAMES.list = GAMES.list.filter((g) => g.id !== id);
    if (!NET.on) lsSet('bt_games', GAMES.list);
    stOpen();
    phonePushAll();
  }
});
/* Bilan du groupe sur l'écran de fin */
async function stEnd() {
  const saved = await gameSave(),
    box = $('end-stats'),
    G = saved ? stGroup() : null;
  if (!G) {
    box.classList.add('hidden');
    if (saved) phonePushAll();
    return;
  }
  const C = stCompute(null, G),
    n = C.used.length;
  box.classList.remove('hidden');
  box.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="margin:0">📊 ${n === 1 ? 'Première partie de ce groupe' : `${n} parties ensemble`}</h2><button data-sopen>Toutes les statistiques</button></div>${n > 1 ? `<div style="margin-top:10px">${stTable(C)}${stDuels(C)}</div>` : '<p class="small" style="margin-bottom:0">Rejouez avec les mêmes joueurs : vos victoires, duels et points forts s\'ajouteront ici.</p>'}`;
  phonePushAll();
}
/* Résumé personnel envoyé au téléphone */
function stPhone(p) {
  if (!GAMES.list.length) return null;
  const C = stCompute(null),
    k = C.find({ uid: p.calc.uid, name: p.calc.raw, birth: p.calc.birth }),
    a = C.rows.find((r) => r.k === k);
  if (!a) return null;
  const others = (GAME && GAME.over && !NET.lobby ? GAME.players : netPlayers())
    .filter((x) => x.id !== p.id)
    .map((x) => {
      const q = C.find({ uid: x.uid, name: x.raw || x.name, birth: x.birth });
      if (q == null || q === k) return null;
      const d = stDuel(C.used, k, q);
      return d.n ? { n: x.av + ' ' + x.name, a: d.a, b: d.b } : null;
    })
    .filter(Boolean)
    .slice(0, 8);
  return {
    g: a.games,
    m: a.multi,
    w: a.wins,
    s: a.songs,
    pps: a.songs ? a.pts / a.songs : 0,
    y: pct(a.y, a.songs),
    a: pct(a.a, a.songs),
    t: pct(a.t, a.songs),
    ok: a.ok,
    st: a.ok + a.ko,
    best: a.best,
    dec: stBest(a.dec, (d) => stDec(+d)),
    gen: stBest(a.gen, stGenre),
    vs: others,
  };
}
