/* ===== Calage automatique des paroles sur les extraits de 30 s =====
   On ne sait pas où l'extrait commence dans la chanson. Pendant l'écoute, on décode l'extrait (CORS ouvert)
   et on mesure, image par image, la « voix au centre » : énergie 1–4 kHz du centre stéréo par rapport aux côtés
   (la voix est presque toujours au milieu du mix). On cherche ensuite le décalage où le chant prévu par les
   paroles synchronisées (chaque ligne : début + durée ≈ longueur du texte) colle le mieux, avec un bonus quand
   les débuts de lignes tombent sur des attaques de voix.
   Mesuré sur 26 chansons (02.12.2026) : environ 2 calages sur 3 justes avec un seul extrait — d'où l'aide « ↺ caler »
   toujours à portée de clic, et tout calage fait à la main est mémorisé et prioritaire. */
function syncFFT(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len,
      wr = Math.cos(a),
      wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1,
        ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k,
          q = p + len / 2,
          tr = re[q] * cr - im[q] * ci,
          ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr;
        im[q] = im[p] - ti;
        re[p] += tr;
        im[p] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}
const SYNC_DT = 2048 / 44100; // pas d'analyse : ≈ 46 ms
/* Centre et réduit une série (moyenne 0, écart-type 1) */
function syncZ(x) {
  let m = 0;
  for (const a of x) m += a;
  m /= x.length || 1;
  let s = 0;
  for (const a of x) s += (a - m) * (a - m);
  s = Math.sqrt(s / (x.length || 1)) || 1;
  return Float32Array.from(x, (a) => (a - m) / s);
}
/* voix au centre (cr) et niveau global (mid), un point toutes les 46 ms ; découpé pour ne pas figer l'écran */
async function syncFeatures(buf) {
  const sr = buf.sampleRate,
    L = buf.getChannelData(0),
    R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  const N = 2048,
    HOP = 1024,
    nF = Math.max(0, Math.floor((L.length - N) / HOP)),
    B = (hz) => Math.round((hz / sr) * N);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const mr = new Float32Array(N),
    mi = new Float32Array(N),
    sr_ = new Float32Array(N),
    si = new Float32Array(N);
  const cr = new Float32Array(nF),
    mid = new Float32Array(nF),
    k0 = B(1000),
    k1 = B(4000),
    m0 = B(100),
    m1 = B(5000);
  for (let f = 0; f < nF; f++) {
    if (f % 120 === 119) await new Promise((r) => setTimeout(r, 0));
    const o = f * HOP;
    for (let i = 0; i < N; i++) {
      const l = L[o + i],
        r = R[o + i];
      mr[i] = (l + r) * 0.5 * win[i];
      sr_[i] = (l - r) * 0.5 * win[i];
      mi[i] = 0;
      si[i] = 0;
    }
    syncFFT(mr, mi);
    syncFFT(sr_, si);
    let hm = 0,
      hs = 0,
      em = 0;
    for (let k = m0; k <= m1; k++) {
      const pm = mr[k] * mr[k] + mi[k] * mi[k];
      em += pm;
      if (k >= k0 && k <= k1) {
        hm += pm;
        hs += sr_[k] * sr_[k] + si[k] * si[k];
      }
    }
    cr[f] = Math.log(1e-9 + hm) - Math.log(1e-9 + hs + hm * 0.02);
    mid[f] = Math.log(1e-7 + em);
  }
  /* moyenne par paires (46 ms) puis lissage ≈ 140 ms */
  const ds = (x) => {
    const y = new Float32Array(x.length >> 1);
    for (let i = 0; i < y.length; i++) y[i] = (x[2 * i] + x[2 * i + 1]) / 2;
    const o = new Float32Array(y.length);
    let s = 0;
    for (let i = 0; i < y.length; i++) {
      s += y[i];
      if (i >= 3) s -= y[i - 3];
      o[i] = s / Math.min(i + 1, 3);
    }
    return o;
  };
  return { cr: ds(cr), mid: ds(mid), len: L.length / sr };
}
/* note de chaque décalage possible (pas de 46 ms) pour un extrait */
function syncScores(feat, lines, end) {
  const dt = SYNC_DT,
    M = feat.cr.length,
    K = Math.ceil(end / dt) + M;
  const A = new Float32Array(K),
    S = new Float32Array(K);
  lines.forEach((l, i) => {
    if (!l.txt) return;
    const nx = lines[i + 1] ? lines[i + 1].t : l.t + 6,
      d = Math.max(0.8, Math.min(nx - l.t - 0.15, l.txt.length / 12));
    const a = Math.round(l.t / dt),
      b = Math.round((l.t + d) / dt);
    for (let k = a; k < b && k < K; k++) A[k] = 1;
    for (let k = a - 1; k <= a + 1; k++) if (k >= 0 && k < K) S[k] = Math.max(S[k], 1 - Math.abs(k - a) / 2);
  });
  const zv = syncZ(feat.cr),
    on = new Float32Array(M);
  for (let f = 3; f < M; f++) on[f] = Math.max(0, feat.cr[f] - feat.cr[f - 3]);
  const zo = syncZ(on);
  const maxK = Math.max(0, Math.round((end - M * dt) / dt)),
    sc = new Float32Array(maxK + 1);
  for (let k = 0; k <= maxK; k++) {
    let sa = 0,
      sva = 0,
      ss = 0,
      sss = 0,
      sos = 0;
    for (let f = 0; f < M; f++) {
      const a = A[k + f],
        s = S[k + f];
      sa += a;
      sva += zv[f] * a;
      ss += s;
      sss += s * s;
      sos += zo[f] * s;
    }
    const va = sa - (sa * sa) / M,
      vs = sss - (ss * ss) / M;
    sc[k] =
      (va > 1 ? sva / Math.sqrt(va * M) : -1) +
      0.6 * (vs > 0.3 ? sos / Math.sqrt(vs * M) : 0) -
      (sa / M < 0.15 ? 0.3 : 0);
  }
  return sc;
}
/* calage : feats = [{feat, lag}] (lag = décalage de cet extrait par rapport au premier, en s) → décalage du premier */
function syncAlign(items, lines, fullDur) {
  if (!lines.length || !items.length) return null;
  const end = Math.max(fullDur || 0, lines[lines.length - 1].t + 8);
  const S0 = syncScores(items[0].feat, lines, end),
    tot = Float32Array.from(S0);
  for (const it of items.slice(1)) {
    const S = syncScores(it.feat, lines, end),
      sh = Math.round(it.lag / SYNC_DT);
    for (let k = 0; k < tot.length; k++) {
      const j = k + sh;
      tot[k] += j >= 0 && j < S.length ? S[j] : -1;
    }
  }
  let bk = 0;
  for (let k = 1; k < tot.length; k++) if (tot[k] > tot[bk]) bk = k;
  const span = items[0].feat.cr.length * SYNC_DT,
    txt = (o) =>
      lines
        .filter((l) => l.txt && l.t >= o + 1 && l.t < o + span - 2)
        .map((l) => l.txt)
        .join('|'),
    bt = txt(bk * SYNC_DT);
  let sec = -9;
  for (let k = 0; k < tot.length; k++) {
    if (Math.abs(k - bk) * SYNC_DT < 3 || tot[k] <= sec) continue;
    if (txt(k * SYNC_DT) === bt) continue;
    sec = tot[k];
  }
  return { off: bk * SYNC_DT, margin: (tot[bk] - sec) / items.length, n: items.length };
}
/* Télécharge et décode un extrait */
async function syncDecode(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('extrait ' + r.status);
  const ab = await r.arrayBuffer();
  return await new OfflineAudioContext(2, 44100 * 32, 44100).decodeAudioData(ab);
}
/* Adresse fraîche d'un extrait (celles de Deezer expirent) */
async function previewUrlOf(tr) {
  try {
    const d = await jsonp('https://api.deezer.com/track/' + tr.id, 6000);
    if (d && d.preview) return d.preview;
  } catch (e) {}
  return tr.preview;
}
/* lancé pendant l'écoute : résultat dans c.autoSync (promesse) */
function syncPrepare(c) {
  if (!c.track || !c.track.src || !isPreview(c.track) || GAME.demo || GAME.st.kara === '0') return;
  c.autoSync = (async () => {
    const ly = await lyricsFetch(c.s, c.track);
    const lines = parseLRC(ly && ly.synced);
    if (!lines.length) return null;
    const feat = await syncFeatures(await syncDecode(await previewUrlOf(c.track)));
    await new Promise((r) => setTimeout(r, 0));
    return syncAlign([{ feat, lag: 0 }], lines, (c.track.full || 0) / 1000 || ly.dur || 0);
  })().catch(() => null);
}
