/* =====================================================================
   EFFETS : sons synthétisés, bulles de verre, confettis.
   ===================================================================== */
/* ===================== EFFETS « FEEL-GOOD » =====================
   Jingles synthétisés (Web Audio, aucune musique enregistrée) + sphère de verre qui traverse l'écran
   en déformant tout ce qu'elle survole (filtre SVG : carte de déplacement d'une lentille sphérique,
   un peu d'aberration chromatique : rouge, vert et bleu ne sont pas réfractés pareil) + confettis aux couleurs des notes. */
const FX = { ctx: null, master: null, verb: null, svgOk: false, busy: 0 };
/* Cet effet ('sound' ou 'visual') est-il activé ? */
const fxOn = (k) => {
  const m = (GAME && GAME.st && GAME.st.fx) || $('set-fx').value;
  return m === 'all' || m === k;
};
/* Contexte audio des effets, avec une réverbération */
function fxCtx() {
  if (!FX.ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    FX.ctx = new C();
    FX.master = FX.ctx.createGain();
    FX.master.connect(FX.ctx.destination);
    /* petite réverbération : écho filtré bouclé */
    const d = FX.ctx.createDelay(1),
      fb = FX.ctx.createGain(),
      lp = FX.ctx.createBiquadFilter(),
      wet = FX.ctx.createGain();
    d.delayTime.value = 0.13;
    fb.gain.value = 0.32;
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    wet.gain.value = 0.35;
    d.connect(lp);
    lp.connect(fb);
    fb.connect(d);
    lp.connect(wet);
    wet.connect(FX.master);
    FX.verb = d;
  }
  if (FX.ctx.state === 'suspended') FX.ctx.resume().catch(() => {});
  FX.master.gain.value = 0.55 * Math.max(0.15, PV.vol ?? 0.8);
  return FX.ctx;
}
/* Une note : f en Hz, t0 = départ et dur = durée en secondes, g = volume, att = attaque, glide = glissement, verb = réverbération */
function fxTone(f, t0, dur, { type = 'sine', g = 0.18, att = 0.006, glide = 0, verb = 0.5 } = {}) {
  const ctx = FX.ctx,
    o = ctx.createOscillator(),
    a = ctx.createGain(),
    t = ctx.currentTime + t0;
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + dur * 0.8);
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + att);
  a.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(a);
  a.connect(FX.master);
  if (verb) {
    const s = ctx.createGain();
    s.gain.value = verb;
    a.connect(s);
    s.connect(FX.verb);
  }
  o.start(t);
  o.stop(t + dur + 0.05);
}
/* Cloche : une note et deux harmoniques */
function fxBell(f, t0, dur = 0.9, g = 0.16) {
  fxTone(f, t0, dur, { g });
  fxTone(f * 2.005, t0, dur * 0.6, { g: g * 0.28 });
  fxTone(f * 3.01, t0, dur * 0.35, { g: g * 0.1 });
}
/* Cuivre */
function fxBrass(f, t0, dur, g = 0.07) {
  fxTone(f, t0, dur, { type: 'sawtooth', g, att: 0.04, verb: 0.6 });
  fxTone(f * 1.003, t0, dur, { type: 'triangle', g: g * 1.4, att: 0.03 });
}
/* baisse la musique le temps du jingle */
function fxDuck(ms) {
  try {
    if (PV.el && !PV.el.paused) {
      PV.el.volume = PV.vol * 0.3;
      clearTimeout(FX.dk);
      FX.dk = setTimeout(() => {
        if (PV.el) PV.el.volume = PV.vol;
      }, ms);
    } else if (!isPreviewSrc() && GAME && GAME.playing) FULL.duck(ms);
  } catch (e) {}
}
/* Numéro de note MIDI → fréquence (69 = la 440) */
const N = (m) => 440 * Math.pow(2, (m - 69) / 12);
/* Sons du jeu : 'top', 'win', 'start', 'end'… */
function fxSound(kind) {
  if (!fxOn('sound') || !fxCtx()) return;
  if (kind === 'top') {
    fxTone(N(79), 0, 0.12, { g: 0.12, glide: 1.9, verb: 0.2 });
    fxTone(N(91), 0.05, 0.18, { g: 0.06, verb: 0.3 });
    return;
  }
  if (kind === 'tick') {
    fxTone(N(84), 0, 0.07, { g: 0.07, verb: 0.1 });
    return;
  }
  if (kind === 'small') {
    fxDuck(900);
    fxBell(N(79), 0, 0.6);
    fxBell(N(84), 0.1, 0.9);
    return;
  }
  if (kind === 'none') {
    fxDuck(900);
    fxTone(N(64), 0, 0.32, { type: 'triangle', g: 0.14, glide: 0.94 });
    fxTone(N(60), 0.28, 0.55, { type: 'triangle', g: 0.14, glide: 0.9 });
    return;
  }
  if (kind === 'start') {
    fxDuck(1200);
    [60, 64, 67, 72, 76].forEach((m, i) => fxBell(N(m), i * 0.07, 0.7, 0.12));
    fxTone(N(96), 0.36, 0.5, { g: 0.05 });
    return;
  }
  if (kind === 'win') {
    fxDuck(1700);
    [72, 76, 79, 84].forEach((m, i) => fxBell(N(m), i * 0.085, 0.9));
    [84, 88, 91].forEach((m) => fxBell(N(m), 0.36, 1.3, 0.08));
    [96, 100, 103, 108].forEach((m, i) => fxTone(N(m), 0.42 + i * 0.05, 0.25, { g: 0.035 }));
    return;
  } // scintillement
  if (kind === 'end') {
    fxDuck(2600);
    [
      [60, 0],
      [64, 0.13],
      [67, 0.26],
    ].forEach(([m, t]) => fxBrass(N(m), t, 0.2));
    [60, 64, 67, 72].forEach((m) => fxBrass(N(m), 0.42, 1.5, 0.05));
    [72, 76, 79, 84, 88].forEach((m, i) => fxBell(N(m), 0.42 + i * 0.06, 1.4, 0.09));
    return;
  }
}
/* --- sphère de verre --- */
function fxLensSetup() {
  if (FX.svgOk) return true;
  try {
    const S = 256,
      cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d'),
      im = g.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const nx = ((x + 0.5) / S) * 2 - 1,
          ny = ((y + 0.5) / S) * 2 - 1,
          r = Math.hypot(nx, ny),
          k = (y * S + x) * 4;
        let dx = 0,
          dy = 0;
        if (r < 1) {
          const mag = -0.42 * (1 - r * r); // centre grossi (loupe)
          const rim = 0.34 * Math.pow(Math.max(0, (r - 0.78) / 0.22), 2); // bord épais : l'image se courbe
          dx = nx * (mag + rim);
          dy = ny * (mag + rim);
        }
        im.data[k] = 128 + 127 * Math.max(-1, Math.min(1, dx / 0.5));
        im.data[k + 1] = 128 + 127 * Math.max(-1, Math.min(1, dy / 0.5));
        im.data[k + 2] = 128;
        im.data[k + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    const url = cv.toDataURL();
    const ns = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    const ch = (sel) =>
      `<feColorMatrix in="d${sel}" type="matrix" values="${sel === 'R' ? '1 0 0 0 0' : '0 0 0 0 0'} ${sel === 'G' ? '0 1 0 0 0' : '0 0 0 0 0'} ${sel === 'B' ? '0 0 1 0 0' : '0 0 0 0 0'} 0 0 0 1 0" result="c${sel}"/>`;
    svg.innerHTML = `<defs><filter id="fx-lens" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0" width="10" height="10">
      <feFlood flood-color="rgb(128,128,128)" result="flat"/>
      <feImage id="fx-map" href="${url}" x="0" y="0" width="10" height="10" preserveAspectRatio="none" result="img"/>
      <feComposite in="img" in2="flat" operator="over" result="map"/>
      <feDisplacementMap id="fx-dR" in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="dR"/>
      <feDisplacementMap id="fx-dG" in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="dG"/>
      <feDisplacementMap id="fx-dB" in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="dB"/>
      ${ch('R')}${ch('G')}${ch('B')}
      <feComposite in="cR" in2="cG" operator="arithmetic" k2="1" k3="1" result="cRG"/>
      <feComposite in="cRG" in2="cB" operator="arithmetic" k2="1" k3="1"/></filter></defs>`;
    document.body.appendChild(svg);
    FX.svgOk = true;
    return true;
  } catch (e) {
    return false;
  }
}
/* Bulle de verre qui traverse l'écran en déformant ce qu'il y a dessous */
function fxOrb(opts = {}) {
  if (!fxOn('visual') || FX.busy > 2) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!fxLensSetup()) return;
  const main = document.querySelector('main'),
    vw = innerWidth,
    vh = innerHeight;
  const R = opts.r || Math.min(vw, vh) * (0.2 + Math.random() * 0.06),
    dur = opts.dur || 1650,
    delay = opts.delay || 0;
  const fromLeft = opts.dir != null ? opts.dir > 0 : Math.random() < 0.5;
  const x0 = fromLeft ? -R * 1.2 : vw + R * 1.2,
    x1 = fromLeft ? vw + R * 1.2 : -R * 1.2;
  const y0 = vh * (0.65 + Math.random() * 0.25),
    y1 = vh * (0.12 + Math.random() * 0.25),
    arc = -vh * 0.12;
  const orb = document.createElement('div');
  orb.className = 'fx-orb';
  orb.style.width = orb.style.height = 2 * R + 'px';
  const filt = document.getElementById('fx-lens'),
    map = document.getElementById('fx-map');
  const dR = document.getElementById('fx-dR'),
    dG = document.getElementById('fx-dG'),
    dB = document.getElementById('fx-dB');
  FX.busy++;
  setTimeout(() => {
    document.body.appendChild(orb);
    let lens = FX.busy === 1 && !FX.slow; // une seule déformation à la fois ; jamais si l'ordinateur a été trop lent
    if (lens) {
      const S = R;
      dR.setAttribute('scale', S);
      dG.setAttribute('scale', S * 1.07);
      dB.setAttribute('scale', S * 1.14);
      main.style.filter = 'url(#fx-lens)';
    }
    const t0 = performance.now();
    let last = t0,
      slowN = 0;
    const step = (now) => {
      if (lens && now - last > 70 && now - t0 > 120 && ++slowN >= 2) {
        lens = false;
        FX.slow = true;
        main.style.filter = '';
      } // trop lourd ici : on garde la sphère, sans déformation
      last = now;
      const u = Math.min(1, (now - t0) / dur),
        e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const cx = x0 + (x1 - x0) * e,
        cy = y0 + (y1 - y0) * e + arc * Math.sin(Math.PI * e),
        s = 1 + 0.06 * Math.sin(Math.PI * u * 2);
      orb.style.transform = `translate(${cx - R * s}px,${cy - R * s}px) scale(${s})`;
      if (lens) {
        const rc = main.getBoundingClientRect();
        filt.setAttribute('width', rc.width);
        filt.setAttribute('height', rc.height);
        map.setAttribute('x', cx - rc.left - R * s);
        map.setAttribute('y', cy - rc.top - R * s);
        map.setAttribute('width', 2 * R * s);
        map.setAttribute('height', 2 * R * s);
      }
      if (u < 1) requestAnimationFrame(step);
      else {
        orb.remove();
        main.style.filter = '';
        FX.busy--;
      }
    };
    requestAnimationFrame(step);
  }, delay);
}
/* sphère de verre de la hauteur de l'écran qui arrive du fond (axe Z), grossit en perspective puis traverse l'écran :
   au passage du plan de l'écran la loupe s'inverse puis s'éteint */
