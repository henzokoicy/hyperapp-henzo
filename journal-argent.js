// ============================================================
// JOURNAL-ARGENT.JS - Garder le cap en notant son argent chaque jour
// ------------------------------------------------------------
//  - Repère les jours où rien n'est noté (ni entrée, ni dépense) et encourage, sans faire la morale.
//  - « Rien à noter » : un jour sans mouvement compte quand même (tu le dis en 1 touche).
//  - Série de jours et 7 derniers jours en pastilles.
//  - Dépenses habituelles en 1 touche (taxi, crédit, repas...) : l'app retient ce que tu notes souvent.
//  - Coller un SMS Wave / Orange Money / MTN / Moov : l'app propose les lignes, tu corriges, tu valides.
//  - « Faire ma caisse » proposé quand plusieurs jours manquent (argent-precis.js).
// Calculs sur l'appareil. « Rien à noter » est aussi gardé dans user_preferences.argent_rien (pour les rappels).
// ============================================================
(function(){
  'use strict';
  const CLE = 'hz_rien';
  const J = 86400000;
  const esc = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  const F = n => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' F';
  const jourStr = d => { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const toast = m => { if(typeof agToast === 'function') agToast(m); };
  const lesTx = () => { try { return typeof txs !== 'undefined' ? txs : []; } catch(e){ return []; } };
  const comptes = () => { try { return typeof agActiveAccounts === 'function' ? agActiveAccounts() : []; } catch(e){ return []; } };

  // ---------- « Rien à noter » ----------
  let RIEN = [];
  let RAPPEL = true; // rappel du soir (envoyé par le serveur à 20h)
  try { RAPPEL = localStorage.getItem('hz_rappel_argent') !== '0'; } catch(e){}
  function lire(){ try { RIEN = JSON.parse(localStorage.getItem(CLE) || '[]') || []; } catch(e){ RIEN = []; } }
  let _t = null;
  function ecrire(){
    RIEN = [...new Set(RIEN)].sort().slice(-90);
    try { localStorage.setItem(CLE, JSON.stringify(RIEN)); } catch(e){}
    clearTimeout(_t); _t = setTimeout(distant, 1200);
  }
  async function distant(){
    try {
      if(typeof sb === 'undefined') return;
      const { data: u } = await sb.auth.getUser(); const id = u && u.user && u.user.id; if(!id) return;
      const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle();
      const prefs = Object.assign({}, (data && data.user_preferences) || {}, { argent_rien: RIEN, rappel_argent: RAPPEL });
      if(data) await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id);
      else await sb.from('user_settings').upsert({ user_id: id, user_preferences: prefs }, { onConflict: 'user_id' });
    } catch(e){ console.warn('journal-argent', e); }
  }
  let _chg = false;
  async function chargerDistant(){
    if(_chg || typeof sb === 'undefined') return; _chg = true;
    try {
      const { data: u } = await sb.auth.getUser(); const id = u && u.user && u.user.id; if(!id){ _chg = false; return; }
      const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', id).maybeSingle();
      const l = data && data.user_preferences && data.user_preferences.argent_rien;
      const rp = data && data.user_preferences && data.user_preferences.rappel_argent;
      if(typeof rp === 'boolean' && rp !== RAPPEL){ RAPPEL = rp; try { localStorage.setItem('hz_rappel_argent', rp ? '1' : '0'); } catch(e){} majCarte(); }
      if(Array.isArray(l)){ RIEN = [...new Set(RIEN.concat(l))].sort().slice(-90); try { localStorage.setItem(CLE, JSON.stringify(RIEN)); } catch(e){} majCarte(); }
    } catch(e){ _chg = false; }
  }

  // ---------- État des jours ----------
  const aSaisie = jour => lesTx().some(t => !t.cancelled && (t.type === 'revenu' || t.type === 'depense') && String(t.date || '').slice(0, 10) === jour);
  function premierJour(){
    const l = lesTx().filter(t => t.date).map(t => String(t.date).slice(0, 10)).sort();
    return l[0] || jourStr(new Date());
  }
  function etatJour(jour, debut){
    if(aSaisie(jour)) return 'ok';
    if(RIEN.includes(jour)) return 'rien';
    if(jour < debut) return 'avant';
    return jour === jourStr(new Date()) ? 'auj' : 'vide';
  }
  function etat(){
    const debut = premierJour(), pastilles = [];
    for(let i = 6; i >= 0; i--){ const d = new Date(Date.now() - i * J), k = jourStr(d); pastilles.push({ jour: k, lettre: d.toLocaleDateString('fr-FR', { weekday: 'narrow' }).toUpperCase(), s: etatJour(k, debut) }); }
    const manques = pastilles.filter(p => p.s === 'vide').map(p => p.jour);
    const aujEtat = pastilles[6].s;
    let serie = 0; const d = new Date(); if(aujEtat === 'auj') d.setDate(d.getDate() - 1);
    while(['ok', 'rien'].includes(etatJour(jourStr(d), debut))){ serie++; d.setDate(d.getDate() - 1); if(serie > 400) break; }
    if(aujEtat !== 'auj' && aujEtat !== 'avant') { /* aujourd'hui déjà noté : compte dans la série (calculé ci-dessus) */ }
    const hier = pastilles[5].s;
    return { pastilles, manques, nManques: manques.length, aujEtat, hier, serie, debut };
  }
  function message(e){
    const n = e.nManques;
    if(e.aujEtat === 'ok' || e.aujEtat === 'rien'){
      if(n) return { t: 'Aujourd\'hui est noté. Il reste ' + n + ' jour' + (n > 1 ? 's' : '') + ' vide' + (n > 1 ? 's' : '') + ' cette semaine.', ton: 'doux' };
      return { t: e.serie >= 3 ? e.serie + ' jours de suite. Tu tiens le cap, continue !' : 'Journée notée. Bravo, c\'est comme ça qu\'on garde le cap.', ton: 'ok' };
    }
    if(n >= 3) return { t: n + ' jours sans rien noter. Ce n\'est pas grave : on repart maintenant. Commence par la dépense dont tu te souviens le mieux.', ton: 'alerte' };
    if(n === 2) return { t: '2 jours sans rien noter. C\'est là que l\'argent se perd. Une minute suffit pour rattraper.', ton: 'alerte' };
    if(e.hier === 'vide') return { t: 'Hier, rien noté. Ce que tu as en tête aujourd\'hui, note-le tout de suite : demain tu l\'auras oublié.', ton: 'alerte' };
    return { t: 'Rien noté aujourd\'hui pour l\'instant. Une dépense, une entrée : 10 secondes.', ton: 'doux' };
  }

  // ---------- Dépenses habituelles ----------
  function habituelles(){
    const lim = Date.now() - 90 * J, g = {};
    lesTx().forEach(t => {
      if(t.cancelled || t.type !== 'depense' || !t.date || new Date(t.date).getTime() < lim || /^frais$/i.test(t.category || '')) return;
      if(/^frais:/.test(t.details || '')) return;
      const lib = (t.note || t.category || '').trim(); if(!lib) return;
      const k = norm(lib) + '|' + Math.round(t.amount);
      (g[k] = g[k] || { lib, amount: Math.round(t.amount), category: t.category, n: 0, comptes: {} }).n++;
      g[k].comptes[t.account_id] = (g[k].comptes[t.account_id] || 0) + 1;
    });
    return Object.values(g).filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 4);
  }
  let dernier = null, _tDernier = null;
  async function noterHabituelle(i){
    const h = habituelles()[i]; if(!h) return;
    const L = comptes(); const accId = Number(Object.keys(h.comptes).sort((a, b) => h.comptes[b] - h.comptes[a])[0]);
    const acc = L.find(a => a.id === accId) || L[0];
    if(!acc){ toast('Crée d\'abord tes comptes'); return; }
    const t = await dbInsert('transactions', { type: 'depense', amount: h.amount, category: h.category || 'Autre', note: h.lib, date: typeof todayStr === 'function' ? todayStr() : jourStr(new Date()), account_id: acc.id, payment_method: acc.name });
    if(!t) return;
    txs.unshift(t); if(typeof refreshAll === 'function') refreshAll();
    dernier = { id: t.id, lib: h.lib, amount: h.amount }; clearTimeout(_tDernier); _tDernier = setTimeout(() => { dernier = null; majCarte(); }, 9000);
    majCarte();
  }
  async function annulerDernier(){
    if(!dernier) return; const id = dernier.id; dernier = null;
    const ok = await dbDelete('transactions', id);
    if(ok){ txs = txs.filter(t => t.id !== id); if(typeof refreshAll === 'function') refreshAll(); toast('Annulé'); }
    majCarte();
  }

  // ---------- Lire des SMS (Wave, Orange Money, MTN, Moov) ----------
  const RE_MONTANT = /(\d{1,3}(?:[ .  ]\d{3})+|\d+)(?:,\d{1,2})?\s*(?:F\s?CFA|FCFA|XOF|CFA|F\b)/gi;
  const nombre = s => Math.round(parseFloat(String(s).replace(/[ .  ]/g, '')) || 0);
  function lireSms(texte){
    const blocs = String(texte || '').split(/\n\s*\n/).map(b => b.trim()).filter(b => b.length > 8);
    const out = [];
    blocs.forEach(b => {
      let corps = b.split(/nouveau solde|solde (?:actuel|disponible)|new balance|balance/i)[0];
      const avantFrais = corps.split(/frais|fee/i)[0];
      const m = [...avantFrais.matchAll(RE_MONTANT)][0]; if(!m) return;
      const montant = nombre(m[1]); if(montant <= 0) return;
      const bas = norm(corps);
      const recu = /\b(recu|received|depot|credite|encaisse)\b|vous avez recu|paiement recu|transfert recu/.test(bas);
      const sorti = /\b(envoye|sent|retrait|achat|paye|payement|paiement de|paiement effectue|transfert (?:de|effectue|vers)|debite|facture)\b|vous avez envoye|vous avez paye/.test(bas);
      let type = recu && !sorti ? 'revenu' : sorti && !recu ? 'depense' : (recu ? 'revenu' : 'depense');
      const flou = !(recu || sorti);
      const op = /wave/.test(bas) ? 'wave' : /orange/.test(bas) ? 'orange' : /mtn|momo/.test(bas) ? 'mtn' : /moov/.test(bas) ? 'moov' : '';
      const qui = (corps.match(/\b(?:de|from|a|à|vers|to)\s+([A-ZÉÈÀ][A-Za-zÀ-ÿ'.-]+(?:\s+[A-ZÉÈÀ][A-Za-zÀ-ÿ'.-]+){0,2})/) || [])[1] || (corps.match(/\b0[157]\d{8}\b/) || [])[0] || '';
      const quiNet = String(qui).replace(/[.,;:]+$/, '').trim();
      const dm = corps.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
      let date = jourStr(new Date());
      if(dm){ const a = dm[3].length === 2 ? '20' + dm[3] : dm[3]; const iso = a + '-' + dm[2].padStart(2, '0') + '-' + dm[1].padStart(2, '0'); if(!isNaN(new Date(iso))) date = iso; }
      const label = (type === 'revenu' ? 'Reçu' : 'Envoyé') + (quiNet ? (type === 'revenu' ? ' de ' : ' à ') + quiNet : '') + (op ? ' (' + ({ wave: 'Wave', orange: 'Orange Money', mtn: 'MTN', moov: 'Moov' }[op]) + ')' : '');
      const acc = comptes().find(a => op && norm(a.name).includes(op === 'orange' ? 'orange' : op)) || null;
      const doublon = lesTx().some(t => !t.cancelled && t.type === type && Math.round(t.amount) === montant && String(t.date).slice(0, 10) === date);
      out.push({ type, montant, label, date, accId: acc ? acc.id : null, doublon, flou, brut: b });
    });
    return out;
  }
  function ouvrirSms(){
    const h = '<h3 style="margin:0 0 4px">Coller mes SMS</h3><div style="font-size:13px;color:var(--muted);margin-bottom:10px;line-height:1.45">Copie tes messages Wave, Orange Money, MTN ou Moov (un message, ou plusieurs séparés par une ligne vide), colle-les ici. Tu vérifies, tu corriges, tu valides.</div>'
      + '<textarea id="smsTxt" rows="6" placeholder="Colle ici" style="width:100%;border-radius:12px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;padding:10px;font-size:14px;box-sizing:border-box"></textarea>'
      + '<button class="sms-lire" style="margin-top:10px;width:100%;min-height:48px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px">Lire les messages</button><div id="smsRes" style="margin-top:12px"></div>';
    const bg = agSheet('agSms', h);
    bg.addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return;
      if(b.classList.contains('sms-lire')) afficherSms(lireSms(document.getElementById('smsTxt').value));
      if(b.classList.contains('sms-ok')) validerSms();
      if(b.classList.contains('sms-seance')) paiementSeance(Number(b.dataset.i));
    });
  }
  let _lignes = [];
  function afficherSms(l){
    _lignes = l; const z = document.getElementById('smsRes'); if(!z) return;
    if(!l.length){ z.innerHTML = '<div style="color:var(--muted);font-size:13px">Je n\'ai trouvé aucun montant. Vérifie que le message contient un montant en F ou FCFA.</div>'; return; }
    const L = comptes(), st = 'width:100%;min-height:44px;border-radius:10px;border:1px solid var(--border);background:var(--card);color:inherit;padding:0 10px;font-size:14px;box-sizing:border-box';
    z.innerHTML = l.map((x, i) => '<div class="sms-l" data-i="' + i + '" style="border:1px solid var(--border);border-radius:14px;padding:12px;margin-bottom:10px;background:var(--card2,var(--card))">'
      + '<label style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><input type="checkbox" class="sms-ck" ' + (x.doublon ? '' : 'checked') + ' style="width:22px;height:22px;accent-color:var(--accent)"><b style="font-size:14px">' + esc(x.type === 'revenu' ? 'Entrée' : 'Dépense') + ' de ' + F(x.montant) + '</b></label>'
      + (x.doublon ? '<div style="font-size:12px;color:var(--accent);margin-bottom:6px">Peut-être déjà noté (même jour, même montant). Décoché.</div>' : '') + (x.flou ? '<div style="font-size:12px;color:var(--muted);margin-bottom:6px">Je ne suis pas sûr du sens : vérifie Entrée ou Dépense.</div>' : '')
      + '<div style="display:flex;gap:8px;margin-bottom:8px"><select class="sms-ty" style="' + st + ';flex:1"><option value="revenu"' + (x.type === 'revenu' ? ' selected' : '') + '>Entrée</option><option value="depense"' + (x.type === 'depense' ? ' selected' : '') + '>Dépense</option></select><input class="sms-mt" inputmode="numeric" value="' + x.montant + '" style="' + st + ';flex:1"></div>'
      + '<input class="sms-lb" value="' + esc(x.label) + '" style="' + st + ';margin-bottom:8px"><select class="sms-ac" style="' + st + '">' + L.map(a => '<option value="' + a.id + '"' + (a.id === x.accId ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>'
      + (x.type === 'revenu' ? '<button class="sms-seance" data-i="' + i + '" style="margin-top:8px;min-height:44px;width:100%;border-radius:10px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:600">Cet argent paie une séance</button>' : '') + '</div>').join('')
      + '<button class="sms-ok" style="width:100%;min-height:48px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px">Noter ce qui est coché</button>';
  }
  function lireLigne(i){
    const el = document.querySelector('#smsRes .sms-l[data-i="' + i + '"]'); if(!el) return null;
    return { coche: el.querySelector('.sms-ck').checked, type: el.querySelector('.sms-ty').value, montant: nombre(el.querySelector('.sms-mt').value), label: el.querySelector('.sms-lb').value.trim(), accId: Number(el.querySelector('.sms-ac').value), date: _lignes[i].date };
  }
  async function creer(x){
    const acc = comptes().find(a => a.id === x.accId); if(!acc) return null;
    const cat = x.type === 'depense' ? ((typeof aqDevine === 'function' && aqDevine(x.label)) || 'Autre') : 'Autre';
    const t = await dbInsert('transactions', { type: x.type, amount: x.montant, category: cat, note: x.label || null, date: x.date, account_id: acc.id, payment_method: acc.name });
    if(t) txs.unshift(t); return t;
  }
  async function validerSms(){
    const lignes = _lignes.map((_, i) => lireLigne(i)).filter(x => x && x.coche && x.montant > 0);
    if(!lignes.length){ toast('Rien de coché'); return; }
    let n = 0; for(const x of lignes){ if(await creer(x)) n++; }
    if(typeof refreshAll === 'function') refreshAll();
    agCloseSheet('agSms'); toast(n + ' ligne' + (n > 1 ? 's' : '') + ' notée' + (n > 1 ? 's' : '')); majCarte();
  }
  async function paiementSeance(i){
    const x = lireLigne(i); if(!x) return;
    if(typeof choisirSeancePourEntree !== 'function' || typeof openPaiementSeance !== 'function'){ toast('Indisponible'); return; }
    const choix = await choisirSeancePourEntree(x.label);
    if(choix === null) return;
    if(choix === 'none'){ toast('Aucune séance à payer : note-la comme entrée'); return; }
    agCloseSheet('agSms'); openPaiementSeance(choix, { montant: x.montant, accountId: x.accId });
  }

  // ---------- Carte sur l'Accueil ----------
  const BP = 'min-height:44px;padding:0 12px;border-radius:12px;font-weight:700;font-size:14px;border:0;background:var(--accent);color:var(--on-accent,#000);width:auto;flex:1 1 40%;';
  const BS = 'min-height:44px;padding:0 12px;border-radius:12px;font-weight:600;font-size:14px;border:1px solid var(--border);background:transparent;color:inherit;width:auto;flex:1 1 40%;';
  function majCarte(){
    const el = document.getElementById('agDashMini'); if(!el) return;
    let c = document.getElementById('hzJournal');
    if(!c){
      c = document.createElement('div'); c.id = 'hzJournal';
      const apres = document.getElementById('hzCap') || document.getElementById('hzCroissance') || document.getElementById('ppCarte') || el.querySelector('.ag-hello');
      if(apres && apres.nextSibling) el.insertBefore(c, apres.nextSibling); else el.insertBefore(c, el.firstChild);
    }
    const e = etat(), m = message(e), hab = habituelles(), fait = e.aujEtat === 'ok' || e.aujEtat === 'rien';
    c.style.cssText = 'background:var(--card);border:1px solid ' + (m.ton === 'alerte' ? 'var(--accent)' : 'var(--border)') + ';border-radius:var(--radius-md,12px);padding:16px;margin:0 0 14px';
    const pas = e.pastilles.map(p => {
      const col = p.s === 'ok' ? 'var(--accent)' : p.s === 'rien' ? 'var(--muted)' : 'transparent';
      const bord = p.s === 'vide' ? '2px dashed var(--accent)' : p.s === 'auj' ? '2px solid var(--muted)' : p.s === 'avant' ? '1px solid var(--border)' : '2px solid ' + col;
      return '<button class="ja-jour" data-j="' + p.jour + '" aria-label="' + p.jour + '" style="width:30px;height:30px;min-height:30px;padding:0;border-radius:50%;border:' + bord + ';background:' + col + ';color:' + (p.s === 'ok' ? 'var(--on-accent,#000)' : 'var(--muted)') + ';font-size:11px;font-weight:700;flex:none">' + p.lettre + '</button>';
    }).join('');
    c.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600">Mon argent noté</div>' + (e.serie ? '<div style="font-size:12px;color:var(--accent)">' + e.serie + ' jour' + (e.serie > 1 ? 's' : '') + ' de suite</div>' : '') + '</div>'
      + '<div style="display:flex;gap:8px;justify-content:space-between;margin:10px 0">' + pas + '</div>'
      + '<div style="font-size:14px;font-weight:700;line-height:1.4;margin-bottom:12px">' + esc(m.t) + '</div>'
      + (dernier ? '<div style="font-size:13px;margin-bottom:10px">Noté : <b>' + esc(dernier.lib) + ' ' + F(dernier.amount) + '</b> <button class="ja-annule" style="background:none;border:0;color:var(--accent);text-decoration:underline;min-height:36px">Annuler</button></div>' : '')
      + (hab.length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + hab.map((h, i) => '<button class="ja-hab" data-i="' + i + '" style="min-height:40px;padding:0 12px;border-radius:20px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;font-size:13px;font-weight:600;width:auto">+ ' + esc(h.lib) + ' ' + F(h.amount) + '</button>').join('') + '</div>' : '')
      + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="ja-dep" style="' + (fait ? BS : BP) + '">Dépense rapide</button><button class="ja-ent" style="' + BS + '">Une entrée</button><button class="ja-sms" style="' + BS + '">Coller un SMS</button>'
      + (!fait ? '<button class="ja-rien" style="' + BS + '">Rien à noter</button>' : '')
      + (e.nManques >= 2 && typeof aqCaisse === 'function' ? '<button class="ja-caisse" style="' + BS + 'flex:1 1 100%">Faire ma caisse (rattraper)</button>' : '') + '</div>'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;padding-top:10px;border-top:1px solid var(--border)"><span style="font-size:13px;color:var(--muted)">Rappel du soir à 20h</span><button class="ja-rappel" role="switch" aria-checked="' + RAPPEL + '" aria-label="Rappel du soir" style="flex:none;width:52px;height:30px;min-height:30px;padding:0;border-radius:15px;border:0;position:relative;background:' + (RAPPEL ? 'var(--accent)' : 'var(--border)') + '"><span style="position:absolute;top:3px;left:' + (RAPPEL ? '25px' : '3px') + ';width:24px;height:24px;border-radius:50%;background:#fff;transition:left .15s"></span></button></div>';
    c.onclick = ev => {
      const b = ev.target.closest('button'); if(!b) return; const k = b.classList;
      if(k.contains('ja-dep')) return typeof aqRapide === 'function' ? aqRapide() : null;
      if(k.contains('ja-ent')) return typeof agNewTx === 'function' ? agNewTx('revenu') : null;
      if(k.contains('ja-sms')) return ouvrirSms();
      if(k.contains('ja-rien')){ RIEN.push(jourStr(new Date())); ecrire(); toast('Noté : rien aujourd\'hui'); return majCarte(); }
      if(k.contains('ja-rappel')){ RAPPEL = !RAPPEL; try { localStorage.setItem('hz_rappel_argent', RAPPEL ? '1' : '0'); } catch(e){} clearTimeout(_t); _t = setTimeout(distant, 300); toast(RAPPEL ? 'Rappel du soir activé' : 'Rappel du soir coupé'); return majCarte(); }
      if(k.contains('ja-caisse')) return aqCaisse();
      if(k.contains('ja-hab')) return noterHabituelle(Number(b.dataset.i));
      if(k.contains('ja-annule')) return annulerDernier();
      if(k.contains('ja-jour')) return ouvrirJour(b.dataset.j);
    };
  }
  function ouvrirJour(jour){
    const e = etat(), p = e.pastilles.find(x => x.jour === jour); if(!p) return;
    const nom = new Date(jour + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    const txt = p.s === 'ok' ? 'Tu as noté de l\'argent ce jour-là.' : p.s === 'rien' ? 'Tu as dit « rien à noter » ce jour-là.' : p.s === 'avant' ? 'Avant ta première saisie.' : p.s === 'auj' ? 'Aujourd\'hui : rien noté pour l\'instant.' : 'Rien noté ce jour-là. Y a-t-il eu des dépenses ou des entrées ?';
    let h = '<h3 style="margin:0 0 4px;text-transform:capitalize">' + esc(nom) + '</h3><div style="font-size:13px;color:var(--muted);margin-bottom:12px">' + esc(txt) + '</div>';
    if(p.s === 'vide' || p.s === 'auj') h += '<button class="jr-rien" style="' + BS + 'width:100%">Rien à noter ce jour-là</button>';
    if(p.s === 'rien') h += '<button class="jr-retire" style="' + BS + 'width:100%">Retirer « rien à noter »</button>';
    const bg = agSheet('agJour', h);
    bg.addEventListener('click', ev => { const b = ev.target.closest('button'); if(!b) return;
      if(b.classList.contains('jr-rien')){ RIEN.push(jour); ecrire(); }
      if(b.classList.contains('jr-retire')){ RIEN = RIEN.filter(x => x !== jour); ecrire(); }
      agCloseSheet('agJour'); majCarte();
    });
  }

  function marquerRien(js){ (js && js.length ? js : [jourStr(new Date())]).forEach(j => RIEN.push(j)); ecrire(); majCarte(); }
  window.agJournalArgent = { rappel: () => RAPPEL, etat, message, habituelles, lireSms, majCarte, ouvrirSms, marquerRien };
  lire();
  function brancher(){
    if(typeof agRenderDashMini === 'function' && !agRenderDashMini.__ja){
      const base = agRenderDashMini;
      agRenderDashMini = window.agRenderDashMini = function(){ const r = base.apply(this, arguments); try { majCarte(); } catch(e){} return r; };
      agRenderDashMini.__ja = true;
    }
    chargerDistant(); majCarte();
  }
  let essais = 0;
  const tt = setInterval(() => {
    if(typeof agRenderDashMini === 'function' && typeof txs !== 'undefined' && typeof sb !== 'undefined'){ clearInterval(tt); brancher(); }
    else if(++essais > 60) clearInterval(tt);
  }, 500);
})();
