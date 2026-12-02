// Audit de lisibilite : pour chaque element qui porte du texte, on compare la couleur du texte avec le fond REEL (pixels de la capture)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const OUT = __dirname + '/contraste_out'; fs.mkdirSync(OUT, { recursive: true });

async function auditer(pg, nom, opts){
  opts = opts || {};
  const styleCache = opts.cacher ? await pg.addStyleTag({ content: opts.cacher + '{visibility:hidden !important}' }) : null;
  const cand = await pg.evaluate((dans) => {
    const L = [];
    document.querySelectorAll((dans || 'body') + ' *').forEach((el, i) => {
      if(['SCRIPT', 'STYLE', 'SVG', 'PATH', 'NOSCRIPT'].includes(el.tagName.toUpperCase())) return;
      const txt = Array.prototype.filter.call(el.childNodes, n => n.nodeType === 3).map(n => n.textContent).join('').trim();
      if(!txt) return;
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if(r.width < 8 || r.height < 8 || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.3) return;
      // fond propre ? (couleur ou degrade) : on ne garde que les elements dont le fond a une couleur/degrade, ou un parent proche en a un
      // couleurs de fond declarees (fond uni ou chaque couleur d'un degrade) : on remonte jusqu'au premier parent qui a un fond
      const lire = (v) => (String(v).match(/(?:rgba?|color)\([^)]*\)/g) || []).map(x => { const n = (x.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number); if(x.startsWith('color(')) return [n[0] * 255, n[1] * 255, n[2] * 255, n.length > 3 ? n[3] : 1]; return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1]; }).filter(c => c[3] > 0.5);
      let fonds = [], p = el;
      while(p && p !== document.documentElement){
        const ps = getComputedStyle(p), bi = ps.backgroundImage;
        if(bi && bi.indexOf('gradient') >= 0){ fonds = lire(bi); if(fonds.length) break; }
        const bc = lire(ps.backgroundColor); if(bc.length){ fonds = bc; break; }
        p = p.parentElement;
      }
      el.setAttribute('data-ct', String(i));
      L.push({ i, fonds, tag: el.tagName, cls: (el.className && el.className.baseVal === undefined ? String(el.className) : '').slice(0, 40), txt: txt.slice(0, 40), color: cs.color, size: parseFloat(cs.fontSize), bold: parseInt(cs.fontWeight) >= 700 });
    });
    return L;
  }, opts.dans || '');
  const res = [];
  for(const c of cand.slice(0, opts.max || 400)){
    const el = await pg.$('[data-ct="' + c.i + '"]'); if(!el) continue;
    try { await el.scrollIntoViewIfNeeded({ timeout: 1000 }); await pg.waitForTimeout(15); const f = OUT + '/' + nom + '_' + c.i + '.png'; await el.screenshot({ path: f, timeout: 2000 }); c.f = f; res.push(c); } catch(e){}
  }
  if(styleCache) await styleCache.evaluate(e => e.remove());
  fs.writeFileSync(OUT + '/' + nom + '.json', JSON.stringify(res));
  const r = cp.spawnSync('python3', [__dirname + '/analyse_contraste.py', OUT + '/' + nom + '.json'], { encoding: 'utf8' });
  return r.stdout + (r.stderr || '');
}
module.exports = { auditer };
