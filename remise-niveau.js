// ============================================================
// REMISE-NIVEAU.JS - Garder les soldes de l'app égaux à la réalité
// ------------------------------------------------------------
//  - « Pointer mes comptes » : tu tapes le vrai solde de chaque compte, l'app montre l'écart et l'enregistre
//    en « Ajustement » daté. Rien n'est effacé, rien n'est remis à zéro.
//  - Bilan du dimanche : un pointage par semaine (1 minute).
//  - Alerte d'écart : écart important, compte silencieux, pointage en retard.
//  - Saisie en un geste : « taxi 1000 wave » (tapé ou dicté) -> la ligne est prête.
//  - Rappel : au plus UNE fenêtre par jour, avec « Plus tard » et « Pas cette semaine ». Jamais pendant une saisie.
// ============================================================
(function(){
'use strict';
if(window.agRemise) return;
const CLE = 'hz_rn', J = 86400000;
const esc = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const F = n => (Math.round(Number(n) || 0) < 0 ? '-' : '') + Math.abs(Math.round(Number(n) || 0)).toLocaleString('fr-FR').replace(/[  ]/g, ' ') + ' F';
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const jour = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const toast = m => { if(typeof agToast === 'function') agToast(m); };
const comptes = () => { try { return typeof agActiveAccounts === 'function' ? agActiveAccounts() : []; } catch(e){ return []; } };
const lesTx = () => { try { return typeof txs !== 'undefined' ? txs : []; } catch(e){ return []; } };
const solde = a => agAccountBalance(a);

const SAUV = { date: null, vu: 0 };
async function lireSauvegarde(){
  if(Date.now() - SAUV.vu < 600000 || typeof sb === 'undefined') return;
  SAUV.vu = Date.now();
  try { const { data } = await sb.from('app_backups').select('created_at').order('created_at', { ascending: false }).limit(1); if(data && data[0]) SAUV.date = new Date(data[0].created_at); majCarte(); } catch(e){}
}
try { window.addEventListener('hz-sauvegarde', () => { SAUV.vu = 0; lireSauvegarde(); }); } catch(e){}
function sauvTexte(){
  if(!SAUV.date) return '';
  const j = Math.floor((Date.now() - SAUV.date.getTime()) / J), h = SAUV.date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return 'Comptes sauvegardés automatiquement : ' + (j <= 0 && SAUV.date.toDateString() === new Date().toDateString() ? 'aujourd\'hui à ' + h : j <= 1 ? 'hier' : 'il y a ' + j + ' jours');
}
let S = { dernier: null, historique: [], snooze: null, passe: null, popup: null };
function lire(){ try { S = Object.assign(S, JSON.parse(localStorage.getItem(CLE) || '{}')); } catch(e){} }
function ecrire(){
  S.historique = (S.historique || []).slice(-30);
  try { localStorage.setItem(CLE, JSON.stringify(S)); } catch(e){}
  try { if(typeof crmSavePrefs === 'function') crmSavePrefs({ argent_pointage: { dernier: S.dernier, historique: S.historique.slice(-12) } }); } catch(e){}
}
const semaine = (d) => { d = d ? new Date(d) : new Date(); const off = (d.getDay() + 6) % 7; return jour(new Date(d.getFullYear(), d.getMonth(), d.getDate() - off)); };

// ---------- Où on en est ----------
function dernierPointage(){
  let d = S.dernier;
  lesTx().forEach(t => { if(!t.cancelled && t.category === 'Ajustement' && /remise à niveau/i.test(t.note || '')){ const x = String(t.date || '').slice(0, 10); if(x > (d || '')) d = x; } });
  return d || null;
}
function joursDepuis(ref){
  const d = dernierPointage(); if(!d) return null;
  const a = new Date(d + 'T12:00:00'), b = new Date((ref || jour()) + 'T12:00:00');
  return Math.max(0, Math.round((b - a) / J));
}
function ecartDernier(){ const h = (S.historique || [])[S.historique.length - 1]; return h ? { date: h.date, total: h.total, ecarts: h.ecarts } : null; }
function seuilGros(){ const tot = comptes().reduce((s, a) => s + Math.max(0, solde(a)), 0); return Math.max(5000, Math.round(tot * 0.05)); }
function comptesSilencieux(){
  const lim = Date.now() - 7 * J, recent = Date.now() - 3 * J, tx = lesTx().filter(t => !t.cancelled && t.date);
  const dernierMouv = a => tx.filter(t => t.account_id === a.id || t.to_account_id === a.id).reduce((m, t) => Math.max(m, new Date(t.date).getTime()), 0);
  const L = comptes(); const autresActifs = L.some(a => dernierMouv(a) >= recent);
  return autresActifs ? L.filter(a => solde(a) > 0 && dernierMouv(a) < lim && dernierMouv(a) > 0) : [];
}
function etat(){
  const j = joursDepuis(), e = ecartDernier(), gros = e && Math.abs(e.total) >= seuilGros() && j !== null && j <= 7;
  const sil = comptesSilencieux();
  let ton = 'ok', t;
  if(j === null){ ton = 'alerte'; t = 'Tu n\'as jamais pointé tes comptes. Une minute pour que l\'app soit juste aujourd\'hui.'; }
  else if(j >= 8){ ton = 'alerte'; t = 'Dernier pointage il y a ' + j + ' jours. L\'app a pu s\'éloigner de la réalité : pointe tes comptes.'; }
  else if(gros){ ton = 'alerte'; t = 'Au dernier pointage, l\'écart était de ' + F(e.total) + '. Des mouvements n\'étaient pas notés : note-les au fil de l\'eau cette semaine.'; }
  else if(sil.length){ ton = 'doux'; t = sil.map(a => a.name).join(', ') + ' : rien noté depuis plus d\'une semaine. Est-ce normal ?'; }
  else if(j === 0){ t = 'Comptes pointés aujourd\'hui. L\'app est juste.'; }
  else { t = 'Comptes pointés il y a ' + j + ' jour' + (j > 1 ? 's' : '') + '. Prochain bilan : dimanche.'; }
  return { jours: j, ton, texte: t, gros: !!gros, silencieux: sil, ecart: e };
}

// ---------- Assistant : pointer mes comptes ----------
window.rnOuvrir = function(){
  const L = comptes(); if(!L.length){ toast('Crée d\'abord un compte'); return; }
  const lignes = L.map(a => '<div class="rn-l" data-id="' + a.id + '" style="padding:10px 0;border-bottom:1px solid var(--border)"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(a.name) + '</b><span style="color:var(--muted);font-size:13px">L\'app : ' + F(solde(a)) + '</span></div>'
    + '<input class="rn-in" type="number" inputmode="decimal" placeholder="Solde réel" style="width:100%;min-height:46px;margin-top:6px;font-size:17px"><div class="rn-ec" style="font-size:13px;min-height:18px;margin-top:4px"></div></div>').join('');
  const bg = agSheet('rnAss', '<h3 style="margin:0 0 4px">Pointer mes comptes</h3><div class="ag-hint" style="margin:0 0 6px">Ouvre Wave, Orange Money, ta banque et compte ta caisse. Tape le vrai solde de chaque compte (laisse vide ceux que tu ne veux pas vérifier). L\'écart est noté en « Ajustement » daté : rien n\'est effacé.</div>'
    + lignes + '<div id="rnTot" style="font-weight:700;margin:12px 0;min-height:22px"></div><button class="btn-primary rn-ok" style="width:100%">Valider les soldes</button>');
  bg.addEventListener('input', e => { if(e.target.classList.contains('rn-in')) rnMaj(); });
  bg.addEventListener('click', e => { if(e.target.closest('.rn-ok')) rnValider(); });
};
function rnLire(){
  return comptes().map(a => { const el = document.querySelector('#rnAss .rn-l[data-id="' + a.id + '"] .rn-in'); const v = el && el.value !== '' ? parseFloat(el.value) : NaN; return { a, reel: v, app: solde(a), diff: isNaN(v) ? null : Math.round(v - solde(a)) }; });
}
function rnMaj(){
  let tot = 0, n = 0;
  rnLire().forEach(x => { const z = document.querySelector('#rnAss .rn-l[data-id="' + x.a.id + '"] .rn-ec'); if(!z) return;
    if(x.diff === null){ z.textContent = ''; return; } n++; tot += x.diff;
    z.style.color = x.diff === 0 ? 'var(--accent)' : x.diff < 0 ? '#ff6b5a' : '#f5a524';
    z.textContent = x.diff === 0 ? 'Juste, rien à corriger' : (x.diff < 0 ? 'Il te manque ' : 'Tu as ') + F(Math.abs(x.diff)) + (x.diff < 0 ? ' par rapport à l\'app' : ' de plus que l\'app'); });
  const t = document.getElementById('rnTot'); if(t) t.textContent = n ? (tot === 0 ? 'Écart total : aucun' : 'Écart total : ' + F(tot)) : '';
}
async function rnValider(){
  const L = rnLire().filter(x => x.diff !== null);
  if(!L.length){ toast('Tape au moins un solde'); return; }
  // Filet de sécurité : une sauvegarde en ligne juste avant de toucher aux soldes (si elle échoue, on continue : rien n'est effacé de toute façon)
  try { if(typeof otCloudSave === 'function') await otCloudSave('Avant remise à niveau'); SAUV.date = new Date(); } catch(e){ console.warn('Sauvegarde avant pointage :', e.message || e); }
  const ins = typeof _agDbInsert === 'function' ? _agDbInsert : dbInsert, aujd = typeof todayStr === 'function' ? todayStr() : jour();
  const ecarts = {}; let total = 0;
  for(const x of L){
    ecarts[x.a.name] = x.diff; total += x.diff;
    if(!x.diff) continue;
    const r = await ins('transactions', { type: 'transfert', category: 'Ajustement', amount: Math.abs(x.diff), note: 'Remise à niveau du ' + new Date().toLocaleDateString('fr-FR') + ' : ' + x.a.name, date: aujd, payment_method: 'Interne', account_id: x.diff < 0 ? x.a.id : null, to_account_id: x.diff > 0 ? x.a.id : null });
    if(!r){ agAlert('Un ajustement n\'a pas pu être enregistré (' + x.a.name + '). Rien d\'autre n\'est perdu : réessaie.'); return; }
    txs.unshift(r);
  }
  S.dernier = jour(); S.passe = null; S.snooze = null; S.historique.push({ date: S.dernier, total, ecarts }); ecrire();
  if(typeof refreshAll === 'function') refreshAll();
  agCloseSheet('rnAss');
  rnBilan(L, total);
  majCarte();
}
function rnBilan(L, total){
  const gros = Math.abs(total) >= seuilGros();
  const lignes = L.map(x => '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border)"><span>' + esc(x.a.name) + '</span><b style="color:' + (x.diff === 0 ? 'var(--accent)' : x.diff < 0 ? '#ff6b5a' : '#f5a524') + '">' + (x.diff === 0 ? 'juste' : (x.diff > 0 ? '+' : '') + F(x.diff)) + '</b></div>').join('');
  agSheet('rnBil', '<h3 style="margin:0 0 6px">' + (total === 0 ? 'Tout est juste ✓' : 'Comptes remis à niveau') + '</h3>' + lignes
    + '<div class="ag-hint" style="margin-top:10px">' + (total === 0 ? 'L\'app et la réalité sont d\'accord.' : gros ? 'L\'écart est important (' + F(total) + ') : plusieurs mouvements n\'avaient pas été notés. Cette semaine, note chaque dépense et chaque entrée dès que tu les fais, ou colle tes SMS à la fin de la journée.' : 'Petit écart (' + F(total) + ') : c\'est corrigé. Il apparaît dans l\'historique comme « Ajustement ».') + '</div>'
    + (total !== 0 && typeof agJournalArgent !== 'undefined' ? '<button class="btn-ghost" style="width:100%;margin-top:8px" onclick="agCloseSheet(\'rnBil\');agJournalArgent.ouvrirSms()">Coller mes SMS pour retrouver ce qui manquait</button>' : '')
    + '<button class="btn-primary" style="width:100%;margin-top:8px" onclick="agCloseSheet(\'rnBil\')">OK</button>');
}

// ---------- Saisie en un geste ----------
function parseSaisie(txt){
  let s = String(txt || '').trim(); if(!s) return null;
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*(k|mille|milles)?(?![\d])/i) ; if(!m) return null;
  let sMont = m[0], v = parseFloat(m[1].replace(',', '.'));
  const grp = s.match(/(\d{1,3}(?:[   .]\d{3})+)(?!\d)/); if(grp && !m[2]){ v = parseInt(grp[1].replace(/[   .]/g, ''), 10); sMont = grp[0]; }
  else if(m[2]) v = Math.round(v * 1000);
  v = Math.round(v); if(v <= 0) return null;
  let reste = s.replace(sMont, ' ').replace(/\b(f\s?cfa|fcfa|cfa|xof|francs?|f)\b/gi, ' ');
  const n = norm(reste), L = comptes(); let acc = null, mot = '';
  const cles = [['wave', /\bwave\b/], ['orange', /\borange( money)?\b|\bom\b/], ['mtn', /\bmtn|momo\b/], ['moov', /\bmoov\b/], ['esp', /\b(cash|espece|especes|caisse|liquide)\b/], ['banque', /\bbanque\b/]];
  for(const [k, re] of cles){ const mm = n.match(re); if(mm){ acc = L.find(a => norm(a.name).includes(k === 'esp' ? 'esp' : k) || (k === 'esp' && /cash|caisse/.test(norm(a.name)))) || null; if(acc){ mot = mm[0]; break; } } }
  if(!acc) acc = L.find(a => n.split(' ').some(w => w.length > 3 && norm(a.name).includes(w))) || null;
  if(mot) reste = reste.replace(new RegExp(mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
  const revenu = /\b(recu|reçu|recus|entree|entrée|encaisse|encaissé|paye par|payé par|paiement de|vente)\b/i.test(norm(reste));
  const lib = reste.replace(/\b(sur|en|par|via|avec|de|le|la|les)\b\s*$/i, '').replace(/\s+/g, ' ').replace(/^\s*(un|une|du|des)\s+/i, '').trim();
  return { type: revenu ? 'revenu' : 'depense', montant: v, label: lib.charAt(0).toUpperCase() + lib.slice(1), acc: acc || (typeof aqCompteDef === 'function' ? aqCompteDef() : null) || L[0] || null, accTrouve: !!acc };
}
let _pv = null;
window.rnRapide = function(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const bg = agSheet('rnRap', '<h3 style="margin:0 0 4px">Noter en un geste</h3><div class="ag-hint" style="margin:0 0 8px">Écris (ou dicte) comme tu parles : « taxi 1000 wave », « reçu 25 000 orange », « repas 2k cash ».</div>'
    + '<div style="display:flex;gap:8px"><input id="rnTxt" placeholder="taxi 1000 wave" style="flex:1;min-height:48px;font-size:16px">' + (SR ? '<button class="btn-ghost rn-mic" style="min-width:52px" aria-label="Dicter">🎤</button>' : '') + '</div>'
    + '<div id="rnPv" style="margin:12px 0;min-height:44px"></div><button class="btn-primary rn-note" style="width:100%" disabled>Noter</button>');
  const maj = () => { _pv = parseSaisie(document.getElementById('rnTxt').value); const z = document.getElementById('rnPv'), b = bg.querySelector('.rn-note');
    if(!_pv || !_pv.acc){ z.innerHTML = '<span class="ag-hint">Il me faut au moins un montant.</span>'; b.disabled = true; return; }
    z.innerHTML = '<div class="item-card" style="margin:0"><b>' + (_pv.type === 'revenu' ? 'Entrée' : 'Dépense') + ' · ' + F(_pv.montant) + '</b><div class="ag-hint" style="margin:2px 0 0">' + esc(_pv.label || 'Sans libellé') + ' · sur ' + esc(_pv.acc.name) + (_pv.accTrouve ? '' : ' (compte par défaut)') + '</div></div>'; b.disabled = false; };
  bg.addEventListener('input', maj);
  bg.addEventListener('click', async e => {
    if(e.target.closest('.rn-mic') && SR){ const r = new SR(); r.lang = 'fr-FR'; r.interimResults = false; r.onresult = ev => { document.getElementById('rnTxt').value = ev.results[0][0].transcript; maj(); }; r.onerror = () => toast('Micro indisponible, écris plutôt'); try { r.start(); } catch(x){} }
    if(e.target.closest('.rn-note') && _pv && _pv.acc){
      const p = _pv, ins = typeof dbInsert === 'function' ? dbInsert : null; if(!ins) return;
      const cat = p.type === 'depense' ? ((typeof aqDevine === 'function' && aqDevine(p.label)) || 'Autre') : 'Autre';
      const t = await ins('transactions', { type: p.type, amount: p.montant, category: cat, note: p.label || null, date: typeof todayStr === 'function' ? todayStr() : jour(), account_id: p.acc.id, payment_method: p.acc.name });
      if(!t) return; txs.unshift(t); if(typeof refreshAll === 'function') refreshAll();
      agCloseSheet('rnRap'); toast('Noté : ' + F(p.montant) + (p.label ? ' · ' + p.label : '')); majCarte();
      try { if(window.agJournalArgent) agJournalArgent.majCarte(); } catch(x){}
    } });
  setTimeout(() => { const i = document.getElementById('rnTxt'); if(i) i.focus(); }, 100);
};

// ---------- Rappel (jamais plus d'une fenêtre par jour) ----------
function doitPopup(maintenant){
  const n = maintenant || new Date(), auj = jour(n), h = n.getHours();
  if(S.popup === auj) return null;
  if(S.snooze && auj < S.snooze) return null;
  const j = joursDepuis(auj), semaineSautee = S.passe === semaine(n);
  if(!semaineSautee){
    if(n.getDay() === 0 && h >= 17 && j !== 0) return 'dimanche';
    if((j === null || j >= 8) && h >= 10) return 'retard';
  }
  try { const e = window.agJournalArgent && agJournalArgent.etat(); if(e && e.nManques >= 3 && e.aujEtat !== 'ok' && e.aujEtat !== 'rien' && h >= 12) return 'manques'; } catch(x){}
  return null;
}
function popup(){
  const q = doitPopup(); if(!q) return;
  if(document.querySelector('.ag-sheet.show, .modal-bg.show') || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
  S.popup = jour(); ecrire();
  const txt = { dimanche: ['Bilan du dimanche', 'Une minute pour remettre l\'app à jour : tape le vrai solde de chaque compte.'], retard: ['Pointer mes comptes', 'Ça fait longtemps. Une minute pour que l\'app redevienne juste.'], manques: ['Plusieurs jours sans rien noter', 'Note ce dont tu te souviens (« taxi 1000 wave »), ça se rattrape vite.'] }[q];
  const bg = agSheet('rnPop', '<h3 style="margin:0 0 6px">' + txt[0] + '</h3><div class="ag-hint" style="margin:0 0 12px">' + txt[1] + '</div>'
    + '<button class="btn-primary rn-go" style="width:100%">' + (q === 'manques' ? 'Noter maintenant' : 'Pointer maintenant') + '</button>'
    + '<button class="btn-ghost rn-later" style="width:100%;margin-top:6px">Plus tard (demain)</button>'
    + (q !== 'manques' ? '<button class="btn-ghost rn-skip" style="width:100%;margin-top:6px">Pas cette semaine</button>' : ''));
  bg.addEventListener('click', e => {
    if(e.target.closest('.rn-go')){ agCloseSheet('rnPop'); q === 'manques' ? rnRapide() : rnOuvrir(); }
    if(e.target.closest('.rn-later')){ const d = new Date(Date.now() + J); S.snooze = jour(d); ecrire(); agCloseSheet('rnPop'); }
    if(e.target.closest('.rn-skip')){ S.passe = semaine(); ecrire(); agCloseSheet('rnPop'); toast('D\'accord, on en reparle dimanche prochain'); }
  });
}

// ---------- Carte sur l'accueil argent ----------
function majCarte(){
  const el = document.getElementById('agDashMini'); if(!el) return;
  let c = document.getElementById('rnCarte');
  if(!c){ c = document.createElement('div'); c.id = 'rnCarte'; const apres = document.getElementById('hzJournal'); if(apres && apres.nextSibling) el.insertBefore(c, apres.nextSibling); else if(apres) el.appendChild(c); else el.insertBefore(c, el.firstChild); }
  const e = etat();
  c.style.cssText = 'background:var(--card);border:1px solid ' + (e.ton === 'alerte' ? 'var(--accent)' : 'var(--border)') + ';border-radius:var(--radius-md,12px);padding:14px 16px;margin:0 0 14px';
  c.innerHTML = '<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600">Soldes justes ?</div><div style="font-size:14px;font-weight:600;line-height:1.4;margin:6px 0 10px">' + esc(e.texte) + '</div>'
    + (sauvTexte() ? '<div class="ag-hint" style="margin:-4px 0 10px">' + esc(sauvTexte()) + '</div>' : '') + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="rn-b1" style="min-height:44px;flex:1 1 40%;border-radius:12px;font-weight:700;border:' + (e.ton === 'alerte' ? '0;background:var(--accent);color:var(--on-accent,#000)' : '1px solid var(--border);background:transparent;color:inherit') + '">Pointer mes comptes</button><button class="rn-b2" style="min-height:44px;flex:1 1 40%;border-radius:12px;font-weight:600;border:1px solid var(--border);background:transparent;color:inherit">Noter en un geste</button></div>';
  lireSauvegarde();
  c.onclick = ev => { const b = ev.target.closest('button'); if(!b) return; if(b.classList.contains('rn-b1')) rnOuvrir(); if(b.classList.contains('rn-b2')) rnRapide(); };
}

window.agRemise = { etat, parseSaisie, doitPopup, popup, majCarte, ouvrir: window.rnOuvrir, rapide: window.rnRapide, dernierPointage, joursDepuis, seuilGros, comptesSilencieux, etatInterne: () => S, lire };
lire();
function brancher(){
  if(typeof agRenderDashMini === 'function' && !agRenderDashMini.__rn){
    const base = agRenderDashMini;
    agRenderDashMini = window.agRenderDashMini = function(){ const r = base.apply(this, arguments); try { majCarte(); } catch(e){} return r; };
    agRenderDashMini.__rn = true;
  }
  majCarte();
  setTimeout(popup, 4000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(popup, 1500); });
}
if(window.CA_ITEMS){
  CA_ITEMS.push({ id: 'remise-niveau', s: 'Argent', t: 'Pointer mes comptes (remettre les soldes justes)', q: 'Tu tapes le vrai solde de chaque compte (Wave, Orange, caisse, banque). L\'app montre l\'écart et le note en « Ajustement » daté. Rien n\'est effacé. Un bilan chaque dimanche te le rappelle.', ou: 'Accueil Argent > Soldes justes ?', m: 'solde pointer ajuster écart réel remettre à niveau bilan dimanche corriger comptes', go: ['rnOuvrir', []] });
  CA_ITEMS.push({ id: 'saisie-geste', s: 'Argent', t: 'Noter en un geste (taxi 1000 wave)', q: 'Écris ou dicte une phrase : l\'app trouve le montant, le compte et le libellé, tu valides.', ou: 'Accueil Argent > Noter en un geste', m: 'saisie rapide dicter voix dépense entrée vite noter', go: ['rnRapide', []] });
}
let essais = 0; const tt = setInterval(() => { if(typeof agRenderDashMini === 'function' && typeof txs !== 'undefined' && typeof accounts !== 'undefined'){ clearInterval(tt); brancher(); } else if(++essais > 60) clearInterval(tt); }, 500);
})();
