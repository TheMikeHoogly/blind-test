/* =====================================================================
   VISUALISATION : analyse du son (AUD) et dessin (VISU), en WebGL et en 2D.
   ===================================================================== */
/* =====================================================================
   VISUALISATION MUSICALE — fumée + éclairs
   Inspirée du simulateur « Particles » de Michael (presets « 1 » et « Musical smoke ») :
   - émetteurs sur le cercle des quintes (couleur hue = k/11·300°, comme dans Particles) ;
   - ORBE À PLASMA : fumée contenue dans une sphère de verre, électrode au centre,
     un éclair par note jouée, la fumée naît dans le sillage des éclairs ;
   - FUMÉE MUSICALE : jets de fumée « liquide » (relief) depuis l'anneau des notes, poussée sur les temps.
   Solveur : fluide stable 2D (Navier–Stokes) en WebGL2, demi-flottants.
   Son : micro, ou son de cet appareil (partage d'écran) — le son d'un lecteur protégé (DRM)
   ne peut pas être analysé directement. Sans son : simulation.
   ===================================================================== */
const CIRCLE_OF_FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
/* Les 12 notes rangées selon le cercle des quintes */
const CHROMA_TO_K = [];
CIRCLE_OF_FIFTHS.forEach((c, k) => (CHROMA_TO_K[c] = k));
/* Couleur HSL → [r, g, b] entre 0 et 1 */
function hslRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [r + m, g + m, b + m];
}
const NOTE_RGB = [...Array(12)].map((_, k) => hslRgb((k / 11) * 300, 1, 0.5)); // couleurs pleines (l = 0,5 : pas de pastel)
const NOTE_ANGLE = (k) => (k / 12) * 2 * Math.PI; // sens horaire depuis le haut

