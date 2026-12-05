// Communication : ton de marque + kit anti-crise (page simulée).
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px"><script>
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agToast(m){ window._toast=m; }
window._prefs=[]; const sb={auth:{getUser:async()=>({data:{user:{id:'u1'}}})},from:t=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:{id:1,user_preferences:{}}}),update(o){return {eq:async()=>{window._prefs.push(o.user_preferences);return {error:null}}}}})};
window._ia=null; window.iaRelais = async o => { window._ia=o; return { text: 'Bonjour Awa — message reformulé.' }; };
window._open=[]; window.open = (u)=>{ window._open.push(u); };
navigator.clipboard.writeText = async x => { window._copied = x; };
</script><script src="/comm.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/comm.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/comm.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(300);
  await p.evaluate(() => agComm.ouvrir());
  let tx = await p.locator('#agComm').innerText();
  t('accueil : 3 entrées', /Kit anti-crise/.test(tx) && /Mon ton de marque/.test(tx) && /Mes communiqués/.test(tx));
  // kit
  await p.locator('[data-go="kit"]').click();
  t('9 situations', await p.locator('[data-crise]').count() === 9);
  await p.locator('[data-peur="Rumeur ou polémique"]').click();
  t('filtre rumeur : 1 situation', await p.locator('[data-crise]').count() === 1);
  await p.locator('[data-peur="Tous"]').click();
  await p.locator('[data-crise="annulation"]').click();
  tx = await p.locator('#agComm').innerText();
  t('étapes, à dire, à éviter', /À faire, dans l'ordre/.test(tx) && /À dire/.test(tx) && /À éviter/.test(tx));
  let m = await p.inputValue('#cmMsg');
  t('message vouvoiement par défaut', /votre séance/.test(m) && /vous propose/.test(m) && !/\btu\b/.test(m));
  await p.fill('[data-champ="client"]', 'Awa'); await p.fill('[data-champ="nouvelle"]', 'mardi 17 ou jeudi 19');
  m = await p.inputValue('#cmMsg');
  t('message suit les cases', /Bonjour Awa/.test(m) && /mardi 17 ou jeudi 19/.test(m));
  t('aucun tiret long ni emoji dans le message', !/[—–]/.test(m) && !/[\u{1F300}-\u{1FAFF}]/u.test(m));
  await p.locator('[data-act="copier"]').click(); await p.waitForTimeout(100);
  t('copie', /Bonjour Awa/.test(await p.evaluate(() => window._copied)));
  await p.locator('[data-act="wa"]').click();
  t('WhatsApp avec le texte', /wa\.me\/\?text=.*Awa/.test(await p.evaluate(() => window._open[0])));
  await p.locator('[data-act="ia"]').click(); await p.waitForTimeout(200);
  m = await p.inputValue('#cmMsg');
  t('IA : message remplacé, tiret long retiré', /reformulé/.test(m) && !/[—–]/.test(m));
  t('IA reçoit le ton', /vouvoiement/.test(await p.evaluate(() => window._ia.system)));
  await p.locator('[data-act="garder"]').click();
  // toutes les situations produisent un message sans "undefined"
  const tous = await p.evaluate(() => agComm.liste().map(k => agComm.message(k.id, {})));
  t('9 messages sans undefined ni [object', tous.length === 9 && tous.every(x => x.length > 80 && !/undefined|\[object|NaN/.test(x)));
  // ton
  await p.evaluate(() => agComm.ouvrir()); await p.locator('[data-go="ton"]').click();
  await p.locator('[data-adr="tu"]').click(); await p.locator('[data-ton="joyeux"]').click();
  await p.fill('#cmFin', 'Avec plaisir, Henzo'); await p.fill('#cmJamais', 'pas cher'); await p.fill('#cmVal', 'élégance');
  await p.locator('[data-act="ton-ok"]').click(); await p.waitForTimeout(1300);
  const ton = await p.evaluate(() => TON_HENZO());
  t('ton gardé', ton.adresse === 'tu' && ton.tons.includes('joyeux') && ton.fin === 'Avec plaisir, Henzo' && ton.fait);
  t('ton envoyé au compte avec les communiqués', await p.evaluate(() => window._prefs.some(x => x.ton_marque && x.ton_marque.adresse === 'tu' && x.communiques && x.communiques.length === 1)));
  await p.evaluate(() => agComm.kit('retard')); m = await p.inputValue('#cmMsg');
  t('retard en tutoiement + signature', /te prévenir/.test(m) && /Avec plaisir, Henzo$/.test(m.trim()));
  t('bloc ton pour les IA', /tutoiement/.test(ton.bloc) && /pas cher/.test(ton.bloc));
  // historique
  await p.evaluate(() => agComm.ouvrir()); await p.locator('[data-go="histo"]').click();
  t('historique : 1 communiqué', /J'annule ou je déplace/.test(await p.locator('#agComm').innerText()));
  await p.locator('[data-suppr="0"]').click();
  t('suppression', /Rien d'enregistré/.test(await p.locator('#agComm').innerText()));
  // Le ton part dans toutes les demandes IA (visionPourIA)
  const vp = await p.evaluate(() => { window.VISION_HENZO = () => ({ actif: true, regles: 'x' }); window.visionPourIA = () => 'VISION'; const t = TON_HENZO(); return t.bloc; });
  t('bloc de ton prêt pour visionPourIA', /Ton de Henzo/.test(vp));
  t('aucune erreur de page', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
