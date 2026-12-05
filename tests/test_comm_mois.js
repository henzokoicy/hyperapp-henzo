// Communication : visuel de fin de mois, calendrier, carte Accueil (page simulée).
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px"><div id="agDashMini"><div class="ag-hello">Bonjour</div></div><script>
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agToast(m){ window._toast=m; }
function agRenderDashMini(){ window._dash=(window._dash||0)+1; }
window._prefs=[]; const sb={auth:{getUser:async()=>({data:{user:{id:'u1'}}})},from:t=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:{id:1,user_preferences:{}}}),update(o){return {eq:async()=>{window._prefs.push(o.user_preferences);return {error:null}}}}})};
window._cr=null; window.crOuvrir = o => { window._cr = o; };
window._open=[]; window.open = u => { window._open.push(u); };
navigator.clipboard.writeText = async x => { window._copied = x; };
const _n = new Date(); const _d = (j) => new Date(_n.getFullYear(), _n.getMonth(), j, 10).toISOString();
let shoots=[{id:1,client_id:1,date:_d(1)},{id:2,client_id:2,date:_d(1)},{id:3,client_id:2,date:_d(1),status:'annulé'},{id:4,client_id:3,date:new Date(_n.getFullYear()-1,0,5).toISOString()}];
</script><script src="/comm.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/comm.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/comm.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(300);
  const bm = await p.evaluate(() => agComm.bilanMois());
  t('bilan : 2 séances (annulée et ancienne exclues), 2 clients', bm.seances === 2 && bm.clients === 2);
  const m = await p.evaluate(() => agComm.msgFinMois({ mois: 'décembre', seances: 12, clients: 8 }));
  t('message de merci avec les chiffres, vouvoiement', /12 séances/.test(m) && /8 clients/.test(m) && /vous/.test(m) && !/[—–]/.test(m));
  t('0 séance : pas de chiffre faux', !/0 séance/.test(await p.evaluate(() => agComm.msgFinMois({ mois: 'mars', seances: 0, clients: 0 }))));
  await p.evaluate(() => agComm.finDeMois());
  let tx = await p.locator('#agComm').innerText();
  t('vue fin de mois', /Fin de /.test(tx) && /2 séances/.test(tx));
  await p.locator('[data-act="fm-visuel"]').click();
  const cr = await p.evaluate(() => window._cr);
  t('visuel : atelier ouvert en citation avec le texte', cr && cr.modele === 'citation' && /Bilan de/.test(cr.cfg.eyebrow) && /2 séances/.test(cr.cfg.citation));
  await p.evaluate(() => agComm.finDeMois());
  await p.locator('[data-act="fm-copier"]').click(); await p.waitForTimeout(100);
  t('copie du message', /Merci/.test(await p.evaluate(() => window._copied)));
  await p.locator('[data-act="fm-wa"]').click();
  t('WhatsApp', /wa\.me/.test(await p.evaluate(() => window._open[0])));
  await p.locator('[data-act="fm-garder"]').click();
  // calendrier
  const ev = await p.evaluate(() => agComm.evenements(2027));
  t('18 dates (fixes, Pâques, fêtes mobiles)', ev.length === 18);
  const mamans = await p.evaluate(() => agComm.evenements(2027).find(e => e.id === 'mamans').date.getDay());
  t('fête des mères un dimanche', mamans === 0);
  const peres = await p.evaluate(() => { const d = agComm.evenements(2027).find(e => e.id === 'peres').date; return [d.getDay(), d.getDate()]; });
  t('fête des pères : 3e dimanche de juin', peres[0] === 0 && peres[1] >= 15 && peres[1] <= 21);
  t('tous les messages sans undefined', await p.evaluate(() => agComm.evenements(2027).every(e => { const x = e.msg(); return x.length > 40 && !/undefined|NaN/.test(x); })));
  const pq = await p.evaluate(() => { const d = agComm.evenements(2027).find(e => e.id === 'paques').date; return [d.getMonth() + 1, d.getDate()]; });
  t('Pâques 2027 : 28 mars', pq[0] === 3 && pq[1] === 28);
  const pq2 = await p.evaluate(() => { const d = agComm.evenements(2026).find(e => e.id === 'paques').date; return [d.getMonth() + 1, d.getDate()]; });
  t('Pâques 2026 : 5 avril', pq2[0] === 4 && pq2[1] === 5);
  t('Ramadan, Korité, Tabaski marqués « date approximative »', await p.evaluate(() => ['ramadan', 'korite', 'tabaski'].every(k => { const e = agComm.evenements(2027).find(x => x.id === k); return e && e.approx && /approximative/.test(e.nom); })));
  await p.evaluate(() => agComm.calendrier());
  await p.fill('#cmPn', 'Anniversaire de ma première séance'); await p.fill('#cmPd', '2026-09-18'); await p.locator('[data-act="padd"]').click();
  t('ma date à moi ajoutée au calendrier', await p.evaluate(() => agComm.evenements(2027).some(e => /première séance/.test(e.nom) && e.date.getMonth() === 8 && e.date.getDate() === 18)));
  await p.locator('[data-pdel="0"]').click();
  t('ma date retirée', await p.evaluate(() => !agComm.evenements(2027).some(e => /première séance/.test(e.nom))));
  tx = await p.locator('#agComm').innerText();
  t('calendrier : événements à venir avec idée', /dans \d+ jours|demain|aujourd'hui/.test(tx) && /Faire le visuel/.test(tx));
  t('règle promo rappelée', /jamais en baissant tes tarifs|Pas de promo/.test(tx));
  await p.locator('[data-ev]').first().click(); await p.waitForTimeout(100);
  t('visuel d\'un événement', await p.evaluate(() => window._cr && window._cr.modele === 'citation' && !!window._cr.cfg.eyebrow));
  await p.evaluate(() => agComm.calendrier());
  await p.fill('#cmAnniv', '2024-06-10'); await p.locator('[data-act="anniv"]').click(); await p.waitForTimeout(1300);
  t('anniversaire du studio gardé et dans le compte', await p.evaluate(() => TON_HENZO().anniv === '2024-06-10' && window._prefs.some(x => x.ton_marque && x.ton_marque.anniv === '2024-06-10')));
  t('anniversaire dans les événements', await p.evaluate(() => agComm.evenements(2027).some(e => /Anniversaire du studio \(3 ans\)/.test(e.nom))));
  // carte Accueil : fin de mois simulée via date
  const carte = await p.evaluate(() => { document.getElementById('cmFinMoisDash') && document.getElementById('cmFinMoisDash').remove(); agComm.carteAccueil(); return !!document.getElementById('cmFinMoisDash'); });
  const now = new Date(), reste = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  const proche = await p.evaluate(() => agComm.prochains(14).length);
  t('carte Accueil seulement si fin de mois ou date proche', carte === (reste <= 2 || proche > 0));
  t('hook Accueil branché', (await p.evaluate(() => { const n = window._dash || 0; agRenderDashMini(); return (window._dash || 0) > n; })));
  await p.clock.setFixedTime(new Date(2026, 11, 30, 10)); await p.evaluate(() => { localStorage.clear(); document.getElementById('cmFinMoisDash') && document.getElementById('cmFinMoisDash').remove(); agComm.carteAccueil(); });
  t('30 décembre : carte « Fin de décembre » sur l\'Accueil', /Fin de décembre/.test(await p.locator('#cmFinMoisDash').innerText()));
  await p.locator('#cmFinMoisDash').click(); await p.waitForTimeout(100);
  t('clic : ouvre la fin de mois', /Mon message de merci/.test(await p.locator('#agComm').innerText()));
  await p.evaluate(() => { agCloseSheet('agComm'); agComm.carteAccueil(); });
  t('carte ne revient pas après ouverture (même mois)', !/Fin de décembre/.test(await p.evaluate(() => (document.getElementById('cmFinMoisDash') || { innerText: '' }).innerText)));
  // Ton repris de « Mon contexte »
  await p.evaluate(() => { localStorage.removeItem('hz_ton'); });
  const p3 = await b.newPage(); await p3.addInitScript(() => { window.ST_MARQUE = { contexte: { r: { adresse: { p: ['Je tutoie'], t: '' }, registre: { p: ['Chaleureux', 'Simple et direct'], t: '' }, mots_refuses: { p: [], t: 'sublimer, magique' } } } }; });
  await p3.goto('http://localhost:' + srv.address().port + '/'); await p3.waitForTimeout(300);
  await p3.evaluate(() => { agComm.ouvrir(); document.querySelector('[data-go="ton"]').click(); });
  const rep = await p3.evaluate(() => TON_HENZO());
  t('« Mon contexte » repris : tutoiement, tons, mots refusés', rep.adresse === 'tu' && rep.tons.includes('chaleureux') && rep.tons.includes('simple') && /sublimer/.test(rep.jamais));
  t('indiqué à l\'écran', /repris ce que tu avais déjà dit/.test(await p3.locator('#agComm').innerText()));
  t('ton non marqué « fait » tant qu\'il n\'est pas enregistré (pas envoyé aux IA)', rep.fait === false);
  const p5 = await b.newPage(); await p5.goto('http://localhost:' + srv.address().port + '/?go=fin-mois'); await p5.waitForTimeout(4500);
  t('notification : /?go=fin-mois ouvre le visuel de fin de mois', /Mon message de merci/.test(await p5.locator('#agComm').innerText().catch(() => '')));
  t('aucune erreur de page', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