/* ------------------------- Analyse audio ------------------------- */
const AUD = {
  ctx: null,
  an: null,
  fbuf: null,
  tbuf: null,
  stream: null,
  src: 'sim',
  I: new Float32Array(12),
  on: new Float32Array(12),
  prevT: new Float32Array(12),
  runMax: 1e-9,
  floorDb: -70,
  rmsDb: -100,
  beat: 0,
  lowAvg: 0,
  lastBeat: 0,
  silentFor: 0,
  simT: 0,
  simNext: 0,
  simTarget: new Float32Array(12),
  status: 'simulation',
};
/* Ouvre une source de son : 'sim', 'mic', 'display', 'player' ou 'mix' */
async function audioStart(kind) {
  audioStop();
  if (kind === 'sim') {
    AUD.src = 'sim';
    AUD.status = 'simulation (aucun son capté)';
    return true;
  }
  if (kind === 'player') {
    // extraits : on analyse directement la musique jouée
    const g = pvGraph(),
      an = g.ctx.createAnalyser();
    an.fftSize = 8192;
    an.smoothingTimeConstant = 0.55;
    g.node.connect(an);
    Object.assign(AUD, {
      ctx: g.ctx,
      an,
      stream: null,
      src: 'player',
      fbuf: new Float32Array(an.frequencyBinCount),
      tbuf: new Float32Array(an.fftSize),
      runMax: 1e-9,
      silentFor: 0,
      status: 'musique du jeu',
    });
    return true;
  }
  if (kind === 'mix') {
    /* musique + micro dans la même analyse :
       - extraits : la musique PURE de l'extrait (lecteur du jeu) ;
       - morceaux complets (son protégé) : le son de l'onglet partagé (« partager l'audio »).
       Micro avec anti-écho : il retire en grande partie la musique des haut-parleurs et garde les voix ;
       quand la musique est en pause, c'est le micro seul qui anime (on peut chanter, parler, taper des mains). */
    let ctx,
      an,
      music = null,
      musicStream = null,
      status;
    if (isPreviewSrc()) {
      const g = pvGraph();
      ctx = g.ctx;
      an = ctx.createAnalyser();
      g.node.connect(an);
      music = 'player';
      status = 'musique du jeu';
    } else {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      an = ctx.createAnalyser();
      try {
        musicStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          systemAudio: 'include',
          selfBrowserSurface: 'include',
          preferCurrentTab: true,
        });
        musicStream.getVideoTracks().forEach((t) => (t.enabled = false));
        if (musicStream.getAudioTracks().length) {
          ctx.createMediaStreamSource(musicStream).connect(an);
          music = 'display';
          status = "son de l'onglet";
        } else {
          musicStream.getTracks().forEach((t) => t.stop());
          musicStream = null;
          status = 'onglet sans son';
        }
      } catch (e) {
        status = 'partage refusé';
      }
    }
    an.fftSize = 8192;
    an.smoothingTimeConstant = 0.55;
    let micStream = null,
      mg = null;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
      const ms = ctx.createMediaStreamSource(micStream);
      mg = ctx.createGain();
      mg.gain.value = 1.6;
      ms.connect(mg);
      mg.connect(an); // jamais vers les haut-parleurs (pas de larsen)
      status += ' + micro';
    } catch (e) {
      status += ' (micro refusé)';
    }
    if (ctx.state === 'suspended') {
      try {
        await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
      } catch (e) {}
    }
    Object.assign(AUD, {
      ctx,
      an,
      stream: musicStream,
      micStream,
      micGain: mg,
      src: 'mix',
      fbuf: new Float32Array(an.frequencyBinCount),
      tbuf: new Float32Array(an.fftSize),
      runMax: 1e-9,
      silentFor: 0,
      status,
    });
    return true;
  }
  const cons = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  let stream;
  if (kind === 'mic') stream = await navigator.mediaDevices.getUserMedia({ audio: cons });
  else {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: cons,
      systemAudio: 'include',
      selfBrowserSurface: 'include',
      preferCurrentTab: true,
    });
    if (!stream.getAudioTracks().length) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error("aucun son partagé — cochez « Partager l'audio »");
    }
    stream.getVideoTracks().forEach((t) => (t.enabled = false));
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const an = ctx.createAnalyser();
  an.fftSize = 8192;
  an.smoothingTimeConstant = 0.55;
  ctx.createMediaStreamSource(stream).connect(an); // pas vers les haut-parleurs (pas d'écho)
  Object.assign(AUD, {
    ctx,
    an,
    stream,
    src: kind,
    fbuf: new Float32Array(an.frequencyBinCount),
    tbuf: new Float32Array(an.fftSize),
    runMax: 1e-9,
    silentFor: 0,
    status: kind === 'mic' ? 'micro' : 'son de cet appareil',
  });
  stream.getAudioTracks()[0].addEventListener('ended', () => {
    AUD.src = 'sim';
    AUD.status = 'partage arrêté → simulation';
  });
  if (ctx.state === 'suspended') {
    try {
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
    } catch (e) {}
  }
  if (ctx.state !== 'running') {
    const go = () => {
      ctx.resume();
      document.removeEventListener('pointerdown', go);
      document.removeEventListener('keydown', go);
    };
    document.addEventListener('pointerdown', go);
    document.addEventListener('keydown', go);
  }
  return true;
}
/* Ferme les sources de son */
function audioStop() {
  [AUD.stream, AUD.micStream].forEach((s) => {
    if (s) s.getTracks().forEach((t) => t.stop());
  });
  if (PV.ctx && AUD.ctx === PV.ctx) {
    try {
      PV.node.disconnect(AUD.an);
    } catch (e) {}
    try {
      AUD.micGain && AUD.micGain.disconnect();
    } catch (e) {}
  } // le contexte du lecteur reste (il porte le son)
  else if (AUD.ctx) AUD.ctx.close().catch(() => {});
  AUD.ctx = AUD.an = AUD.stream = AUD.micStream = AUD.micGain = null;
  AUD.src = 'sim';
}
/* Analyse une image de son : niveau, battement, intensité de chacune des 12 notes (AUD.I) */
function audioTick(dt, playing) {
  const target = new Float32Array(12);
  let beat = false;
  if (AUD.src !== 'sim' && AUD.an) {
    const an = AUD.an,
      fb = AUD.fbuf,
      sr = AUD.ctx.sampleRate,
      n = fb.length,
      hz = sr / an.fftSize;
    an.getFloatFrequencyData(fb);
    an.getFloatTimeDomainData(AUD.tbuf);
    let s = 0;
    for (const v of AUD.tbuf) s += v * v;
    const rms = Math.sqrt(s / AUD.tbuf.length);
    AUD.rmsDb = 20 * Math.log10(rms + 1e-9);
    AUD.floorDb = AUD.rmsDb < AUD.floorDb ? AUD.rmsDb : AUD.floorDb + dt * 1.5; // plancher de bruit suiveur
    const gate = Math.max(0, Math.min(1, (AUD.rmsDb - AUD.floorDb - 4) / 10));
    AUD.silentFor = gate < 0.05 ? AUD.silentFor + dt : 0;
    /* chroma : pics spectraux 65 Hz – 2,1 kHz, regroupés par demi-ton (pondérés vers les graves = fondamentales) */
    const chroma = new Float32Array(12);
    let low = 0;
    const i0 = Math.floor(65 / hz),
      i1 = Math.min(n - 2, Math.ceil(2100 / hz));
    for (let i = i0; i <= i1; i++) {
      const d = fb[i];
      if (d < -95) continue;
      if (i * hz < 160) {
        low += Math.pow(10, d / 10);
      }
      if (d < fb[i - 1] || d < fb[i + 1]) continue; // pic local seulement
      const f = i * hz,
        m = Math.pow(10, d / 20),
        midi = 69 + 12 * Math.log2(f / 440);
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      chroma[pc] += (m * m) / (1 + f / 700);
    }
    let mx = 0;
    for (const v of chroma) mx = Math.max(mx, v);
    AUD.runMax = Math.max(AUD.runMax * Math.exp(-dt / (AUD.src === 'mix' ? 2 : 6)), mx);
    const loud = Math.min(1, mx / (AUD.runMax * 0.35 + 1e-12));
    for (let pc = 0; pc < 12; pc++) {
      const rel = mx > 0 ? chroma[pc] / mx : 0;
      target[CHROMA_TO_K[pc]] = gate * loud * Math.max(0, Math.min(1, (rel - 0.32) / 0.68));
    }
    /* temps forts : énergie des graves au-dessus de sa moyenne */
    AUD.lowAvg += (low - AUD.lowAvg) * Math.min(1, dt * 3);
    if (gate > 0.2 && low > AUD.lowAvg * 1.6 && performance.now() - AUD.lastBeat > 280) {
      beat = true;
      AUD.lastBeat = performance.now();
    }
  } else {
    /* simulation : accords qui changent toutes les ~2 s, temps à 120 bpm */
    AUD.simT += dt;
    if (AUD.simT >= AUD.simNext) {
      AUD.simNext = AUD.simT + 1.4 + Math.random() * 1.4;
      AUD.simTarget.fill(0);
      const root = Math.floor(Math.random() * 12),
        minor = Math.random() < 0.4;
      [0, minor ? 3 : 4, 7].forEach((iv, j) => {
        AUD.simTarget[CHROMA_TO_K[(root + iv) % 12]] = j === 0 ? 1 : 0.75;
      });
      if (Math.random() < 0.3) AUD.simTarget[CHROMA_TO_K[(root + 10) % 12]] = 0.5;
    }
    for (let k = 0; k < 12; k++) target[k] = playing ? AUD.simTarget[k] * (0.8 + 0.2 * Math.sin(AUD.simT * 3 + k)) : 0;
    if (playing && AUD.simT - AUD.lastBeat > 0.5) {
      beat = true;
      AUD.lastBeat = AUD.simT;
    }
  }
  for (let k = 0; k < 12; k++) {
    const t = target[k],
      up = t > AUD.I[k];
    AUD.I[k] += (t - AUD.I[k]) * (1 - Math.exp(-dt / (up ? 0.04 : 0.28)));
    if (t - AUD.prevT[k] > 0.22) AUD.on[k] = 1; // attaque
    AUD.on[k] *= Math.exp(-dt / 0.35); // décroissance douce (v3.11)
    AUD.prevT[k] = t;
  }
  AUD.beat = beat ? 1 : AUD.beat * Math.exp(-dt / 0.18);
  return beat;
}

