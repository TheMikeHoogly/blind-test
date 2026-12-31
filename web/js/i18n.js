/* =====================================================================
   LANGUES. Le jeu est écrit en français ; ce fichier traduit ce qui s'affiche.
   Un observateur remplace chaque texte (et info-bulle) dès qu'il apparaît, d'après I18N : { "texte français": [de, en, es] }.
   {0} {1}… : parties variables (nombre, prénom…), reprises telles quelles ; {t0} : partie variable elle-même traduite.
   Un texte absent reste en français. Les chansons, artistes et paroles ne sont jamais traduits (I18N_SKIP).
   ===================================================================== */
const I18N = /*__DICO__*/ {},
  LANGS = { fr: 'Français', de: 'Deutsch', en: 'English', es: 'Español' },
  LANG_IX = { de: 0, en: 1, es: 2 };
const I18N_SKIP =
  'script,style,textarea,.nt,#q-a,#q-t,.song,.yr small,#rv-card,#kz,#kara,.kara,.tc [data-act=artist],.tc [data-act=title],.tc-tl small,#log-body .s,code';
let LANG = 'fr',
  I18N_RX = null;
/* Cache des traductions, textes d'origine de chaque élément, attributs traduits */
const I18N_C = new Map(),
  I18N_SRC = new WeakMap(),
  I18N_AT = ['title', 'aria-label', 'placeholder', 'label'];
