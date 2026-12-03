const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { auditer } = require('./contraste.js');
const ROOT = process.argv[2], NOM = process.argv[3] || 'app';
const PAGE = `<!doctype html><html data-theme="__T__"><head><meta charset=utf-8><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/theme.css"></head>
<body style="padding:16px;display:flex;flex-direction:column;gap:10px;align-items:flex-start;background:var(--bg)">
<button class="btn-primary">Enregistrer</button>
<button class="tab-btn active">Séances</button>
<button class="shoot-filter-btn active">Tous les shootings</button>
<button class="photo-subtab active">Photos</button>
<button class="objectif-subtab active">Objectifs</button>
<button class="ai-btn-primary">Demander à l'IA</button>
<a class="insp-btn-link" href="#">Ouvrir le lien</a>
<div class="chat-msg user">Bonjour, une question</div>
<div class="chat-suggestions"><button class="sug">Une idée de shooting</button></div>
<div style="display:flex;gap:8px"><div class="user-avatar">HK</div><div class="user-avatar-large">HK</div><div class="profile-avatar-big">HK</div><div class="insp-avatar">HK</div><div class="crm-av">HK</div></div>
<button class="fab">+ Nouveau</button>
<button class="chat-send-btn">Go</button>
<span class="ag-new">Nouveau</span><span class="px-star">Vedette</span>
</body></html>`;
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
  if(u.startsWith('/h_')){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE.replace('__T__', u.slice(3, -5))); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': u.endsWith('.css') ? 'text/css' : 'text/javascript' }); r.end(d); } }); });
(async () => {
  await new Promise(r => srv.listen(8738, r));
  const br = await chromium.launch();
  for(const th of ['graphite', 'henzo', 'henzo-clair']){
    const pg = await (await br.newContext({ viewport: { width: 420, height: 700 } })).newPage();
    await pg.goto('http://localhost:8738/h_' + th + '.html'); await pg.waitForTimeout(300);
    console.log('--- thème ' + th + ' ---');
    console.log(await auditer(pg, NOM + '_' + th));
    await pg.close();
  }
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(2); });
