// ============================================================
// MOOD-TENUES.JS - Moodboard : fonds du studio, tenues du client, accord
// Le photographe ajoute ses fonds (photo + couleur détectée puis corrigée + nom), fixe le nombre de tenues,
// puis valide ou propose un autre fond pour chaque tenue. Le client répond sur sa page (mood.html).
// Tout est dans mood_boards : fonds, tenues, tenues_max, accord_at (voir la migration mood_fonds_tenues).
// ============================================================
(function(){
if(typeof MB === 'undefined' || typeof mbRenderBoard !== 'function' || typeof sb === 'undefined') return;
const E = s => agEsc(String(s == null ? '' : s));
const bd = id => MB.boards.find(x => x.id === id);
const fondsDe = b => Array.isArray(b.fonds) ? b.fonds : [];
const tenuesDe = b => Array.isArray(b.tenues) ? b.tenues : [];
const nouvelId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const urlPub = p => sb.storage.from('moodboard').getPublicUrl(p).data.publicUrl;
const ETATS = { client: 'À valider', valide: 'Validé', autre: 'Autre fond proposé' };

// ---- Couleur d'un fond, détectée sur la photo (la couleur qui revient le plus au centre de l'image) ----
function couleurDe(blob){
  return new Promise(res => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => {
      try {
        const N = 32, c = document.createElement('canvas'); c.width = N; c.height = N;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, N, N);
        const d = x.getImageData(0, 0, N, N).data, cases = {};
        for(let py = 6; py < N - 6; py++) for(let px = 6; px < N - 6; px++){
          const i = (py * N + px) * 4, k = [d[i] >> 4, d[i + 1] >> 4, d[i + 2] >> 4].join(',');
          const o = cases[k] || (cases[k] = { n: 0, r: 0, g: 0, b: 0 }); o.n++; o.r += d[i]; o.g += d[i + 1]; o.b += d[i + 2];
        }
        const m = Object.values(cases).sort((a, b) => b.n - a.n)[0];
        URL.revokeObjectURL(url);
        res(m ? '#' + [m.r, m.g, m.b].map(v => Math.round(v / m.n).toString(16).padStart(2, '0')).join('') : '#cccccc');
      } catch(e){ URL.revokeObjectURL(url); res('#cccccc'); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); res('#cccccc'); };
    img.src = url;
  });
}
window.mbCouleurDe = couleurDe;

async function sauver(id, patch){
  const { data, error } = await sb.from('mood_boards').update(patch).eq('id', id).select().single();
  if(error){ agToast('Erreur : ' + (error.message || 'réessaie')); return false; }
  Object.assign(bd(id), data); return true;
}
const accordDe = (tenues, ancien) => tenues.length && tenues.every(t => t.etat === 'valide') ? (ancien || new Date().toISOString()) : null;