/* Espaces normalisées */
const i18nNorm = (s) => s.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
/* Prépare les textes à parties variables sous forme d'expressions régulières */
function i18nInit() {
  I18N_RX = [];
  for (const k in I18N) {
    if (!/\{t?\d\}/.test(k)) continue;
    const lit = k.replace(/\{t?\d\}/g, ''),
      num =
        !/[–,(]|^Retirer/.test(lit) &&
        !/\{t/.test(k) &&
        (lit
          .trim()
          .split(/\s+/)
          .filter((w) => /\p{L}/u.test(w)).length <= 1 ||
          (lit.match(/\p{L}/gu) || []).length <= 5),
      ix = []; // peu de texte fixe (« avant {0} ») : seulement avec des nombres
    const rx =
      '^' +
      k
        .split(/(\{t?\d\})/)
        .map((p) => {
          const m = p.match(/^\{(t?)(\d)\}$/);
          if (m) {
            ix.push([+m[2], !!m[1]]);
            return num ? '([\\d.,½−+ ]+?)' : '(.+?)';
          }
          return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        })
        .join('') +
      '$';
    I18N_RX.push([new RegExp(rx, 'u'), ix, k, lit.length]);
  }
  I18N_RX.sort((a, b) => b[3] - a[3]);
}
/* Traduction d'un texte normalisé, ou undefined */
function i18nFind(k) {
  const j = LANG_IX[LANG],
    hit = I18N[k];
  if (hit) return hit[j];
  const parts = (sep) => {
    const q = k.split(sep),
      r = q.map((x) => i18nFind(x));
    return r.some((x) => x != null) ? r.map((x, n) => x ?? q[n]).join(sep) : null;
  };
  if (k.includes(' · ')) return parts(' · ');
  if (k.includes(', ')) {
    const q = k.split(', ').map((x) => I18N[x]);
    if (q.every(Boolean)) return q.map((x) => x[j]).join(', ');
  }
  for (const [rx, ix, key] of I18N_RX) {
    const m = k.match(rx);
    if (!m) continue;
    let o = I18N[key][j];
    ix.forEach(([n, t], q) => {
      const v = t ? (i18nFind(m[q + 1]) ?? m[q + 1]) : m[q + 1];
      o = o.split(`{${t ? 't' : ''}${n}}`).join(v);
    });
    return o;
  }
  if (k.includes(' → ')) return parts(' → ');
  let m = k.match(/^([^\p{L}\d(«“]+)(.+)$/u);
  if (m) {
    const r = i18nFind(m[2]);
    if (r != null) return m[1] + r;
  } // icône ou signe devant le texte
  m = k.match(/^(.*\p{L}.*?)( ?(?:\([^)]*\)|×?[\d.,]+(?: ?%)?|·|→))$/u);
  if (m) {
    const r = i18nFind(m[1]);
    if (r != null) return r + m[2];
  } // nombre ou parenthèse derrière
  return null;
}
/* Traduit un texte français dans la langue choisie */
function i18n(s) {
  if (LANG === 'fr' || !s) return s;
  const k = i18nNorm(s);
  if (!/\p{L}/u.test(k)) return s;
  let o = I18N_C.get(k);
  if (o === undefined) {
    if (!I18N_RX) i18nInit();
    o = i18nFind(k);
    if (I18N_C.size > 4000) I18N_C.clear();
    I18N_C.set(k, o);
    if (o == null && window.__I18N_MISS) window.__I18N_MISS(k);
  }
  if (o == null) return s;
  return s.match(/^[\s\u00a0]*/)[0] + o + s.match(/[\s\u00a0]*$/)[0];
}
/* Traduit un nœud de texte */
function i18nText(n) {
  const p = n.parentElement;
  if (!p || p.closest(I18N_SKIP)) return;
  const old = I18N_SRC.get(n),
    src = old && old.out === n.data ? old.src : n.data,
    out = i18n(src);
  if (out !== n.data) {
    I18N_SRC.set(n, { src, out });
    n.data = out;
  } else if (LANG !== 'fr' || old) I18N_SRC.set(n, { src, out });
}
/* Traduit les attributs (info-bulles, libellés) */
function i18nAttrs(e) {
  if (e.closest(I18N_SKIP) && !e.matches('textarea')) return;
  for (const a of I18N_AT) {
    if (!e.hasAttribute(a)) continue;
    const v = e.getAttribute(a),
      o = (I18N_SRC.get(e) || {})[a],
      src = o && o.out === v ? o.src : v,
      out = i18n(src);
    if (out !== v || o) {
      const m = I18N_SRC.get(e) || {};
      m[a] = { src, out };
      I18N_SRC.set(e, m);
      if (out !== v) e.setAttribute(a, out);
    }
  }
}
/* Traduit un élément et tout ce qu'il contient */
function i18nWalk(r) {
  if (r.nodeType === 3) return i18nText(r);
  if (r.nodeType !== 1) return;
  const w = document.createTreeWalker(r, 5);
  let n = r;
  do {
    if (n.nodeType === 3) i18nText(n);
    else i18nAttrs(n);
  } while ((n = w.nextNode()));
}
new MutationObserver((l) => {
  if (LANG === 'fr' && !I18N_ON) return;
  for (const m of l) {
    if (m.type === 'childList') m.addedNodes.forEach(i18nWalk);
    else if (m.type === 'characterData') i18nText(m.target);
    else i18nAttrs(m.target);
  }
}).observe(document, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: I18N_AT,
});
let I18N_ON = false;
/* Change la langue de toute la page */
function setLang(l) {
  LANG = LANGS[l] ? l : 'fr';
  I18N_ON = true;
  I18N_C.clear();
  document.documentElement.lang = LANG;
  if (document.body) i18nWalk(document.body);
  if (LANG === 'fr') I18N_ON = false;
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.classList.toggle('on', b.dataset.lang === LANG);
    b.setAttribute('aria-pressed', b.dataset.lang === LANG);
  });
}
/* Boutons de choix de la langue */
const langBar = () =>
  `<div class="langs nt" role="group" aria-label="Langue / Sprache / Language / Idioma">${Object.entries(LANGS)
    .map(
      ([k, v]) =>
        `<button type="button" class="btn-s${k === LANG ? ' on' : ''}" data-lang="${k}" lang="${k}" aria-pressed="${k === LANG}">${v}</button>`,
    )
    .join('')}</div>`;
/* Langue choisie la dernière fois */
const langGet = () => {
  try {
    return localStorage.getItem('bt_lang');
  } catch (e) {
    return null;
  }
};
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-lang]');
  if (!b) return;
  try {
    localStorage.setItem('bt_lang', b.dataset.lang);
  } catch (x) {}
  setLang(b.dataset.lang);
});
