// Micro et bouton IA : seulement sur les grandes zones de texte, pas sur les champs courts.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo';
const PAGE = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="width:400px">
<div class="modal-bg show"><div class="modal"><div class="modal-wrap"><h3>Nouveau truc</h3></div>
<label for="nom">Nom</label><input id="nom" type="text" placeholder="Nom de l'élément" style="width:360px">
<label for="titre">Titre</label><input id="titre" type="text" placeholder="Titre" style="width:360px">
<label for="desc">Description</label><textarea id="desc" rows="3" style="width:360px"></textarea>
<label for="mot">Un champ choisi</label><input id="mot" type="text" data-vx="on" data-iac-on placeholder="Légende" style="width:360px"></div></div>
<script>
function agIcon(){ return ''; } function agToast(){} function agSheet(){} function agCloseSheet(){}
window.mkAI = async function(){ return { text: '[]' }; };
<\/script><script src="/voix.js"></script><script src="/ia-champs.js"></script>`;
const types = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; if(u === '/h.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': types[path.extname(u)] || 'text/plain' }); r.end(d); } }); });
let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK  ' + n); } else { ko++; console.log('ECHEC ' + n); } };
(async () => {
  await new Promise(r => srv.listen(8737, r));
  const br = await chromium.launch(); const pg = await br.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8737/h.html'); await pg.waitForTimeout(400);
  await pg.evaluate(() => { document.getElementById('nom').focus(); document.getElementById('desc').focus(); }); await pg.waitForTimeout(1500);
  const q = await pg.evaluate(() => ({
    micNom: !!document.getElementById('nom').closest('.vx-wrap'), micTitre: !!document.getElementById('titre').closest('.vx-wrap'),
    micDesc: !!document.getElementById('desc').closest('.vx-wrap'), micMot: !!document.getElementById('mot').closest('.vx-wrap'),
    iaBtns: document.querySelectorAll('.iac-btn').length, iaApresDesc: !!(document.getElementById('desc').closest('.vx-wrap') || document.getElementById('desc')).nextElementSibling && (document.getElementById('desc').closest('.vx-wrap') || document.getElementById('desc')).nextElementSibling.classList.contains('iac-btn'),
    remplir: !!document.querySelector('.iac-fill')
  }));
  t('Champ court « Nom » : pas de micro', !q.micNom);
  t('Champ court « Titre » : pas de micro', !q.micTitre);
  t('Grande zone « Description » : micro présent', q.micDesc);
  t('Champ court marqué à garder : micro présent', q.micMot);
  t('Bouton IA : seulement sur la grande zone et le champ marqué (2)', q.iaBtns === 2 && q.iaApresDesc);
  t('« Remplir avec l\'IA » présent (il y a une grande zone)', q.remplir);
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
