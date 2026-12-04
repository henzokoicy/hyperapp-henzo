// ============================================================
// CORBEILLE : ce que tu supprimes (notes, clients, séances, mouvements d'argent,
// rappels) est gardé 30 jours. Tu peux le récupérer (Mes données > Corbeille,
// ou le lien dans « Conseils »). Table : corbeille (supabase/corbeille.sql).
// ============================================================
(function(){
  'use strict';
  const GARDEES = ['notes', 'clients', 'shoots', 'transactions', 'reminders'];
  const NOMS = { notes: 'Note', clients: 'Client', shoots: 'Séance', transactions: 'Argent', reminders: 'Rappel' };
  const JOURS = 30;
  const esc = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  let _vide = false;

  const etiquette = (t, r) => {
    if(t === 'notes') return r.title || (r.content || '').slice(0, 40) || 'Note';
    if(t === 'clients') return r.name || 'Client';
    if(t === 'shoots') return (r.type || 'Séance') + (r.date ? ' · ' + new Date(r.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '');
    if(t === 'transactions') return (r.note || r.category || 'Mouvement') + ' · ' + Number(r.amount || 0).toLocaleString('fr-FR');
    return r.text || 'Rappel';
  };

  // On garde une copie avant chaque suppression
  const original = window.dbDelete;
  if(typeof original === 'function' && !original._corbeille){
    const enveloppe = async function(table, id){
      let copie = null;
      if(GARDEES.includes(table) && typeof sb !== 'undefined'){
        try { const { data } = await sb.from(table).select('*').eq('id', id).maybeSingle(); copie = data; } catch(e){}
      }
      const ok = await original(table, id);
      if(ok && copie){
        try { await sb.from('corbeille').insert({ table_name: table, row_id: String(id), label: etiquette(table, copie), data: copie }); } catch(e){ console.warn('corbeille', e); }
        majPastille();
      }
      return ok;
    };
    enveloppe._corbeille = true;
    window.dbDelete = enveloppe;
  }

  async function liste(){
    if(typeof sb === 'undefined') return [];
    const limite = new Date(Date.now() - JOURS * 86400000).toISOString();
    if(!_vide){ _vide = true; try { await sb.from('corbeille').delete().lt('deleted_at', limite); } catch(e){} }
    const { data, error } = await sb.from('corbeille').select('*').gte('deleted_at', limite).order('deleted_at', { ascending: false });
    if(error){ console.warn(error); return []; }
    return data || [];
  }

  const memoire = { notes: () => (typeof notes !== 'undefined' ? notes : null), clients: () => (typeof clients !== 'undefined' ? clients : null), shoots: () => (typeof shoots !== 'undefined' ? shoots : null), transactions: () => (typeof txs !== 'undefined' ? txs : null), reminders: () => (typeof reminders !== 'undefined' ? reminders : null) };

  async function recuperer(e){
    const { error } = await sb.from(e.table_name).insert(e.data);
    if(error){ alert('Impossible de récupérer : ' + error.message); return false; }
    await sb.from('corbeille').delete().eq('id', e.id);
    const arr = memoire[e.table_name] && memoire[e.table_name]();
    if(arr && !arr.some(x => String(x.id) === String(e.row_id))) arr.unshift(e.data);
    try { if(typeof refreshAll === 'function') refreshAll(); if(e.table_name === 'notes' && typeof renderNotes === 'function') renderNotes(); } catch(x){}
    return true;
  }

  async function ouvrir(){
    const L = await liste();
    const jr = d => Math.max(0, JOURS - Math.floor((Date.now() - new Date(d).getTime()) / 86400000));
    let h = '<h3 style="margin:0 0 4px">Corbeille</h3><div style="font-size:13px;color:var(--muted);margin-bottom:12px">Ce que tu supprimes reste ' + JOURS + ' jours ici. Tu peux le récupérer.</div>';
    if(!L.length) h += '<div style="text-align:center;padding:26px 8px;color:var(--muted)">La corbeille est vide.</div>';
    else {
      h += '<div style="display:flex;flex-direction:column;gap:8px;max-height:56vh;overflow:auto">';
      L.forEach((e, i) => { h += '<div style="display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:12px;background:var(--card2,var(--card))"><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(e.label || '') + '</div><div style="font-size:12px;color:var(--muted)">' + esc(NOMS[e.table_name] || e.table_name) + ' · encore ' + jr(e.deleted_at) + ' jours</div></div><button class="cb-rec" data-i="' + i + '" style="min-height:44px;padding:0 14px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700">Récupérer</button></div>'; });
      h += '</div><button class="cb-vider" style="margin-top:12px;width:100%;min-height:44px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--muted);font-weight:600">Vider la corbeille</button>';
    }
    const bg = agSheet('agCorbeille', h);
    bg.addEventListener('click', async ev => {
      const b = ev.target.closest('button'); if(!b) return;
      if(b.classList.contains('cb-rec')){ b.disabled = true; const ok = await recuperer(L[Number(b.dataset.i)]); if(ok){ if(typeof agToast === 'function') agToast('Récupéré'); ouvrir(); majPastille(); } else b.disabled = false; }
      if(b.classList.contains('cb-vider')){ if(typeof agConfirm === 'function' && !await agConfirm('Vider la corbeille ?\nCe sera définitif.', { ok: 'Vider' })) return; await sb.from('corbeille').delete().in('id', L.map(x => x.id)); ouvrir(); majPastille(); }
    });
  }

  async function majPastille(){
    try { const n = (await liste()).length; document.querySelectorAll('.cb-nb').forEach(e => { e.textContent = n ? ' (' + n + ')' : ''; }); } catch(e){}
  }
  window.agCorbeille = { ouvrir, liste, recuperer, maj: majPastille };
})();
