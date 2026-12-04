// Corbeille : on garde une copie avant de supprimer, on peut la récupérer.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body>
<script>
const DB = { notes: [{id:1,title:'Ma note',user_id:'u'}], corbeille: [] }; let CID = 0; const LOG = [];
function q(t){ const o = { f: [], op: 'select', pl: null };
  const api = { select(){ return api; }, eq(c,v){ o.f.push(['eq',c,v]); return api; }, lt(c,v){ o.f.push(['lt',c,v]); return api; }, gte(c,v){ return api; }, in(c,v){ o.f.push(['in',c,v]); return api; }, order(){ return api; },
    delete(){ o.op='delete'; return api; }, insert(r){ o.op='insert'; o.pl=r; return api; },
    maybeSingle(){ return run(true); }, then(a,b){ return run(false).then(a,b); } };
  async function run(single){ const T = DB[t]||(DB[t]=[]);
    if(o.op==='insert'){ const r=Object.assign({},o.pl); if(t==='corbeille') r.id=++CID; T.push(r); LOG.push(['insert',t]); return {data:r,error:null}; }
    const m = T.filter(r => o.f.every(([k,c,v]) => k==='eq' ? String(r[c])===String(v) : k==='in' ? v.includes(r[c]) : k==='lt' ? String(r[c]) < String(v) : true));
    if(o.op==='delete'){ DB[t]=T.filter(r=>!m.includes(r)); LOG.push(['delete',t]); return {data:null,error:null}; }
    return {data: single ? (m[0]||null) : m, error:null}; }
  return api; }
const sb = { from: q };
async function dbDelete(table,id){ const r = await sb.from(table).delete().eq('id',id); return true; }
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agEsc(s){return String(s)} function agToast(){}
let notes = [{id:1,title:'Ma note',user_id:'u'}];
</script><script src="/corbeille.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/corbeille.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/corbeille.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/');
  await p.evaluate(() => dbDelete('notes', 1)); await p.waitForTimeout(200);
  t('la note est supprimée', await p.evaluate(() => DB.notes.length) === 0);
  t('une copie est dans la corbeille', await p.evaluate(() => DB.corbeille.length === 1 && DB.corbeille[0].table_name === 'notes' && DB.corbeille[0].label === 'Ma note'));
  await p.evaluate(() => agCorbeille.ouvrir()); await p.waitForSelector('.cb-rec');
  t('la corbeille montre la note', /Ma note/.test(await p.locator('#agCorbeille').innerText()));
  await p.locator('.cb-rec').click(); await p.waitForTimeout(400);
  t('récupérer remet la note', await p.evaluate(() => DB.notes.length === 1 && DB.notes[0].title === 'Ma note'));
  t('récupérer vide la corbeille', await p.evaluate(() => DB.corbeille.length) === 0);
  t('récupérer remet la note à l\'écran', await p.evaluate(() => notes.length) === 1);
  await p.evaluate(() => dbDelete('autre', 5)); await p.waitForTimeout(100);
  t('une table non suivie n\'est pas copiée', await p.evaluate(() => DB.corbeille.length) === 0);
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
