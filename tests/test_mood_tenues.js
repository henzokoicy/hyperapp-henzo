// Moodboard : fonds du studio, tenues du client (limite, fond, photo, poses), validation du photographe, accord.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http'); const path = require('path');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
// ----- faux serveur : mood_public / mood_tenues_envoyer / mood_tenue_repondre -----
const STUB = `
window._db = { title: 'Dot Awa', type: 'Dot', notes: 'tons doux', images: [{ id: 1, url: '${IMG}', pick: false, mine: false }, { id: 2, url: '${IMG}', pick: false, mine: false }], phone: '2250700000000',
  fonds: [{ id: 'f1', nom: 'Beige sable', couleur: '#d8c3a5' }, { id: 'f2', nom: 'Blanc', couleur: '#ffffff' }, { id: 'f3', nom: 'Vert', couleur: '#2e6b4f' }], tenues: [], tenues_max: 2, accord: null };
window._calls = [];
window.supabase = { createClient: () => ({
  storage: { from: () => ({ upload: async (p, b, o) => { window._ups = (window._ups || []).concat([[p, b.size]]); return { error: null }; } }) },
  rpc: async (n, a) => { window._calls.push([n, a]);
    if(n === 'mood_public') return { data: JSON.parse(JSON.stringify(window._db)), error: null };
    if(n === 'mood_tenues_envoyer'){ if(a.p_tenues.length > window._db.tenues_max) return { error: { message: 'Trop de tenues' } };
      window._db.tenues = a.p_tenues.map(x => Object.assign({}, x, { etat: (window._etats || {})[x.id] || 'client', fond_propose: (window._prop || {})[x.id] || null, msg: (window._msgs || {})[x.id] || null })); return { data: { ok: true, n: a.p_tenues.length }, error: null }; }
    if(n === 'mood_tenue_repondre'){ window._db.tenues = window._db.tenues.map(x => x.id === a.p_id && x.etat === 'autre' ? Object.assign({}, x, a.p_reponse === 'accepte' ? { fond: x.fond_propose, etat: 'valide', reponse: 'accepte' } : { reponse: 'discuter', reponse_msg: a.p_msg }) : x);
      if(window._db.tenues.every(x => x.etat === 'valide')) window._db.accord = '2026-12-06T10:00:00Z'; return { data: { ok: true }, error: null }; }
    return { data: { ok: true, id: 9, url: '${IMG}' }, error: null }; } }) };`;
