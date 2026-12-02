// Fabrique de vrais PDF avec les VRAIES fonctions de modules.js, puis les enregistre pour les convertir en images
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo', NM = __dirname + '/node_modules';
const mod = fs.readFileSync(ROOT + '/modules.js', 'utf8');
function extraire(nom){
  const i = mod.indexOf('\nfunction ' + nom + '(');
  if(i < 0) throw new Error('introuvable ' + nom);
  const fin = mod.indexOf('\n}\n', i);
  return mod.slice(i + 1, fin + 2);
}
const HARNAIS = `<!doctype html><meta charset=utf-8><body>
<script src="/nm/jspdf/dist/jspdf.umd.min.js"></script>
<script src="/nm/jspdf-autotable/dist/jspdf.plugin.autotable.min.js"></script>
<script src="/pdf-polices.js"></script>
<script src="/pdf-charte.js"></script>
<script>
window.__pdfs = {};
const J = window.jspdf.jsPDF;
J.API.save = function(nom){ window.__pdfs[nom] = this.output('datauristring'); };
window.alert = m => { window.__alerte = m; };
const todayStr = () => '2026-12-02';
const fmt = n => Number(n).toLocaleString('fr-FR') + ' FCFA';
const nettoyerPourPDF = s => String(s == null ? '' : s);
const TX = [];
for(let i = 0; i < 48; i++) TX.push({ type: i % 3 ? 'depense' : 'revenu', amount: 5000 + i * 1300, category: ['Transport', 'Mariage', 'Matériel', 'Shooting'][i % 4], note: i % 2 ? 'Note ' + i : '', date: '2026-11-' + String(1 + i % 28).padStart(2, '0'), created_at: '2026-11-' + String(1 + i % 28).padStart(2, '0') + 'T10:00:00Z' });
const getFilteredTx = () => TX;
const cleanTextForPDF = s => String(s == null ? '' : s);
const showToast = () => {};
const chatHistory = [];
for(let i = 0; i < 14; i++){ chatHistory.push({ role: 'user', content: 'Question ' + i + ' : comment répartir mes revenus du mois entre mes coffres ?' }); chatHistory.push({ role: i % 2 ? 'assistant' : 'ai', content: 'Réponse ' + i + ' : mets 40 % dans ton coffre de réserve, 30 % dans ton coffre objectif, et garde le reste pour les charges du studio. Pense aussi à régler le loyer avant le 5.' }); }
localStorage.setItem('ia_epargne_last', 'Voici ma suggestion pour ton épargne ce mois-ci.\\n\\n**Réserve** : mets 120 000 FCFA de côté.\\n**Matériel** : prévois 80 000 FCFA pour le remplacement de l\\'objectif.\\n' + 'Ligne de remplissage pour tester le saut de page. '.repeat(60));
localStorage.setItem('ia_epargne_last_date', '2 décembre 2026');
<\/script>
`;
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if(u === '/h.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(HARNAIS + '<script>' + ['exportHistoryPDF', 'exportChatPDF', 'exportSuggestionIAEpargnePDF'].map(extraire).join('\n') + '\n</script>'); }
  const f = u.startsWith('/nm/') ? path.join(NM, u.slice(4)) : path.join(ROOT, u);
  fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': f.endsWith('.png') ? 'image/png' : 'text/javascript' }); r.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8733, r));
  const br = await chromium.launch(); const pg = await br.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if(m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8733/h.html'); await pg.waitForTimeout(1500);
  for(const f of ['exportHistoryPDF', 'exportChatPDF', 'exportSuggestionIAEpargnePDF']){
    try { await pg.evaluate(f + '()'); } catch(e){ errs.push(f + ' : ' + e.message); }
  }
  const pdfs = await pg.evaluate(() => window.__pdfs);
  for(const n of Object.keys(pdfs)){ fs.writeFileSync(__dirname + '/' + n.replace(/[^a-z0-9.-]/gi, '_'), Buffer.from(pdfs[n].split(',')[1], 'base64')); console.log('PDF fabrique :', n); }
  console.log('alerte :', await pg.evaluate(() => window.__alerte || 'aucune')); console.log('erreurs :', errs.length ? errs : 'aucune');
  await br.close(); srv.close();
})();
