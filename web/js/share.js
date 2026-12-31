/* =====================================================================
   MODE D'EMPLOI ET PARTAGE DU JEU, depuis l'écran d'accueil.
   ===================================================================== */
const DOWNLOAD_URL = 'https://github.com/TheMikeHoogly/blind-test/releases/latest';
const OWN_MANUAL = /*__OWN_MANUAL__*/ false; // manuel personnel ajouté à l'assemblage
/* Le mode d'emploi, dans la langue du jeu ; which = 'perso' pour le manuel personnel */
function manualOpen(which) {
  const lang = which || LANG;
  $('manual-ov').innerHTML =
    `<div class="panel man"><div class="row"><h2>📖 ${which ? 'Mon manuel' : "Mode d'emploi"}</h2><span class="grow"></span><button class="btn-s" data-mclose>Fermer</button></div>
    <iframe title="Mode d'emploi" src="${NET.on ? '/manual/' + lang : 'manual_' + lang + '.html'}"></iframe></div>`;
  $('manual-ov').classList.remove('hidden');
}
/* QR code d'une adresse */
function qrSvg(url) {
  const q = qrcode(0, 'M');
  q.addData(url);
  q.make();
  return `<div class="qr" role="img" aria-label="QR code">${q.createSvgTag({ cellSize: 6, margin: 18, scalable: true })}</div>`;
}
/* Fenêtre de partage : page de téléchargement, envoi depuis l'app Android, installation par le Wi-Fi */
async function shareOpen() {
  let info = null;
  if (NET.on)
    try {
      info = await netInfo(); // l'adresse a pu changer depuis l'ouverture de la page
    } catch (e) {}
  const a = info && (info.addrs.find((x) => x.ip === NET.ip) || info.addrs[0]),
    wifi = info && info.apk && a ? a.url.replace(/\/j$/, '/app.apk') : '';
  $('share-ov').innerHTML =
    `<div class="panel shr"><div class="row"><h2>📤 Partager le jeu</h2><span class="grow"></span><button class="btn-s" data-mclose>Fermer</button></div>
    <div class="shr-in"><div>${qrSvg(DOWNLOAD_URL)}<b>Par Internet</b><p class="small">Windows, Mac et Android, avec le mode d'emploi.</p><p class="small nt">${DOWNLOAD_URL.replace('https://', '')}</p>
    ${IN_APP ? '<button class="btn-p" data-send="link">Envoyer le lien</button>' : ''}<button class="btn-s" data-copy>Copier le lien</button></div>
    ${wifi ? `<div>${qrSvg(wifi)}<b>Sans Internet, pour Android</b><p class="small">Le téléphone de votre ami doit être sur le même Wi-Fi que cet appareil.</p><p class="small nt">${esc(wifi.replace('http://', ''))}</p>${IN_APP ? '<button class="btn-p" data-send="apk">Envoyer l\'app</button>' : ''}</div>` : ''}</div>
    <p class="small">Pour jouer ce soir, vos amis n'ont rien à installer : ils scannent le QR code de l'accueil.</p></div>`;
  $('share-ov').classList.remove('hidden');
}
document.addEventListener('click', (e) => {
  const t = e.target,
    m = t.closest('[data-manual]'),
    s = t.closest('[data-send]');
  if (m) return manualOpen(m.dataset.manual);
  if (t.closest('[data-share]')) return shareOpen();
  if (t.closest('[data-mclose]') || t.id === 'manual-ov' || t.id === 'share-ov') {
    $('manual-ov').classList.add('hidden');
    $('manual-ov').innerHTML = '';
    $('share-ov').classList.add('hidden');
  }
  /* L'app Android intercepte cette adresse et ouvre le menu de partage du téléphone (MainActivity.java) */
  if (s)
    location.href =
      `blindtest:${s.dataset.send}?` +
      encodeURIComponent(i18n('Blind Test, le quiz musical entre amis :') + ' ' + DOWNLOAD_URL);
  if (t.closest('[data-copy]'))
    (navigator.clipboard ? navigator.clipboard.writeText(DOWNLOAD_URL) : Promise.reject()).then(
      () => toast('Lien copié.'),
      () => toast(DOWNLOAD_URL),
    );
});
if (OWN_MANUAL) document.querySelector('[data-manual=perso]').classList.remove('hidden');