/* ------------------------- Moteur fluide WebGL2 ------------------------- */
const VISU = (function () {
  /* Modes : base « orb » (globe, électrode, éclairs) ou « smoke » (jets depuis l'anneau des notes) */
  const PRESETS = {
    /* ≈ preset « 1 » : orbe, éclairs, fumée des éclairs, forte vorticité, faible poussée */
    orb: {
      label: '🔮 Boule à plasma',
      base: 'orb',
      sim: 160,
      dye: 768,
      curl: 26,
      velDiss: 0.25,
      dyeDiss: 0.32,
      pressIter: 22,
      relief: 0.55,
      orbR: 0.45,
      trail: 1.35,
      push: 0.25,
      swirl: 0.9,
      beatKick: 0.6,
      rough: 0.22,
      hold: 0.09,
      boltW: 1,
      flash: 0,
    },
    /* orage : éclairs plus tordus et nerveux, flash sur les temps, fumée qui s'efface plus vite */
    storm: {
      label: '⚡ Orage dans le globe',
      base: 'orb',
      sim: 160,
      dye: 768,
      curl: 34,
      velDiss: 0.4,
      dyeDiss: 0.8,
      pressIter: 22,
      relief: 0.4,
      orbR: 0.45,
      trail: 2.2,
      push: 0.5,
      swirl: 0.3,
      beatKick: 1.4,
      rough: 0.34,
      hold: 0.035,
      boltW: 1.4,
      flash: 0.35,
      branches: true,
    },
    /* ≈ « Musical smoke » : jets liquides depuis l'anneau, temps marqués */
    smoke: {
      label: '💨 Fumée musicale',
      base: 'smoke',
      sim: 160,
      dye: 768,
      curl: 12,
      velDiss: 0.8,
      dyeDiss: 0.55,
      pressIter: 22,
      relief: 0.8,
      orbR: 0,
      ring: 0.34,
      force: 0.65,
      swirl: 0.45,
      beatKick: 1.4,
      radius: 0.0032,
      ink: 16,
      grav: 0,
    },
    /* galaxie : anneau serré, jets très déviés → spirale qui tourne */
    galaxy: {
      label: '🌌 Galaxie',
      base: 'smoke',
      sim: 160,
      dye: 768,
      curl: 14,
      velDiss: 0.9,
      dyeDiss: 0.8,
      pressIter: 22,
      relief: 0.35,
      orbR: 0,
      ring: 0.06,
      force: 0.4,
      swirl: 0.9,
      beatKick: 0.8,
      radius: 0.0012,
      ink: 3,
      grav: 0,
      vortex: 32,
      outward: true,
    },
    /* ≈ « Peinture » / « Fluid gravity » : encre lourde qui coule, relief fort */
    paint: {
      label: '🎨 Peinture liquide',
      base: 'smoke',
      sim: 160,
      dye: 768,
      curl: 6,
      velDiss: 0.5,
      dyeDiss: 0.3,
      pressIter: 22,
      relief: 1.6,
      orbR: 0,
      ring: 0.34,
      force: 0.45,
      swirl: 0.2,
      beatKick: 1.0,
      radius: 0.0042,
      ink: 14,
      grav: -260,
    },
  };
  let gl = null,
    cv = null,
    ov = null,
    octx = null,
    P = null,
    mode = 'orb',
    prog = {},
    vao = null,
    F = {},
    run = false,
    raf = 0,
    last = 0,
    t = 0,
    playing = () => true;
  let bolts = [...Array(12)].map(() => ({ pts: null, until: 0 }));
  const VS = `#version 300 es
in vec2 aPos; out vec2 vUv; void main(){ vUv=aPos*.5+.5; gl_Position=vec4(aPos,0.,1.); }`;
  const H = '#version 300 es\nprecision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;\n';
  const FS = {
    splat:
      H +
      `uniform sampler2D uT; uniform float uAsp; uniform int uN; uniform vec4 uSeg[32]; uniform vec4 uCol[32];
void main(){ vec3 acc=vec3(0.); vec2 asp=vec2(uAsp,1.);
 for(int i=0;i<32;i++){ if(i>=uN) break; vec2 a=uSeg[i].xy, b=uSeg[i].zw; vec2 pa=(vUv-a)*asp, ba=(b-a)*asp;
  float L=dot(ba,ba); float h= L>1e-9 ? clamp(dot(pa,ba)/L,0.,1.) : 0.; vec2 d=pa-ba*h;
  acc+= exp(-dot(d,d)/uCol[i].w)*uCol[i].rgb; }
 o=vec4(texture(uT,vUv).rgb+acc,1.); }`,
    advect:
      H +
      `uniform sampler2D uVel, uSrc; uniform vec2 uVT; uniform float uDt, uDiss, uOrbR, uAsp;
void main(){ vec2 c=vUv-uDt*texture(uVel,vUv).xy*uVT; vec4 r=texture(uSrc,c)/(1.+uDiss*uDt);
 if(uOrbR>0.){ float d=length((vUv-.5)*vec2(uAsp,1.)); r*=1.-smoothstep(uOrbR-.012,uOrbR,d); }
 o=r; }`,
    curl:
      H +
      `uniform sampler2D uVel; uniform vec2 uT;
void main(){ float L=texture(uVel,vUv-vec2(uT.x,0)).y, R=texture(uVel,vUv+vec2(uT.x,0)).y, T=texture(uVel,vUv+vec2(0,uT.y)).x, B=texture(uVel,vUv-vec2(0,uT.y)).x;
 o=vec4(.5*(R-L-T+B),0,0,1); }`,
    vort:
      H +
      `uniform sampler2D uVel, uCurl, uDye; uniform vec2 uT; uniform float uC, uDt, uG;
void main(){ float L=texture(uCurl,vUv-vec2(uT.x,0)).x, R=texture(uCurl,vUv+vec2(uT.x,0)).x, T=texture(uCurl,vUv+vec2(0,uT.y)).x, B=texture(uCurl,vUv-vec2(0,uT.y)).x, C=texture(uCurl,vUv).x;
 vec2 f=.5*vec2(abs(T)-abs(B), abs(R)-abs(L)); f/=length(f)+1e-4; f*=uC*C; f.y*=-1.;
 vec2 v=texture(uVel,vUv).xy+f*uDt; vec3 dy=texture(uDye,vUv).rgb; v.y+=uG*min(dot(dy,vec3(.33)),1.5)*uDt; o=vec4(clamp(v,-1000.,1000.),0,1); }`,
    div:
      H +
      `uniform sampler2D uVel; uniform vec2 uT;
void main(){ float L=texture(uVel,vUv-vec2(uT.x,0)).x, R=texture(uVel,vUv+vec2(uT.x,0)).x, T=texture(uVel,vUv+vec2(0,uT.y)).y, B=texture(uVel,vUv-vec2(0,uT.y)).y;
 vec2 C=texture(uVel,vUv).xy; if(vUv.x-uT.x<0.) L=-C.x; if(vUv.x+uT.x>1.) R=-C.x; if(vUv.y+uT.y>1.) T=-C.y; if(vUv.y-uT.y<0.) B=-C.y;
 o=vec4(.5*(R-L+T-B),0,0,1); }`,
    clear: H + `uniform sampler2D uT; uniform float uV; void main(){ o=uV*texture(uT,vUv); }`,
    press:
      H +
      `uniform sampler2D uP, uDiv; uniform vec2 uT;
void main(){ float L=texture(uP,vUv-vec2(uT.x,0)).x, R=texture(uP,vUv+vec2(uT.x,0)).x, T=texture(uP,vUv+vec2(0,uT.y)).x, B=texture(uP,vUv-vec2(0,uT.y)).x;
 o=vec4((L+R+B+T-texture(uDiv,vUv).x)*.25,0,0,1); }`,
    grad:
      H +
      `uniform sampler2D uP, uVel; uniform vec2 uT;
void main(){ float L=texture(uP,vUv-vec2(uT.x,0)).x, R=texture(uP,vUv+vec2(uT.x,0)).x, T=texture(uP,vUv+vec2(0,uT.y)).x, B=texture(uP,vUv-vec2(0,uT.y)).x;
 o=vec4(texture(uVel,vUv).xy-vec2(R-L,T-B),0,1); }`,
    show:
      H +
      `uniform sampler2D uDye; uniform vec2 uT; uniform float uAsp, uOrbR, uRelief, uTime, uBeat; uniform vec3 uElec; uniform float uElecI, uFlash;
float lum(vec3 c){ return dot(c,vec3(.3,.5,.2)); }
void main(){
 vec2 p=(vUv-.5)*vec2(uAsp,1.); float r=length(p);
 vec3 c=texture(uDye,vUv).rgb;
 /* relief « encre liquide » : normale tirée du gradient de densité */
 float l=lum(c);
 if(uRelief>0. && l>.01){ vec2 o2=uT*2.; float dx=lum(texture(uDye,vUv+vec2(o2.x,0)).rgb)-lum(texture(uDye,vUv-vec2(o2.x,0)).rgb);
  float dy=lum(texture(uDye,vUv+vec2(0,o2.y)).rgb)-lum(texture(uDye,vUv-vec2(0,o2.y)).rgb);
  vec3 n=normalize(vec3(-dx*uRelief*3.,-dy*uRelief*3.,1.)); vec3 Lg=normalize(vec3(-.45,.6,.9));
  float df=clamp(dot(n,Lg),0.,1.), sp=pow(clamp(dot(reflect(-Lg,n),vec3(0,0,1)),0.,1.),28.);
  c=c*(.55+.65*df)+c*sp*.6+sp*.12*clamp(l*2.5,0.,1.); }
 float mxc=max(max(c.r,c.g),max(c.b,1e-4)); vec3 sm=c*(1.-exp(-mxc*1.6))/mxc;   // tone mapping qui garde la teinte (pas de virage au pastel)
 float a=clamp(l*2.2,0.,1.);
 vec3 bg;
 if(uOrbR>0.){
  float R=uOrbR, inside=1.-smoothstep(R-.004,R+.004,r);
  vec3 neb=mix(vec3(.02,.01,.05), vec3(.07,.03,.14), smoothstep(R,0.,r)) + .02*vec3(sin(p.x*9.+uTime*.2),sin(p.y*7.-uTime*.15),.5);
  vec3 outside=vec3(.012,.01,.022)+uElec*.10*exp(-(r-R)*9.)*uElecI;   // lueur extérieure courte et saturée
  bg=mix(outside,neb,inside);
  vec3 col=mix(bg, sm, a*inside);
  /* électrode : cœur blanc + halo des notes */
  float e=exp(-r*r/.0016), h=exp(-r*r/.012);
  col+= vec3(1.)*e*(.55+.45*uElecI) + uElec*h*(.25+.9*uElecI) + uElec*uBeat*.15*exp(-r*r/.03);
  /* verre : Fresnel + reflets NETS (arc fin en haut à gauche, croissant en bas à droite) */
  float rim=smoothstep(R-.05,R,r)*inside; col+= vec3(.55,.65,.9)*pow(rim,3.)*.35;
  float ang=atan(p.y,p.x);
  float arc=smoothstep(.0035,0.,abs(r-R*.9))*smoothstep(1.55,1.75,ang)*smoothstep(2.95,2.75,ang);
  float cres=smoothstep(.006,0.,abs(r-R*.93))*smoothstep(-.35,-.55,ang)*smoothstep(-1.45,-1.25,ang);
  col+= vec3(.9,.95,1.)*(arc*.75+cres*.35);
  col+= vec3(.8,.85,1.)*smoothstep(.003,0.,abs(r-R))*.45;   // bord du globe
  col+= uElec*uFlash*inside*(.35+.65*exp(-r*r/.05));          // flash d'orage sur les temps
  o=vec4(col,1.);
 } else {
  bg=vec3(.015,.012,.025)*(1.-.5*r);
  o=vec4(mix(bg, sm, a), 1.);
 }
}`,
  };
  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function mk(fs) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }
  function tex(w, h) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, fb, w, h };
  }
  function dbl(w, h) {
    const a = tex(w, h),
      b = tex(w, h);
    return {
      r: a,
      w: b,
      swap() {
        const x = this.r;
        this.r = this.w;
        this.w = x;
      },
    };
  }
  function makeTargets() {
    const asp = cv.width / cv.height;
    const sh_ = Math.round(P.sim),
      sw = Math.round(P.sim * asp),
      dh = Math.min(P.dye, cv.height),
      dw = Math.round(dh * asp);
    F = { vel: dbl(sw, sh_), dye: dbl(dw, dh), prs: dbl(sw, sh_), div: tex(sw, sh_), curl: tex(sw, sh_) };
  }
  function bindTex(unit, t) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    return unit;
  }
  function draw(target) {
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
    }
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  function use(name) {
    const pr = prog[name];
    gl.useProgram(pr.p);
    return pr.u;
  }

  /* lots de segments à « peindre » ce pas de temps (encre et vitesse) */
  let dyeSegs = [],
    velSegs = [],
    pulse = 0;
  const orbScale = () => 1 + 0.05 * pulse; // le globe grossit de 5 % sur chaque temps fort, puis revient
  function addDye(ax, ay, bx, by, rgb, rad) {
    dyeSegs.push([ax, ay, bx, by, rgb[0], rgb[1], rgb[2], rad]);
  }
  function addVel(ax, ay, bx, by, vx, vy, rad) {
    velSegs.push([ax, ay, bx, by, vx, vy, 0, rad]);
  }
  function flushSplats(target, list) {
    const asp = cv.width / cv.height;
    for (let i = 0; i < list.length; i += 32) {
      const chunk = list.slice(i, i + 32),
        seg = new Float32Array(128),
        col = new Float32Array(128);
      chunk.forEach((s, j) => {
        seg.set(s.slice(0, 4), j * 4);
        col.set(s.slice(4, 8), j * 4);
      });
      const u = use('splat');
      gl.uniform1i(u.uT, bindTex(0, target.r));
      gl.uniform1f(u.uAsp, asp);
      gl.uniform1i(u.uN, chunk.length);
      gl.uniform4fv(u.uSeg, seg);
      gl.uniform4fv(u.uCol, col);
      draw(target.w);
      target.swap();
    }
  }
  /* coordonnées : (x,y) en « unités hauteur » centrées → uv */
  const toUv = (x, y) => [0.5 + x / (cv.width / cv.height), 0.5 + y];

  function jagged(x0, y0, x1, y1, rough) {
    // tracé d'éclair par déplacement du point milieu
    let pts = [
        [x0, y0],
        [x1, y1],
      ],
      amp = Math.hypot(x1 - x0, y1 - y0) * rough;
    for (let lvl = 0; lvl < 5; lvl++) {
      const np = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          L = Math.hypot(dx, dy) || 1;
        const off = (Math.random() * 2 - 1) * amp;
        np.push([(a[0] + b[0]) / 2 - (dy / L) * off, (a[1] + b[1]) / 2 + (dx / L) * off], b);
      }
      pts = np;
      amp *= 0.55;
    }
    return pts;
  }

  function step(dt) {
    const asp = cv.width / cv.height,
      now = t;
    const vT = [1 / F.vel.r.w, 1 / F.vel.r.h];
    dyeSegs = [];
    velSegs = [];
    let elec = [0, 0, 0],
      eI = 0;
    for (let k = 0; k < 12; k++) {
      const I = AUD.I[k];
      elec[0] += NOTE_RGB[k][0] * I;
      elec[1] += NOTE_RGB[k][1] * I;
      elec[2] += NOTE_RGB[k][2] * I;
      eI = Math.max(eI, I);
    }
    const es = Math.max(elec[0], elec[1], elec[2]) || 1;
    elec = elec.map((v) => v / es);
    pulse += (AUD.beat - pulse) * Math.min(1, dt / (AUD.beat > pulse ? 0.035 : 0.22)); // attaque rapide, retour en douceur
    if (P.base === 'orb') {
      const G = orbScale(),
        R = P.orbR * 0.97; // les éclairs sont tracés à la taille de base, puis agrandis de G
      for (let k = 0; k < 12; k++) {
        const I = AUD.I[k],
          on = AUD.on[k],
          b = bolts[k];
        if (I < 0.06) {
          b.pts = null;
          continue;
        }
        if (!b.pts || now > b.until) {
          const a = NOTE_ANGLE(k) + (Math.random() - 0.5) * 0.12;
          b.a = a;
          b.pts = jagged(0, 0, Math.sin(a) * R, Math.cos(a) * R, P.rough);
          b.until = now + P.hold * (0.5 + Math.random());
          b.br =
            P.branches && Math.random() < 0.6
              ? (() => {
                  const i = 8 + Math.floor(Math.random() * (b.pts.length - 14)),
                    q = b.pts[i],
                    ba = a + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6),
                    L = R * (0.25 + Math.random() * 0.35);
                  let ex2 = q[0] + Math.sin(ba) * L,
                    ey2 = q[1] + Math.cos(ba) * L;
                  const d2 = Math.hypot(ex2, ey2);
                  if (d2 > R * 0.9) {
                    ex2 *= (R * 0.9) / d2;
                    ey2 *= (R * 0.9) / d2;
                  }
                  return jagged(q[0], q[1], ex2, ey2, 0.3);
                })()
              : null;
        } // ramification gardée dans le globe
        /* fumée née au CENTRE et poussée le long de l'éclair jusqu'à son point d'impact sur le verre */
        const c = NOTE_RGB[k],
          amt = P.trail * (I * 0.7 + on * 1.1) * dt * 9;
        const e = b.pts[b.pts.length - 1],
          ea = Math.atan2(e[0], e[1]),
          ex = Math.sin(ea),
          ey = Math.cos(ea);
        const r0 = R * 0.07 * G,
          r1 = R * 0.2 * G,
          P0 = toUv(ex * r0, ey * r0),
          P1 = toUv(ex * r1, ey * r1);
        addDye(P0[0], P0[1], P1[0], P1[1], [c[0] * amt, c[1] * amt, c[2] * amt], 0.00035 + 0.0004 * I);
        const m = P.push * (I + 1.4 * on) * 520; // du centre vers l'impact, sans rotation
        addVel(P0[0], P0[1], P1[0], P1[1], ex * m, ey * m, 0.0009);
        const n = b.pts.length,
          qa = b.pts[Math.floor(n * 0.35)],
          qb = b.pts[Math.floor(n * 0.75)],
          A = toUv(qa[0] * G, qa[1] * G),
          B = toUv(qb[0] * G, qb[1] * G);
        addVel(A[0], A[1], B[0], B[1], ex * m * 0.6, ey * m * 0.6, 0.0007); // relais le long du tracé : la fumée suit l'éclair
      }
      if (AUD.beat > 0.95) {
        const m = P.beatKick * 220;
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * 6.283,
            A = toUv(Math.sin(a) * 0.05, Math.cos(a) * 0.05);
          addVel(A[0], A[1], A[0], A[1], Math.sin(a) * m, Math.cos(a) * m, 0.002);
        }
      }
    } else {
      for (let k = 0; k < 12; k++) {
        const I = AUD.I[k],
          on = AUD.on[k];
        if (I < 0.05) continue;
        const a = NOTE_ANGLE(k),
          ex = Math.sin(a) * P.ring,
          ey = Math.cos(a) * P.ring,
          c = NOTE_RGB[k];
        const o_ = P.outward ? 1 : -1,
          dx = o_ * Math.sin(a),
          dy = o_ * Math.cos(a),
          sw = P.swirl; // vers le centre (ou vers l'extérieur), dévié (ANGLE)
        const vx = dx * Math.cos(sw) - dy * Math.sin(sw),
          vy = dx * Math.sin(sw) + dy * Math.cos(sw);
        const m = P.force * (I + 1.5 * on) * (1 + P.beatKick * AUD.beat) * 420;
        const A = toUv(ex, ey),
          B = toUv(ex + vx * 0.03, ey + vy * 0.03);
        addVel(A[0], A[1], B[0], B[1], vx * m, vy * m, P.radius * 1.4);
        const amt = (I + on) * dt * P.ink;
        addDye(A[0], A[1], B[0], B[1], [c[0] * amt, c[1] * amt, c[2] * amt], P.radius);
      }
      if (P.vortex) {
        /* tourbillon central (galaxie) : anneau de forces tangentielles, renforcé sur les temps */
        const m = P.vortex * (1 + 0.5 * AUD.beat);
        for (let j = 0; j < 10; j++) {
          const a = (j / 10) * 6.283,
            rr = 0.12 + 0.1 * (j % 2),
            A = toUv(Math.sin(a) * rr, Math.cos(a) * rr);
          addVel(A[0], A[1], A[0], A[1], Math.cos(a) * m, -Math.sin(a) * m, 0.004);
        }
      }
    }
    /* --- pas du solveur --- */
    let u;
    u = use('curl');
    gl.uniform1i(u.uVel, bindTex(0, F.vel.r));
    gl.uniform2f(u.uT, ...vT);
    draw(F.curl);
    u = use('vort');
    gl.uniform1i(u.uVel, bindTex(0, F.vel.r));
    gl.uniform1i(u.uCurl, bindTex(1, F.curl));
    gl.uniform2f(u.uT, ...vT);
    gl.uniform1f(u.uC, P.curl);
    gl.uniform1f(u.uDt, dt);
    gl.uniform1i(u.uDye, bindTex(2, F.dye.r));
    gl.uniform1f(u.uG, P.grav || 0);
    draw(F.vel.w);
    F.vel.swap();
    if (velSegs.length) flushSplats(F.vel, velSegs);
    if (dyeSegs.length) flushSplats(F.dye, dyeSegs);
    u = use('div');
    gl.uniform1i(u.uVel, bindTex(0, F.vel.r));
    gl.uniform2f(u.uT, ...vT);
    draw(F.div);
    u = use('clear');
    gl.uniform1i(u.uT, bindTex(0, F.prs.r));
    gl.uniform1f(u.uV, 0.8);
    draw(F.prs.w);
    F.prs.swap();
    u = use('press');
    gl.uniform1i(u.uDiv, bindTex(1, F.div));
    gl.uniform2f(u.uT, ...vT);
    for (let i = 0; i < P.pressIter; i++) {
      gl.uniform1i(u.uP, bindTex(0, F.prs.r));
      draw(F.prs.w);
      F.prs.swap();
    }
    u = use('grad');
    gl.uniform1i(u.uP, bindTex(0, F.prs.r));
    gl.uniform1i(u.uVel, bindTex(1, F.vel.r));
    gl.uniform2f(u.uT, ...vT);
    draw(F.vel.w);
    F.vel.swap();
    u = use('advect');
    gl.uniform2f(u.uVT, ...vT);
    gl.uniform1f(u.uDt, dt);
    gl.uniform1f(u.uAsp, asp);
    gl.uniform1f(u.uOrbR, (P.orbR || 0) * orbScale());
    gl.uniform1i(u.uVel, bindTex(0, F.vel.r));
    gl.uniform1i(u.uSrc, bindTex(1, F.vel.r));
    gl.uniform1f(u.uDiss, P.velDiss);
    draw(F.vel.w);
    F.vel.swap();
    gl.uniform1i(u.uVel, bindTex(0, F.vel.r));
    gl.uniform1i(u.uSrc, bindTex(1, F.dye.r));
    gl.uniform1f(u.uDiss, P.dyeDiss);
    draw(F.dye.w);
    F.dye.swap();
    /* --- affichage --- */
    u = use('show');
    gl.uniform1i(u.uDye, bindTex(0, F.dye.r));
    gl.uniform2f(u.uT, 1 / F.dye.r.w, 1 / F.dye.r.h);
    gl.uniform1f(u.uAsp, asp);
    gl.uniform1f(u.uOrbR, (P.orbR || 0) * orbScale());
    gl.uniform1f(u.uRelief, P.relief);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uBeat, AUD.beat);
    gl.uniform3f(u.uElec, ...elec);
    gl.uniform1f(u.uElecI, eI);
    gl.uniform1f(u.uFlash, (P.flash || 0) * AUD.beat * AUD.beat);
    draw(null);
    drawBolts(eI);
  }
  function drawBolts() {
    const W = ov.width,
      Hh = ov.height;
    octx.clearRect(0, 0, W, Hh);
    if (P.base !== 'orb') return;
    const s = Hh * orbScale(),
      cx = W / 2,
      cy = Hh / 2,
      R = P.orbR * 0.97 * s;
    octx.globalCompositeOperation = 'lighter';
    octx.lineJoin = 'round';
    octx.lineCap = 'round';
    for (let k = 0; k < 12; k++) {
      const b = bolts[k],
        I = AUD.I[k];
      if (!b.pts) continue;
      const c = NOTE_RGB[k].map((v) => Math.round(v * 255)),
        hi = NOTE_RGB[k].map((v) => Math.round((v * 0.6 + 0.4) * 255)),
        w = (0.6 + 1.4 * I + 0.8 * AUD.on[k]) * (s / 600) * P.boltW;
      const path = () => {
        octx.beginPath();
        b.pts.forEach((q, i) => {
          const X = cx + q[0] * s,
            Y = cy - q[1] * s;
          i ? octx.lineTo(X, Y) : octx.moveTo(X, Y);
        });
      };
      path();
      octx.strokeStyle = `rgba(${c},${0.05 * I + 0.02})`;
      octx.lineWidth = w * 6;
      octx.stroke();
      path();
      octx.strokeStyle = `rgba(${c},${0.25 * I + 0.08})`;
      octx.lineWidth = w * 2;
      octx.stroke();
      path();
      octx.strokeStyle = `rgba(${hi},${0.35 + 0.3 * I})`;
      octx.lineWidth = w * 0.8;
      octx.stroke();
      if (b.br) {
        octx.beginPath();
        b.br.forEach((q, i) => {
          const X = cx + q[0] * s,
            Y = cy - q[1] * s;
          i ? octx.lineTo(X, Y) : octx.moveTo(X, Y);
        });
        octx.strokeStyle = `rgba(${c},${0.22 * I})`;
        octx.lineWidth = w * 1.2;
        octx.stroke();
        octx.strokeStyle = `rgba(${hi},${0.25 * I})`;
        octx.lineWidth = w * 0.4;
        octx.stroke();
      }
      /* impact sur le verre */
      const e = b.pts[b.pts.length - 1],
        X = cx + e[0] * s,
        Y = cy - e[1] * s,
        g = octx.createRadialGradient(X, Y, 0, X, Y, w * 8);
      g.addColorStop(0, `rgba(${hi},${0.3 * I})`);
      g.addColorStop(0.35, `rgba(${c},${0.18 * I})`);
      g.addColorStop(1, `rgba(${c},0)`);
      octx.fillStyle = g;
      octx.beginPath();
      octx.arc(X, Y, w * 8, 0, 6.283);
      octx.fill();
    }
    octx.globalCompositeOperation = 'source-over';
  }
  function resize() {
    const r = cv.getBoundingClientRect(),
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(64, Math.round(r.width * dpr)),
      h = Math.max(64, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) {
      cv.width = ov.width = w;
      cv.height = ov.height = h;
      makeTargets();
    }
  }
  function loop(ts) {
    if (!run) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.033, Math.max(0.001, (ts - (last || ts)) / 1000));
    last = ts;
    t += dt;
    resize();
    audioTick(dt, playing());
    step(dt);
  }
  return {
    init(glCanvas, overlayCanvas) {
      cv = glCanvas;
      ov = overlayCanvas;
      octx = ov.getContext('2d');
      gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: false });
      if (!gl) throw new Error('WebGL2 indisponible');
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
        throw new Error('rendu flottant indisponible');
      for (const k in FS) prog[k] = mk(FS[k]);
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return true;
    },
    modes() {
      return Object.entries(PRESETS).map(([k, v]) => [k, v.label]);
    },
    setMode(m) {
      if (!PRESETS[m]) return;
      const nb = PRESETS[m].base !== (P && P.base);
      mode = m;
      P = PRESETS[m];
      bolts.forEach((b) => (b.pts = null));
      if (nb || true) {
        cv.width = 0;
        resize();
      }
    },
    start(m, isPlaying) {
      mode = m;
      P = PRESETS[m] || PRESETS.orb;
      playing = isPlaying || playing;
      cv.width = 0;
      resize();
      run = true;
      last = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    stop() {
      run = false;
      cancelAnimationFrame(raf);
    },
    get running() {
      return run;
    },
    state() {
      return {
        mode,
        label: P && P.label,
        src: AUD.src,
        status: AUD.status,
        I: Array.from(AUD.I).map((v) => +v.toFixed(2)),
        rmsDb: +AUD.rmsDb.toFixed(1),
        silentFor: +AUD.silentFor.toFixed(1),
      };
    },
  };
})();