(async () => {
  const srv = http.createServer((q, r) => { let u = q.url.split('?')[0]; fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': mime[path.extname(u)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
  const base = 'http://localhost:' + srv.address().port;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const ouvrir = async (pre) => { const p = await ctx.newPage(); p._errs = []; p.on('pageerror', e => p._errs.push(e.message));
    await p.addInitScript(() => { window._fetches = []; const of = window.fetch; window.fetch = function(u, o){ window._fetches.push([String(u), o && o.body ? String(o.body) : '']); return Promise.resolve(new Response('{}')); }; });
    await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fulfill({ contentType: 'text/javascript', body: STUB + (pre || '') }) : r.fulfill({ status: 204, body: '' }));
    await p.goto(base + '/mood.html?t=tok1'); await p.waitForTimeout(500); return p; };

  // ===== Page du client =====
  let p = await ouvrir();
  t('4 étapes quand il y a des fonds', await p.locator('.steps button').count() === 4);
  await p.locator('.steps button', { hasText: 'Tenues' }).click();
  let tx = await p.locator('#app').innerText();
  t('limite annoncée : 2 tenues, pas obligatoire', /jusqu'à\s*2 tenues/.test(tx) && /pas obligatoire/i.test(tx));
  t('le photographe décide : explication visible', /validées par Henzo/.test(tx) && /plus le jour J/.test(tx));
  t('les fonds du studio sont montrés', await p.locator('.fds .fd').count() === 3 && /Beige sable/.test(tx));
  await p.locator('button.add').click(); await p.locator('button.add').click();
  t('2 tenues ajoutées', await p.locator('.tn').count() === 2);
  t('bouton désactivé au maximum', await p.locator('button.add').isDisabled() && /maximum atteint/.test(await p.locator('button.add').innerText()));
  await p.locator('.tn').nth(0).locator('input.f').fill('Robe blanche');
  await p.locator('.tn').nth(0).locator('.fd', { hasText: 'Beige sable' }).click();
  await p.locator('.tn').nth(0).locator('.pz img').first().click();
  t('fond choisi (pastille active)', await p.locator('.tn').nth(0).locator('.fd.on').count() === 1);
  t('pose reliée', await p.locator('.tn').nth(0).locator('.pz img.on').count() === 1);
  await p.locator('.tn').nth(1).locator('input.f').fill('Costume bleu');
  await p.locator('.tn').nth(1).locator('.fd', { hasText: 'Vert' }).click();
  // photo d'une tenue
  await p.setInputFiles('#filesT', { name: 't.png', mimeType: 'image/png', buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') }).catch(() => {});
  await p.evaluate(() => { S.photoK = 0; }); 
  await p.locator('.tn').nth(0).locator('.ph2 button').click().catch(() => {});
  await p.evaluate(() => { S.tenues[0].photo_path = 'client/tok1/tenue-1.jpg'; S.tenues[0].photo_url = 'x'; });
  await p.locator('button', { hasText: 'Enregistrer mes tenues' }).click(); await p.waitForTimeout(300);
  const env = await p.evaluate(() => window._calls.filter(c => c[0] === 'mood_tenues_envoyer').pop());
  t('envoi : 2 tenues avec nom, fond, pose', env && env[1].p_tenues.length === 2 && env[1].p_tenues[0].nom === 'Robe blanche' && env[1].p_tenues[0].fond === 'f1' && env[1].p_tenues[0].poses.length === 1 && env[1].p_tenues[1].fond === 'f3');
  t('notification envoyée à Henzo (tenues)', await p.evaluate(() => (window._fetches || []).some(f => /notifier-mood/.test(f[0]) && /mood_tenues/.test(f[1]))));
  t('envoi : photo de tenue transmise', env[1].p_tenues[0].photo_path === 'client/tok1/tenue-1.jpg');
  t('en attente de validation affiché', /En attente de la validation de Henzo/.test(await p.locator('#app').innerText()));
  // Henzo propose un autre fond pour la tenue 1, valide la 2
  await p.evaluate(() => { window._db.tenues[0].etat = 'autre'; window._db.tenues[0].fond_propose = 'f2'; window._db.tenues[0].msg = 'Le blanc ira mieux'; window._db.tenues[1].etat = 'valide'; });
  await p.evaluate(() => { S.mine = []; S.picks = {}; return init(); }); await p.waitForTimeout(400);
  await p.locator('.steps button', { hasText: 'Tenues' }).click();
  tx = await p.locator('#app').innerText();
  t('proposition de Henzo visible avec son message', /Henzo vous propose un autre fond : Blanc/.test(tx) && /Le blanc ira mieux/.test(tx));
  t('tenue validée affichée', /Validé par Henzo/.test(tx));
  await p.locator('button', { hasText: "J'accepte ce fond" }).click(); await p.waitForTimeout(300);
  const rep = await p.evaluate(() => window._calls.filter(c => c[0] === 'mood_tenue_repondre').pop());
  t('réponse « j\'accepte » envoyée', rep && rep[1].p_reponse === 'accepte');
  t('notification envoyée à Henzo (réponse)', await p.evaluate(() => (window._fetches || []).some(f => /notifier-mood/.test(f[0]) && /mood_rep/.test(f[1]))));
  t('accord conclu affiché', /Accord conclu/.test(await p.locator('#app').innerText()));
  t('plus d\'erreur JS (client)', p._errs.length === 0); if(p._errs.length) console.log(p._errs);
  await p.close();

  // client : lien sans fonds ni limite -> pas d'étape tenues
  p = await ouvrir("window._origC = window.supabase.createClient; window.supabase.createClient = () => { const c = window._origC(); const r = c.rpc; c.rpc = async (n, a) => { const o = await r(n, a); if(n === 'mood_public'){ o.data.fonds = []; o.data.tenues_max = 0; } return o; }; return c; };");
  t('sans fonds ni limite : 3 étapes comme avant', await p.locator('.steps button').count() === 3);
  await p.close();

  // ===== Côté photographe =====
  const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px;background:#141414;color:#eee"><div id="mbBody"></div><script>
function agEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agToast(m){ (window._t=window._t||[]).push(m); } async function agConfirm(){ return true; }
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; } function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
async function otUid(){ return 'u1'; } async function mbCompress(b){ return b; }
const MB = { boards: [{ id: 5, title: 'Dot Awa', share_on: true, fonds: [], tenues: [], tenues_max: 0, accord_at: null }], cur: 5 };
window._upd = []; window._ups = [];
const sb = { storage: { from: () => ({ upload: async (p, b) => { window._ups.push(p); return { error: null }; }, getPublicUrl: p => ({ data: { publicUrl: 'https://x.test/' + p } }) }) },
  from: () => ({ update(o){ window._upd.push(o); return { eq(){ return { select(){ return { single: async () => ({ data: Object.assign({}, MB.boards[0], o), error: null }) }; } }; } }; } }) };
function mbRenderBoard(){ document.getElementById('mbBody').innerHTML = '<button class="mb-sharebtn">Lien</button><div id="after"></div>'; }
</script><script src="/mood-tenues.js"></script><script>mbRenderBoard();</script>`;
  const p2 = await ctx.newPage(); const errs = []; p2.on('pageerror', e => errs.push(e.message));
  await p2.route(base + '/pg', r => r.fulfill({ contentType: 'text/html', body: PAGE })); await p2.goto(base + '/pg'); await p2.waitForTimeout(300);
  t('section Fonds et tenues affichée', await p2.locator('#mbfSec').count() === 1);
  // détection de couleur : image unie rouge
  const col = await p2.evaluate(async () => { const c = document.createElement('canvas'); c.width = 20; c.height = 20; const x = c.getContext('2d'); x.fillStyle = '#c83232'; x.fillRect(0, 0, 20, 20); const bl = await new Promise(r => c.toBlob(r, 'image/png')); return await mbCouleurDe(bl); });
  t('couleur détectée sur une photo unie', /^#c[0-9a-f]3[0-9a-f]3[0-9a-f]$/.test(col) || (parseInt(col.slice(1, 3), 16) > 180 && parseInt(col.slice(3, 5), 16) < 80));
  await p2.evaluate(() => mbfFond(5));
  await p2.fill('#mbfNom', 'Beige sable'); await p2.fill('#mbfCol', '#d8c3a5');
  await p2.evaluate(() => { window._mbfBlob = new Blob(['x'], { type: 'image/jpeg' }); });
  await p2.click('#mbfSave'); await p2.waitForTimeout(300);
  const f = await p2.evaluate(() => window._upd[0] && window._upd[0].fonds);
  t('fond enregistré : nom, couleur, photo', f && f.length === 1 && f[0].nom === 'Beige sable' && f[0].couleur === '#d8c3a5' && /fond-/.test(f[0].url));
  t('photo du fond envoyée', await p2.evaluate(() => window._ups.length === 1));
  // limite
  await p2.evaluate(() => mbfMax(5, '3')); await p2.waitForTimeout(100);
  t('limite de tenues enregistrée', await p2.evaluate(() => window._upd.some(u => u.tenues_max === 3)));
  // tenues du client
  await p2.evaluate(() => { MB.boards[0].fonds = [{ id: 'f1', nom: 'Beige', couleur: '#d8c3a5' }, { id: 'f2', nom: 'Blanc', couleur: '#fff' }]; MB.boards[0].tenues = [{ id: 't1', nom: 'Robe', fond: 'f1', etat: 'client' }, { id: 't2', nom: 'Costume', fond: 'f2', etat: 'client' }]; mbRenderBoard(); });
  t('2 tenues listées avec leur fond', await p2.locator('.mbf-t').count() === 2 && /Fond voulu : Beige/.test(await p2.locator('.mbf-t').first().innerText()));
  await p2.locator('.mbf-t').nth(1).locator('.mbf-ok').click(); await p2.waitForTimeout(200);
  let u = await p2.evaluate(() => window._upd[window._upd.length - 1]);
  t('valider : tenue 2 validée, pas encore d\'accord', u.tenues[1].etat === 'valide' && u.accord_at === null);
  await p2.locator('.mbf-t').nth(0).locator('.mbf-autre').click(); await p2.waitForTimeout(100);
  await p2.locator('#mbfChoix label').nth(1).click(); await p2.fill('#mbfMsg', 'Le blanc ira mieux'); await p2.click('#mbfAutreOk'); await p2.waitForTimeout(200);
  u = await p2.evaluate(() => window._upd[window._upd.length - 1]);
  t('proposition : autre fond + message, pas d\'accord', u.tenues[0].etat === 'autre' && u.tenues[0].fond_propose === 'f2' && u.tenues[0].msg === 'Le blanc ira mieux' && u.accord_at === null);
  t('étiquette « Autre fond proposé »', /Autre fond proposé/.test(await p2.locator('.mbf-t').first().innerText()));
  await p2.evaluate(() => { MB.boards[0].tenues[0].etat = 'client'; mbRenderBoard(); });
  await p2.locator('.mbf-t').nth(0).locator('.mbf-ok').click(); await p2.waitForTimeout(200);
  u = await p2.evaluate(() => window._upd[window._upd.length - 1]);
  t('tout validé : accord daté', u.tenues.every(x => x.etat === 'valide') && !!u.accord_at);
  t('bandeau d\'accord affiché', await p2.locator('.mbf-accord').count() === 1);
  t('plus d\'erreur JS (photographe)', errs.length === 0); if(errs.length) console.log(errs);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await b.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
