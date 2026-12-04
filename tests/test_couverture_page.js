// Page publique couverture.html : infos, formulaire, envoi, lien inactif.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http'); const path = require('path');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const STUB = `window.supabase={createClient:()=>({storage:{from:()=>({upload:async(p,b,o)=>{ window._ups=(window._ups||[]).concat([[p,b.size,o.contentType]]); return {error:null}; }})},rpc:async(n,a)=>{ window._calls=(window._calls||[]).concat([[n,a]]); if(n==='couv_public'){ return a.p_token==='bon-lien-0123456789abcd' ? {data:{infos:{titre:'Votre mariage',date:'samedi 12 décembre à 10h',lieu:'Bouaké',tenue:'tenue claire',demNoms:true,demGroupes:true,demIdees:false,demImages:true},reponse:null},error:null} : {data:null,error:null}; } if(n==='couv_repondre'){ return {data:window._fail?false:true,error:null}; } return {data:null,error:null}; }})};`;
(async () => {
  const srv = http.createServer((q, r) => { let u = q.url.split('?')[0]; fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': mime[path.extname(u)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const run = async (tok, fn) => {
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fulfill({ contentType: 'text/javascript', body: STUB }) : r.request().url().includes('/functions/v1/notifier') ? (global._notif = (global._notif || []).concat([JSON.parse(r.request().postData() || '{}')]), r.fulfill({ contentType: 'application/json', body: '{}' })) : r.fulfill({ contentType: 'text/css', body: '' }));
    await p.goto('http://localhost:' + srv.address().port + '/couverture.html?t=' + tok); await p.waitForTimeout(500);
    await fn(p); t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs); await p.close();
  };
  await run('bon-lien-0123456789abcd', async p => {
    const tx = await p.locator('#app').innerText();
    t('titre et infos affichés', /Votre mariage/.test(tx) && /Bouaké/.test(tx) && /tenue claire/.test(tx));
    t('aucun prix ni mot interne', !/FCFA|prix|Pour moi/i.test(tx));
    t('3 lignes de personnes au départ', await p.locator('#pers .pr').count() === 3);
    t('groupes demandés, idées non', await p.locator('textarea').count() === 1);
    await p.locator('#go').click();
    t('nom obligatoire', /Indiquez votre nom/.test(await p.locator('#err').innerText()));
    await p.fill('#nom', 'Awa');
    await p.locator('#go').click();
    t('réponse vide refusée', /au moins une personne/.test(await p.locator('#err').innerText()));
    await p.locator('#pers .pr').nth(0).locator('input').nth(0).fill('Maman');
    await p.locator('#pers .pr').nth(0).locator('input').nth(1).fill('famille');
    t('pas de notification avant l\'envoi', !global._notif);
    await p.locator('#pers + .btn.s').click();
    t('ajout d\'une ligne', await p.locator('#pers .pr').count() === 4);
    t('section photos à reproduire', /Photos à reproduire/.test(await p.locator('#app').innerText()));
    t('champ « Lien » renommé', !/\bLien\b/.test(await p.locator('#app').innerText()) && await p.locator('#pers .pr').nth(0).locator('input').nth(1).getAttribute('placeholder') === 'Qui est-ce ?');
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 2400, 1800); return c.toDataURL('image/png').split(',')[1]; });
    await p.setInputFiles('#fich', { name: 'pose.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await p.waitForTimeout(800);
    const up = await p.evaluate(() => window._ups || []);
    t('photo envoyée dans couv/<jeton>/ en jpeg', up.length === 1 && /^couv\/bon-lien-0123456789abcd\/.+\.jpg$/.test(up[0][0]) && up[0][2] === 'image/jpeg');
    t('photo affichée avec son champ de commentaire', await p.locator('#imgs .im').count() === 1);
    await p.locator('#imgs .im input').fill('cette pose de dos');
    await p.locator('textarea').first().fill('toute la famille');
    await p.locator('#go').click(); await p.waitForTimeout(300);
    t('notification envoyée à Henzo avec le jeton', global._notif && global._notif.length === 1 && global._notif[0].type === 'couv_reponse' && global._notif[0].token === 'bon-lien-0123456789abcd');
    t('merci affiché', /Merci/.test(await p.locator('#app').innerText()));
    const c = await p.evaluate(() => window._calls.filter(x => x[0] === 'couv_repondre')[0][1]);
    t('envoi : jeton, nom, une personne (lignes vides ignorées), groupes', c.p_token === 'bon-lien-0123456789abcd' && c.p_nom === 'Awa' && c.p_personnes.length === 1 && c.p_personnes[0].n === 'Maman' && c.p_groupes === 'toute la famille' && c.p_images.length === 1 && c.p_images[0].note === 'cette pose de dos' && /^couv\/bon-lien-0123456789abcd\//.test(c.p_images[0].path));
    await p.locator('.btn.s').click();
    t('on peut modifier sa réponse (champs gardés)', await p.inputValue('#nom') === 'Awa');
    await p.evaluate(() => { window._fail = true; });
    await p.locator('#go').click(); await p.waitForTimeout(300);
    t('échec d\'envoi : message clair, rien perdu', /Envoi impossible/.test(await p.locator('#err').innerText()) && await p.inputValue('#nom') === 'Awa');
  });
  await run('mauvais-lien-0123456789', async p => {
    t('lien inconnu : page « plus actif »', /n'est plus actif/.test(await p.locator('#app').innerText()));
  });
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