function fxOrbZ(opts = {}) {
  if (!fxOn('visual') || FX.busy > 2) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!fxLensSetup()) return;
  const main = document.querySelector('main'),
    vw = innerWidth,
    vh = innerHeight;
  const Rf = vh / 2,
    dur = opts.dur || 2300,
    delay = opts.delay || 0; // à z = 1 : diamètre = hauteur de l'écran
  const cx = vw * (0.5 + (Math.random() - 0.5) * 0.08),
    cy = vh * (0.5 + (Math.random() - 0.5) * 0.06);
  const Z0 = 14,
    Z1 = 0.5; // du fond (petit) jusqu'à derrière l'œil
  const orb = document.createElement('div');
  orb.className = 'fx-orb';
  orb.style.width = orb.style.height = 2 * Rf + 'px';
  orb.style.opacity = '0';
  const filt = document.getElementById('fx-lens'),
    map = document.getElementById('fx-map');
  const dR = document.getElementById('fx-dR'),
    dG = document.getElementById('fx-dG'),
    dB = document.getElementById('fx-dB');
  FX.busy++;
  setTimeout(() => {
    document.body.appendChild(orb);
    let lens = FX.busy === 1 && !FX.slow;
    if (lens) main.style.filter = 'url(#fx-lens)';
    const t0 = performance.now();
    let last = t0,
      slowN = 0;
    const step = (now) => {
      if (lens && now - last > 70 && now - t0 > 120 && ++slowN >= 2) {
        lens = false;
        FX.slow = true;
        main.style.filter = '';
      }
      last = now;
      const u = Math.min(1, (now - t0) / dur);
      const z = Z0 * Math.pow(Z1 / Z0, Math.pow(u, 1.25)); // perspective : la taille apparente = 1/z
      const p = 1 / z,
        r = Rf * p;
      // force de la loupe : pleine en approche, s'inverse en traversant l'écran (z < 1), puis s'éteint
      let f = 1;
      if (z < 1) {
        const g = Math.max(0, (z - Z1) / (1 - Z1));
        f = (2 * g - 1) * Math.sqrt(g);
      }
      const op = z > 9 ? (Z0 - z) / (Z0 - 9) : z < 1 ? Math.max(0, (z - Z1) / (1 - Z1)) : 1;
      orb.style.opacity = op.toFixed(3);
      orb.style.transform = `translate(${cx - Rf}px,${cy - Rf}px) scale(${p})`;
      if (lens) {
        const rc = main.getBoundingClientRect(),
          S = r * f * Math.min(1, op * 1.5);
        dR.setAttribute('scale', S);
        dG.setAttribute('scale', S * 1.07);
        dB.setAttribute('scale', S * 1.14);
        filt.setAttribute('width', rc.width);
        filt.setAttribute('height', rc.height);
        map.setAttribute('x', cx - rc.left - r);
        map.setAttribute('y', cy - rc.top - r);
        map.setAttribute('width', 2 * r);
        map.setAttribute('height', 2 * r);
      }
      if (u < 1) requestAnimationFrame(step);
      else {
        orb.remove();
        main.style.filter = '';
        FX.busy--;
      }
    };
    requestAnimationFrame(step);
  }, delay);
}
/* Pluie de confettis */
function fxConfetti(n = 140) {
  if (!fxOn('visual')) return;
  const cv = document.createElement('canvas');
  cv.className = 'fx-conf';
  cv.width = innerWidth;
  cv.height = innerHeight;
  document.body.appendChild(cv);
  const g = cv.getContext('2d'),
    P = [];
  for (let i = 0; i < n; i++) {
    const side = i % 2,
      c = NOTE_RGB[(Math.random() * 12) | 0];
    P.push({
      x: side ? cv.width * 0.08 : cv.width * 0.92,
      y: cv.height * 0.75,
      vx: (side ? 1 : -1) * (4 + Math.random() * 9),
      vy: -(9 + Math.random() * 10),
      r: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 0.4,
      w: 6 + Math.random() * 7,
      h: 3 + Math.random() * 5,
      col: `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`,
    });
  }
  const t0 = performance.now();
  const step = (now) => {
    const t = (now - t0) / 1000;
    g.clearRect(0, 0, cv.width, cv.height);
    for (const p of P) {
      p.vy += 0.32;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.r);
      g.globalAlpha = Math.max(0, 1 - t / 2.6);
      g.fillStyle = p.col;
      g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
      g.restore();
    }
    if (t < 2.6) requestAnimationFrame(step);
    else cv.remove();
  };
  requestAnimationFrame(step);
}
/* Son et image d'un moment fort */
function fxCelebrate(kind) {
  fxSound(kind);
  if (kind === 'win') {
    if (Math.random() < 0.35) fxOrbZ({ dur: 1900 });
    else fxOrb();
    fxConfetti(110);
  } else if (kind === 'start') {
    fxOrbZ();
  } else if (kind === 'defi') {
    fxOrb({ r: Math.min(innerWidth, innerHeight) * 0.14, dur: 1200 });
    fxConfetti(60);
  } else if (kind === 'end') {
    fxOrb({ dir: 1 });
    fxOrb({ dir: -1, delay: 500, r: Math.min(innerWidth, innerHeight) * 0.15 });
    fxOrb({ dir: 1, delay: 1000, r: Math.min(innerWidth, innerHeight) * 0.11 });
    fxConfetti(220);
    setTimeout(() => fxConfetti(120), 900);
    setTimeout(() => fxOrbZ(), 2750);
  }
}
