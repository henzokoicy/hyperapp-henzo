// ============================================================
// SANS-EMOJI.JS - Look épuré : plus aucun emoji à l'écran.
// Chaque emoji affiché est remplacé par une icône à traits fins qui prend la
// couleur du texte (donc du thème), ou retiré s'il n'a pas d'équivalent.
// Les ronds de couleur (🔴🟠🟡🟢...) deviennent de petits points colorés.
// Ne touche pas aux champs où l'utilisateur écrit (input, textarea) ni aux
// messages prêts à envoyer aux clients (ils ne sont pas à l'écran).
// ============================================================
(function(){
'use strict';
if(window.__sansEmoji) return; window.__sansEmoji = true;

const RUN = /(?:(?![©®™])[\p{Extended_Pictographic}✓✕↺\u{1F1E6}-\u{1F1FF}][️⃣\u{1F3FB}-\u{1F3FF}]*(?:‍[\p{Extended_Pictographic}][️\u{1F3FB}-\u{1F3FF}]*)*)+/gu;
const TEST = /(?![©®™])[\p{Extended_Pictographic}✓✕↺\u{1F1E6}-\u{1F1FF}]/u;

// emoji -> nom d'icône
const GROUPS = {
  check: '✅✔☑✓', x: '❌✖✕❎✗', alert: '⚠❗‼⛔🚫🚨🛑🚩', info: 'ℹ❓❔💬🗨', cash: '💰💸💵💶💷🪙💲🤑', card: '💳', bank: '🏦🏛',
  target: '🎯', camera: '📸📷🎥📹🎞', image: '🖼🎨', calendar: '📅📆🗓⏰⏱🕐', note: '📝📓📒📔📖📚🗒', edit: '✏✎✍🖊🖋', lock: '🔒🔐🔑🗝', unlock: '🔓',
  briefcase: '💼🧳', chart: '📊📈📉', bulb: '💡', sparkles: '🤖🧠✨💫🎉🎊🎁🚀🪄', star: '⭐🌟🏆👑💎🥇🏅🆕🏷🎓', shield: '🛡', plus: '➕', user: '👤🧑👨👩🙂😎',
  users: '👥🤝', trash: '🗑', phone: '📞📱☎📲', save: '💾📥', pin: '📍📌🏠🏡', copy: '📋', refresh: '🔄🔁↺🔃', file: '📄📃📁📂📎📜📘📏📐', link: '🔗🌐',
  bell: '🔔🔕', search: '🔍🔎', flame: '🔥💪⚡', heart: '❤💖💍💝💕💙💚', eye: '👁🙈👀', play: '▶▶️🎬🎵🎶', chev: '➡➜→', settings: '⚙🔧🛠', mail: '📧✉📩', music: '🎤🎧',
  bag: '🎒🛒👜📦', receipt: '🧾', undo: '↩↪'
};
const MAP = {}; Object.keys(GROUPS).forEach(n => { for(const ch of GROUPS[n]) MAP[ch] = n; });
const DOTS = { '🔴': '#e5484d', '🟠': '#f5a524', '🟡': '#f5d90a', '🟢': '#30a46c', '🔵': '#3e63dd', '🟣': '#8e4ec6', '⚪': '#bbb', '⚫': '#444', '🟤': '#8b5e3c' };
const OWN = {
  alert: '<path d="M12 3 2 21h20L12 3Z"/><path d="M12 10v5M12 18h.01"/>', bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  pin: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>', save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', music: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="16" r="2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  chev: '<path d="m9 6 6 6-6 6"/>', play: '<path d="M8 5v14l11-7z"/>', check: '<path d="m5 12 5 5 9-10"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>'
};
function path(n){ try { if(typeof AG_ICONS !== 'undefined' && AG_ICONS[n]) return AG_ICONS[n]; } catch(e){} return OWN[n] || null; }
function svg(n){
  const p = path(n); if(!p) return '';
  return `<svg class="ag-i ne" width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
function iconFor(run){
  for(const ch of run){
    if(DOTS[ch]) return `<span class="ne-dot" style="background:${DOTS[ch]}"></span>`;
    const n = MAP[ch]; if(n){ const s = svg(n); if(s) return s; }
  }
  return '';
}
const nettoie = s => String(s == null ? '' : s).replace(RUN, '').replace(/\s{2,}/g, ' ').replace(/^\s+(?=\S)/, '');

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'TITLE', 'NOSCRIPT', 'SVG', 'CODE', 'PRE']);
const OPTION_LIKE = new Set(['OPTION', 'OPTGROUP']);
function inSkip(n){
  for(let e = n.parentNode; e && e.nodeType === 1; e = e.parentNode){
    if(SKIP.has(e.nodeName.toUpperCase())) return true;
    if(e.isContentEditable && e.getAttribute && e.getAttribute('contenteditable') !== null) return true;
    if(e.hasAttribute && e.hasAttribute('data-keep-emoji')) return true;
  }
  return false;
}
function texte(node){
  const t = node.nodeValue; if(!t || !TEST.test(t) || inSkip(node)) return;
  const par = node.parentNode; if(!par) return;
  if(OPTION_LIKE.has(par.nodeName.toUpperCase())){ node.nodeValue = nettoie(t).trim(); return; }
  RUN.lastIndex = 0;
  let last = 0, m, html = '', any = false;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  while((m = RUN.exec(t))){
    any = true;
    html += esc(t.slice(last, m.index));
    let ic = iconFor(m[0]);
    // un bouton ou une pastille qui ne contenait QUE cet emoji ne doit pas rester vide
    if(!ic && t.trim() === m[0].trim() && (par.textContent || '').trim() === t.trim() && !par.querySelector('svg')) ic = svg('sparkles');
    html += ic;
    last = m.index + m[0].length;
    // pas d'espace en trop quand il n'y a pas d'icône
    if(!ic && t[last] === ' ') last++;
  }
  if(!any) return;
  html += esc(t.slice(last));
  if(!html.replace(/<[^>]*>/g, '').trim() && !/<svg|ne-dot/.test(html)){ node.nodeValue = ''; return; }
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  par.replaceChild(tpl.content, node);
}
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
function attrs(el){
  if(el.nodeType !== 1) return;
  for(const a of ATTRS){ const v = el.getAttribute(a); if(v && TEST.test(v)) el.setAttribute(a, nettoie(v).trim()); }
}
function passe(root){
  if(!root) return;
  if(root.nodeType === 3){ texte(root); return; }
  if(root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if(root.nodeType === 1) attrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const list = []; let n; while((n = w.nextNode())) list.push(n);
  list.forEach(x => { if(x.nodeType === 3) texte(x); else attrs(x); });
}

// Boîtes de dialogue natives : on enlève les emojis du message
['alert', 'confirm', 'prompt'].forEach(k => { const o = window[k]; if(typeof o === 'function') window[k] = function(m){ const a = Array.prototype.slice.call(arguments); a[0] = nettoie(m); return o.apply(window, a); }; });

function css(){
  if(document.getElementById('neCss')) return;
  const s = document.createElement('style'); s.id = 'neCss';
  s.textContent = '.ne{vertical-align:-.2em;flex:none}.ne-dot{display:inline-block;width:.6em;height:.6em;border-radius:50%;vertical-align:.05em;margin:0 .1em}';
  document.head.appendChild(s);
}
let file = new Set(), prog = false;
function planifie(n){ file.add(n); if(prog) return; prog = true; (window.requestAnimationFrame || setTimeout)(() => { prog = false; const l = Array.from(file); file = new Set(); l.forEach(x => { if(x.isConnected !== false) passe(x); }); }); }
function demarre(){
  css();
  try { if(TEST.test(document.title)) document.title = nettoie(document.title).trim(); } catch(e){}
  passe(document.body);
  new MutationObserver(ms => {
    for(const m of ms){
      if(m.type === 'childList') m.addedNodes.forEach(n => planifie(n));
      else if(m.type === 'characterData') planifie(m.target);
      else if(m.type === 'attributes') planifie(m.target);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
window.sansEmoji = { passe, nettoie, test: s => TEST.test(s) };
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarre); else demarre();
})();