// ---- Les fonds du studio ----
const pastille = (f, fn) => `<button class="mbf-p" ${fn ? `onclick="${fn}"` : ''} style="all:unset;cursor:pointer;display:block;width:78px;text-align:center;font-size:12px"><i style="display:block;width:58px;height:58px;border-radius:50%;margin:0 auto 5px;border:2px solid var(--border);background:${E(f.couleur || '#ccc')} ${f.url ? `url('${E(f.url)}') center/cover` : ''}"></i>${E(f.nom || 'Fond')}</button>`;
function sectionHtml(b){
  const fonds = fondsDe(b), tn = tenuesDe(b), max = Number(b.tenues_max) || 0;
  let h = `<div class="ag-sec" id="mbfSec"><h3>Fonds et tenues</h3>${tn.length ? `<span class="crm-count">${tn.length} tenue${tn.length > 1 ? 's' : ''}</span>` : ''}</div><div class="ag-list" style="padding:12px 16px">`;
  h += `<div style="font-size:13px;color:var(--muted);margin-bottom:8px">Tes fonds : le client choisit parmi eux, et c'est toi qui valides le fond avec la tenue.</div>`;
  h += `<div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:8px">${fonds.map(f => pastille(f, `mbfFond(${b.id},'${E(f.id)}')`)).join('')}<button onclick="mbfFond(${b.id})" style="all:unset;cursor:pointer;width:78px;text-align:center;font-size:12px"><i style="display:grid;place-items:center;width:58px;height:58px;border-radius:50%;margin:0 auto 5px;border:2px dashed var(--accent);color:var(--accent);font-size:24px;font-style:normal">+</i>Ajouter un fond</button></div>`;
  h += `<div style="display:flex;align-items:center;gap:10px;margin:8px 0"><label for="mbfMax" style="margin:0;font-size:14px">Nombre de tenues maximum</label><input id="mbfMax" type="number" min="0" max="12" value="${max || ''}" placeholder="libre" style="width:80px" onchange="mbfMax(${b.id}, this.value)"></div>`;
  if(b.accord_at) h += `<div class="mbf-accord" style="margin:8px 0;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,#34c759 18%,var(--card2));border:1px solid #34c759;font-weight:700">Accord le ${E(new Date(b.accord_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))} : tenues et fonds validés des deux côtés</div>`;
  if(!tn.length) h += `<div style="font-size:13px;color:var(--muted)">Le client n'a pas encore choisi ses tenues. Envoie-lui le lien du moodboard.</div>`;
  h += tn.map(t => {
    const f = fondsDe(b).find(x => x.id === t.fond), fp = fondsDe(b).find(x => x.id === t.fond_propose);
    return `<div class="mbf-t" data-t="${E(t.id)}" style="border:1px solid var(--border);border-radius:14px;padding:12px;margin:10px 0;background:var(--card2)">
      <div style="display:flex;gap:10px;align-items:center">${t.photo_url ? `<img src="${E(t.photo_url)}" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:10px" onclick="window.open('${E(t.photo_url)}')">` : ''}
        <div style="flex:1;min-width:0"><b>${E(t.nom || 'Tenue')}</b><div style="font-size:13px;color:var(--muted)">${f ? 'Fond voulu : ' + E(f.nom) : 'Pas de fond choisi'}</div></div>
        <span class="mbf-etat ${E(t.etat)}" style="font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px;background:${t.etat === 'valide' ? '#34c759' : t.etat === 'autre' ? '#f5a524' : 'var(--card)'};color:${t.etat === 'client' ? 'var(--text)' : '#0d0f0c'}">${ETATS[t.etat] || ETATS.client}</span></div>
      ${f ? `<div style="display:flex;align-items:center;gap:8px;margin-top:8px">${pastille(f)}</div>` : ''}
      ${t.etat === 'autre' ? `<div style="font-size:13px;margin-top:8px">Tu proposes : <b>${E(fp ? fp.nom : '')}</b>${t.msg ? ' · ' + E(t.msg) : ''}${t.reponse === 'discuter' ? `<div style="color:#f5a524;margin-top:4px">Le client veut discuter${t.reponse_msg ? ' : ' + E(t.reponse_msg) : ''}</div>` : ''}</div>` : ''}
      ${t.etat === 'valide' && t.reponse === 'accepte' ? `<div style="font-size:13px;margin-top:8px;color:#34c759">Le client a accepté ta proposition.</div>` : ''}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn-primary mbf-ok" style="flex:1;min-width:130px;margin:0" ${t.etat === 'valide' ? 'disabled' : ''} onclick="mbfValider(${b.id},'${E(t.id)}')">${t.etat === 'valide' ? 'Validé' : 'Valider ce fond'}</button>
        <button class="btn-secondary mbf-autre" style="flex:1;min-width:130px;margin:0" onclick="mbfAutre(${b.id},'${E(t.id)}')">Proposer un autre fond</button>
      </div></div>`;
  }).join('');
  return h + '</div>';
}

// ---- Actions ----
window.mbfMax = async (id, v) => { const n = Math.max(0, Math.min(12, parseInt(v) || 0)); if(await sauver(id, { tenues_max: n })) agToast(n ? 'Maximum : ' + n + ' tenue' + (n > 1 ? 's' : '') : 'Nombre de tenues libre'); };
window.mbfValider = async (id, tid) => {
  const b = bd(id), tn = tenuesDe(b).map(t => t.id === tid ? Object.assign({}, t, { etat: 'valide', fond_propose: null, msg: null, reponse: null, reponse_msg: null }) : t);
  if(await sauver(id, { tenues: tn, accord_at: accordDe(tn, b.accord_at) })){ agToast(tn.every(t => t.etat === 'valide') ? 'Tout est validé : accord conclu' : 'Fond validé'); mbRenderBoard(); }
};
window.mbfAutre = (id, tid) => {
  const b = bd(id), t = tenuesDe(b).find(x => x.id === tid), fonds = fondsDe(b); if(!t) return;
  if(!fonds.length){ agToast('Ajoute d\'abord tes fonds'); return; }
  agSheet('mbfAutre', `<h3>Proposer un autre fond</h3><div style="font-size:13px;color:var(--muted);margin-bottom:10px">Pour la tenue « ${E(t.nom || 'Tenue')} ». Le client verra ta proposition et répondra.</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap" id="mbfChoix">${fonds.map(f => `<label style="all:unset;cursor:pointer;display:block;text-align:center;font-size:12px;width:78px"><input type="radio" name="mbfF" value="${E(f.id)}" ${f.id === (t.fond_propose || '') ? 'checked' : ''} style="display:none"><i style="display:block;width:58px;height:58px;border-radius:50%;margin:0 auto 5px;border:3px solid var(--border);background:${E(f.couleur || '#ccc')} ${f.url ? `url('${E(f.url)}') center/cover` : ''}"></i>${E(f.nom)}</label>`).join('')}</div>
    <label>Ton message (facultatif)</label><textarea id="mbfMsg" rows="3" placeholder="Ex : le blanc ira mieux avec ta robe beige">${E(t.msg || '')}</textarea>
    <button class="btn-primary" id="mbfAutreOk" onclick="mbfAutreOk(${id},'${E(tid)}')">Envoyer la proposition</button>`);
  document.getElementById('mbfChoix').addEventListener('change', () => { document.querySelectorAll('#mbfChoix i').forEach(i => i.style.borderColor = 'var(--border)'); const r = document.querySelector('#mbfChoix input:checked'); if(r) r.nextElementSibling.style.borderColor = 'var(--accent)'; });
};
window.mbfAutreOk = async (id, tid) => {
  const r = document.querySelector('#mbfChoix input:checked'); if(!r){ agToast('Choisis un fond'); return; }
  const msg = document.getElementById('mbfMsg').value.trim(), b = bd(id);
  const tn = tenuesDe(b).map(t => t.id === tid ? Object.assign({}, t, { etat: 'autre', fond_propose: r.value, msg: msg || null, reponse: null, reponse_msg: null }) : t);
  if(await sauver(id, { tenues: tn, accord_at: null })){ agCloseSheet('mbfAutre'); agToast('Proposition envoyée : le client la verra sur son lien'); mbRenderBoard(); }
};
window.mbfFond = (id, fid) => {
  const b = bd(id), f = fid ? fondsDe(b).find(x => x.id === fid) : null;
  agSheet('mbfFond', `<h3>${f ? 'Modifier le fond' : 'Ajouter un fond'}</h3>
    <label>Photo du fond (facultatif)</label>
    <div style="display:flex;gap:10px;align-items:center"><i id="mbfPrev" style="display:block;width:64px;height:64px;border-radius:50%;border:2px solid var(--border);background:${E(f ? f.couleur : '#cccccc')} ${f && f.url ? `url('${E(f.url)}') center/cover` : ''}"></i>
      <button class="btn-secondary" style="margin:0" onclick="document.getElementById('mbfPhoto').click()">${f && f.url ? 'Changer la photo' : 'Prendre ou choisir une photo'}</button></div>
    <input type="file" id="mbfPhoto" accept="image/*" style="display:none" onchange="mbfPhoto(this.files)">
    <label>Couleur (détectée sur la photo, corrige-la si besoin)</label>
    <div style="display:flex;gap:10px;align-items:center"><input id="mbfCol" type="color" value="${E(f ? f.couleur : '#cccccc')}" style="width:64px;height:44px;padding:2px" oninput="document.getElementById('mbfPrev').style.backgroundColor=this.value"><span id="mbfDet" style="font-size:12px;color:var(--muted)"></span></div>
    <label>Nom du fond</label><input id="mbfNom" value="${E(f ? f.nom : '')}" placeholder="Ex : Beige sable, Blanc, Vert sapin">
    <button class="btn-primary" id="mbfSave" onclick="mbfFondSave(${id},${fid ? `'${E(fid)}'` : 'null'})">Enregistrer</button>
    ${f ? `<button class="btn-danger" style="width:100%;padding:12px;margin-top:8px" onclick="mbfFondDel(${id},'${E(f.id)}')">Supprimer ce fond</button>` : ''}`);
  window._mbfBlob = null;
};
window.mbfPhoto = async files => {
  const f = files && files[0]; if(!f) return;
  try {
    const small = await mbCompress(f, 900); window._mbfBlob = small;
    const col = await couleurDe(small), u = URL.createObjectURL(small);
    document.getElementById('mbfCol').value = col; const p = document.getElementById('mbfPrev'); p.style.background = `${col} url('${u}') center/cover`;
    document.getElementById('mbfDet').textContent = 'Couleur détectée : ' + col;
  } catch(e){ agToast('Photo illisible'); }
};
window.mbfFondSave = async (id, fid) => {
  const nom = document.getElementById('mbfNom').value.trim(), couleur = document.getElementById('mbfCol').value;
  if(!nom){ agToast('Donne un nom au fond'); return; }
  const btn = document.getElementById('mbfSave'); btn.disabled = true;
  const b = bd(id), fonds = fondsDe(b).slice(), ex = fid ? fonds.find(x => x.id === fid) : null;
  let url = ex ? ex.url : null, path = ex ? ex.path : null;
  try {
    if(window._mbfBlob){
      const uid = await otUid(); path = `${uid}/${id}/fond-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
      const { error } = await sb.storage.from('moodboard').upload(path, window._mbfBlob, { contentType: 'image/jpeg' }); if(error) throw error; url = urlPub(path);
    }
    const o = { id: ex ? ex.id : nouvelId(), nom, couleur }; if(url){ o.url = url; o.path = path; }
    if(ex) fonds[fonds.indexOf(ex)] = o; else fonds.push(o);
    if(await sauver(id, { fonds })){ agCloseSheet('mbfFond'); mbRenderBoard(); agToast('Fond enregistré'); } else btn.disabled = false;
  } catch(e){ btn.disabled = false; agToast('Erreur : ' + (e.message || e)); }
};
window.mbfFondDel = async (id, fid) => {
  if(!await agConfirm('Supprimer ce fond ? Les tenues qui le choisissent devront en prendre un autre.')) return;
  const b = bd(id), fonds = fondsDe(b).filter(x => x.id !== fid);
  const tn = tenuesDe(b).map(t => Object.assign({}, t, t.fond === fid ? { fond: null, etat: 'client' } : {}, t.fond_propose === fid ? { fond_propose: null, etat: 'client' } : {}));
  if(await sauver(id, { fonds, tenues: tn, accord_at: accordDe(tn, b.accord_at) })){ agCloseSheet('mbfFond'); mbRenderBoard(); }
};

// ---- Branchement dans l'écran d'un tableau ----
const _rb = mbRenderBoard;
window.mbRenderBoard = mbRenderBoard = function(){
  _rb.apply(this, arguments);
  try {
    const b = bd(MB.cur), btn = document.querySelector('#mbBody .mb-sharebtn'); if(!b || !btn || document.getElementById('mbfSec')) return;
    btn.insertAdjacentHTML('afterend', sectionHtml(b));
  } catch(e){ console.warn('fonds et tenues', e); }
};
window.mbfHtml = sectionHtml;
})();
