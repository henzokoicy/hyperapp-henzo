// ============================================================
// MODULES.JS - Version complète et corrigée
// PARTIE 1/3
// ============================================================

let editingReminderId = null;
let editingInspirationId = null;
let editingNoteId = null;
let editingGoalReminderId = null;
let paymentLinks = [];

// Charges de séance
let currentShootExpenses = [];

const APP_URL = 'https://superapp.henzostudio.com';
const WAVE_MERCHANT_ID = 'M_ci_gF0f5OK6l1I2';

const VILLES_CI = [
  "Abidjan","Bouaké","Yamoussoukro","Daloa","Korhogo","San-Pédro","Man",
  "Divo","Gagnoa","Abengourou","Anyama","Grand-Bassam","Dabou","Agboville",
  "Bingerville","Adzopé","Aboisso","Bondoukou","Séguéla","Odienné",
  "Ferkessédougou","Katiola","Soubré","Issia","Guiglo","Toumodi","Tiassalé",
  "Bonoua","Sassandra","Tabou","Grand-Lahou","Jacqueville","Sikensi","Lakota",
  "Duekoué","Danané","Bouna","Bongouanou","Daoukro","M'Bahiakro","Bouaflé",
  "Sinfra","Vavoua","Zuénoula","Mankono","Touba","Kouto","Tengréla",
  "Ouangolodougou","Boundiali","M'Bengué","Dikodougou","Kong","Dabakala",
  "Béoumi","Botro","Sakassou","Niakaramandougou","Prikro","Arrah","Kétesso",
  "Alépé","Oumé","Dimbokro","Bocanda","Tanda","Koun-Fao","Agnibilékrou",
  "Bettié","Ayamé","Adiaké","Tiébissou","Yopougon","Cocody",
  "Plateau","Marcory","Treichville","Koumassi","Adjamé","Attécoubé","Port-Bouët"
];

// ============================================================
// RAFRAÎCHISSEMENT GLOBAL
// ============================================================
function refreshAll(){
  if(typeof renderOverview === 'function')        renderOverview();
  if(typeof renderMoneyDetails === 'function')    renderMoneyDetails();
  if(typeof renderHealthScore === 'function')     renderHealthScore();
  if(typeof renderRevDepDonut === 'function')     renderRevDepDonut();
  if(typeof renderShootTypesChart === 'function') renderShootTypesChart();
  if(typeof renderBars6m === 'function')          renderBars6m();
  if(typeof renderSuggestions === 'function')     renderSuggestions();
  if(typeof renderCoffres === 'function')         renderCoffres();
  if(typeof renderClients === 'function')         renderClients();
  if(typeof renderShoots === 'function')          renderShoots();
  if(typeof renderPhotoStats === 'function')      renderPhotoStats();
  if(typeof renderSavedIdeas === 'function')      renderSavedIdeas();
  if(typeof renderReminders === 'function')       renderReminders();
  if(typeof renderInspirations === 'function')    renderInspirations();
  if(typeof renderNotes === 'function')           renderNotes();
  if(typeof renderGoalReminders === 'function')   renderGoalReminders();
  if(typeof renderGoalSuggestions === 'function') renderGoalSuggestions();
  if(typeof renderGlobalOverview === 'function')  renderGlobalOverview();
  if(typeof renderDailyTip === 'function')        renderDailyTip();
  if(typeof renderDashboardGoalReminders === 'function') renderDashboardGoalReminders();
  if(typeof renderDashboardGoals === 'function')  renderDashboardGoals();
  if(typeof renderPaymentLinks === 'function')    renderPaymentLinks();
  if(typeof render === 'function')                render();
}

// ============================================================
// AUTOCOMPLÉTION VILLES
// ============================================================
function setupAutocomplete(inputId, listId){
  const input = document.getElementById(inputId);
  const list  = document.getElementById(listId);
  if(!input || !list) return;

  input.addEventListener('input', () => {
    const val = input.value.trim().toLowerCase();
    if(val.length < 1){ list.style.display='none'; list.innerHTML=''; return; }

    const matches = VILLES_CI.filter(v => v.toLowerCase().includes(val)).slice(0, 8);
    if(matches.length === 0){ list.style.display='none'; list.innerHTML=''; return; }

    list.innerHTML = matches.map(v => `<div onclick="selectCity('${inputId}','${listId}','${v}')">${v}</div>`).join('');
    list.style.display = 'block';
  });

  input.addEventListener('blur', () => {
    setTimeout(() => { list.style.display='none'; }, 150);
  });
}

function selectCity(inputId, listId, city){
  document.getElementById(inputId).value = city;
  document.getElementById(listId).style.display = 'none';
}

// ============================================================
// NOTES INTELLIGENTES
// ============================================================
function analyzeNoteContent(text){
  const result = { category: null, priority: null, date: null, dateLabel: null, amount: null, phone: null, tags: [] };
  if(!text) return result;
  const lower = text.toLowerCase();

  if(/\b(appel|appeler|téléphon|joindre|contacter)/i.test(text)) result.category = 'appel';
  else if(/\b(rdv|rendez-vous|rencard|voir|rencontrer|passer chez)/i.test(text)) result.category = 'rdv';
  else if(/\b(acheter|achat|commander|commande|shop)/i.test(text)) result.category = 'achat';
  else if(/\b(devis|facture|client|business|contrat|shoot|mariage|séance|vente)/i.test(text)) result.category = 'business';
  else if(/\b(idée|idee|inspiration|concept|réfléchir)/i.test(text)) result.category = 'idee';
  else if(/\b(faire|terminer|finir|à faire|todo|n'?oublie pas|pense à)/i.test(text)) result.category = 'todo';

  if(/\b(urgent|urgente|asap|tout de suite|maintenant|vite|impératif)/i.test(text)) result.priority = 'urgente';
  else if(/\b(important|prioritaire|ne pas oublier|absolument|critique)/i.test(text)) result.priority = 'haute';
  else if(/\b(quand possible|bientôt|à voir|peut-être|un jour)/i.test(text)) result.priority = 'basse';
  else result.priority = 'normale';

  const amountMatch = text.match(/(\d[\d\s.,]{2,})\s*(fcfa|francs?|€|euros?|\$|dollars?)/i);
  if(amountMatch){
    const num = parseFloat(amountMatch[1].replace(/[\s.]/g, '').replace(',', '.'));
    if(!isNaN(num)) result.amount = num;
  }

  const phoneMatch = text.match(/(\+?\d[\d\s]{7,}\d)/);
  if(phoneMatch) result.phone = phoneMatch[1].replace(/\s/g, '');

  const tagsFound = text.match(/#[\wÀ-ÿ-]+/g);
  if(tagsFound) result.tags = tagsFound.map(t => t.replace('#','').toLowerCase());

  const now = new Date();
  let reminderDate = null;
  let label = null;

  const dansMatch = lower.match(/dans\s+(\d+)\s+(jour|jours|heure|heures|h|minute|minutes|min|semaine|semaines)/);
  if(dansMatch){
    const n = parseInt(dansMatch[1]);
    const unit = dansMatch[2];
    reminderDate = new Date(now);
    if(unit.startsWith('jour')) reminderDate.setDate(now.getDate() + n);
    else if(unit.startsWith('heure') || unit === 'h') reminderDate.setHours(now.getHours() + n);
    else if(unit.startsWith('minute') || unit === 'min') reminderDate.setMinutes(now.getMinutes() + n);
    else if(unit.startsWith('semaine')) reminderDate.setDate(now.getDate() + n*7);
    label = `dans ${n} ${unit}`;
  }

  if(!reminderDate){
    if(/\baprès[- ]demain\b/i.test(text)){ reminderDate = new Date(now); reminderDate.setDate(now.getDate() + 2); label = 'après-demain'; }
    else if(/\bdemain\b/i.test(text)){ reminderDate = new Date(now); reminderDate.setDate(now.getDate() + 1); label = 'demain'; }
    else if(/\bce soir\b/i.test(text)){ reminderDate = new Date(now); reminderDate.setHours(20,0,0,0); label = 'ce soir'; }
    else if(/\bce matin\b/i.test(text)){ reminderDate = new Date(now); reminderDate.setHours(9,0,0,0); label = 'ce matin'; }
    else if(/\bcet? après[- ]midi\b/i.test(text)){ reminderDate = new Date(now); reminderDate.setHours(15,0,0,0); label = 'cet après-midi'; }
    else if(/\b(cette semaine)\b/i.test(text)){ reminderDate = new Date(now); reminderDate.setDate(now.getDate() + 3); label = 'cette semaine'; }
  }

  const timeMatch = lower.match(/\b(\d{1,2})\s*[h:]\s*(\d{2})?\b/);
  if(timeMatch){
    const h = parseInt(timeMatch[1]);
    const m = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
    if(h >= 0 && h <= 23){
      if(!reminderDate) reminderDate = new Date(now);
      reminderDate.setHours(h, m, 0, 0);
      if(!label) label = `${h}h${m ? m.toString().padStart(2,'0') : ''}`;
      else label += ` à ${h}h${m ? m.toString().padStart(2,'0') : ''}`;
    }
  }

  const dateMatch = lower.match(/\b(?:le\s+)?(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?\b/);
  if(dateMatch){
    const day = parseInt(dateMatch[1]);
    const month = parseInt(dateMatch[2]) - 1;
    const year = dateMatch[3] ? parseInt(dateMatch[3]) : now.getFullYear();
    const fullYear = year < 100 ? 2000 + year : year;
    if(day >= 1 && day <= 31 && month >= 0 && month <= 11){
      if(!reminderDate) reminderDate = new Date(now);
      reminderDate.setFullYear(fullYear, month, day);
      label = `le ${day}/${month+1}`;
    }
  }

  if(reminderDate && reminderDate > now){
    result.date = reminderDate.toISOString();
    result.dateLabel = label || reminderDate.toLocaleString('fr-FR', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'});
  }
  return result;
}

function analyzeNoteLive(){
  const text = document.getElementById('noteContent').value;
  const analysisEl = document.getElementById('noteAnalysis');
  if(!analysisEl) return;
  if(!text || text.length < 5){ analysisEl.classList.remove('show'); return; }

  const a = analyzeNoteContent(text);
  const lines = [];

  if(a.category){
    const catIcons = {appel:'📞', rdv:'📅', achat:'🛒', business:'💼', idee:'💡', todo:'✅'};
    const catLabels = {appel:'Appel', rdv:'Rendez-vous', achat:'Achat', business:'Business', idee:'Idée', todo:'À faire'};
    lines.push(`<div class="ai-line"><strong>${catIcons[a.category]||'📝'}</strong> Catégorie : ${catLabels[a.category]}</div>`);
  }
  if(a.priority && a.priority !== 'normale'){
    const prioIcons = {urgente:'🔴', haute:'🟠', basse:'🟢'};
    lines.push(`<div class="ai-line"><strong>${prioIcons[a.priority]}</strong> Priorité : ${a.priority}</div>`);
  }
  if(a.dateLabel) lines.push(`<div class="ai-line"><strong>📅</strong> Date : <span style="color:var(--yellow)">${a.dateLabel}</span></div>`);
  if(a.amount) lines.push(`<div class="ai-line"><strong>💰</strong> Montant : ${fmt(a.amount)}</div>`);
  if(a.phone) lines.push(`<div class="ai-line"><strong>📞</strong> Téléphone : ${escH(a.phone)}</div>`);
  if(a.tags.length) lines.push(`<div class="ai-line"><strong>🏷️</strong> Tags : ${a.tags.join(', ')}</div>`);

  if(lines.length === 0){ analysisEl.classList.remove('show'); return; }
  analysisEl.innerHTML = lines.join('');
  analysisEl.classList.add('show');
}

// ---------- Rappel, favori, epingle (fenetre des notes) ----------
// Date locale "AAAA-MM-JJTHH:MM" pour un champ datetime-local
function noteLocalInput(d){ return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
// Heure de rappel par defaut, toujours aujourd'hui :
// - le matin (avant midi) : 18 h, le moment ou on fait le point de la journee ;
// - l'apres-midi et le soir : la prochaine heure pleine (14 h 20 -> 15 h) ;
// - tard le soir, si l'heure pleine tombe demain : 23 h 59, sinon dans 15 minutes.
function noteDefaultReminder(now){
  now = now ? new Date(now) : new Date();
  const d = new Date(now);
  if(now.getHours() < 12){ d.setHours(18, 0, 0, 0); return d; }
  d.setHours(now.getHours() + 1, 0, 0, 0);
  if(d.getDate() !== now.getDate()){
    const fin = new Date(now); fin.setHours(23, 59, 0, 0);
    return fin - now > 5 * 60000 ? fin : new Date(now.getTime() + 15 * 60000);
  }
  return d;
}
let noteRemDefault = '';       // valeur par defaut proposee (pour savoir si on peut la remplacer)
let noteFlags = { favorite: false, pinned: false };
function noteRemSync(){
  const on = document.getElementById('noteReminderOn');
  const inp = document.getElementById('noteReminder');
  const wrap = document.getElementById('noteReminderWrap');
  if(!on || !inp) return;
  if(on.checked && !inp.value){ inp.value = noteLocalInput(noteDefaultReminder()); noteRemDefault = inp.value; }
  inp.disabled = !on.checked;
  if(wrap) wrap.classList.toggle('off', !on.checked);
  const st = document.getElementById('noteReminderState');
  if(st) st.textContent = on.checked ? 'Activé' : 'Coupé';
}
function noteFlagsSync(){
  const f = document.getElementById('noteFavBtn'), p = document.getElementById('notePinBtn');
  if(f){ f.classList.toggle('on', !!noteFlags.favorite); f.setAttribute('aria-pressed', !!noteFlags.favorite); f.innerHTML = `${noteIcon('star', noteFlags.favorite)} ${noteFlags.favorite ? 'Favori' : 'Mettre en favori'}`; }
  if(p){ p.classList.toggle('on', !!noteFlags.pinned); p.setAttribute('aria-pressed', !!noteFlags.pinned); p.innerHTML = `${noteIcon('pin', noteFlags.pinned)} ${noteFlags.pinned ? 'Épinglée' : 'Épingler en haut'}`; }
}
function noteToggleFlag(k){ noteFlags[k] = !noteFlags[k]; noteFlagsSync(); }
function noteIcon(n, on){
  const p = n === 'star'
    ? '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>'
    : n === 'pin'
    ? '<path d="M9 3h6l-1 6 4 4v2H6v-2l4-4z"/><path d="M12 15v6"/>'
    : '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>';
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${p}</svg>`;
}
(function noteCss(){
  if(document.getElementById('noteExtraCss')) return;
  const st = document.createElement('style');
  st.id = 'noteExtraCss';
  st.textContent = `
.note-flags{display:flex;gap:8px;margin:2px 0 12px;flex-wrap:wrap}
.note-flag{width:auto;margin:0;display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--text-2);font:500 13px Inter,sans-serif;cursor:pointer}
.note-flag.on{border-color:var(--accent);color:var(--text);background:var(--card3)}
#noteFavBtn.on svg{color:var(--accent-2)}
.note-rem-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px}
.note-rem-head label{margin:0}
.note-sw{display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;color:var(--muted);margin:0 !important}
.note-sw input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.note-sw i{position:relative;width:40px;height:23px;border-radius:12px;background:var(--card3);border:1px solid var(--border);transition:background .2s}
.note-sw i::after{content:"";position:absolute;top:2px;left:2px;width:17px;height:17px;border-radius:50%;background:var(--muted);transition:transform .2s,background .2s}
.note-sw input:checked + i{background:var(--accent);border-color:var(--accent)}
.note-sw input:checked + i::after{transform:translateX(17px);background:#fff}
.note-sw input:focus-visible + i{outline:2px solid var(--accent);outline-offset:2px}
#noteReminderWrap.off input{opacity:.45}
.note-card.pinned{box-shadow:inset 0 0 0 1px var(--accent)}
.note-quick{display:flex;gap:2px;flex:none;margin-left:6px}
.note-quick button{width:32px;height:32px;margin:0;padding:0;display:grid;place-items:center;border-radius:10px;border:none;background:transparent;color:var(--muted);cursor:pointer}
.note-quick button:hover{background:var(--card2);color:var(--text)}
.note-quick button.on{color:var(--text)}
.note-quick button.fav.on{color:var(--accent-2)}
.note-pin-tag{font-size:11px;color:var(--accent);font-weight:600;margin-right:6px}
`;
  document.head.appendChild(st);
})();

function openNoteModal(id){
  editingNoteId = id || null;
  const n = id ? notes.find(x => x.id === id) : null;

  document.getElementById('noteModalTitle').textContent = n ? '✏️ Modifier' : '📝 Nouvelle note';
  document.getElementById('noteSubmit').textContent = '💾 Enregistrer';
  const remOn = document.getElementById('noteReminderOn');
  const remIn = document.getElementById('noteReminder');

  if(n){
    document.getElementById('noteTitle').value = n.title || '';
    document.getElementById('noteContent').value = n.content || '';
    document.getElementById('noteCategory').value = n.category || 'note';
    document.getElementById('notePriority').value = n.priority || 'normale';
    document.getElementById('noteTags').value = (n.tags || []).join(', ');
    // En modification : on garde l'etat actuel de la note
    remIn.value = n.reminder_date ? noteLocalInput(new Date(n.reminder_date)) : '';
    if(remOn) remOn.checked = !!n.reminder_date;
    noteRemDefault = '';
    noteFlags = { favorite: !!n.favorite, pinned: !!n.pinned };
  } else {
    document.getElementById('noteTitle').value = '';
    document.getElementById('noteContent').value = '';
    document.getElementById('noteCategory').value = 'note';
    document.getElementById('notePriority').value = 'normale';
    document.getElementById('noteTags').value = '';
    // A la creation : rappel active par defaut, aujourd'hui
    remIn.value = noteLocalInput(noteDefaultReminder());
    noteRemDefault = remIn.value;
    if(remOn) remOn.checked = true;
    noteFlags = { favorite: false, pinned: false };
  }
  noteRemSync();
  noteFlagsSync();

  document.getElementById('noteAnalysis').classList.remove('show');
  document.getElementById('noteModalBg').classList.add('show');
  setTimeout(() => document.getElementById('noteContent').focus(), 200);
}

function closeNoteModal(){
  document.getElementById('noteModalBg').classList.remove('show');
  editingNoteId = null;
}

function autoFillFromContent(){
  const text = document.getElementById('noteContent').value;
  if(!text || text.length < 5) return;
  const a = analyzeNoteContent(text);
  const catSelect = document.getElementById('noteCategory');
  const prioSelect = document.getElementById('notePriority');
  const remInput = document.getElementById('noteReminder');
  const remOn = document.getElementById('noteReminderOn');
  if(catSelect.value === 'note' && a.category) catSelect.value = a.category;
  if(prioSelect.value === 'normale' && a.priority) prioSelect.value = a.priority;
  // Une date trouvee dans le texte ("demain a 14h") remplace l'heure proposee par defaut, pas celle choisie a la main
  if(a.date && (!remOn || remOn.checked) && (!remInput.value || remInput.value === noteRemDefault)){
    remInput.value = noteLocalInput(new Date(a.date));
    noteRemDefault = remInput.value;
  }
}

async function saveNote(){
  const content = document.getElementById('noteContent').value.trim();
  if(!content){ alert("Écris du contenu"); return; }

  autoFillFromContent();

  const title = document.getElementById('noteTitle').value.trim();
  let category = document.getElementById('noteCategory').value;
  let priority = document.getElementById('notePriority').value;
  const remOnEl = document.getElementById('noteReminderOn');
  const remOn = remOnEl ? remOnEl.checked : true;
  const reminderInput = document.getElementById('noteReminder').value;
  const tagsRaw = document.getElementById('noteTags').value.trim();
  const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [];

  const a = analyzeNoteContent(content);
  if(category === 'note' && a.category) category = a.category;
  if(priority === 'normale' && a.priority) priority = a.priority;

  // Interrupteur coupe : pas de rappel du tout
  const reminder_date = !remOn ? null : (reminderInput ? new Date(reminderInput).toISOString() : (a.date || null));
  const data = {
    title: title || null,
    content,
    category,
    priority,
    reminder_date,
    favorite: !!noteFlags.favorite,
    pinned: !!noteFlags.pinned,
    tags: tags.length ? tags : null
  };

  if(editingNoteId){
    const old = notes.find(x => x.id === editingNoteId);
    // Nouvelle date de rappel : il pourra de nouveau sonner
    if(old && reminder_date && (!old.reminder_date || new Date(old.reminder_date).getTime() !== new Date(reminder_date).getTime())) data.reminder_sent = false;
    const result = await dbUpdate('notes', editingNoteId, data);
    if(!result) return;
    const idx = notes.findIndex(x => x.id === editingNoteId);
    if(idx >= 0) notes[idx] = result;
    closeNoteModal();
    renderNotes();
    showToast('Note modifiée');
  } else {
    const result = await dbInsert('notes', data);
    if(!result) return;
    notes.unshift(result);
    closeNoteModal();
    renderNotes();
    showToast('Note créée' + (data.reminder_date ? ' avec rappel' : ''));
  }
  refreshAll();
}

async function toggleNoteFlag(id, k){
  const n = notes.find(x => x.id === id);
  if(!n) return;
  const v = !n[k];
  const result = await dbUpdate('notes', id, { [k]: v });
  if(!result) return;
  n[k] = v;
  renderNotes();
  showToast(k === 'pinned' ? (v ? 'Note épinglée en haut' : 'Note désépinglée') : (v ? 'Ajoutée aux favoris' : 'Retirée des favoris'));
}
function toggleNoteFav(id){ return toggleNoteFlag(id, 'favorite'); }
function toggleNotePin(id){ return toggleNoteFlag(id, 'pinned'); }

async function copyNote(id){
  const n = notes.find(x => x.id === id);
  if(!n) return;
  const txt = [n.title, n.content].filter(Boolean).join('\n\n');
  try { await navigator.clipboard.writeText(txt); showToast('Note copiée'); }
  catch(e){
    const ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch(_){}
    ta.remove();
    if(ok) showToast('Note copiée'); else prompt('Copie ta note :', txt);
  }
}

async function delNote(id){
  if(!await agConfirm('Supprimer cette note ?')) return;
  const ok = await dbDelete('notes', id);
  if(!ok) return;
  notes = notes.filter(n => n.id !== id);
  renderNotes();
  refreshAll();
}

async function toggleNoteDone(id){
  const n = notes.find(x => x.id === id);
  if(!n) return;
  const newArchived = !n.archived;
  const result = await dbUpdate('notes', id, {archived: newArchived});
  if(!result) return;
  n.archived = newArchived;
  renderNotes();
  showToast(newArchived ? 'Note archivée' : 'Note réactivée');
}

function renderNotes(){
  const el = document.getElementById('notesList');
  if(!el) return;

  const total = notes.filter(n => !n.archived).length;
  const withReminder = notes.filter(n => n.reminder_date && !n.reminder_sent && !n.archived).length;
  const urgent = notes.filter(n => (n.priority === 'urgente' || n.priority === 'haute') && !n.archived).length;

  const cEl = document.getElementById('notesCount');
  const rEl = document.getElementById('notesReminders');
  const uEl = document.getElementById('notesUrgent');
  if(cEl) cEl.textContent = total;
  if(rEl) rEl.textContent = withReminder;
  if(uEl) uEl.textContent = urgent;

  const catFilterEl = document.getElementById('notesFilterCategory');
  const statusFilterEl = document.getElementById('notesFilterStatus');
  const searchEl = document.getElementById('notesSearch');
  if(!catFilterEl || !statusFilterEl || !searchEl) return;

  const catFilter = catFilterEl.value;
  const statusFilter = statusFilterEl.value;
  const search = (searchEl.value || '').trim().toLowerCase();

  let filtered = notes.filter(n => {
    if(statusFilter === 'active' && n.archived) return false;
    if(statusFilter === 'archived' && !n.archived) return false;
    if(statusFilter === 'fav' && (!n.favorite || n.archived)) return false;
    if(catFilter !== 'all' && n.category !== catFilter) return false;
    if(search){
      const haystack = [n.title, n.content, (n.tags||[]).join(' ')].filter(Boolean).join(' ').toLowerCase();
      if(!haystack.includes(search)) return false;
    }
    return true;
  });

  const prioOrder = {urgente: 0, haute: 1, normale: 2, basse: 3};
  filtered.sort((a,b) => {
    if(a.archived !== b.archived) return a.archived ? 1 : -1;
    // Les notes epinglees restent toujours en haut
    if(!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    const pa = prioOrder[a.priority] ?? 2;
    const pb = prioOrder[b.priority] ?? 2;
    if(pa !== pb) return pa - pb;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });

  if(filtered.length === 0){ el.innerHTML = `<div class="empty">${statusFilter === 'fav' ? "Aucune note en favori. Touche l'étoile d'une note pour l'ajouter." : 'Aucune note trouvée'}</div>`; return; }

  const catIcons = {note:'📝', idee:'💡', todo:'✅', appel:'📞', rdv:'📅', achat:'🛒', business:'💼'};
  const catLabels = {note:'Note', idee:'Idée', todo:'À faire', appel:'Appel', rdv:'RDV', achat:'Achat', business:'Business'};

  el.innerHTML = filtered.map(n => {
    const icon = catIcons[n.category] || '📝';
    const catLabel = catLabels[n.category] || 'Note';

    let reminderHtml = '';
    if(n.reminder_date){
      const d = new Date(n.reminder_date);
      const dateStr = d.toLocaleString('fr-FR', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'});
      const isDone = n.reminder_sent;
      const cls = isDone ? 'done' : '';
      reminderHtml = `<span class="note-reminder-tag ${cls}">${isDone ? '✅' : '⏰'} ${dateStr}</span>`;
    }

    const createdStr = n.created_at ? new Date(n.created_at).toLocaleDateString('fr-FR', {day:'2-digit', month:'short'}) : '';
    const priorityBadge = n.priority && n.priority !== 'normale' ? `<span class="note-priority-badge ${escH(n.priority)}">${escH(n.priority)}</span>` : '';

    return `<div class="note-card priority-${n.priority || 'normale'} ${n.archived ? 'archived' : ''} ${n.pinned ? 'pinned' : ''}" data-note="${n.id}">
      <div class="note-header">
        <div style="flex:1;min-width:0;">
          <div class="note-title">${n.pinned ? `<span class="note-pin-tag">${noteIcon('pin', true)}</span>` : ''}${icon} ${escH(n.title || (n.content || '').substring(0, 40))}
          <span class="note-category-badge">${catLabel}</span>${priorityBadge}</div>
        </div>
        <div class="note-quick">
          <button class="fav ${n.favorite ? 'on' : ''}" onclick="toggleNoteFav(${n.id})" title="${n.favorite ? 'Retirer des favoris' : 'Mettre en favori'}" aria-label="Favori" aria-pressed="${!!n.favorite}">${noteIcon('star', n.favorite)}</button>
          <button class="pin ${n.pinned ? 'on' : ''}" onclick="toggleNotePin(${n.id})" title="${n.pinned ? 'Désépingler' : 'Épingler en haut'}" aria-label="Épingler" aria-pressed="${!!n.pinned}">${noteIcon('pin', n.pinned)}</button>
          <button class="copy" onclick="copyNote(${n.id})" title="Copier la note" aria-label="Copier">${noteIcon('copy')}</button>
        </div>
      </div>
      ${n.content ? `<div class="note-content">${escH(n.content || '').replace(/\n/g, '<br>')}</div>` : ''}
      <div class="note-meta">${createdStr ? `<span>📅 ${createdStr}</span>` : ''}${reminderHtml}</div>
      ${(n.tags && n.tags.length) ? `<div class="note-tags">${n.tags.map(t => `<span class="note-tag">#${escH(t)}</span>`).join('')}</div>` : ''}
      <div class="note-actions">
        <button class="note-btn-done" onclick="toggleNoteDone(${n.id})">${n.archived ? '📌 Réactiver' : '✅ Terminer'}</button>
        <button class="note-btn-edit" onclick="openNoteModal(${n.id})">✏️ Modifier</button>
        <button class="note-btn-del" onclick="delNote(${n.id})" aria-label="Supprimer la note">🗑 Supprimer</button>
      </div>
    </div>`;
  }).join('');
}

async function checkNoteReminders(){
  const now = new Date();
  let changed = false;

  for(const n of notes){
    if(n.reminder_sent || !n.reminder_date || n.archived) continue;
    if(new Date(n.reminder_date) <= now){
      const title = '📝 ' + (n.title || 'Rappel de note');
      const body = (n.content || '').substring(0, 100);
      await showLocalNotification(title, body);
      await dbUpdate('notes', n.id, {reminder_sent: true});
      n.reminder_sent = true;
      changed = true;
    }
  }

  if(changed) renderNotes();
}

// ============================================================
// MODULE INSPIRATION
// ============================================================
const INSP_CATEGORIES_FIXES = ['Photographe','Artiste','Mentor','Business','Client potentiel','Ami','Autre'];

function onInspCategoryChange(){
  const val = document.getElementById('inspCategory').value;
  const wrap = document.getElementById('inspCustomCategoryWrap');
  if(wrap) wrap.style.display = (val === 'Autre') ? 'block' : 'none';
}

function openInspirationModal(id){
  editingInspirationId = id || null;
  const i = id ? inspirations.find(x => x.id === id) : null;

  document.getElementById('inspirationModalTitle').textContent = i ? '✏️ Modifier' : '💫 Nouvelle inspiration';
  document.getElementById('inspSubmit').textContent = '💾 Enregistrer';

  if(i){
    let savedCat = i.category || 'Photographe';
    if(INSP_CATEGORIES_FIXES.includes(savedCat)){
      document.getElementById('inspCategory').value = savedCat;
      document.getElementById('inspCustomCategory').value = '';
    } else {
      document.getElementById('inspCategory').value = 'Autre';
      document.getElementById('inspCustomCategory').value = savedCat;
    }
    document.getElementById('inspName').value = i.name || '';
    document.getElementById('inspPlatform').value = i.platform || '';
    document.getElementById('inspLink').value = i.link || '';
    document.getElementById('inspPhone').value = i.phone || '';
    document.getElementById('inspEmail').value = i.email || '';
    document.getElementById('inspCity').value = i.city || '';
    document.getElementById('inspWhy').value = i.why || '';
    document.getElementById('inspTags').value = (i.tags || []).join(', ');
    document.getElementById('inspFavorite').checked = !!i.favorite;
  } else {
    document.getElementById('inspCategory').value = 'Photographe';
    document.getElementById('inspCustomCategory').value = '';
    document.getElementById('inspName').value = '';
    document.getElementById('inspPlatform').value = '';
    document.getElementById('inspLink').value = '';
    document.getElementById('inspPhone').value = '';
    document.getElementById('inspEmail').value = '';
    document.getElementById('inspCity').value = '';
    document.getElementById('inspWhy').value = '';
    document.getElementById('inspTags').value = '';
    document.getElementById('inspFavorite').checked = false;
  }

  onInspCategoryChange();
  document.getElementById('inspirationModalBg').classList.add('show');
}

function closeInspirationModal(){
  document.getElementById('inspirationModalBg').classList.remove('show');
  editingInspirationId = null;
}

async function saveInspiration(){
  const name = document.getElementById('inspName').value.trim();
  if(!name){ alert("Le nom est requis"); return; }

  let category = document.getElementById('inspCategory').value;
  if(category === 'Autre'){
    const custom = document.getElementById('inspCustomCategory').value.trim();
    if(custom) category = custom;
  }

  const tagsRaw = document.getElementById('inspTags').value.trim();
  const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [];

  let link = document.getElementById('inspLink').value.trim();
  if(link && !/^https?:\/\//i.test(link)) link = 'https://' + link;

  const data = {
    name,
    category,
    platform: document.getElementById('inspPlatform').value || null,
    link: link || null,
    phone: document.getElementById('inspPhone').value.trim() || null,
    email: document.getElementById('inspEmail').value.trim() || null,
    city: document.getElementById('inspCity').value.trim() || null,
    why: document.getElementById('inspWhy').value.trim() || null,
    tags: tags.length ? tags : null,
    favorite: document.getElementById('inspFavorite').checked
  };

  if(editingInspirationId){
    const result = await dbUpdate('inspirations', editingInspirationId, data);
    if(!result) return;
    const idx = inspirations.findIndex(x => x.id === editingInspirationId);
    if(idx >= 0) inspirations[idx] = result;
  } else {
    const result = await dbInsert('inspirations', data);
    if(!result) return;
    inspirations.unshift(result);
  }

  closeInspirationModal();
  renderInspirations();
}

async function delInspiration(id){
  if(!await agConfirm("Supprimer cette inspiration ?")) return;
  const ok = await dbDelete('inspirations', id);
  if(!ok) return;
  inspirations = inspirations.filter(x => x.id !== id);
  renderInspirations();
}

async function toggleFavoriteInspiration(id){
  const i = inspirations.find(x => x.id === id);
  if(!i) return;
  const newFav = !i.favorite;
  const result = await dbUpdate('inspirations', id, {favorite: newFav});
  if(!result) return;
  i.favorite = newFav;
  renderInspirations();
}

function inspInitials(name){
  if(!name) return '?';
  const parts = name.trim().replace('@','').split(/\s+/);
  if(parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.replace('@','').substring(0, 2).toUpperCase();
}

function inspPlatformIcon(platform){
  const icons = {
    'Instagram': '📷','TikTok': '🎵','YouTube': '▶️','Facebook': '📘',
    'Twitter/X': '🐦','LinkedIn': '💼','Site web': '🌐','Pinterest': '📌','Behance': '🎨'
  };
  return icons[platform] || '🔗';
}

function renderInspirations(){
  const el = document.getElementById('inspirationsList');
  if(!el) return;

  const count = inspirations.length;
  const favs = inspirations.filter(i => i.favorite).length;
  const cats = new Set(inspirations.map(i => i.category).filter(Boolean)).size;

  const cEl = document.getElementById('inspCount');
  const fEl = document.getElementById('inspFav');
  const caEl = document.getElementById('inspCategories');
  if(cEl) cEl.textContent = count;
  if(fEl) fEl.textContent = favs;
  if(caEl) caEl.textContent = cats;

  const filterCat = document.getElementById('inspFilterCategory');
  if(!filterCat) return;
  const currentCat = filterCat.value;
  const allCats = [...new Set(inspirations.map(i => i.category).filter(Boolean))].sort();

  filterCat.innerHTML = '<option value="all">Toutes</option>' +
    allCats.map(c => `<option value="${escH(c)}">${escH(c)}</option>`).join('');
  if(currentCat && [...filterCat.options].some(o => o.value === currentCat)){ filterCat.value = currentCat; }

  const catFilter = filterCat.value;
  const favFilterEl = document.getElementById('inspFilterFav');
  const searchEl = document.getElementById('inspSearch');
  const favFilter = favFilterEl ? favFilterEl.value : 'all';
  const search = (searchEl ? searchEl.value : '').trim().toLowerCase();

  let filtered = inspirations.filter(i => {
    if(catFilter !== 'all' && i.category !== catFilter) return false;
    if(favFilter === 'fav' && !i.favorite) return false;
    if(search){
      const haystack = [i.name, i.city, i.why, i.platform, (i.tags||[]).join(' ')].filter(Boolean).join(' ').toLowerCase();
      if(!haystack.includes(search)) return false;
    }
    return true;
  });

  filtered.sort((a,b) => {
    if(a.favorite !== b.favorite) return b.favorite ? 1 : -1;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });

  if(filtered.length === 0){ el.innerHTML = '<div class="empty">Aucune inspiration trouvée</div>'; return; }

  el.innerHTML = filtered.map(i => {
    const initials = inspInitials(i.name);
    const isFav = i.favorite ? 'favorite' : '';

    const metaParts = [];
    if(i.platform) metaParts.push(inspPlatformIcon(i.platform) + ' ' + escH(i.platform));
    if(i.city) metaParts.push('📍 ' + escH(i.city));
    if(i.phone) metaParts.push('📞 ' + escH(i.phone));
    if(i.email) metaParts.push('✉️ ' + escH(i.email));

    const actions = [];
    if(i.link) actions.push(`<a href="${escH(urlSure(i.link))}" target="_blank" rel="noopener" class="insp-btn-link">🔗 Voir sa page</a>`);
    if(i.phone){ const cleanPhone = i.phone.replace(/[^0-9+]/g, ''); actions.push(`<a href="tel:${cleanPhone}" class="insp-btn-call">📞 Appeler</a>`); }
    if(i.email) actions.push(`<a href="mailto:${escH(i.email)}" class="insp-btn-mail">✉️ Mail</a>`);
    actions.push(`<button class="insp-btn-edit" onclick="openInspirationModal(${i.id})">✏️ Modifier</button>`);
    actions.push(`<button class="insp-btn-del" onclick="delInspiration(${i.id})">🗑</button>`);

    return `<div class="insp-card ${isFav}">
      <div class="insp-card-header">
        <div class="insp-avatar">${escH(initials)}</div>
        <div class="insp-title">
          <div class="insp-name">${escH(i.name)}${i.favorite ? ' <span class="insp-fav-star">⭐</span>' : ''}</div>
          <div><span class="insp-category">${escH(i.category || 'Autre')}</span></div>
          ${metaParts.length ? `<div class="insp-meta">${metaParts.map(m => `<span>${m}</span>`).join('')}</div>` : ''}
        </div>
        <button class="insp-btn-fav" onclick="toggleFavoriteInspiration(${i.id})" title="Favori"
          style="background:none;border:none;font-size:20px;cursor:pointer;color:${i.favorite?'var(--yellow)':'var(--muted)'};padding:4px;">
          ${i.favorite ? '⭐' : '☆'}
        </button>
      </div>
      ${i.why ? `<div class="insp-why">"${escH(i.why)}"</div>` : ''}
      ${(i.tags && i.tags.length) ? `<div class="insp-tags">${i.tags.map(t => `<span class="insp-tag">${escH(t)}</span>`).join('')}</div>` : ''}
      <div class="insp-actions">${actions.join('')}</div>
    </div>`;
  }).join('');
}

// ============================================================
// NOTIFICATIONS
// ============================================================
function isNotifEnabled(){ return localStorage.getItem('notif_enabled') === '1'; }

// Notifications bloquées par le téléphone ou le navigateur : l'app ne peut plus
// redemander, il faut les autoriser à la main. On explique comment, selon l'appareil.
function notifAideRefus(){
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const installee = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
  const dansAppli = /FBAN|FBAV|Instagram|WhatsApp|Line\/|wv\)/i.test(ua);
  let etapes;
  if(dansAppli) etapes = ["Tu as ouvert l'app depuis Facebook, WhatsApp ou Instagram : là, les notifications ne marchent pas.", "Touche les 3 points en haut, puis « Ouvrir dans Chrome » (ou Safari).", "Installe l'app sur ton écran d'accueil, puis active les notifications depuis l'icône."];
  else if(ios && !installee) etapes = ["Sur iPhone, les notifications ne marchent que si l'app est installée.", "Dans Safari, touche Partager puis « Sur l'écran d'accueil ».", "Ouvre l'app depuis cette nouvelle icône, puis touche « Activer les notifications »."];
  else if(ios) etapes = ["Ouvre les Réglages de l'iPhone, puis Notifications.", "Choisis la Super App dans la liste et active « Autoriser les notifications ».", "Reviens ici et touche « Réessayer »."];
  else if(android && installee) etapes = ["Appuie longtemps sur l'icône de la Super App, puis « Infos sur l'appli » (ou le petit i).", "Touche Notifications et active-les.", "Reviens ici et touche « Réessayer »."];
  else if(android) etapes = ["Touche le petit cadenas (ou l'icône de réglages) à gauche de l'adresse du site.", "Touche Autorisations puis Notifications, et choisis « Autoriser ».", "Si c'est encore bloqué : Paramètres du téléphone > Applications > Chrome > Notifications : activer.", "Recharge la page, puis touche « Réessayer »."];
  else etapes = ["Clique sur le cadenas à gauche de l'adresse du site.", "À côté de Notifications, choisis « Autoriser ».", "Recharge la page, puis clique sur « Réessayer »."];
  return `<div style="text-align:left;background:var(--card2);border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-top:6px;color:var(--text);font-size:13px;line-height:1.5">
    <b>Les notifications sont bloquées sur cet appareil.</b> L'app ne peut plus te les redemander : il faut les autoriser une fois à la main.
    <ol style="margin:6px 0 4px 18px;padding:0">${etapes.map(e => `<li>${e}</li>`).join('')}</ol>
    <button class="btn-ghost" style="margin:6px 0 0;width:100%" onclick="toggleNotifications()">Réessayer</button></div>`;
}
function updateNotifButton(){
  const btn = document.getElementById('notifBtn');
  const status = document.getElementById('notifStatus');
  if(!btn) return;
  const perm = ('Notification' in window) ? Notification.permission : 'non';
  if(perm === 'denied'){
    btn.classList.remove('active');
    btn.textContent = '🔕 Notifications bloquées';
    if(status) status.innerHTML = notifAideRefus();
    return;
  }

  if(isNotifEnabled()){
    btn.classList.add('active');
    btn.textContent = '✅ Notifications activées';
    if(status) status.textContent = 'Touche le bouton pour régler tes notifications';
  } else {
    btn.classList.remove('active');
    btn.textContent = '🔔 Activer les notifications';
    if(status) status.textContent = '';
  }
}

async function showLocalNotification(title, body, url){
  try {
    if('serviceWorker' in navigator){
      const reg = await navigator.serviceWorker.getRegistration();
      if(reg && reg.showNotification){
        await reg.showNotification(title, {
          body: body,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          vibrate: [200, 100, 200],
          tag: 'henzo-notif-' + Date.now(),
          renotify: true,
          requireInteraction: true,
          silent: false,
          data: { url: url || 'https://superapp.henzostudio.com' }
        });
        return true;
      }
    }
    if('Notification' in window && Notification.permission === 'granted'){
      new Notification(title, {
        body: body,
        icon: '/favicon.ico',
        requireInteraction: true,
        silent: false
      });
      return true;
    }
    return false;
  } catch(e){
    console.warn('showLocalNotification error:', e);
    return false;
  }
}

async function registerOneSignalPlayer(){
  try {
    const user = await getCurrentUser();
    if(!user) return;
    const OneSignal = window.OneSignal;
    if(!OneSignal) return;

    await new Promise(resolve => setTimeout(resolve, 1500));
    const sub = OneSignal.User?.PushSubscription;
    if(!sub) return;

    const playerId = sub.id;
    if(!playerId) return;

    const { data: existing } = await sb.from('push_subscriptions')
      .select('id').eq('user_id', user.id).eq('player_id', playerId).maybeSingle();
    if(existing) return;

    await sb.from('push_subscriptions').insert({ user_id: user.id, player_id: playerId });
    console.log('Player ID enregistré:', playerId);
  } catch(e){
    console.warn('registerOneSignalPlayer:', e);
  }
}

// ============================================================
// MODULE OBJECTIFS
// ============================================================
function getCoffreEmoji(name){
  const n = (name || '').toLowerCase();
  if(n.includes('urgence') || n.includes('secours')) return '🛡️';
  if(n.includes('voyage') || n.includes('vacance')) return '✈️';
  if(n.includes('maison') || n.includes('appart')) return '🏠';
  if(n.includes('voiture') || n.includes('auto') || n.includes('moto')) return '🚗';
  if(n.includes('mariage')) return '💍';
  if(n.includes('étud') || n.includes('formation')) return '🎓';
  if(n.includes('business') || n.includes('entreprise')) return '💼';
  if(n.includes('retraite')) return '🌴';
  if(n.includes('matos') || n.includes('matériel')) return '📷';
  if(n.includes('ordinateur') || n.includes('pc')) return '💻';
  if(n.includes('téléphone') || n.includes('phone')) return '📱';
  if(n.includes('santé') || n.includes('médec')) return '💊';
  return '🎯';
}

function analyzeCoffreName(name){
  const n = (name || '').toLowerCase();
  const result = { unit: null, emoji: null, quantity: null };

  const qMatch = name.match(/\b(\d+)\s+/);
  if(qMatch){
    const q = parseInt(qMatch[1]);
    if(!isNaN(q) && q > 0) result.quantity = q;
  }

  const dict = [
    { k:['téléphone','tel','phone','iphone','samsung','smartphone'], u:'téléphone', e:'📱' },
    { k:['appareil photo','appareil','camera','boitier','reflex'], u:'appareil photo', e:'📷' },
    { k:['objectif','lens','zoom','24-70','50mm','85mm'], u:'objectif', e:'🔭' },
    { k:['ordinateur','pc','macbook','laptop','imac'], u:'ordinateur', e:'💻' },
    { k:['tablette','ipad'], u:'tablette', e:'📱' },
    { k:['drone'], u:'drone', e:'🚁' },
    { k:['trépied','tripod'], u:'trépied', e:'📐' },
    { k:['flash','lumière','softbox'], u:'éclairage', e:'💡' },
    { k:['micro','microphone'], u:'micro', e:'🎤' },
    { k:['carte sd','sd card','disque','ssd','stockage'], u:'disque', e:'💾' },
    { k:['maison','villa','appartement','appart','studio','logement'], u:'maison', e:'🏠' },
    { k:['terrain','parcelle','lot'], u:'terrain', e:'🌳' },
    { k:['bureau','local','magasin','boutique'], u:'local', e:'🏢' },
    { k:['voiture','auto','bmw','toyota','mercedes'], u:'voiture', e:'🚗' },
    { k:['moto','scooter','bécane'], u:'moto', e:'🏍️' },
    { k:['vélo','bicyclette'], u:'vélo', e:'🚲' },
    { k:['barrique','bidon','fût','fut'], u:'barrique', e:'🛢️' },
    { k:['sac','carton','palette'], u:'sac', e:'📦' },
    { k:['huile','jus'], u:'bidon', e:'🧴' },
    { k:['riz','farine','sucre','kg','kilo','tonne'], u:'kg', e:'🌾' },
    { k:['chaussure','basket','sneaker','talon'], u:'paire', e:'👟' },
    { k:['montre','rolex','casio'], u:'montre', e:'⌚' },
    { k:['sac à main','sac femme'], u:'sac', e:'👜' },
    { k:['bijou','or','collier','bague'], u:'bijou', e:'💍' },
    { k:['formation','cours','diplôme','certificat'], u:'formation', e:'🎓' },
    { k:['voyage','voyages','tour'], u:'voyage', e:'✈️' },
    { k:['mariage','alliance'], u:'mariage', e:'💍' }
  ];

  for(const item of dict){
    if(item.k.some(k => n.includes(k))){
      result.unit = item.u;
      result.emoji = item.e;
      break;
    }
  }

  if(!result.unit && result.quantity !== null){
    const afterQ = name.replace(/^\s*\d+\s*/, '').trim();
    const firstWord = afterQ.split(/\s+/)[0];
    if(firstWord && firstWord.length > 2){
      result.unit = firstWord.toLowerCase();
    }
  }

  if(!result.emoji) result.emoji = '🎯';
  if(!result.unit) result.unit = 'unité';

  return result;
}

function setGoalType(type){
  const btnMoney = document.getElementById('btnGoalMoney');
  const btnQty = document.getElementById('btnGoalQuantity');
  if(!btnMoney || !btnQty) return;

  const isMoney = type === 'money';

  btnMoney.classList.toggle('active', isMoney);
  btnQty.classList.toggle('active', !isMoney);

  const goalLabel = document.getElementById('coffreGoalLabel');
  const currentLabel = document.getElementById('coffreCurrentLabel');
  const unitInput = document.getElementById('coffreUnit');

  if(isMoney){
    if(goalLabel) goalLabel.textContent = 'Montant à atteindre';
    if(currentLabel) currentLabel.textContent = 'Déjà épargné';
    if(unitInput && unitInput.value === '') unitInput.value = 'FCFA';
  } else {
    if(goalLabel) goalLabel.textContent = 'Quantité visée';
    if(currentLabel) currentLabel.textContent = 'Déjà acquis';
    if(unitInput && unitInput.value === 'FCFA') unitInput.value = '';
  }
}

function analyzeCoffreNameLive(){
  const name = (document.getElementById('coffreName')?.value || '').trim();
  const el = document.getElementById('coffreAnalysis');
  if(!el) return;

  if(name.length < 3){
    el.classList.remove('show');
    el.innerHTML = '';
    return;
  }

  const a = analyzeCoffreName(name);
  const lines = [];

  if(a.quantity){
    lines.push(`<div class="ai-line"><strong>🔢</strong> Quantité détectée : <span style="color:var(--gold-soft)">${a.quantity}</span></div>`);
  }
  if(a.unit && a.unit !== 'unité'){
    lines.push(`<div class="ai-line"><strong>📏</strong> Unité : <span style="color:var(--accent)">${a.unit}</span></div>`);
  }
  if(a.emoji && a.emoji !== '🎯'){
    lines.push(`<div class="ai-line"><strong>${escH(a.emoji)}</strong> Emoji suggéré</div>`);
  }

  if(lines.length === 0){
    el.classList.remove('show');
    return;
  }

  el.innerHTML = lines.join('');
  el.classList.add('show');

  if(a.quantity !== null){
    const goalInput = document.getElementById('coffreGoal');
    if(goalInput && !goalInput.value) goalInput.value = a.quantity;
  }
  if(a.emoji && a.emoji !== '🎯'){
    const emojiInput = document.getElementById('coffreEmoji');
    if(emojiInput && !emojiInput.value) emojiInput.value = a.emoji;
  }
  if(a.unit && a.unit !== 'unité'){
    const unitInput = document.getElementById('coffreUnit');
    if(unitInput && (!unitInput.value || unitInput.value === 'FCFA')){
      const btnQty = document.getElementById('btnGoalQuantity');
      if(btnQty && !btnQty.classList.contains('active')){
        setGoalType('quantity');
      }
      unitInput.value = a.unit;
    }
  }
}

function getMotivationMessage(pct){
  if(pct >= 100) return {level:5, msg:'OBJECTIF ATTEINT !'};
  if(pct >= 75) return {level:4, msg:'Tu y es presque !'};
  if(pct >= 50) return {level:3, msg:'À mi-chemin !'};
  if(pct >= 25) return {level:2, msg:'Bon démarrage !'};
  if(pct > 0)   return {level:1, msg:'C\'est parti !'};
  return {level:1, msg:'Commence !'};
}

function getProgressionColor(pct){
  if(pct >= 100) return 'var(--green)';
  if(pct >= 75) return '#5fd47f';
  if(pct >= 50) return 'var(--accent)';
  if(pct >= 25) return 'var(--yellow)';
  return 'var(--red)';
}

function renderMotivationJour(){
  const totalGoal = coffres.reduce((s,c) => s + Number(c.goal || 0), 0);
  const totalCurrent = coffres.reduce((s,c) => s + Number(c.current || 0), 0);
  const globalPct = totalGoal > 0 ? (totalCurrent / totalGoal) * 100 : 0;

  const icons = ['🔥','💪','🚀','⭐','💎','🏆','🌟','⚡'];
  const today = new Date().getDate();
  const icon = icons[today % icons.length];

  let title, text;
  if(coffres.length === 0){ title = 'Lance-toi !'; text = 'Crée ton premier objectif.'; }
  else if(globalPct >= 100){ title = 'Champion !'; text = 'Tous tes objectifs atteints !'; }
  else if(globalPct >= 75){ title = 'Tu y es presque !'; text = `Tu es à ${globalPct.toFixed(0)}%.`; }
  else if(globalPct >= 50){ title = 'À mi-chemin !'; text = `Tu as complété ${globalPct.toFixed(0)}%.`; }
  else if(globalPct >= 25){ title = 'Bon démarrage !'; text = `Tu es à ${globalPct.toFixed(0)}%.`; }
  else if(globalPct > 0){ title = 'C\'est parti !'; text = 'Tiens bon !'; }
  else { title = 'À toi de jouer !'; text = 'Commence par 1000 FCFA.'; }

  const icon1 = document.getElementById('motivIcon');
  const title1 = document.getElementById('motivTitle');
  const text1 = document.getElementById('motivText');
  if(icon1) icon1.textContent = icon;
  if(title1) title1.textContent = title;
  if(text1) text1.textContent = text;
}

const DEFIS = [
  "Aujourd'hui, n'achète rien d'impulsif.",
  "Épargne 1000 FCFA aujourd'hui.",
  "Note TOUS tes achats de la journée.",
  "Prépare ton repas maison.",
  "Évite les réseaux sociaux pendant 2h.",
  "Contacte un ancien client.",
  "Aujourd'hui, utilise uniquement du cash.",
  "Range ton espace de travail.",
  "Propose une mini-session à 3 clients.",
  "Vérifie tes abonnements.",
  "Pas de livraison aujourd'hui.",
  "Écris tes 3 objectifs financiers.",
  "Poste une de tes meilleures photos.",
  "Contacte un photographe pro.",
  "Dis non à une dépense inutile."
];

function renderDefiDuJour(){
  const today = new Date();
  const dayKey = today.toISOString().slice(0,10);
  const dayIndex = Math.floor(new Date(dayKey).getTime() / 86400000) % DEFIS.length;

  const defiEl = document.getElementById('defiText');
  const dateEl = document.getElementById('defiDate');
  const btnEl = document.getElementById('defiBtn');
  const streakEl = document.getElementById('defiStreak');

  if(defiEl){
    defiEl.textContent = DEFIS[dayIndex];
    if(dateEl) dateEl.textContent = today.toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
  }

  const doneKey = `defi_${dayKey}`;
  if(btnEl){
    if(localStorage.getItem(doneKey)){
      btnEl.classList.add('done');
      btnEl.textContent = '✅ Défi relevé !';
    } else {
      btnEl.classList.remove('done');
      btnEl.textContent = '✓ J\'ai relevé le défi';
    }
  }

  let streak = 0;
  let d = new Date(today);
  while(true){
    const k = `defi_${d.toISOString().slice(0,10)}`;
    if(localStorage.getItem(k)){ streak++; d.setDate(d.getDate()-1); }
    else break;
  }
  if(streakEl) streakEl.textContent = streak > 0 ? `🔥 Série : ${streak} jour${streak>1?'s':''} d'affilée !` : '';
}

function validerDefi(){
  const dayKey = new Date().toISOString().slice(0,10);
  localStorage.setItem(`defi_${dayKey}`, '1');
  renderDefiDuJour();
}

function renderAnalysePercutante(){
  const el = document.getElementById('analysePercutante');
  if(!el) return;
  if(coffres.length === 0){ el.innerHTML = '<div class="empty">Crée un objectif pour voir l\'analyse.</div>'; return; }

  const items = [];
  coffres.forEach(c => {
    const current = Number(c.current || 0);
    const goal = Number(c.goal || 1);
    const rest = Math.max(0, goal - current);
    const pct = (current / goal) * 100;
    const unit = c.unit || 'FCFA';
    const isMoney = (c.goal_type || 'money') === 'money';

    const fmtVal = (n) => {
      if(isMoney){ return fmt(n); }
      const numStr = (n % 1 === 0) ? Math.round(n).toString() : n.toFixed(1);
      return numStr + ' ' + unit;
    };

    if(pct >= 100){
      items.push({cls:'good', title:`${escH(c.name)} : Terminé !`, text:`Tu as atteint ton objectif 🏆`});
      return;
    }

    if(c.target_date){
      const days = Math.ceil((new Date(c.target_date) - new Date()) / 86400000);
      if(days > 0){
        const perMonth = (rest / days) * 30;
        items.push({ cls:'', title:`${escH(c.name)}`, text:`Il te faut <strong>${fmtVal(perMonth)}</strong> par mois pour finir à temps.` });
      } else {
        items.push({ cls:'danger', title:`${escH(c.name)}`, text:`Deadline dépassée. Reste ${fmtVal(rest)}.` });
      }
    } else {
      items.push({ cls:'', title:`${escH(c.name)} : ${pct.toFixed(0)}%`, text:`Il te reste <strong>${fmtVal(rest)}</strong> à obtenir.` });
    }
  });

  el.innerHTML = items.map(i => `<div class="analyse-item ${i.cls}"><strong>${i.title}</strong>${i.text}</div>`).join('');
}

function openCoffreModal(id, mode){
  editingCoffreId = id || null;
  const c = id ? coffres.find(x => x.id === id) : null;

  // 🆕 Déterminer le mode : 'objectif' ou 'coffre'
  let currentMode = mode || 'objectif';
  
  // Si on édite, on déduit le mode depuis les données
  if(c && !mode){
    const isObjectifPur = c.goal_type === 'objectif_pur' || !c.goal || Number(c.goal) <= 1;
    currentMode = isObjectifPur ? 'objectif' : 'coffre';
  }

  const isCoffreMode = currentMode === 'coffre';

  // Titre et bouton
  document.getElementById('coffreModalTitle').textContent = 
    c ? (isCoffreMode ? 'Modifier le coffre' : 'Modifier l\'objectif')
      : (isCoffreMode ? 'Nouveau coffre' : 'Nouvel objectif');
  
  document.getElementById('coffreSubmit').textContent = c ? 'Enregistrer' : (isCoffreMode ? 'Créer le coffre' : 'Créer l\'objectif');

  // Adapter les textes selon le mode
  const nameInput = document.getElementById('coffreName');
  if(nameInput){
    nameInput.placeholder = isCoffreMode 
      ? 'Ex: Coffre Loyer, Coffre Voiture, Coffre Réserve...'
      : 'Ex: 50 mariages cette année, 100 clients, Apprendre le drone...';
  }

  // La case à cocher "a un montant" — pré-cochée si mode coffre
  const hasMoneyCheckbox = document.getElementById('coffreHasMoney');
  const moneyFieldsWrap = document.getElementById('coffreMoneyFields');
  
  let hasMoney;
  if(c){
    hasMoney = !(c.goal_type === 'objectif_pur' || !c.goal || Number(c.goal) <= 1);
  } else {
    hasMoney = isCoffreMode; // Par défaut : coffre = avec argent, objectif = sans argent
  }

  if(hasMoneyCheckbox){
    hasMoneyCheckbox.checked = hasMoney;
  }
  if(moneyFieldsWrap){
    moneyFieldsWrap.style.display = hasMoney ? 'block' : 'none';
  }

  // Remplir les champs
  setGoalType(c?.goal_type === 'quantity' ? 'quantity' : 'money');
  document.getElementById('coffreName').value = c?.name || '';
  document.getElementById('coffreGoal').value = c?.goal || '';
  document.getElementById('coffreCurrent').value = c?.current || '';
  document.getElementById('coffreDate').value = c?.target_date || '';
  document.getElementById('coffreWhy').value = c?.why || '';
  document.getElementById('coffreEmoji').value = c?.emoji || '';
  document.getElementById('coffreUnit').value = c?.unit || 'FCFA';
  document.getElementById('coffreDescription').value = c?.description || '';
    // Réinitialiser les nouveaux champs
  const purposeEl = document.getElementById('coffrePurpose');
  const urgencyEls = document.querySelectorAll('#coffreUrgencyUrgent, #coffreUrgencyMoyen, #coffreUrgencyLong');
  
  if(purposeEl) purposeEl.value = c?.purpose || '';
  
  // Urgence par défaut = moyen
  urgencyEls.forEach(b => b.classList.remove('active'));
  const urgencyDefault = document.getElementById('coffreUrgencyMoyen');
  if(urgencyDefault) urgencyDefault.classList.add('active');
  
  // Restaurer urgence si existante
  if(c && c.urgency){
    urgencyEls.forEach(b => {
      if(b.getAttribute('data-urgency') === c.urgency) b.classList.add('active');
      else b.classList.remove('active');
    });
  }

  const analysis = document.getElementById('coffreAnalysis');
  if(analysis) {
    analysis.classList.remove('show');
    analysis.innerHTML = '';
  }

  // Un coffre qui contient de l'argent : on ne change plus son montant actuel ni son type
  const verrou = !!(c && Math.round(Number(c.current) || 0) !== 0);
  const curEl = document.getElementById('coffreCurrent');
  if(curEl) curEl.disabled = verrou;
  if(hasMoneyCheckbox) hasMoneyCheckbox.disabled = verrou;
  ['btnGoalMoney', 'btnGoalQuantity'].forEach(i => { const b = document.getElementById(i); if(b) b.disabled = verrou; });
  let note = document.getElementById('coffreCurrentLock');
  if(!note && curEl){
    note = document.createElement('div');
    note.id = 'coffreCurrentLock';
    note.style.cssText = 'font-size:11px;color:var(--muted);margin-top:4px;line-height:1.4';
    note.textContent = 'Pour changer le montant, utilise Ajuster ou un transfert';
    curEl.insertAdjacentElement('afterend', note);
  }
  if(note) note.style.display = verrou ? 'block' : 'none';

  document.getElementById('coffreModalBg').classList.add('show');
}
function closeCoffreModal(){
  document.getElementById('coffreModalBg').classList.remove('show');
  editingCoffreId = null;
}

async function saveCoffre(){
  const name = document.getElementById('coffreName').value.trim();
  if(!name){ alert('Le nom est requis'); return; }

  const hasMoneyCheckbox = document.getElementById('coffreHasMoney');
  // Coffre qui contient de l'argent : montant actuel et type ne changent pas ici
  const avant = editingCoffreId ? coffres.find(c => c.id === editingCoffreId) : null;
  const verrou = !!(avant && Math.round(Number(avant.current) || 0) !== 0);
  const hasMoney = verrou ? true : (hasMoneyCheckbox ? hasMoneyCheckbox.checked : true);

  let goal = 0;
  let current = 0;
  let unit = '';
  let goal_type = 'objectif_pur';

  if(hasMoney){
    goal = parseFloat(document.getElementById('coffreGoal').value);
    current = parseFloat(document.getElementById('coffreCurrent').value) || 0;
    unit = document.getElementById('coffreUnit').value.trim() || 'FCFA';
    
    if(!goal || goal <= 0){ alert('Indique un montant à atteindre'); return; }

    const btnQty = document.getElementById('btnGoalQuantity');
    goal_type = (btnQty && btnQty.classList.contains('active')) ? 'quantity' : 'money';
    if(verrou){
      current = Number(avant.current) || 0;
      goal_type = avant.goal_type || 'money';
      if(goal_type === 'money' && goal <= 1){ alert('Ce coffre contient de l\'argent : son montant à atteindre doit être plus grand que 1.'); return; }
    }
  } else {
    // Objectif sans argent : on met un placeholder
    goal = 1;
    current = 0;
    unit = 'unité';
    goal_type = 'objectif_pur';
  }

  const target_date = document.getElementById('coffreDate').value || null;
  const why = document.getElementById('coffreWhy').value.trim();
  const emoji = document.getElementById('coffreEmoji').value.trim();
  const description = document.getElementById('coffreDescription').value.trim();

  // Détection type automatique (pour les coffres)
  const analyseType = analyserCoffre(name);
  
  const data = { 
    name, 
    goal, 
    current, 
    target_date, 
    why: why || null, 
    goal_type, 
    unit, 
    emoji: emoji || null, 
    description: description || null,
    type_coffre: hasMoney ? analyseType.typeId : 'objectif_pur'
  };

  if(editingCoffreId){
    const result = await dbUpdate('goals', editingCoffreId, data);
    if(!result) return;
    const idx = coffres.findIndex(c => c.id === editingCoffreId);
    coffres[idx] = result;
    showToast(hasMoney ? 'Coffre modifié' : 'Objectif modifié');
  } else {
    const result = await dbInsert('goals', data);
    if(!result) return;
    coffres.unshift(result);
    showToast(hasMoney ? 'Coffre créé' : 'Objectif créé');
  }

  closeCoffreModal();
  refreshAll();
}

async function delCoffre(id){
  if(!await agConfirm("Supprimer cet objectif ?")) return;
  const ok = await dbDelete('goals', id);
  if(!ok) return;
  coffres = coffres.filter(c => c.id !== id);
  refreshAll();
}

function openDepositModal(id){
  depositingCoffreId = id;
  const c = coffres.find(x => x.id === id);
  if(!c) return;
  const el = document.getElementById('depositCoffreName');
  if(el) el.textContent = c.name;
  const inp = document.getElementById('depositAmount');
  if(inp) inp.value = '';
  document.getElementById('depositModalBg').classList.add('show');
}

function closeDepositModal(){
  document.getElementById('depositModalBg').classList.remove('show');
  depositingCoffreId = null;
}

async function confirmDeposit(){
  const amt = parseFloat(document.getElementById('depositAmount').value);
  if(!amt || amt <= 0){ alert("Montant invalide"); return; }

  const c = coffres.find(x => x.id === depositingCoffreId);
  if(!c) return;
  const newCurrent = Number(c.current || 0) + amt;
  const result = await dbUpdate('goals', depositingCoffreId, {current: newCurrent});
  if(!result) return;
  c.current = newCurrent;
  closeDepositModal();
  refreshAll();
}

function renderCoffres(){
  renderMotivationJour();
  renderDefiDuJour();
  renderAnalysePercutante();
  renderGoalReminders();
  renderGoalSuggestions();

  // 🆕 Séparer les objectifs purs et les coffres
  const objectifsPurs = coffres.filter(c => c.goal_type === 'objectif_pur' || !c.goal || Number(c.goal) <= 1);
  const coffresReels = coffres.filter(c => !(c.goal_type === 'objectif_pur' || !c.goal || Number(c.goal) <= 1));

  // Rendu des objectifs purs
  const elObj = document.getElementById('objectifsPursList');
  if(elObj){
    if(objectifsPurs.length === 0){
      elObj.innerHTML = '<div class="empty">Aucun objectif. Crées-en un.</div>';
    } else {
      elObj.innerHTML = objectifsPurs.map(c => {
        const dateStr = c.target_date ? new Date(c.target_date).toLocaleDateString('fr-FR', {day:'2-digit', month:'long', year:'numeric'}) : '';
        const emoji = c.emoji || '🎯';
        return `<div class="coffre" style="border-left:3px solid var(--accent)">
          <div class="coffre-header">
            <div class="coffre-name">
              <span class="coffre-emoji">${escH(emoji)}</span>${escH(c.name)}
            </div>
            <span class="coffre-badge">🎯 OBJECTIF</span>
          </div>
          ${c.description ? `<div class="coffre-why" style="border-left-color:var(--accent)">📝 ${escH(c.description)}</div>` : ''}
          ${c.why ? `<div class="coffre-why">"${escH(c.why)}"</div>` : ''}
          ${dateStr ? `<div class="coffre-next"><span>📅 Objectif : ${dateStr}</span></div>` : ''}
          <div class="coffre-actions">
            <button class="btn-ghost" style="margin:0;padding:8px" onclick="openCoffreModal(${c.id})" title="Modifier">✏️ Modifier</button>
            <button class="btn-ghost" style="margin:0;padding:8px;border-color:var(--red);color:var(--red)" onclick="delCoffre(${c.id})" title="Supprimer">🗑</button>
          </div>
        </div>`;
      }).join('');
    }
  }

  // Rendu des coffres réels
  const el = document.getElementById('coffresList');
  if(!el) return;
  if(coffresReels.length === 0){ el.innerHTML = '<div class="empty">Aucun coffre. Crées-en un.</div>'; return; }

  el.innerHTML = coffresReels.map(c => {
    const current = Number(c.current || 0);
    const goal = Number(c.goal || 1);
    const pct = Math.min(100, (current / goal) * 100);
    const rest = Math.max(0, goal - current);
    const mot = getMotivationMessage(pct);
    const color = getProgressionColor(pct);
    const emoji = c.emoji || getCoffreEmoji(c.name);
    const done = pct >= 100;
    const isMoney = (c.goal_type || 'money') === 'money';
    const unit = c.unit || 'FCFA';

    const fmtVal = (n) => {
      if(isMoney){ return fmt(n); }
      const numStr = (n % 1 === 0) ? Math.round(n).toString() : n.toFixed(1);
      return numStr + ' ' + unit;
    };

    let timeInfo = '';
    if(c.target_date && rest > 0){
      const days = Math.ceil((new Date(c.target_date) - new Date()) / 86400000);
      if(days > 0){
        const perWeek = (rest / days) * 7;
        timeInfo = `<div class="coffre-next"><span>⏱ ${days} jours</span><span>${fmtVal(perWeek)}/semaine</span></div>`;
      } else {
        timeInfo = `<div class="coffre-next"><span style="color:var(--red)">⚠ Date dépassée</span></div>`;
      }
    }

    let badge = '';
    if(pct >= 100) badge = '<span class="coffre-badge done">🏆 Atteint</span>';
    else if(pct >= 75) badge = '<span class="coffre-badge">🔥 ' + pct.toFixed(0) + '%</span>';
    else if(pct >= 50) badge = '<span class="coffre-badge">💪 ' + pct.toFixed(0) + '%</span>';
    else if(pct >= 25) badge = '<span class="coffre-badge">⚡ ' + pct.toFixed(0) + '%</span>';
    else badge = '<span class="coffre-badge">🌱 ' + pct.toFixed(0) + '%</span>';

    const p25 = pct >= 25 ? 'reached' : '';
    const p50 = pct >= 50 ? 'reached' : '';
    const p75 = pct >= 75 ? 'reached' : '';
    const p100 = pct >= 100 ? 'reached' : '';

    const typeTag = isMoney
      ? '<span style="font-size:10px;color:var(--gold-soft);background:color-mix(in srgb,var(--gold) 12%,transparent);padding:2px 8px;border-radius:8px;font-weight:700;margin-left:6px">💰 ARGENT</span>'
      : '<span style="font-size:10px;color:var(--accent-2);background:color-mix(in srgb,var(--accent) 12%,transparent);padding:2px 8px;border-radius:8px;font-weight:700;margin-left:6px">🔢 QUANTITÉ</span>';

        const type = getTypeCoffre(c);
    const bloque = estCoffreBloque(c);
    const lockLabel = bloque
      ? (Number(c.lock_level) >= 3 ? '🔒🔒🔒 Verrouillé' : '🔒🔒 Bloqué')
      : '🔓 Libre';

    return `<div class="coffre ${done ? 'completed' : ''}">
      <div style="background:linear-gradient(135deg,${type.color}22,${type.color}08);border-left:3px solid ${type.color};border-radius:10px;padding:10px 12px;margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <div style="font-size:11px;font-weight:700;color:${type.color};text-transform:uppercase;letter-spacing:1px">${type.icon} ${type.label}</div>
          <div style="font-size:10px;font-weight:700;color:${bloque ? 'var(--yellow)' : 'var(--muted)'}">${lockLabel}</div>
        </div>
        <div style="font-size:11px;color:var(--muted);line-height:1.4">${type.desc}</div>
      </div>
      <div class="coffre-header">
        <div class="coffre-name" style="flex-wrap:wrap">
          <span class="coffre-emoji">${escH(emoji)}</span>${escH(c.name)}${typeTag}
        </div>
        ${badge}
      </div>
      <div class="coffre-progress"><div class="coffre-progress-fill" style="width:${pct}%;background:${color}"></div></div>
      <div class="coffre-paliers">
        <span class="${p25}">25%</span><span class="${p50}">50%</span><span class="${p75}">75%</span><span class="${p100}">100%</span>
      </div>
      <div class="coffre-amounts">
        <div><span class="current">${fmtVal(current)}</span> <span class="goal">/ ${fmtVal(goal)}</span></div>
        ${rest > 0 ? `<div class="rest">Reste : ${fmtVal(rest)}</div>` : ''}
      </div>
      <div class="coffre-message level-${mot.level}">${mot.msg}</div>
           ${bloque
        ? `<div style="background:color-mix(in srgb,var(--gold) 8%,transparent);border-left:3px solid var(--yellow);border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:12px;line-height:1.5">
            <div style="font-weight:700;color:var(--yellow);margin-bottom:4px">🔒 Coffre protégé</div>
            <div style="color:var(--text)">${type.message.short}</div>
            <div style="font-size:10px;color:var(--muted);margin-top:4px">✅ Tu peux toujours ajouter · ❌ Tu dois débloquer pour retirer</div>
          </div>`
        : ''
      }
      ${c.description ? `<div class="coffre-why" style="border-left-color:var(--pink)">📝 ${escH(c.description)}</div>` : ''}
      ${c.why ? `<div class="coffre-why">"${escH(c.why)}"</div>` : ''}
      ${timeInfo}
           <div class="coffre-actions">
        ${estCoffreBloque(c)
          ? `<button class="btn-ghost" style="margin:0;background:color-mix(in srgb,var(--gold) 15%,transparent);color:var(--yellow);border-color:var(--yellow);font-weight:700;font-size:11px" onclick="debloquerCoffre(${c.id})">🔒 Débloquer</button>`
          : `<button class="btn-ghost" style="margin:0;background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent);border-color:var(--accent);font-weight:700;font-size:11px" onclick="bloquerCoffre(${c.id})">🔓 Bloquer</button>`
        }
                <button class="btn-ghost" style="margin:0;padding:8px;background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent);border-color:var(--accent);font-weight:700;font-size:11px" onclick="ouvrirComprendreCoffre(${c.id})" title="Comprendre ce coffre">ℹ️</button>
        <button class="btn-primary" style="margin:0;background:var(--green);font-size:11px;font-weight:700" onclick="ouvrirEpargnePerso(${c.id})">➕ Ajouter</button>
        ${!estCoffreBloque(c) && Number(c.current) > 0
          ? `<button class="btn-ghost" style="margin:0;background:rgba(255,107,107,.10);color:var(--red);border-color:var(--red);font-weight:700;font-size:11px" onclick="retirerCoffre(${c.id})">💸 Retirer</button>`
          : ''
        }
        <button class="btn-ghost" style="margin:0;padding:8px" onclick="openCoffreModal(${c.id})" title="Modifier">✏️</button>
        <button class="btn-ghost" style="margin:0;padding:8px;border-color:var(--red);color:var(--red)" onclick="delCoffre(${c.id})" title="Supprimer">🗑</button>
      </div>
    </div>`;
  }).join('');

  const at = document.getElementById('antiTemptation');
  if(!at) return;
  const active = coffres.filter(c => Number(c.current) < Number(c.goal));
  if(active.length === 0){
    at.innerHTML = '<div class="empty">Aucun objectif en cours</div>';
  } else {
    at.innerHTML = active.slice(0, 3).map(c => {
      const rest = Number(c.goal) - Number(c.current);
      const pct = (Number(c.current) / Number(c.goal) * 100).toFixed(0);
      const isMoney = (c.goal_type || 'money') === 'money';
      const unit = c.unit || 'FCFA';
      const restStr = isMoney ? fmt(rest) : Math.round(rest) + ' ' + unit;
      const msg = c.why ? `Rappelle-toi : "${escH(c.why)}"` : `Tu es à ${pct}%.`;
      return `<div class="insight bad"><div class="title">🛑 ${escH(c.name)} : encore ${restStr}</div><div>${msg}</div></div>`;
    }).join('');
  }
}

// ============================================================
// MODULE PHOTO - CLIENTS
// ============================================================
function openClientModal(id){
  editingClientId = id || null;
  const c = id ? clients.find(x => x.id === id) : null;

  document.getElementById('clientModalTitle').textContent = c ? 'Modifier' : 'Nouveau client';
  document.getElementById('clientName').value = c?.name || '';
  document.getElementById('clientPhone').value = c?.phone || '';
  document.getElementById('clientEmail').value = c?.email || '';
  document.getElementById('clientCity').value = c?.city || '';
  document.getElementById('clientNotes').value = c?.notes || '';

  // 🆕 Remplir les cases de catégories
  const existingCats = Array.isArray(c?.categories) ? c.categories : [];
  document.querySelectorAll('.client-cat').forEach(cb => {
    cb.checked = existingCats.includes(cb.value);
  });

  // 🆕 Champ catégorie perso (si une catégorie n'est pas dans la liste)
  const knownCats = ['VIP','Fidèle','Nouveau','Inactif','Mariage','Corporate','Portrait','Événement','Studio','Extérieur','Famille','Baptême','Scolaire','Autre'];
  const customCats = existingCats.filter(cat => !knownCats.includes(cat));
  const customInput = document.getElementById('clientCustomCategory');
  if(customInput) customInput.value = customCats.join(', ');

  document.getElementById('clientModalBg').classList.add('show');
}

function closeClientModal(){
  document.getElementById('clientModalBg').classList.remove('show');
  editingClientId = null;
}

async function saveClient(){
  const name = document.getElementById('clientName').value.trim();
  if(!name){ alert("Nom requis"); return; }

  // 🆕 Récupérer les catégories cochées
  const checkedCats = [];
  document.querySelectorAll('.client-cat:checked').forEach(cb => {
    checkedCats.push(cb.value);
  });

  // 🆕 Ajouter la catégorie perso si présente
  const customInput = document.getElementById('clientCustomCategory');
  if(customInput){
    const customRaw = customInput.value.trim();
    if(customRaw){
      const customs = customRaw.split(',').map(s => s.trim()).filter(Boolean);
      customs.forEach(c => {
        if(!checkedCats.includes(c)) checkedCats.push(c);
      });
    }
  }

  const data = {
    name,
    phone: document.getElementById('clientPhone').value.trim(),
    email: document.getElementById('clientEmail').value.trim(),
    city: document.getElementById('clientCity').value.trim(),
    notes: document.getElementById('clientNotes').value.trim(),
    categories: checkedCats
  };

  if(editingClientId){
    const result = await dbUpdate('clients', editingClientId, data);
    if(!result) return;
    const idx = clients.findIndex(c => c.id === editingClientId);
    clients[idx] = result;
  } else {
    const result = await dbInsert('clients', data);
    if(!result) return;
    clients.unshift(result);
  }
  closeClientModal();
  refreshAll();
}

async function delClient(id){
  if(!await agConfirm("Supprimer ce client ?")) return;
  const ok = await dbDelete('clients', id);
  if(!ok) return;
  clients = clients.filter(c => c.id !== id);

  // 🆕 CORRECTION : on détachait le client seulement en mémoire (ça revenait
  // au rechargement de la page). On enregistre maintenant aussi dans Supabase.
  const seancesLiees = shoots.filter(s => s.client_id === id);
  for(const s of seancesLiees){
    const upd = await dbUpdate('shoots', s.id, { client_id: null });
    if(upd) s.client_id = null;
  }

  refreshAll();
}

function renderClients(){
  const el = document.getElementById('clientsList');
  if(!el) return;
  if(clients.length === 0){ el.innerHTML = '<div class="empty">Aucun client</div>'; return; }

  // Filtre par catégorie
  const catFilter = document.getElementById('clientFilterCategory')?.value || 'all';
  const searchEl = document.getElementById('clientSearch');
  const search = (searchEl?.value || '').trim().toLowerCase();

  let filtered = clients.filter(c => {
    if(catFilter !== 'all'){
      const cats = Array.isArray(c.categories) ? c.categories : [];
      if(!cats.includes(catFilter)) return false;
    }
    if(search){
      const haystack = [c.name, c.phone, c.email, c.city, c.notes].filter(Boolean).join(' ').toLowerCase();
      if(!haystack.includes(search)) return false;
    }
    return true;
  });

  if(filtered.length === 0){
    el.innerHTML = '<div class="empty">Aucun client ne correspond</div>';
    return;
  }

  // Compter pour le résumé
  const totalClients = clients.length;
  const affiches = filtered.length;

  el.innerHTML = `
    <div style="font-size:12px;color:var(--muted);text-align:center;margin-bottom:10px">
      ${affiches} client${affiches > 1 ? 's' : ''} affiché${affiches > 1 ? 's' : ''} sur ${totalClients}
    </div>
  ` + filtered.map(c => {
    const cats = Array.isArray(c.categories) ? c.categories : [];
    const catHtml = cats.length > 0
      ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:8px">
          ${cats.map(cat => `<span style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 20%,transparent),color-mix(in srgb,var(--accent-2) 12%,transparent));color:var(--accent-2);padding:3px 8px;border-radius:10px;font-size:11px;font-weight:700">🏷️ ${escH(cat)}</span>`).join('')}
        </div>`
      : '';

      // Calcul des infos date/heure
    const dateAjout = c.created_at 
      ? new Date(c.created_at).toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'})
      : 'Date inconnue';
    
    // Séances de ce client
    const clientShoots = shoots.filter(s => s.client_id === c.id);
    const nombreSeances = clientShoots.length;
    const totalEncaisse = clientShoots.reduce((sum, s) => sum + Number(s.montant_recu || 0), 0);
    
    // Dernière séance
    let derniereSeance = 'Aucune séance';
    if(clientShoots.length > 0){
      const sorted = [...clientShoots].sort((a,b) => (b.date || '').localeCompare(a.date || ''));
      if(sorted[0]?.date){
        derniereSeance = new Date(sorted[0].date).toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});
      }
    }

    return `<div class="item-card">
      <div class="head"><div class="name">👤 ${escH(c.name)}</div></div>
      ${c.phone ? `<div class="amt"><span>📞 ${escH(c.phone)}</span></div>` : ''}
      ${c.email ? `<div class="amt"><span>✉️ ${escH(c.email)}</span></div>` : ''}
      ${c.city ? `<div class="amt"><span>📍 ${escH(c.city)}</span></div>` : ''}
      ${c.notes ? `<div style="font-size:12px;color:var(--muted);margin-top:6px">${escH(c.notes)}</div>` : ''}
      ${catHtml}
      
      <div style="background:var(--card);border-radius:10px;padding:10px 12px;margin-top:10px;border:1px solid var(--border)">
        <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:11px">
          <span style="color:var(--muted)">📅 Ajouté le</span>
          <span style="font-weight:600;text-align:right;font-size:11px">${dateAjout}</span>
        </div>
        ${nombreSeances > 0 ? `
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:11px">
            <span style="color:var(--muted)">📸 Séances</span>
            <span style="font-weight:600">${nombreSeances}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:11px">
            <span style="color:var(--muted)">💰 Encaissé</span>
            <span style="font-weight:600;color:var(--green)">${fmt(totalEncaisse)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:11px">
            <span style="color:var(--muted)">📅 Dernière</span>
            <span style="font-weight:600;text-align:right;font-size:11px">${derniereSeance}</span>
          </div>
        ` : ''}
      </div>
      
      <div class="actions" style="display:flex;gap:6px;margin-top:8px">
        <button class="btn-ghost" style="margin:0;padding:6px" onclick="openClientModal(${c.id})">Modifier</button>
        <button class="btn-ghost" style="margin:0;padding:6px" onclick="delClient(${c.id})">×</button>
      </div>
    </div>`;
  }).join('');
}

// ============================================================
// Voir les règles de répartition
// ============================================================
function ouvrirGuideRegles(){
  const existing = document.getElementById('reglesModal');
  if(existing) existing.remove();

  const rows = Object.entries(REGLES_REPARTITION)
    .filter(([k]) => k !== 'default')
    .map(([key, r]) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
        <div>
          <div style="font-weight:700;font-size:14px">${r.icon} ${r.label}</div>
          <div style="font-size:11px;color:var(--muted)">Répartition conseillée</div>
        </div>
        <div style="text-align:right;font-size:12px">
          <div style="color:var(--green);font-weight:700">💰 ${r.epargne}%</div>
          <div style="color:var(--yellow);font-weight:700">🏠 ${r.charges}%</div>
          <div style="color:var(--accent);font-weight:700">🎉 ${r.libre}%</div>
        </div>
      </div>
    `).join('');

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'reglesModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>🧠 Mes règles de répartition</h3>
        <button class="close" onclick="document.getElementById('reglesModal').remove()">×</button>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 12%,transparent),color-mix(in srgb,var(--accent-2) 6%,transparent));border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;color:var(--text);line-height:1.5">
        💡 Quand tu reçois un paiement, l'app te suggère une répartition automatique selon le type de prestation.
      </div>

      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:16px">
        ${rows}
      </div>

      <div style="font-size:12px;color:var(--muted);text-align:center;line-height:1.5">
        Ces règles sont des <strong>suggestions</strong>. Tu restes libre d'appliquer ou non.
      </div>

      <button class="btn-ghost" style="margin-top:16px;width:100%" onclick="document.getElementById('reglesModal').remove()">Fermer</button>
    </div>
  `;
  document.body.appendChild(modal);
}
// ============================================================
// RÉPARTITION D'UNE SÉANCE (Manuel / Auto + 3 options)
// ============================================================
function ouvrirRepartitionSeance(shootId){
  const s = shoots.find(x => x.id === shootId);
  if(!s){ alert('Séance introuvable'); return; }

  const recu = Number(s.montant_recu || 0);
  const reparti = Number(s.montant_reparti || 0);
  const disponible = disponibleSeance(s);
  const netEncaisse = disponible + reparti;

  if(disponible <= 0){
    alert('Rien à répartir sur cette séance.');
    return;
  }

  const existing = document.getElementById('repartitionModal');
  if(existing) existing.remove();

  // Seulement les vrais coffres d'argent (pas les objectifs sans argent ou en quantité)
  const activeGoals = coffres.filter(agIsCoffre);
  // Compte d'où part l'argent : celui du dernier paiement de la séance
  const comptes = (typeof agActiveAccounts === 'function') ? agActiveAccounts() : [];
  const dernierPaiement = txs.find(t => t.type === 'revenu' && t.shoot_id === s.id && !t.cancelled && t.account_id);
  const compteInit = dernierPaiement ? dernierPaiement.account_id : (comptes[0] && comptes[0].id);
  const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
  const clientName = client ? client.name : '';

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'repartitionModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>💰 Répartir l'argent</h3>
        <button class="close" onclick="fermerRepartition()">×</button>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 12%,transparent),color-mix(in srgb,var(--green) 8%,transparent));border-radius:14px;padding:16px;margin-bottom:16px">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Séance</div>
        <div style="font-weight:700;font-size:15px;margin-bottom:10px">📸 ${escH(s.type)}${clientName ? ' · ' + escH(clientName) : ''}</div>
        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px">
          <span style="color:var(--muted)">Reçu moins charges</span>
          <span style="font-weight:700">${fmt(netEncaisse)}</span>
        </div>
        ${reparti > 0 ? `
          <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px">
            <span style="color:var(--muted)">Déjà réparti</span>
            <span style="color:var(--accent);font-weight:700">${fmt(reparti)}</span>
          </div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;padding:10px 0 0;border-top:1px solid var(--border);margin-top:6px">
          <span style="font-weight:700;font-size:14px">🎯 Disponible</span>
          <span style="font-weight:800;font-size:18px;color:var(--green)">${fmt(disponible)}</span>
        </div>
      </div>

      <label>Mode de répartition</label>
      <div class="type-toggle" style="margin-bottom:14px">
        <button type="button" id="repModeManuel" class="active" onclick="setRepartMode('manuel')">✋ Manuel</button>
        <button type="button" id="repModeAuto" onclick="setRepartMode('auto')">🤖 Automatique</button>
      </div>

      <div id="repAutoInfo" style="display:none;background:linear-gradient(135deg,color-mix(in srgb,var(--gold) 12%,transparent),color-mix(in srgb,var(--gold) 4%,transparent));border:1px solid color-mix(in srgb,var(--gold) 25%,transparent);border-radius:12px;padding:12px;margin-bottom:14px;font-size:12px;color:var(--gold-soft);line-height:1.5">
        🤖 L'IA va te proposer une répartition basée sur tes habitudes et tes objectifs. Tu pourras la modifier avant de valider.
      </div>

      <label>Destination</label>
      <div style="display:grid;gap:8px;margin-bottom:14px">
        <button type="button" id="repDest1" class="active" onclick="setRepartDest(1)" style="background:var(--card2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;text-align:left;cursor:pointer;font-family:inherit;color:var(--text);width:100%">
          <div style="font-weight:700;font-size:13px;margin-bottom:2px">🎯 Objectif existant</div>
          <div style="font-size:11px;color:var(--muted)">Alimenter un coffre que tu as déjà créé</div>
        </button>
        <button type="button" id="repDest2" onclick="setRepartDest(2)" style="background:var(--card2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;text-align:left;cursor:pointer;font-family:inherit;color:var(--text);width:100%">
          <div style="font-weight:700;font-size:13px;margin-bottom:2px">➕ Nouvel objectif</div>
          <div style="font-size:11px;color:var(--muted)">Créer un nouveau coffre et l'alimenter</div>
        </button>
        <button type="button" id="repDest3" onclick="setRepartDest(3)" style="background:var(--card2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;text-align:left;cursor:pointer;font-family:inherit;color:var(--text);width:100%">
          <div style="font-weight:700;font-size:13px;margin-bottom:2px">💼 Épargne libre</div>
          <div style="font-size:11px;color:var(--muted)">Mettre de côté sans objectif précis</div>
        </button>
      </div>

      <div id="repDest1Box">
        <label>Choisis l'objectif</label>
        <select id="repGoalId">
          ${activeGoals.length === 0
            ? '<option value="">Aucun coffre</option>'
            : activeGoals.map(c => {
                const info = Number(c.goal) >= 1e8 ? fmt(c.current) : (Number(c.current) / Number(c.goal) * 100).toFixed(0) + '%';
                return `<option value="${c.id}">${escH(c.emoji || '🎯')} ${escH(c.name)} (${info})</option>`;
              }).join('')
          }
        </select>
      </div>

      <div id="repDest2Box" style="display:none">
        <label>Nom du nouvel objectif</label>
        <input type="text" id="repNewGoalName" placeholder="Ex: Nouveau matériel photo">
        <label>Montant cible (FCFA)</label>
        <input type="number" id="repNewGoalTarget" inputmode="decimal" placeholder="Ex: 500000">
      </div>

      <div id="repDest3Box" style="display:none">
        <div style="background:color-mix(in srgb,var(--accent) 8%,transparent);border-radius:10px;padding:10px;font-size:12px;color:var(--muted);line-height:1.4">
          💼 L'argent ira dans le coffre "Épargne libre" (créé tout seul s'il n'existe pas).
        </div>
      </div>

      <label style="margin-top:14px">Depuis quel compte ?</label>
      ${comptes.length
        ? `<select id="repCompte">${comptes.map(a => `<option value="${a.id}" ${a.id === compteInit ? 'selected' : ''}>${escH(a.name)}</option>`).join('')}</select>`
        : `<div style="font-size:12px;color:var(--yellow)">Crée d'abord tes comptes (onglet Argent).</div>`}

      <label style="margin-top:14px">Montant à répartir (FCFA)</label>
      <input type="number" id="repAmount" inputmode="decimal" value="${disponible}" placeholder="0" style="font-size:20px;font-weight:700;text-align:center;color:var(--green)">

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px">
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="document.getElementById('repAmount').value=${Math.round(disponible*0.25)}">25%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="document.getElementById('repAmount').value=${Math.round(disponible*0.5)}">50%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="document.getElementById('repAmount').value=${Math.round(disponible*0.75)}">75%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px;background:color-mix(in srgb,var(--green) 10%,transparent);color:var(--green);border-color:var(--green)" onclick="document.getElementById('repAmount').value=${disponible}">Tout</button>
      </div>

      <button class="btn-primary" id="repSeanceBtn" style="margin-top:18px;width:100%;background:linear-gradient(135deg,var(--green),#10b981);color:#000;font-weight:800;padding:16px" onclick="validerRepartition(${shootId}, ${disponible})">
        ✅ Valider la répartition
      </button>
      <button class="btn-ghost" style="margin-top:8px;width:100%" onclick="fermerRepartition()">Annuler</button>
    </div>
  `;
  document.body.appendChild(modal);
  window.__repartitionShootId = shootId;
  window.__repartitionDisponible = disponible;
  window.__repartitionMode = 'manuel';
  window.__repartitionDest = 1;
}

function fermerRepartition(){
  const m = document.getElementById('repartitionModal');
  if(m) m.remove();
  window.__repartitionShootId = null;
}

function setRepartMode(mode){
  window.__repartitionMode = mode;
  document.getElementById('repModeManuel').classList.toggle('active', mode === 'manuel');
  document.getElementById('repModeAuto').classList.toggle('active', mode === 'auto');
  document.getElementById('repAutoInfo').style.display = mode === 'auto' ? 'block' : 'none';
}

function setRepartDest(dest){
  window.__repartitionDest = dest;
  for(let i = 1; i <= 3; i++){
    document.getElementById('repDest' + i).classList.toggle('active', i === dest);
    document.getElementById('repDest' + i).style.border = (i === dest) ? '1px solid var(--accent)' : '1px solid var(--border)';
    document.getElementById('repDest' + i).style.background = (i === dest) ? 'linear-gradient(135deg,color-mix(in srgb,var(--accent) 15%,transparent),color-mix(in srgb,var(--accent) 5%,transparent))' : 'var(--card2)';
  }
  document.getElementById('repDest1Box').style.display = dest === 1 ? 'block' : 'none';
  document.getElementById('repDest2Box').style.display = dest === 2 ? 'block' : 'none';
  document.getElementById('repDest3Box').style.display = dest === 3 ? 'block' : 'none';
}

async function validerRepartition(shootId, maxDisponible){
  const btn = document.getElementById('repSeanceBtn');
  if(btn && btn.disabled) return;
  const montant = Math.round(parseFloat(document.getElementById('repAmount').value) || 0);
  if(montant <= 0){ alert('Montant invalide'); return; }
  const s = shoots.find(x => x.id === shootId);
  if(!s) return;
  const dispo = disponibleSeance(s);
  if(montant > Math.min(maxDisponible, dispo)){ alert('Montant supérieur au disponible (' + fmt(dispo) + ')'); return; }
  const accountId = Number(document.getElementById('repCompte')?.value) || null;
  if(!accountId){ alert("Choisis le compte d'où part l'argent."); return; }

  const dest = window.__repartitionDest;
  let goal = null;
  if(dest === 1){
    const goalId = parseInt(document.getElementById('repGoalId').value);
    goal = coffres.find(c => c.id === goalId && agIsCoffre(c));
    if(!goal){ alert('Choisis un coffre'); return; }
  } else if(dest === 2){
    const name = document.getElementById('repNewGoalName').value.trim();
    const target = parseFloat(document.getElementById('repNewGoalTarget').value) || 0;
    if(!name){ alert('Donne un nom au nouvel objectif'); return; }
    if(target <= 1){ alert('Indique un montant cible'); return; }
  }

  if(btn){ btn.disabled = true; btn.style.opacity = '0.5'; btn.textContent = '⏳ En cours...'; }
  try {
    if(dest === 2){
      const name = document.getElementById('repNewGoalName').value.trim();
      const target = parseFloat(document.getElementById('repNewGoalTarget').value) || 0;
      goal = await dbInsert('goals', {
        name, goal: target, current: 0, goal_type: 'money', unit: 'FCFA',
        emoji: getCoffreEmoji(name), why: 'Créé lors d\'une répartition',
        description: null, target_date: null
      });
      if(!goal) return;
      coffres.unshift(goal);
    } else if(dest !== 1){
      goal = await assurerCoffreEpargneLibre();
      if(!goal) return;
    }

    const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
    const tr = await verserDansCoffre({
      goalId: goal.id, amount: montant, accountId, shootId: s.id,
      note: 'Répartition séance ' + s.type + (client ? ' · ' + client.name : '') + ' · ' + goal.name
    });
    if(!tr) return;

    const newReparti = Number(s.montant_reparti || 0) + montant;
    const upd = await dbUpdate('shoots', shootId, { montant_reparti: newReparti, repartition_effectuee: true });
    if(upd){ s.montant_reparti = newReparti; s.repartition_effectuee = true; }

    fermerRepartition();
    refreshAll();
    showToast(`✅ ${fmt(montant)} réparti vers ${goal.name}`);
  } finally {
    if(btn && btn.isConnected){ btn.disabled = false; btn.style.opacity = '1'; btn.textContent = '✅ Valider la répartition'; }
  }
}

// ============================================================
// ANNULER UNE RÉPARTITION
// ============================================================
async function annulerRepartition(shootId, txId, montant, goalId){
  if(!await agConfirm('Annuler cette répartition ?')) return;

  // Supprimer la transaction d'épargne
  const ok = await dbDelete('transactions', txId);
  if(!ok) return;
  txs = txs.filter(t => t.id !== txId);

  // Retirer le montant de l'objectif
  if(goalId){
    const goal = coffres.find(c => c.id === goalId);
    if(goal){
      const newCurrent = Math.max(0, Number(goal.current || 0) - montant);
      const upd = await dbUpdate('goals', goalId, {current: newCurrent});
      if(upd){ goal.current = newCurrent; }
    }
  }

  // Retirer le montant de la séance
  const s = shoots.find(x => x.id === shootId);
  if(s){
    const newReparti = Math.max(0, Number(s.montant_reparti || 0) - montant);
    const upd = await dbUpdate('shoots', shootId, {
      montant_reparti: newReparti,
      repartition_effectuee: newReparti > 0
    });
    if(upd){
      s.montant_reparti = newReparti;
      s.repartition_effectuee = newReparti > 0;
    }
  }

  refreshAll();
  showToast('Répartition annulée');
}

// ============================================================
// MODULE PHOTO - SÉANCES
// ============================================================
const TYPES_FIXES = ['Mariage','Dot','Shooting Studio','Shoot Extérieur','Autre'];
let currentShootFilter = 'all';

function onShootTypeChange(){
  const t = document.getElementById('shootType').value;
  const wrap = document.getElementById('shootCustomTypeWrap');
  if(wrap) wrap.style.display = (t === 'Autre') ? 'block' : 'none';
}

function openShootModal(id){
  editingShootId = id || null;
  const s = id ? shoots.find(x => x.id === id) : null;

  document.getElementById('shootModalTitle').textContent = s ? 'Modifier la séance' : 'Nouvelle séance';

  const sel = document.getElementById('shootClient');
  if(sel){
    sel.innerHTML = '<option value="">-- Choisir --</option>'
      + clients.map(c => `<option value="${c.id}">${escH(c.name)}</option>`).join('')
      + '<option value="__new__" style="color:var(--green);font-weight:700">➕ Créer un nouveau client</option>';
  }

  const newWrap = document.getElementById('shootNewClientWrap');
  if(newWrap) newWrap.style.display = 'none';

  currentShootExpenses = [];
  if(s && s.shoot_expenses && Array.isArray(s.shoot_expenses)){
    currentShootExpenses = JSON.parse(JSON.stringify(s.shoot_expenses));
  }

  if(s){
    if(sel) sel.value = s.client_id || '';
    const savedType = s.type || 'Mariage';
    if(TYPES_FIXES.includes(savedType)){
      document.getElementById('shootType').value = savedType;
      document.getElementById('shootCustomType').value = '';
    } else {
      document.getElementById('shootType').value = 'Autre';
      document.getElementById('shootCustomType').value = savedType;
    }
    document.getElementById('shootLocation').value = s.location || '';
    document.getElementById('shootPhotoCount').value = s.photo_count || '';
    document.getElementById('shootDate').value = s.date ? new Date(s.date).toISOString().slice(0,16) : '';
    document.getElementById('shootPrice').value = s.price || '';
    document.getElementById('shootPay').value = s.payment || 'impaye';
    document.getElementById('shootNotes').value = s.notes || '';
  } else {
    if(sel) sel.value = '';
    document.getElementById('shootType').value = 'Mariage';
    document.getElementById('shootCustomType').value = '';
    document.getElementById('shootLocation').value = '';
    document.getElementById('shootPhotoCount').value = '';
    document.getElementById('shootDate').value = new Date().toISOString().slice(0,16);
    document.getElementById('shootPrice').value = '';
    document.getElementById('shootPay').value = 'impaye';
    document.getElementById('shootNotes').value = '';
  }

  onShootTypeChange();
  renderShootExpenses();
  document.getElementById('shootModalBg').classList.add('show');
  if(typeof svShootAlert === 'function') svShootAlert();
}

function closeShootModal(){
  document.getElementById('shootModalBg').classList.remove('show');
  editingShootId = null;
  currentShootExpenses = [];
}

// Statut d'une seance selon sa date : avant le jour = planifie, le jour meme = encours, apres = shoote
function statutSeanceSelonDate(date){
  const d = new Date(date);
  if(isNaN(d)) return 'planifie';
  const today = new Date(); today.setHours(0,0,0,0);
  d.setHours(0,0,0,0);
  const dayAfter = new Date(d); dayAfter.setDate(dayAfter.getDate() + 1);
  if(today >= dayAfter) return 'shoote';
  if(today.getTime() === d.getTime()) return 'encours';
  return 'planifie';
}

async function saveShoot(){
  let clientId = document.getElementById('shootClient').value;
  let type = document.getElementById('shootType').value;
  const location = document.getElementById('shootLocation').value.trim();
  const photo_count = parseInt(document.getElementById('shootPhotoCount').value) || 0;
  const date = document.getElementById('shootDate').value;
  const price = parseFloat(document.getElementById('shootPrice').value) || 0;
  const payment = document.getElementById('shootPay').value;
  const notes = document.getElementById('shootNotes').value.trim();

  if(!date){ alert("Date requise"); return; }

  // 🆕 Alerte si une autre séance (non annulée) est prévue à moins de 3h de celle-ci
  const FENETRE_CONFLIT_MS = 3 * 60 * 60 * 1000;
  const dateMsConflit = new Date(date).getTime();
  if(!isNaN(dateMsConflit)){
    const conflit = shoots.find(s => {
      if(editingShootId && s.id === editingShootId) return false;
      if(s.status === 'annule') return false;
      if(!s.date) return false;
      const sMs = new Date(s.date).getTime();
      if(isNaN(sMs)) return false;
      return Math.abs(sMs - dateMsConflit) < FENETRE_CONFLIT_MS;
    });
    if(conflit){
      const conflitClient = conflit.client_id ? clients.find(c => c.id === conflit.client_id) : null;
      const conflitDate = new Date(conflit.date).toLocaleString('fr-FR', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'});
      const conflitTxt = `⚠️ Tu as déjà une séance prévue à moins de 3h de cette heure-là :\n${conflit.type}${conflitClient ? ' · ' + conflitClient.name : ''} — ${conflitDate}\n\nEnregistrer quand même ?`;
      if(!await agConfirm(conflitTxt)) return;
    }
  }

  if(type === 'Autre'){
    const custom = document.getElementById('shootCustomType').value.trim();
    if(custom) type = custom;
  }

  // "Créer un nouveau client" choisi et un nom tapé, mais le client pas encore créé : on le crée maintenant
  if(clientId === '__new__'){
    const nomTape = (document.getElementById('shootNewClientName')?.value || '').trim();
    if(nomTape){
      await sauverNouveauClientShoot();
      clientId = document.getElementById('shootClient').value;
      if(!clientId || clientId === '__new__') return;   // la création a échoué : on ne perd pas la séance
    }
  }

  const clientObj = clientId && clientId !== '__new__' ? clients.find(c => c.id === parseInt(clientId)) : null;
  const clientName = clientObj ? clientObj.name : '';

  // Une charge "Autre" doit avoir un nom
  const autreSansNom = (currentShootExpenses || []).findIndex(e => e && e.type === 'Autre' && Number(e.amount) > 0 && !String(e.customLabel || '').trim());
  if(autreSansNom >= 0){
    alert('Tu as choisi "Autre" pour une charge : écris son nom (ex : Tenue, Décor, Impression).');
    document.getElementById('chargeLabel' + autreSansNom)?.focus();
    return;
  }

  // On garde tout ce qui est attaché à chaque charge (couvert, tx_ids, déjà payée, compte)
  const shoot_expenses = currentShootExpenses
    .filter(e => e && e.amount && Number(e.amount) > 0)
    .map(e => {
      const o = {
        type: e.type,
        amount: Number(e.amount),
        deja_paye: !!e.deja_paye,
        couvert: chargeCouvert(e),
        couvert_hors_app: Math.min(chargeCouvert(e), Number(e.couvert_hors_app) || 0),
        tx_ids: Array.isArray(e.tx_ids) ? e.tx_ids.slice() : [],
        account_id: e.account_id ? Number(e.account_id) : null
      };
      if(e.personne_id) o.personne_id = Number(e.personne_id);   // charge liee a une personne de l'equipe (equipe.js)
      if(e.type === 'Autre' && String(e.customLabel || '').trim()) o.customLabel = String(e.customLabel).trim();
      else if(e.type !== 'Autre' && e.customLabel) o.customLabel = e.customLabel;
      return o;
    });
  if(shoot_expenses.some(e => e.deja_paye && !e.account_id)){
    alert("Choisis avec quel compte tu as payé la charge (onglet Argent pour créer tes comptes).");
    return;
  }

  // 🆕 CORRECTION : le statut "payé/impayé" venait uniquement du menu déroulant,
  // qui pouvait rester sur une vieille valeur si le prix était modifié après coup
  // (ex: prix augmenté sans toucher au statut). On le recalcule à partir du
  // montant déjà reçu, sauf à la création où il n'y a encore rien reçu.
  const recuExistant = editingShootId
    ? Number((shoots.find(s => s.id === editingShootId) || {}).montant_recu || 0)
    : 0;
  const paymentCalcule = (recuExistant > 0 && recuExistant >= price) ? 'paye' : 'impaye';

  const data = {
    client_id: clientId && clientId !== '__new__' ? parseInt(clientId) : null,
    type, location, photo_count, date, price, payment: paymentCalcule, notes,
    shoot_expenses
  };
  // Seance collaboration et equipe sur la seance (equipe.js) : une collab n'a pas de prix
  if(typeof eqShootPatch === 'function'){ try { Object.assign(data, eqShootPatch(editingShootId)); } catch(e){ console.warn('eqShootPatch', e); } }

  // Statut recalculé selon la (nouvelle) date, sauf pour une séance annulée
  const ancienne = editingShootId ? shoots.find(s => s.id === editingShootId) : null;
  if(!ancienne || ancienne.status !== 'annule'){
    const nouveauStatut = statutSeanceSelonDate(date);
    if(!ancienne || ancienne.status !== nouveauStatut){
      data.status = nouveauStatut;
      data.status_updated_at = new Date().toISOString();
    }
  }

  // Anciennes charges : pour savoir quelles transactions ont été retirées du formulaire
  const oldExpenses = editingShootId
    ? JSON.parse(JSON.stringify((shoots.find(s => s.id === editingShootId)?.shoot_expenses) || []))
    : [];

  let savedShoot = null;
  if(editingShootId){
    const result = await dbUpdate('shoots', editingShootId, data);
    if(!result) return;
    const idx = shoots.findIndex(s => s.id === editingShootId);
    shoots[idx] = result;
    savedShoot = result;
  } else {
    const result = await dbInsert('shoots', data);
    if(!result) return;
    shoots.unshift(result);
    savedShoot = result;
  }

  if(savedShoot){
    const shootLabel = type + (clientName ? ' · ' + clientName : '');
    const changed = await synchroniserChargesSeance(savedShoot, oldExpenses, shoot_expenses, shootLabel);
    if(changed){
      const upd = await dbUpdate('shoots', savedShoot.id, { shoot_expenses });
      if(upd){ const i = shoots.findIndex(x => x.id === savedShoot.id); if(i >= 0) shoots[i] = upd; }
    }
  }

  closeShootModal();
  refreshAll();
  return savedShoot;
}

// Annule (sans supprimer) une liste de transactions. Renvoie le nombre annulé.
async function annulerTransactionsIds(ids){
  let n = 0;
  for(const id of ids){
    const t = txs.find(x => x.id === id);
    if(!t || t.cancelled) continue;
    const r = await dbUpdate('transactions', id, { cancelled: true, cancelled_at: new Date().toISOString() });
    if(r){ const i = txs.findIndex(x => x.id === id); if(i >= 0) txs[i] = r; n++; }
  }
  return n;
}

// Met les transactions des charges en accord avec le formulaire.
// "expenses" est modifié sur place (tx_ids, couvert). Renvoie true si quelque chose a changé.
async function synchroniserChargesSeance(shoot, oldExpenses, expenses, shootLabel){
  let changed = false;
  let nbAnnulees = 0;

  // 1. Charges retirées du formulaire : on annule leurs transactions
  const gardes = new Set(expenses.flatMap(e => e.tx_ids || []));
  const retires = (oldExpenses || []).flatMap(e => Array.isArray(e.tx_ids) ? e.tx_ids : []).filter(id => !gardes.has(id));
  if(retires.length) nbAnnulees += await annulerTransactionsIds(retires);

  for(const e of expenses){
    const liees = chargeTxs(e);
    const dePaiement = liees.filter(estTxDePaiement);           // créées par un paiement client
    const deMaPoche = liees.filter(t => !estTxDePaiement(t));   // "déjà payée de ma poche"
    const payeParClient = dePaiement.filter(t => !t.cancelled).reduce((a, t) => a + Number(t.amount || 0), 0);

    if(e.deja_paye){
      const besoin = Math.max(0, chargeMontant(e) - payeParClient);
      const actives = deMaPoche.filter(t => !t.cancelled);
      // ids de "ma poche" (un id introuvable compte aussi : on ne recrée jamais une dépense déjà notée)
      const idsPoche = (e.tx_ids || []).filter(id => { const t = txs.find(x => x.id === id); return !t || !estTxDePaiement(t); });
      if(idsPoche.length === 0){
        // 2. Charge (devenue) déjà payée sans transaction : on crée la dépense
        if(besoin > 0){
          const tx = await dbInsert('transactions', {
            _agRaw: true,
            type: 'depense', category: 'Business', amount: besoin,
            note: chargeLabel(e) + ' · ' + shootLabel,
            date: todayStr(), payment_method: 'Interne',
            account_id: e.account_id, shoot_id: shoot.id
          });
          if(tx){ txs.unshift(tx); e.tx_ids = [...(e.tx_ids || []), tx.id]; changed = true; }
        }
      } else if(actives.length){
        // Montant ou compte modifié : on corrige la dépense existante
        const t = actives[0];
        if(besoin <= 0){
          nbAnnulees += await annulerTransactionsIds(actives.map(x => x.id));
        } else if(Number(t.amount) !== besoin || (e.account_id && t.account_id !== e.account_id)){
          const r = await dbUpdate('transactions', t.id, { amount: besoin, account_id: e.account_id || t.account_id });
          if(r){ const i = txs.findIndex(x => x.id === t.id); if(i >= 0) txs[i] = r; }
        }
      }
    } else if(deMaPoche.length){
      // 3. "Déjà payée" désactivé : on annule la dépense de ma poche et on l'enlève de la charge
      nbAnnulees += await annulerTransactionsIds(deMaPoche.map(t => t.id));
      const ids = new Set(deMaPoche.map(t => t.id));
      e.tx_ids = (e.tx_ids || []).filter(id => !ids.has(id));
      // Ce qui reste "couvert" = ce que les paiements du client ont vraiment payé
      e.couvert = Math.min(chargeMontant(e), payeParClient + (Number(e.couvert_hors_app) || 0));
      changed = true;
    }
  }

  if(nbAnnulees > 0){
    showToast(`${nbAnnulees} dépense${nbAnnulees > 1 ? 's' : ''} de charge annulée${nbAnnulees > 1 ? 's' : ''} (visible${nbAnnulees > 1 ? 's' : ''} barrée${nbAnnulees > 1 ? 's' : ''} dans l'historique)`);
  }
  return changed;
}

async function delShoot(id){
  const s = shoots.find(x => x.id === id);

  // 🆕 Avertissement si la séance a de l'argent lié (reçu et/ou réparti) :
  // supprimer la séance ne supprime pas les transactions déjà créées dans
  // l'historique, qui resteraient alors "orphelines" (liées à rien).
  if(s){
    const recu = Number(s.montant_recu || 0);
    const reparti = Number(s.montant_reparti || 0);
    const charges = (s.shoot_expenses || []).reduce((sum, e) => sum + Number(e.amount || 0), 0);
    if(recu > 0 || reparti > 0 || charges > 0){
      const avertissement = `⚠️ Cette séance a de l'argent lié :\n` +
        (recu > 0 ? `• Reçu : ${fmt(recu)}\n` : '') +
        (reparti > 0 ? `• Réparti : ${fmt(reparti)}\n` : '') +
        (charges > 0 ? `• Charges : ${fmt(charges)}\n` : '') +
        `\nSupprimer la séance NE supprime PAS ces transactions dans ton historique — elles resteront, mais plus liées à aucune séance.\n\nSupprimer quand même ?`;
      if(!await agConfirm(avertissement)) return;
    } else {
      if(!await agConfirm("Supprimer ?")) return;
    }
  } else {
    if(!await agConfirm("Supprimer ?")) return;
  }

  const ok = await dbDelete('shoots', id);
  if(!ok) return;
  shoots = shoots.filter(s => s.id !== id);
  refreshAll();
}

// ============================================================
// PAIEMENT REÇU D'UNE SÉANCE
// ============================================================
function openPaiementSeance(shootId, opts){
  opts = opts || {};
  const s = shoots.find(x => x.id === shootId);
  if(!s){ alert('Séance introuvable'); return; }

  const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
  const clientName = client ? client.name : '';

  const prix = Number(s.price || 0);
  const recu = Number(s.montant_recu || 0);
  const resteAPayer = Math.max(0, prix - recu);

  if(prix <= 0){
    alert('Cette séance n\'a pas de prix défini.');
    return;
  }

  if(resteAPayer <= 0){
    alert(`Cette séance est déjà entièrement payée.\n\nPrix : ${fmt(prix)}\nReçu : ${fmt(recu)}`);
    return;
  }

  const existing = document.getElementById('paiementSeanceModal');
  if(existing) existing.remove();

  const X = chargesResteTotal(s);
  const detailX = chargesListe(s).filter(e => chargeReste(e) > 0)
    .map(e => `${escH(chargeLabel(e))} ${fmt(chargeReste(e))}${e.deja_paye ? ' (déjà payée)' : ''}`).join(' · ');
  const montantInit = opts.montant ? Math.min(Number(opts.montant), resteAPayer) : resteAPayer;
  const methodInit = opts.method || 'Wave';
  const comptes = (typeof agActiveAccounts === 'function') ? agActiveAccounts() : [];
  const compteInit = opts.accountId || (typeof agGuessAccount === 'function' && comptes.length ? agGuessAccount(methodInit) : null);
  const methodes = [['Wave', '💙 Wave'], ['Espèces', '💵 Espèces'], ['Orange Money', '🟠 Orange Money'], ['MTN Money', '🟡 MTN Money'], ['Moov Money', '🔵 Moov Money'], ['Virement bancaire', '🏦 Virement'], ['Chèque', '📝 Chèque']];
  if(!methodes.some(m => m[0] === methodInit)) methodes.push([methodInit, methodInit]);
  const ligne = (lbl, val, style) => `<div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px"><span style="color:var(--muted)">${lbl}</span><span style="font-weight:700;${style || ''}">${val}</span></div>`;

  window.__paiementSeance = { shootId, X, resteAPayer, chargesManuel: false, linkId: opts.linkId || null };

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'paiementSeanceModal';
  modal.onclick = e => { if(e.target === modal) fermerPaiementSeance(); };
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>💰 Paiement reçu</h3>
        <button class="close" onclick="fermerPaiementSeance()">×</button>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 12%,transparent),color-mix(in srgb,var(--accent) 6%,transparent));border-radius:14px;padding:14px;margin-bottom:16px">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Séance</div>
        <div style="font-weight:700;font-size:15px;margin-bottom:10px">📸 ${escH(s.type)}${clientName ? ' · ' + escH(clientName) : ''}</div>
        ${ligne('Prix client', fmt(prix))}
        ${ligne('Déjà reçu', fmt(recu), 'color:var(--green)')}
        <div style="display:flex;justify-content:space-between;padding:10px 0 0;border-top:1px solid var(--border);margin-top:6px">
          <span style="font-weight:700;font-size:14px">Reste à payer</span>
          <span style="font-weight:800;font-size:18px;color:var(--yellow)">${fmt(resteAPayer)}</span>
        </div>
        ${X > 0 ? `<div style="font-size:12px;color:var(--yellow);margin-top:10px;line-height:1.5">Charges encore à couvrir : <b>${fmt(X)}</b><br><span style="color:var(--muted)">${detailX}</span></div>` : ''}
      </div>

      <label>Combien as-tu reçu ? (FCFA)</label>
      <input type="number" id="paiementMontant" inputmode="decimal" value="${montantInit}" placeholder="0" oninput="paiementSeanceMaj()" style="font-size:20px;font-weight:700;text-align:center;color:var(--green)">

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px">
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="paiementSeanceMontant(${Math.min(resteAPayer, Math.round(prix*0.3))})">30%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="paiementSeanceMontant(${Math.min(resteAPayer, Math.round(prix*0.5))})">50%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="paiementSeanceMontant(${Math.min(resteAPayer, Math.round(prix*0.7))})">70%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px;background:color-mix(in srgb,var(--green) 10%,transparent);color:var(--green);border-color:var(--green)" onclick="paiementSeanceMontant(${resteAPayer})">Solde</button>
      </div>

      ${X > 0 ? `
        <label style="margin-top:16px">Pour les charges (FCFA)</label>
        <input type="number" id="paiementCharges" inputmode="decimal" min="0" placeholder="0" oninput="window.__paiementSeance.chargesManuel=true;paiementSeanceMaj()" style="font-weight:700;text-align:center">
        <div style="font-size:11px;color:var(--muted);margin-top:4px">La part de ce paiement qui sert à payer les charges (entre 0 et <span id="paiementChargesMax">0</span>).</div>
      ` : ''}

      <div style="display:flex;justify-content:space-between;align-items:center;background:var(--card2);border-radius:12px;padding:12px 14px;margin-top:14px">
        <span style="font-weight:700;font-size:13px">À répartir dans les coffres</span>
        <span id="paiementARepartir" style="font-weight:800;font-size:16px;color:var(--green)">0</span>
      </div>

      <label style="margin-top:16px">Mode de paiement</label>
      <select id="paiementMethod" onchange="paiementSeanceMethode()">
        ${methodes.map(([v, l]) => `<option value="${v}" ${v === methodInit ? 'selected' : ''}>${l}</option>`).join('')}
      </select>

      <label>Arrive sur quel compte ?</label>
      ${comptes.length
        ? `<select id="paiementCompte">${comptes.map(a => `<option value="${a.id}" ${a.id === compteInit ? 'selected' : ''}>${escH(a.name)}</option>`).join('')}</select>`
        : `<div style="font-size:12px;color:var(--yellow)">Crée d'abord tes comptes (onglet Argent).</div>`}

      <button class="btn-primary" id="paiementValiderBtn" style="margin:0;margin-top:16px;width:100%;background:linear-gradient(135deg,var(--green),#10b981);color:#000;font-weight:800;padding:16px" onclick="validerPaiementSeance(${shootId})">
        Continuer
      </button>
      <button class="btn-ghost" style="margin-top:8px;width:100%" onclick="fermerPaiementSeance()">
        Annuler
      </button>
      <div style="text-align:center;margin-top:12px">
        <a href="#" onclick="event.preventDefault();ouvrirRecuHorsApp(${shootId})" style="font-size:11px;color:var(--muted);text-decoration:underline">Déjà reçu avant, sans répartition</a>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  paiementSeanceMaj();
}
const ouvrirPaiementSeance = openPaiementSeance;

function paiementSeanceMontant(v){
  const el = document.getElementById('paiementMontant');
  if(el){ el.value = v; paiementSeanceMaj(); }
}
function paiementSeanceMethode(){
  const m = document.getElementById('paiementMethod')?.value;
  const sel = document.getElementById('paiementCompte');
  if(sel && typeof agGuessAccount === 'function'){ const id = agGuessAccount(m); if(id) sel.value = id; }
}
// Recalcule "pour les charges" et "à répartir" quand le montant change
function paiementSeanceMaj(){
  const st = window.__paiementSeance; if(!st) return;
  const montant = Math.max(0, parseFloat(document.getElementById('paiementMontant')?.value) || 0);
  const max = Math.min(montant, st.X);
  const chEl = document.getElementById('paiementCharges');
  let pourCharges = 0;
  if(chEl){
    if(!st.chargesManuel) chEl.value = max;
    pourCharges = Math.max(0, parseFloat(chEl.value) || 0);
    chEl.max = max;
    const mx = document.getElementById('paiementChargesMax'); if(mx) mx.textContent = fmt(max);
  }
  const aRep = Math.max(0, montant - Math.min(pourCharges, max));
  const el = document.getElementById('paiementARepartir');
  if(el) el.textContent = fmt(aRep);
  const btn = document.getElementById('paiementValiderBtn');
  if(btn && !btn.dataset.busy) btn.textContent = aRep > 0 ? 'Continuer vers la répartition' : 'Valider le paiement';
}

async function validerPaiementSeance(shootId){
  const btn = document.getElementById('paiementValiderBtn');
  if(btn && btn.dataset.busy) return;
  const s = shoots.find(x => x.id === shootId);
  if(!s){ alert('Séance introuvable'); return; }
  const st = window.__paiementSeance || {};

  const montant = Math.round(parseFloat(document.getElementById('paiementMontant')?.value) || 0);
  const method = document.getElementById('paiementMethod')?.value || 'Wave';
  const accountId = Number(document.getElementById('paiementCompte')?.value) || null;
  const X = chargesResteTotal(s);
  const chEl = document.getElementById('paiementCharges');
  const pourCharges = chEl ? Math.round(parseFloat(chEl.value) || 0) : 0;

  if(!montant || montant <= 0){ alert('Indique un montant valide'); return; }
  const resteAPayer = Math.max(0, Number(s.price || 0) - Number(s.montant_recu || 0));
  if(montant > resteAPayer){
    alert(`Montant trop élevé.\n\nReste à payer : ${fmt(resteAPayer)}\nTu ne peux pas encaisser plus.`);
    return;
  }
  const maxCharges = Math.min(montant, X);
  if(pourCharges < 0 || pourCharges > maxCharges){
    alert(`"Pour les charges" doit être entre 0 et ${fmt(maxCharges)}.`);
    return;
  }
  if(!accountId){ alert("Choisis sur quel compte l'argent arrive (crée tes comptes dans l'onglet Argent)."); return; }

  const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
  const ctx = {
    kind: 'seance', shootId, montant, pourCharges, aRepartir: montant - pourCharges,
    method, accountId, linkId: st.linkId || null,
    label: (s.type || 'Séance') + (client ? ' · ' + client.name : '')
  };

  if(ctx.aRepartir <= 0){
    // Rien pour les coffres : on enregistre tout de suite
    if(btn){ btn.dataset.busy = '1'; btn.disabled = true; btn.textContent = 'Enregistrement...'; }
    try {
      const ok = await enregistrerPaiement(ctx, []);
      if(ok){ fermerPaiementSeance(); refreshAll(); paiementToast(ctx); }
    } finally {
      if(btn){ delete btn.dataset.busy; btn.disabled = false; paiementSeanceMaj(); }
    }
    return;
  }

  // Sinon : répartition 50/30/20 sur la part "à répartir". Rien n'est enregistré avant sa validation.
  fermerPaiementSeance();
  await ouvrirRepartitionPaiement(ctx);
}

function paiementToast(ctx){
  if(ctx.kind !== 'seance') return;
  const s = shoots.find(x => x.id === ctx.shootId);
  if(!s) return;
  const reste = Math.max(0, Number(s.price || 0) - Number(s.montant_recu || 0));
  showToast(reste <= 0 ? `✅ Séance payée intégralement · ${fmt(s.montant_recu)}` : `💰 ${fmt(ctx.montant)} reçu · reste ${fmt(reste)}`);
}

// ============================================================
// REÇU HORS APP (argent reçu avant l'app ou déjà dépensé)
// Aucune transaction : la séance est juste marquée comme payée.
// ============================================================
function statsHorsApp(){
  const ym = new Date().toISOString().slice(0, 7);
  const liste = shoots.filter(s => Number(s.recu_hors_app || 0) > 0);
  const mois = liste.filter(s => String(s.recu_hors_app_at || '').slice(0, 7) === ym);
  const somme = l => l.reduce((a, s) => a + Number(s.recu_hors_app || 0), 0);
  return { liste, total: { n: liste.length, m: somme(liste) }, mois: { n: mois.length, m: somme(mois) } };
}

function ouvrirRecuHorsApp(shootId){
  const s = shoots.find(x => x.id === shootId);
  if(!s) return;
  const reste = Math.max(0, Number(s.price || 0) - Number(s.montant_recu || 0));
  if(reste <= 0){ alert('Cette séance est déjà entièrement payée.'); return; }
  const X = chargesResteTotal(s);
  const st = statsHorsApp();
  const ferme = st.mois.n >= 3;
  // On reprend la somme déjà tapée dans "Paiement reçu" (sinon le reste à payer)
  const tape = Math.round(parseFloat(document.getElementById('paiementMontant')?.value) || 0);
  const montantDepart = (tape > 0 && tape <= reste) ? tape : reste;
  fermerPaiementSeance();
  document.getElementById('recuHorsAppModal')?.remove();

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'recuHorsAppModal';
  modal.onclick = e => { if(e.target === modal) fermerRecuHorsApp(); };
  const li = t => `<li style="margin:4px 0">${t}</li>`;
  modal.innerHTML = `
    <div class="modal" style="border:1px solid var(--yellow)">
      <div class="modal-wrap">
        <h3 style="color:var(--yellow)">⚠️ Reçu sans répartition</h3>
        <button class="close" onclick="fermerRecuHorsApp()">×</button>
      </div>

      <div style="background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.35);border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.5;margin-bottom:12px">
        <b>Ce que ça fait</b><br>
        Le montant indiqué est ajouté au reçu de la séance (elle passe en "payée" si tout est reçu).
        <b>AUCUNE entrée</b> n'est créée dans tes comptes, et <b>rien</b> ne va dans tes coffres.
        ${X > 0 ? `<br>Les charges encore à couvrir (${fmt(X)}) sont marquées payées jusqu'à ce montant, <b>sans créer de dépense</b> (l'argent est déjà parti).` : ''}
      </div>

      <div style="background:rgba(255,107,107,.10);border:1px solid rgba(255,107,107,.35);border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.5;margin-bottom:12px">
        <b style="color:var(--red)">Les risques</b>
        <ul style="margin:6px 0 0 18px;padding:0">
          ${li('tes chiffres (revenus, épargne, salaire) seront plus bas que la réalité ;')}
          ${li('tu ne sais plus où est passé cet argent ;')}
          ${li("si tu le fais souvent, l'app ne reflète plus ta vraie situation et tes objectifs perdent leur sens.")}
        </ul>
      </div>

      <div style="font-size:13px;line-height:1.5;margin-bottom:12px">
        À utiliser <b>seulement</b> pour un argent reçu <b>AVANT</b> d'utiliser l'app, ou déjà dépensé.<br>
        Si l'argent est encore sur ton compte, utilise plutôt <b>"Paiement reçu"</b> normal.
      </div>

      <div style="font-size:12px;color:var(--muted);margin-bottom:12px" id="recuHorsAppCompteur">
        Déjà marquées ainsi : ${st.total.n} séance${st.total.n > 1 ? 's' : ''} au total (${fmt(st.total.m)}), dont ${st.mois.n} ce mois-ci (${fmt(st.mois.m)}).
      </div>
      ${ferme ? `<div style="background:rgba(255,107,107,.15);border:1px solid var(--red);border-radius:12px;padding:10px 12px;font-size:13px;font-weight:700;color:var(--red);margin-bottom:12px">Tu l'as déjà fait ${st.mois.n} fois ce mois-ci. Ce n'est pas normal : enregistre plutôt tes paiements avec "Paiement reçu", sinon l'app ne sert plus à suivre ton argent.</div>` : ''}

      <label>Montant (FCFA)</label>
      <input type="number" id="recuHorsAppMontant" inputmode="decimal" value="${montantDepart}" min="1" max="${reste}" style="font-weight:700;text-align:center">

      <label>Pourquoi ? (obligatoire)</label>
      <input type="text" id="recuHorsAppRaison" placeholder="Ex : payé en espèces avant l'app, déjà dépensé" oninput="recuHorsAppMaj()">

      <label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;cursor:pointer">
        <input type="checkbox" id="recuHorsAppOk" onchange="recuHorsAppMaj()" style="width:auto;margin:0">
        J'ai compris que cet argent ne sera pas compté
      </label>

      <button class="btn-primary" style="margin-top:16px;width:100%" onclick="fermerRecuHorsApp()">Annuler</button>
      <button class="btn-ghost" id="recuHorsAppBtn" disabled style="margin-top:8px;width:100%;color:var(--red);border-color:var(--red);opacity:.4" onclick="confirmerRecuHorsApp(${shootId})">Confirmer sans répartition</button>
    </div>`;
  document.body.appendChild(modal);
}

function fermerRecuHorsApp(){ document.getElementById('recuHorsAppModal')?.remove(); }

function recuHorsAppMaj(){
  const okRaison = (document.getElementById('recuHorsAppRaison')?.value || '').trim().length >= 5;
  const okCase = !!document.getElementById('recuHorsAppOk')?.checked;
  const btn = document.getElementById('recuHorsAppBtn');
  if(btn && !btn.dataset.busy){ btn.disabled = !(okRaison && okCase); btn.style.opacity = btn.disabled ? '.4' : '1'; }
}

async function confirmerRecuHorsApp(shootId){
  const btn = document.getElementById('recuHorsAppBtn');
  if(!btn || btn.disabled || btn.dataset.busy) return;
  const s = shoots.find(x => x.id === shootId);
  if(!s) return;
  const reste = Math.max(0, Number(s.price || 0) - Number(s.montant_recu || 0));
  const montant = Math.round(parseFloat(document.getElementById('recuHorsAppMontant').value) || 0);
  const raison = document.getElementById('recuHorsAppRaison').value.trim();
  if(raison.length < 5){ alert('Écris pourquoi (au moins 5 caractères).'); return; }
  if(!document.getElementById('recuHorsAppOk').checked){ alert('Coche la case pour confirmer que tu as compris.'); return; }
  if(montant <= 0 || montant > reste){ alert(`Le montant doit être entre 1 et ${fmt(reste)}.`); return; }

  // Anciennes séances : l'argent déjà reçu dans l'app couvre d'abord les charges (comme l'ancien calcul)
  const exps = JSON.parse(JSON.stringify(chargesListe(s)));
  if(chargesCouvertTotal(s) === 0 && chargesTotal(s) > 0){
    let budget = Math.max(0, Number(s.montant_recu || 0) - Number(s.recu_hors_app || 0));
    for(const e of exps){ const p = Math.min(budget, chargeReste(e)); if(p > 0){ e.couvert = chargeCouvert(e) + p; budget -= p; } }
  }
  // Puis l'argent hors app couvre ce qui reste, sans créer de dépense
  let reliquat = montant;
  for(const e of exps){
    const p = Math.min(reliquat, chargeReste(e));
    if(p <= 0) continue;
    e.couvert = chargeCouvert(e) + p;
    e.couvert_hors_app = (Number(e.couvert_hors_app) || 0) + p;
    reliquat -= p;
  }

  const now = new Date();
  const nouveauRecu = Number(s.montant_recu || 0) + montant;
  const ligne = `[Reçu hors app le ${now.toLocaleDateString('fr-FR')} : ${new Intl.NumberFormat('fr-FR').format(montant)} F - ${raison}]`;
  const maj = {
    montant_recu: nouveauRecu,
    recu_hors_app: Number(s.recu_hors_app || 0) + montant,
    recu_hors_app_at: now.toISOString(),
    payment: nouveauRecu >= Number(s.price || 0) ? 'paye' : 'impaye',
    notes: (s.notes ? s.notes + '\n' : '') + ligne,
    shoot_expenses: exps
  };
  btn.dataset.busy = '1'; btn.disabled = true; btn.textContent = 'Enregistrement...';
  try {
    const upd = await dbUpdate('shoots', shootId, maj);
    if(!upd) return;
    Object.assign(s, upd);
    fermerRecuHorsApp();
    refreshAll();
    showToast(`Séance notée comme reçue (${fmt(montant)}), sans entrée ni répartition`);
  } finally {
    if(btn.isConnected){ delete btn.dataset.busy; btn.textContent = 'Confirmer sans répartition'; recuHorsAppMaj(); }
  }
}

function voirSeancesHorsApp(){
  const st = statsHorsApp();
  const nom = s => { const c = s.client_id ? clients.find(x => x.id === s.client_id) : null; return c ? c.name : ''; };
  document.getElementById('horsAppListeModal')?.remove();
  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'horsAppListeModal';
  modal.onclick = e => { if(e.target === modal) modal.remove(); };
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap"><h3>Séances payées hors app</h3><button class="close" onclick="document.getElementById('horsAppListeModal').remove()">×</button></div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px">${st.total.n} séance${st.total.n > 1 ? 's' : ''} · ${fmt(st.total.m)} pas comptés dans tes comptes ni tes coffres.</div>
      ${st.liste.map(s => `<div style="display:flex;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid var(--border);font-size:13px">
        <span>📸 ${s.type || 'Séance'}${nom(s) ? ' · ' + nom(s) : ''}<br><span style="font-size:11px;color:var(--muted)">${s.recu_hors_app_at ? new Date(s.recu_hors_app_at).toLocaleDateString('fr-FR') : ''}</span></span>
        <b style="color:var(--yellow)">${fmt(s.recu_hors_app)}</b></div>`).join('')}
    </div>`;
  document.body.appendChild(modal);
}

function fermerPaiementSeance(){
  const m = document.getElementById('paiementSeanceModal');
  if(m) m.remove();
}


function filterShoots(filter, btn){
  currentShootFilter = filter;
  document.querySelectorAll('.shoot-filter-btn').forEach(b => b.classList.remove('active'));
  if(btn) btn.classList.add('active');
  renderShoots();
}

async function updateShootStatuses(){
  const today = new Date();
  today.setHours(0,0,0,0);
  let hasChanges = false;

  for(const s of shoots){
    if(s.status === 'annule' || !s.date) continue;
    // Le statut suit la date (une séance déplacée plus tard redevient "planifiée")
    const st = statutSeanceSelonDate(s.date);
    if(st !== s.status){
      s.status = st;
      s.status_updated_at = new Date().toISOString();
      await dbUpdate('shoots', s.id, {status: st, status_updated_at: s.status_updated_at});
      hasChanges = true;
    }
  }

  if(hasChanges) renderShoots();
}

async function cancelShoot(id){
  const s = shoots.find(x => x.id === id);
  if(!s) return;

  // 🆕 Avertissement si de l'argent a déjà été reçu/réparti sur cette séance :
  // annuler la séance ne touche pas à cet argent (il reste dans ton historique
  // et dans tes coffres), donc Henzo doit savoir que ça ne s'annule pas tout seul.
  const recuAvant = Number(s.montant_recu || 0);
  const repartiAvant = Number(s.montant_reparti || 0);
  if(recuAvant > 0){
    const avertissement = `⚠️ Cette séance a déjà encaissé ${fmt(recuAvant)}` +
      (repartiAvant > 0 ? ` (dont ${fmt(repartiAvant)} déjà réparti dans tes coffres)` : '') +
      `.\n\nAnnuler la séance ne va PAS annuler ce paiement : il restera dans ton historique et tes coffres.\nSi besoin, utilise d'abord "↺ Reset des paiements" sur cette séance.\n\nContinuer l'annulation quand même ?`;
    if(!await agConfirm(avertissement)) return;
  }

  const reason = await agPrompt(`Annuler la séance "${s.type}" ?\n\nRaison (optionnel) :`, '');
  if(reason === null) return;

  const result = await dbUpdate('shoots', id, {
    status: 'annule',
    cancel_reason: reason.trim() || null,
    status_updated_at: new Date().toISOString()
  });
  if(!result) return;

  s.status = 'annule';
  s.cancel_reason = reason.trim() || null;
  refreshAll();
  showToast('Séance annulée');
}

async function reactivateShoot(id){
  const s = shoots.find(x => x.id === id);
  if(!s) return;
  if(!await agConfirm('Réactiver cette séance ?')) return;

  const today = new Date();
  today.setHours(0,0,0,0);
  const shootDate = new Date(s.date);
  shootDate.setHours(0,0,0,0);
  const dayAfter = new Date(shootDate);
  dayAfter.setDate(dayAfter.getDate() + 1);

  let newStatus = 'planifie';
  if(today >= dayAfter) newStatus = 'shoote';
  else if(today.getTime() === shootDate.getTime()) newStatus = 'encours';

  const result = await dbUpdate('shoots', id, {
    status: newStatus,
    cancel_reason: null,
    status_updated_at: new Date().toISOString()
  });
  if(!result) return;

  s.status = newStatus;
  s.cancel_reason = null;
  refreshAll();
  showToast('Séance réactivée');
}

// Notes d'une séance : une ligne par information, le nom de l'information en plus clair (au lieu d'un bloc collé)
function shootNotesHtml(txt){
  return String(txt || '').split(/\r?\n| \| /).map(l => l.trim()).filter(Boolean).map((l, i) => {
    const m = l.match(/^([A-Za-zÀ-ÿ'’ ]{2,34}) : (.+)$/);
    return '<div style="' + (i ? 'margin-top:4px' : '') + '">' + (m ? '<b style="color:var(--text,#fff);font-weight:600">' + escH(m[1]) + ' :</b> ' + escH(m[2]) : escH(l)) + '</div>';
  }).join('');
}
function renderShoots(){
  const el = document.getElementById('shootsList');
  if(!el) return;

  // ---- Stats du haut ----
  const statsEl = document.getElementById('shootStatsRow');
  if(statsEl){
    const planifies = shoots.filter(s => s.status === 'planifie' || s.status === 'encours').length;
    const shootes = shoots.filter(s => s.status === 'shoote').length;
    const annules = shoots.filter(s => s.status === 'annule').length;
    const clientsAnnules = new Set(shoots.filter(s => s.status === 'annule' && s.client_id).map(s => s.client_id)).size;

    statsEl.innerHTML = `
      <div class="shoot-stat-mini"><div class="num" style="color:var(--accent)">${planifies}</div><div class="lbl">📅 Planifiées</div></div>
      <div class="shoot-stat-mini"><div class="num" style="color:var(--green)">${shootes}</div><div class="lbl">✅ Shootées</div></div>
      <div class="shoot-stat-mini"><div class="num" style="color:var(--red)">${annules}</div><div class="lbl">❌ Annulées</div></div>
      <div class="shoot-stat-mini"><div class="num" style="color:var(--yellow)">${clientsAnnules}</div><div class="lbl">👤 Clients concernés</div></div>
    `;
    // Petite ligne : séances payées hors app
    let ha = document.getElementById('shootHorsAppLine');
    const st = statsHorsApp();
    if(st.total.n > 0){
      if(!ha){ ha = document.createElement('div'); ha.id = 'shootHorsAppLine'; statsEl.insertAdjacentElement('afterend', ha); }
      ha.innerHTML = `<button type="button" onclick="voirSeancesHorsApp()" style="background:none;border:none;padding:6px 0;margin:4px 0 0;width:auto;color:var(--yellow);font-size:12px;cursor:pointer;text-decoration:underline">${st.total.n} séance${st.total.n > 1 ? 's' : ''} payée${st.total.n > 1 ? 's' : ''} hors app (${fmt(st.total.m)})</button>`;
    } else if(ha) ha.remove();
  }

  // ---- Filtrer ----
  let list = [...shoots];

  // Filtre statut (boutons du haut)
  if(currentShootFilter !== 'all'){
    if(currentShootFilter === 'planifie'){
      list = list.filter(s => s.status === 'planifie' || s.status === 'encours');
    } else {
      list = list.filter(s => s.status === currentShootFilter);
    }
  }

  // 🆕 Filtre recherche
  const searchEl = document.getElementById('shootSearchInput');
  const search = (searchEl?.value || '').trim().toLowerCase();
  if(search){
    list = list.filter(s => {
      const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
      const haystack = [
        s.type, s.location, s.notes,
        client?.name, client?.phone, client?.city
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(search);
    });
  }

  // 🆕 Filtre mois
  const monthFilter = document.getElementById('shootMonthFilter')?.value || 'all';
  if(monthFilter !== 'all'){
    const now = new Date();
    const thisMonthKey = now.toISOString().slice(0, 7);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthKey = lastMonth.toISOString().slice(0, 7);

    list = list.filter(s => {
      if(!s.date) return false;
      const key = s.date.slice(0, 7);
      if(monthFilter === 'this') return key === thisMonthKey;
      if(monthFilter === 'last') return key === lastMonthKey;
      if(monthFilter === 'year') return s.date.startsWith(now.getFullYear().toString());
      if(monthFilter === '3m'){
        const sDate = new Date(s.date);
        const diff = (now - sDate) / (1000 * 60 * 60 * 24);
        return diff >= 0 && diff <= 90;
      }
      return true;
    });
  }

  // 🆕 Filtre prix min
  const minPriceEl = document.getElementById('shootMinPrice');
  const minPrice = minPriceEl ? parseFloat(minPriceEl.value) : NaN;
  if(!isNaN(minPrice) && minPrice > 0){
    list = list.filter(s => Number(s.price || 0) >= minPrice);
  }

  // 🆕 Filtre prix max
  const maxPriceEl = document.getElementById('shootMaxPrice');
  const maxPrice = maxPriceEl ? parseFloat(maxPriceEl.value) : NaN;
  if(!isNaN(maxPrice) && maxPrice > 0){
    list = list.filter(s => Number(s.price || 0) <= maxPrice);
  }

  // 🆕 Tri
  const sortFilter = document.getElementById('shootSortFilter')?.value || 'agenda';
  const maintenant = new Date().toISOString().slice(0,16);
  list.sort((a, b) => {
    switch(sortFilter){
      // 🆕 Agenda : les rendez-vous à venir en premier (le plus proche d'abord),
      // puis les rendez-vous passés en dessous (le plus récent passé d'abord).
      // À date strictement identique, la séance enregistrée le plus récemment passe devant.
      case 'agenda': {
        const aFutur = (a.date || '') >= maintenant;
        const bFutur = (b.date || '') >= maintenant;
        if(aFutur !== bFutur) return aFutur ? -1 : 1;
        if(aFutur){
          // les deux sont à venir : le plus proche d'abord
          const cmp = (a.date || '').localeCompare(b.date || '');
          if(cmp !== 0) return cmp;
        } else {
          // les deux sont passés : le plus récent d'abord
          const cmp = (b.date || '').localeCompare(a.date || '');
          if(cmp !== 0) return cmp;
        }
        return (b.created_at || '').localeCompare(a.created_at || '');
      }
      case 'date-desc': {
        const cmp = (b.date || '').localeCompare(a.date || '');
        return cmp !== 0 ? cmp : (b.created_at || '').localeCompare(a.created_at || '');
      }
      case 'date-asc': {
        const cmp = (a.date || '').localeCompare(b.date || '');
        return cmp !== 0 ? cmp : (b.created_at || '').localeCompare(a.created_at || '');
      }
      case 'price-desc': return Number(b.price || 0) - Number(a.price || 0);
      case 'price-asc': return Number(a.price || 0) - Number(b.price || 0);
      case 'paid-desc': return Number(b.montant_recu || 0) - Number(a.montant_recu || 0);
      case 'rest-desc': {
        const restA = Math.max(0, Number(a.price || 0) - Number(a.montant_recu || 0));
        const restB = Math.max(0, Number(b.price || 0) - Number(b.montant_recu || 0));
        return restB - restA;
      }
      case 'name-asc': {
        const ca = a.client_id ? clients.find(c => c.id === a.client_id)?.name || '' : '';
        const cb = b.client_id ? clients.find(c => c.id === b.client_id)?.name || '' : '';
        return ca.localeCompare(cb);
      }
      case 'name-desc': {
        const ca = a.client_id ? clients.find(c => c.id === a.client_id)?.name || '' : '';
        const cb = b.client_id ? clients.find(c => c.id === b.client_id)?.name || '' : '';
        return cb.localeCompare(ca);
      }
      default: return (b.date || '').localeCompare(a.date || '');
    }
  });

  // 🆕 Résumé filtres
  const summaryEl = document.getElementById('shootFiltersSummary');
  if(summaryEl){
    const totalBase = shoots.length;
    const totalFiltre = list.length;
    if(totalFiltre === totalBase){
      summaryEl.textContent = `${totalFiltre} séance${totalFiltre > 1 ? 's' : ''} au total`;
    } else {
      summaryEl.textContent = `${totalFiltre} séance${totalFiltre > 1 ? 's' : ''} affichée${totalFiltre > 1 ? 's' : ''} sur ${totalBase}`;
    }
  }

  if(list.length === 0){ 
    el.innerHTML = '<div class="empty">Aucune séance ne correspond à ces filtres</div>'; 
    return; 
  }

  const statusInfo = {
    'planifie': { label: '📅 Planifié', class: 'planifie' },
    'encours':  { label: '🟠 En cours',  class: 'encours' },
    'shoote':   { label: '✅ Shooté',    class: 'shoote' },
    'annule':   { label: '❌ Annulé',    class: 'annule' }
  };

  el.innerHTML = list.map(s => {
    const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
    const cliW = window.hzCliente ? hzCliente(client) : 'client';
    const d = new Date(s.date);
    const dStr = d.toLocaleDateString('fr-FR', {day:'2-digit', month:'short', year:'numeric'}) + ' à ' + d.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'});
    const urgence = (typeof urgenceSeance === 'function') ? urgenceSeance(s.date) : '';
    const locInfo = s.location ? `📍 ${escH(s.location)}` : '';
    const photoInfo = s.photo_count ? `📷 ${s.photo_count} photos` : '';
    const metaInfo = [locInfo, photoInfo].filter(x => x).join(' · ');

    const prix = Number(s.price || 0);
    const recu = Number(s.montant_recu || 0);
    const charges = chargesTotal(s);
    const reparti = Number(s.montant_reparti || 0);
    const resteAPayerClient = Math.max(0, prix - recu);
    const disponible = disponibleSeance(s);

    // 🆕 Revenu net prévu de cette séance (prix moins charges), affiché comme
    // une étiquette en haut de la carte, avec le détail de chaque charge et
    // un rappel que ça sera déduit à la réception du reste s'il en reste à
    // encaisser. C'est purement informatif : rien n'est bloqué ni recalculé
    // automatiquement dans "Déjà réparti".
    const revenuSeance = prix - charges;
    let revenuBadge = '';
    let chargeTags = '';
    let rappelCharge = '';
    if(prix > 0 && s.status !== 'annule'){
      const couleurRevenu = revenuSeance < 0 ? 'var(--red)' : 'var(--accent)';
      revenuBadge = `<span class="badge" style="background:color-mix(in srgb,var(--accent) 15%,transparent);color:${couleurRevenu};border:1px solid ${couleurRevenu}">💰 Revenu séance : ${fmt(revenuSeance)}</span>`;

      if(charges > 0){
        const parType = {};
        const iconeDe = {};
        (s.shoot_expenses || []).forEach(e => {
          const t = chargeLabel(e);
          parType[t] = (parType[t] || 0) + Number(e.amount || 0);
          iconeDe[t] = (CHARGES_PRESETS.find(p => p.label === e.type) || {}).icon || '💸';
        });
        const iconeType = (type) => iconeDe[type] || '💸';
        chargeTags = Object.entries(parType).map(([type, montant]) =>
          `<span class="badge" style="background:rgba(255,107,107,.12);color:var(--red);border:1px solid var(--red)">${iconeType(type)} ${escH(type)} -${fmt(montant)}</span>`
        ).join('');

        const couvertTot = chargesCouvertTotal(s);
        const resteCharges = chargesResteTotal(s);
        const dejaPayees = chargesListe(s).filter(e => e.deja_paye).map(e => escH(chargeLabel(e)) + ' déjà payée');
        rappelCharge = `<div style="font-size:11px;color:${resteCharges > 0 ? 'var(--yellow)' : 'var(--muted)'};margin-top:6px">💸 Charges : ${fmt(charges)} (couvert ${fmt(couvertTot)} · reste ${fmt(resteCharges)})${dejaPayees.length ? ' · ' + dejaPayees.join(' · ') : ''}</div>`;
      }
    }

    let financeBlock = '';
    if(prix > 0){
      financeBlock = `
        <div style="background:var(--card);border-radius:10px;padding:10px 12px;margin-top:10px;border:1px solid var(--border)">
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px">
            <span style="color:var(--muted)">💵 Prix ${cliW}</span>
            <span style="font-weight:700">${fmt(prix)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px">
            <span style="color:var(--muted)">✅ Reçu</span>
            <span style="color:${recu > 0 ? 'var(--green)' : 'var(--muted)'};font-weight:700">${fmt(recu)}</span>
          </div>
          ${resteAPayerClient > 0 ? `
            <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px">
              <span style="color:var(--muted)">⏳ Reste à payer ${cliW}</span>
              <span style="color:var(--yellow);font-weight:700">${fmt(resteAPayerClient)}</span>
            </div>
          ` : ''}
          ${charges > 0 ? `
            <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px">
              <span style="color:var(--muted)">💸 Charges</span>
              <span style="color:var(--red);font-weight:700">-${fmt(charges)}</span>
            </div>
          ` : ''}
          ${reparti > 0 ? `
            <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px">
              <span style="color:var(--muted)">💰 Déjà réparti</span>
              <span style="color:var(--accent);font-weight:700">-${fmt(reparti)}</span>
            </div>
          ` : ''}
          ${disponible > 0 ? `
            <div style="display:flex;justify-content:space-between;padding:6px 0 0;border-top:1px solid var(--border);margin-top:4px;font-size:13px">
              <span style="font-weight:700">🎯 Disponible à répartir</span>
              <span style="color:var(--green);font-weight:800">${fmt(disponible)}</span>
            </div>
          ` : `
            ${reparti > 0 ? `
              <div style="text-align:center;padding:6px 0 0;border-top:1px solid var(--border);margin-top:4px;font-size:11px;color:var(--green);font-weight:700">
                ✅ Tout est réparti
              </div>
            ` : ''}
          `}
        </div>
      `;
    }

    const stat = statusInfo[s.status] || statusInfo['planifie'];
    const isCancelled = s.status === 'annule';
    const isDone = s.status === 'shoote';
    const itemClass = isCancelled ? 'cancelled' : (isDone ? 'done' : '');

    let paymentBadge = '';
    if(!isCancelled && prix > 0){
      if(recu <= 0){
        paymentBadge = `<span class="badge impaye">Impayé</span>`;
      } else if(recu >= prix){
        paymentBadge = `<span class="badge paye">Payé</span>`;
      } else {
        paymentBadge = `<span class="badge" style="background:var(--yellow);color:#000">Acompte</span>`;
      }
    }

    let actionButtons = '';
    if(isCancelled){
      actionButtons = `
        <button class="btn-ghost" style="margin:0;padding:6px;background:rgba(46,204,113,.15);color:var(--green);border-color:var(--green);flex:1" onclick="reactivateShoot(${s.id})">🔄 Réactiver</button>
        <button class="btn-ghost" style="margin:0;padding:6px" onclick="openShootModal(${s.id})" title="Modifier">✏️</button>
        <button class="btn-ghost" style="margin:0;padding:6px;border-color:var(--red);color:var(--red)" onclick="delShoot(${s.id})" title="Supprimer">🗑</button>
      `;
    } else {
      const canPay = prix > 0 && resteAPayerClient > 0;
      const canRepartir = disponible > 0;

      actionButtons = `
        ${canPay ? `
          <button class="btn-primary" style="margin:0;padding:8px;background:linear-gradient(135deg,var(--green),#10b981);flex:1;font-weight:700;font-size:12px" onclick="openPaiementSeance(${s.id})">
            💰 Paiement reçu
          </button>
        ` : `
          <button class="btn-ghost" style="margin:0;padding:8px;background:color-mix(in srgb,var(--green) 10%,transparent);color:var(--green);border-color:var(--green);flex:1;font-weight:700;font-size:12px;opacity:0.7;cursor:default">
            ✅ Payé intégralement
          </button>
        `}
                ${recu > 0 ? `
          <button class="btn-ghost" style="margin:0;padding:8px;background:rgba(255,107,107,.10);color:var(--red);border-color:var(--red);font-weight:700;font-size:12px" onclick="resetPaiementSeance(${s.id})" title="Remettre les paiements à 0">
            ↺ Reset
          </button>
        ` : ''}

        ${canRepartir ? `
          <button class="btn-ghost" style="margin:0;padding:8px;background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 15%,transparent),color-mix(in srgb,var(--green) 10%,transparent));color:var(--accent);border-color:var(--accent);font-weight:700;font-size:12px" onclick="ouvrirRepartitionSeance(${s.id})" title="Répartir vers un objectif">💰 Répartir</button>
        ` : `

          ${reparti > 0 ? `
            <button class="btn-ghost" style="margin:0;padding:8px;background:color-mix(in srgb,var(--green) 8%,transparent);color:var(--green);border-color:var(--green);font-weight:700;font-size:12px;opacity:0.7;cursor:default" title="Tout est réparti">✅ Réparti</button>
          ` : ''}
        `}
        ${s.payment === 'impaye' && resteAPayerClient > 0 ? `<button class="btn-ghost" style="margin:0;padding:6px;border-color:var(--wave);color:var(--wave)" onclick="genererLienPaiementClient(${s.id})" title="Envoyer lien de paiement">📤 Lien</button>` : ''}
        <button class="btn-ghost" style="margin:0;padding:6px;background:linear-gradient(135deg,#25D366,#128C7E);border:none;color:#fff" onclick="confirmerSeanceWhatsApp(${s.id})" title="Confirmer par WhatsApp">💬</button>
        <button class="btn-ghost" style="margin:0;padding:6px" onclick="exporterShootCalendrier(${s.id})" title="Ajouter à mon calendrier">📆</button>
        <button class="btn-ghost" style="margin:0;padding:6px" onclick="openShootModal(${s.id})" title="Modifier">✏️</button>
        <button class="btn-ghost shoot-cancel-btn" style="margin:0;padding:6px" onclick="cancelShoot(${s.id})" title="Annuler">🚫</button>
        <button class="btn-ghost" style="margin:0;padding:6px;border-color:var(--red);color:var(--red)" onclick="delShoot(${s.id})" title="Supprimer">🗑</button>
      `;
    }

    return `<div class="item-card ${itemClass}">
      <div class="head">
        <div class="name">📸 ${escH(s.type)}${client ? ' · ' + escH(client.name) : ''}</div>
        <div class="shoot-badges">
          <span class="shoot-status ${stat.class}">${stat.label}</span>
          ${paymentBadge}
          ${revenuBadge}
          ${Number(s.recu_hors_app || 0) > 0 ? `<span class="badge" style="background:color-mix(in srgb,var(--yellow) 12%,transparent);color:var(--yellow);border:1px solid var(--yellow)" title="Argent reçu avant l'app ou déjà dépensé : pas compté dans tes comptes ni tes coffres">Reçu hors app : ${fmt(s.recu_hors_app)}</span>` : ''}
          ${chargeTags}
        </div>
      </div>
      <div class="amt">
        <span>📅 ${dStr}${urgence ? ` · <span style="color:var(--accent);font-weight:700">${urgence}</span>` : ''}</span>
        <span style="color:var(--green);font-weight:600">${fmt(s.price)}</span>
      </div>
      ${rappelCharge}
      ${metaInfo ? `<div style="font-size:12px;color:var(--muted);margin-top:6px">${metaInfo}</div>` : ''}
      ${financeBlock}
      ${isCancelled && s.cancel_reason ? `<div style="font-size:12px;color:var(--red);margin-top:6px;font-style:italic">❌ Raison : ${s.cancel_reason}</div>` : ''}
      ${s.notes ? `<div style="font-size:13px;line-height:1.5;color:var(--muted);margin-top:8px">${shootNotesHtml(s.notes)}</div>` : ''}
      ${typeof exChecklistBtn === 'function' ? exChecklistBtn(s) : ''}
      <div class="actions" style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">${actionButtons}</div>
    </div>`;
  }).join('');

  if(typeof renderArgentAEncaisser === 'function') renderArgentAEncaisser();
}

// 🆕 Message de confirmation de rendez-vous envoyé au client par WhatsApp
function confirmerSeanceWhatsApp(id){
  const s = shoots.find(x => x.id === id);
  if(!s) return;
  const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
  if(!client || !client.phone){
    alert((window.hzGenre && client && hzGenre(client) === 'f' ? 'Cette cliente' : 'Ce client') + " n'a pas de numéro de téléphone enregistré.");
    return;
  }

  const d = new Date(s.date);
  const dateStr = d.toLocaleDateString('fr-FR', {weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'});
  const timeStr = d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});

  let message = `Bonjour ${window.hzPrenom ? hzPrenom(client) : client.name} 👋,\n\n`;
  message += `Je vous confirme votre séance *${s.type}* :\n\n`;
  message += `📅 *Date :* ${dateStr} à ${timeStr}\n`;
  if(s.location) message += `📍 *Lieu :* ${s.location}\n`;
  message += `\nÀ très bientôt !\n`;
  message += `HENZO STUDIO 📸`;

  const clean = client.phone.replace(/[^0-9]/g, '');
  const fullPhone = clean.startsWith('225') ? clean : '225' + clean;
  const url = `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank');
}

// 🆕 Télécharge un fichier .ics pour ajouter la séance au calendrier du téléphone
function exporterShootCalendrier(id){
  const s = shoots.find(x => x.id === id);
  if(!s || !s.date) return;
  const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;

  const debut = new Date(s.date);
  if(isNaN(debut.getTime())) return;
  const fin = new Date(debut.getTime() + 2*60*60*1000); // 2h par défaut

  const toICS = d => d.toISOString().replace(/[-:]/g,'').split('.')[0] + 'Z';
  const nettoie = txt => String(txt || '').replace(/[\r\n]+/g, ' ');

  const titre = `${s.type}${client ? ' - ' + client.name : ''}`;

  const lignes = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Henzo Studio//Super App//FR',
    'BEGIN:VEVENT',
    `UID:shoot-${s.id}@henzostudio`,
    `DTSTAMP:${toICS(new Date())}`,
    `DTSTART:${toICS(debut)}`,
    `DTEND:${toICS(fin)}`,
    `SUMMARY:${nettoie(titre)}`,
    s.location ? `LOCATION:${nettoie(s.location)}` : '',
    s.notes ? `DESCRIPTION:${nettoie(s.notes)}` : '',
    'END:VEVENT',
    'END:VCALENDAR'
  ].filter(Boolean);

  const blob = new Blob([lignes.join('\r\n')], {type: 'text/calendar;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `seance-${s.id}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// 🆕 Encadré "argent à encaisser" : séances non annulées avec un reste à payer
function renderArgentAEncaisser(){
  const box = document.getElementById('shootArgentEncaisserBox');
  if(!box) return;

  const concernees = (shoots || []).filter(s => {
    if(s.status === 'annule') return false;
    const reste = Number(s.price || 0) - Number(s.montant_recu || 0);
    return reste > 0;
  });

  if(concernees.length === 0){ box.style.display = 'none'; box.innerHTML = ''; return; }

  const total = concernees.reduce((sum, s) => sum + Math.max(0, Number(s.price || 0) - Number(s.montant_recu || 0)), 0);

  box.style.display = 'block';
  box.innerHTML = `
    <div style="background:color-mix(in srgb,var(--yellow) 10%,transparent);border:1px solid var(--yellow);border-radius:12px;padding:12px;margin-bottom:12px">
      <div style="font-weight:700;font-size:13px;color:var(--yellow)">💰 ${concernees.length} séance${concernees.length > 1 ? 's' : ''} à encaisser · ${fmt(total)}</div>
      <div style="font-size:11px;color:var(--muted);margin-top:4px">Reste à payer sur des séances non annulées. Utilise le filtre "Reste à payer élevé" pour les voir en premier.</div>
    </div>
  `;
}

// ---- Réinitialiser les filtres ----
function resetShootFilters(){
  const search = document.getElementById('shootSearchInput');
  const month = document.getElementById('shootMonthFilter');
  const sort = document.getElementById('shootSortFilter');
  const minP = document.getElementById('shootMinPrice');
  const maxP = document.getElementById('shootMaxPrice');
  
  if(search) search.value = '';
  if(month) month.value = 'all';
  if(sort) sort.value = 'agenda';
  if(minP) minP.value = '';
  if(maxP) maxP.value = '';
  
  // Reset aussi les boutons de statut
  currentShootFilter = 'all';
  document.querySelectorAll('.shoot-filter-btn').forEach(b => b.classList.remove('active'));
  const allBtn = document.querySelector('.shoot-filter-btn[data-filter="all"]');
  if(allBtn) allBtn.classList.add('active');
  
  renderShoots();
  showToast('Filtres réinitialisés');
}

// ============================================================
// CRÉATION RAPIDE DE CLIENT DEPUIS LA MODALE SÉANCE
// ============================================================
function onShootClientChange(){
  const sel = document.getElementById('shootClient');
  const wrap = document.getElementById('shootNewClientWrap');
  if(!sel || !wrap) return;

  if(sel.value === '__new__'){
    wrap.style.display = 'block';
    const dl = document.getElementById('shootNewClientCityList');
    if(dl && typeof VILLES_CI !== 'undefined'){
      dl.innerHTML = VILLES_CI.map(v => `<option value="${v}">`).join('');
    }
    setTimeout(() => document.getElementById('shootNewClientName')?.focus(), 150);
  } else {
    wrap.style.display = 'none';
  }
  if(typeof svShootAlert === 'function') svShootAlert();
}

function annulerNouveauClientShoot(){
  const sel = document.getElementById('shootClient');
  const wrap = document.getElementById('shootNewClientWrap');
  if(sel) sel.value = '';
  if(wrap) wrap.style.display = 'none';
  const nameEl = document.getElementById('shootNewClientName');
  const phoneEl = document.getElementById('shootNewClientPhone');
  const cityEl = document.getElementById('shootNewClientCity');
  if(nameEl) nameEl.value = '';
  if(phoneEl) phoneEl.value = '';
  if(cityEl) cityEl.value = '';
}

async function sauverNouveauClientShoot(){
  const name = (document.getElementById('shootNewClientName')?.value || '').trim();
  const phone = (document.getElementById('shootNewClientPhone')?.value || '').trim();
  const city = (document.getElementById('shootNewClientCity')?.value || '').trim();

  if(!name){
    alert('Le nom du client est requis');
    document.getElementById('shootNewClientName')?.focus();
    return;
  }

  const result = await dbInsert('clients', {
    name, phone: phone || null, email: null, city: city || null, notes: null
  });

  if(!result) return;

  clients.unshift(result);

  const sel = document.getElementById('shootClient');
  if(sel){
    sel.innerHTML = '<option value="">-- Choisir --</option>'
      + clients.map(c => `<option value="${c.id}">${escH(c.name)}</option>`).join('')
      + '<option value="__new__" style="color:var(--green);font-weight:700">➕ Créer un nouveau client</option>';
    sel.value = result.id;
  }

  const wrap = document.getElementById('shootNewClientWrap');
  if(wrap) wrap.style.display = 'none';

  document.getElementById('shootNewClientName').value = '';
  document.getElementById('shootNewClientPhone').value = '';
  document.getElementById('shootNewClientCity').value = '';

  if(typeof renderClients === 'function') renderClients();
  if(typeof refreshAll === 'function') refreshAll();

  showToast('✅ Client créé : ' + result.name);
}

// ============================================================
// GESTION DES CHARGES DE SÉANCE
// ============================================================
const CHARGES_PRESETS = [
  { icon: '🎨', label: 'Makeup' },
  { icon: '🚗', label: 'Transport' },
  { icon: '📷', label: 'Location matériel' },
  { icon: '👤', label: 'Assistant' },
  { icon: '🏠', label: 'Location lieu' },
  { icon: '🍽️', label: 'Repas' },
  { icon: '🎁', label: 'Cadeau client' },
  { icon: '✏️', label: 'Autre' }
];

// ---------- Outils de calcul des charges d'une séance ----------
// Une charge : {type, amount, customLabel?, deja_paye, couvert, tx_ids, account_id}
// deja_paye absent = false, couvert absent = 0.
function chargesListe(s){ return (s && Array.isArray(s.shoot_expenses)) ? s.shoot_expenses : []; }
function chargeLabel(e){ return (e && (e.customLabel || e.type)) || 'Charge'; }
function chargeMontant(e){ return Math.max(0, Number(e && e.amount) || 0); }
function chargeCouvert(e){ return Math.max(0, Math.min(chargeMontant(e), Number(e && e.couvert) || 0)); }
function chargeReste(e){ return Math.max(0, chargeMontant(e) - chargeCouvert(e)); }
function chargesTotal(s){ return chargesListe(s).reduce((a, e) => a + chargeMontant(e), 0); }
function chargesCouvertTotal(s){ return chargesListe(s).reduce((a, e) => a + chargeCouvert(e), 0); }
function chargesResteTotal(s){ return chargesListe(s).reduce((a, e) => a + chargeReste(e), 0); }
// Argent de la séance encore libre pour les coffres
function disponibleSeance(s){
  // L'argent "reçu hors app" est déjà parti : il n'est jamais disponible pour les coffres
  const recu = Number(s.montant_recu || 0) - Number(s.recu_hors_app || 0);
  const reparti = Number(s.montant_reparti || 0);
  const charges = chargesTotal(s);
  const couvert = chargesCouvertTotal(s);
  // Anciennes séances : rien n'est marqué "couvert", on garde l'ancien calcul (reçu - charges)
  if(couvert === 0 && charges > 0) return Math.max(0, recu - charges - reparti);
  // La part des charges couverte par l'argent hors app est déjà retirée avec lui
  const couvertHorsApp = chargesListe(s).reduce((a, e) => a + Math.min(chargeCouvert(e), Number(e.couvert_hors_app) || 0), 0);
  return Math.max(0, recu - (couvert - couvertHorsApp) - reparti);
}
// Transactions liées à une charge
function chargeTxs(e){
  const ids = Array.isArray(e && e.tx_ids) ? e.tx_ids : [];
  return ids.map(id => txs.find(t => t.id === id)).filter(Boolean);
}
// Dépense créée par un paiement client (details rep:<id revenu>) ou dépense "déjà payée de ma poche"
function estTxDePaiement(t){ return !!(t && String(t.details || '').startsWith('rep:')); }
// Lit la part prise sur chaque charge par un paiement (allocation_json). null si l'info n'existe pas.
function allocationPaiement(rev){
  if(!rev || !rev.allocation_json) return null;
  try { const a = typeof rev.allocation_json === 'string' ? JSON.parse(rev.allocation_json) : rev.allocation_json; return Array.isArray(a) ? a : null; }
  catch(e){ return null; }
}
// Retire (sign -1) ou remet (sign +1) sur les charges ce qu'un paiement avait couvert.
// Avec allocation_json : part par charge. Sinon (anciens paiements) : les dépenses de charges liées ("depenses").
// Renvoie une nouvelle liste de charges.
function retirerCouvertPaiement(expenses, rev, sign, depenses){
  const exps = (expenses || []).map(e => ({ ...e }));
  const ajuste = (e, part) => {
    const amount = Number(e.amount) || 0;
    e.couvert = Math.max(0, Math.min(amount, (Number(e.couvert) || 0) + sign * part));
  };
  const alloc = allocationPaiement(rev);
  if(alloc){
    for(const a of alloc){
      let e = exps[a.i];
      // Si les charges ont bougé depuis, on retrouve la charge par son nom
      if(a.type && (!e || chargeLabel(e) !== a.type)) e = exps.find(x => chargeLabel(x) === a.type);
      if(e) ajuste(e, Number(a.part) || 0);
    }
    return exps;
  }
  const parId = {};
  (depenses || []).filter(x => x.type === 'depense').forEach(x => { parId[x.id] = Number(x.amount) || 0; });
  for(const e of exps){
    const part = (Array.isArray(e.tx_ids) ? e.tx_ids : []).reduce((a, id) => a + (parId[id] || 0), 0);
    if(part) ajuste(e, part);
  }
  return exps;
}

function renderShootExpenses(){
  const el = document.getElementById('shootExpensesList');
  if(!el) return;

  if(!currentShootExpenses || currentShootExpenses.length === 0){
    el.innerHTML = '<div style="font-size:12px;color:var(--muted);text-align:center;padding:8px;background:var(--card2);border-radius:10px">Aucune charge ajoutée</div>';
    calculerNetShoot();
    return;
  }

  const comptes = (typeof agActiveAccounts === 'function') ? agActiveAccounts() : [];
  el.innerHTML = currentShootExpenses.map((exp, idx) => {
    const couvert = chargeCouvert(exp);
    const compteSel = exp.account_id || (comptes[0] && comptes[0].id);
    return `
    <div style="margin-bottom:8px;background:var(--card2);padding:8px;border-radius:10px">
      <div style="display:flex;gap:6px;align-items:center">
        <select onchange="updateChargeType(${idx}, this.value)" style="flex:0 0 100px;font-size:12px;padding:6px;margin:0">
          ${CHARGES_PRESETS.map(p => `<option value="${p.label}" ${exp.type === p.label ? 'selected' : ''}>${p.icon} ${p.label}</option>`).join('')}
        </select>
        <input type="number" value="${exp.amount || ''}" placeholder="0" inputmode="decimal"
          oninput="updateChargeAmount(${idx}, this.value)"
          style="flex:1;font-size:13px;padding:6px;text-align:right;font-weight:600;margin:0">
        <span style="font-size:11px;color:var(--muted);flex-shrink:0">FCFA</span>
        <button type="button" onclick="supprimerChargeShoot(${idx})"
          style="width:auto;padding:6px 10px;margin:0;background:transparent;border:1px solid var(--red);color:var(--red);border-radius:8px;font-size:14px;cursor:pointer">×</button>
      </div>
      ${exp.type === 'Autre' ? `
        <input type="text" id="chargeLabel${idx}" value="${String(exp.customLabel || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}"
          placeholder="Nom de la charge (ex : Tenue, Décor, Impression...)" maxlength="40" autocomplete="off"
          oninput="updateChargeLabel(${idx}, this.value)"
          style="margin:8px 0 0;font-size:13px;padding:8px;${String(exp.customLabel || '').trim() ? '' : 'border-color:var(--yellow)'}">` : ''}
      <label style="display:flex;align-items:center;gap:8px;margin:8px 0 0;font-size:12px;font-weight:600;cursor:pointer">
        <input type="checkbox" ${exp.deja_paye ? 'checked' : ''} onchange="updateChargeDejaPaye(${idx}, this.checked)" style="width:auto;margin:0">
        Déjà payée (de ma poche)
      </label>
      ${exp.deja_paye ? (comptes.length ? `
        <div style="display:flex;gap:6px;align-items:center;margin-top:6px">
          <span style="font-size:11px;color:var(--muted);flex-shrink:0">Payée avec</span>
          <select onchange="updateChargeCompte(${idx}, this.value)" style="flex:1;font-size:12px;padding:6px;margin:0">
            ${comptes.map(a => `<option value="${a.id}" ${a.id === compteSel ? 'selected' : ''}> ${escH(a.name)}</option>`).join('')}
          </select>
        </div>` : `<div style="font-size:11px;color:var(--yellow);margin-top:6px">Crée d'abord tes comptes (onglet Argent) pour noter d'où part l'argent.</div>`) : ''}
      ${couvert > 0 ? `<div style="font-size:11px;color:var(--muted);margin-top:6px">Déjà couvert par les paiements du client : ${fmt(couvert)}</div>` : ''}
    </div>`;
  }).join('');

  calculerNetShoot();
}

function updateChargeDejaPaye(idx, on){
  const e = currentShootExpenses[idx];
  if(!e) return;
  e.deja_paye = !!on;
  if(on && !e.account_id){
    const comptes = (typeof agActiveAccounts === 'function') ? agActiveAccounts() : [];
    if(comptes[0]) e.account_id = comptes[0].id;
  }
  renderShootExpenses();
}

function updateChargeCompte(idx, val){
  const e = currentShootExpenses[idx];
  if(e) e.account_id = val ? Number(val) : null;
}

function ajouterChargeShoot(){
  currentShootExpenses.push({ type: 'Makeup', amount: 0, deja_paye: false, couvert: 0, tx_ids: [] });
  renderShootExpenses();
}

function updateChargeType(idx, type){
  const e = currentShootExpenses[idx];
  if(!e) return;
  e.type = type;
  if(type !== 'Autre') delete e.customLabel;
  renderShootExpenses();
  // "Autre" : on demande tout de suite le nom de la charge
  if(type === 'Autre') setTimeout(() => document.getElementById('chargeLabel' + idx)?.focus(), 50);
}

function updateChargeLabel(idx, val){
  const e = currentShootExpenses[idx];
  if(!e) return;
  e.customLabel = String(val || '').slice(0, 40);
  const inp = document.getElementById('chargeLabel' + idx);
  if(inp) inp.style.borderColor = e.customLabel.trim() ? '' : 'var(--yellow)';
}

function updateChargeAmount(idx, val){
  if(currentShootExpenses[idx]){
    currentShootExpenses[idx].amount = parseFloat(val) || 0;
    calculerNetShoot();
  }
}

function supprimerChargeShoot(idx){
  currentShootExpenses.splice(idx, 1);
  renderShootExpenses();
}

function calculerNetShoot(){
  const price = parseFloat(document.getElementById('shootPrice')?.value) || 0;
  const totalCharges = (currentShootExpenses || []).reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
  const net = price - totalCharges;

  const summary = document.getElementById('shootNetSummary');
  const priceEl = document.getElementById('shootNetPrice');
  const chargesEl = document.getElementById('shootNetCharges');
  const resultEl = document.getElementById('shootNetResult');

  if(!summary) return;

  if(price > 0 || totalCharges > 0){
    summary.style.display = 'block';
    if(priceEl) priceEl.textContent = fmt(price);
    if(chargesEl) chargesEl.textContent = '-' + fmt(totalCharges);
    if(resultEl){
      resultEl.textContent = fmt(net);
      resultEl.style.color = net >= 0 ? 'var(--green)' : 'var(--red)';
    }
  } else {
    summary.style.display = 'none';
  }
}

function renderPhotoStats(){
  const el = document.getElementById('photoMonthCount');
  if(!el) return;

  const ym = monthKey();
  const monthShoots = shoots.filter(s => s.date && s.date.startsWith(ym));

  // 💰 Revenus = montant RÉELLEMENT reçu (acomptes inclus)
  const revenue = monthShoots.reduce((sum, s) => sum + Number(s.montant_recu || 0), 0);

  // ⏳ À encaisser = reste à payer sur TOUTES les séances non soldées
  const pending = shoots
    .filter(s => s.status !== 'annule')
    .reduce((sum, s) => {
      const prix = Number(s.price || 0);
      const recu = Number(s.montant_recu || 0);
      return sum + Math.max(0, prix - recu);
    }, 0);

  // 🆕 Revenu net prévu des séances du mois : prix moins charges, même si pas
  // encore tout payé par le client (c'est ce que la séance rapportera au
  // final une fois réglée). On exclut les séances annulées, comme ailleurs.
  const net = monthShoots
    .filter(s => s.status !== 'annule')
    .reduce((sum, s) => {
      const prix = Number(s.price || 0);
      const charges = (s.shoot_expenses || []).reduce((c, e) => c + Number(e.amount || 0), 0);
      return sum + (prix - charges);
    }, 0);

  document.getElementById('photoMonthCount').textContent = monthShoots.length;
  document.getElementById('photoMonthRevenue').textContent = fmt(revenue);
  document.getElementById('photoPending').textContent = fmt(pending);
  const elNet = document.getElementById('photoMonthNet');
  if (elNet) elNet.textContent = fmt(net);
}

// ============================================================
// DASHBOARD
// ============================================================
// 🆕 NETTOYAGE : renderOverview() écrivait dans des éléments HTML
// (overviewClients/overviewShoots/overviewPhotoRev/overviewPending) qui
// n'existent nulle part dans la page — elle ne faisait donc jamais rien.
// Son travail est déjà fait correctement par renderPhotoStats(). Supprimée.

function computeHealthScore(){
  const s = computeStats();
  let score = 50;

  if(s.totalIn > 0){
    const rate = s.savingsRate;
    if(rate >= 0.30) score += 30;
    else if(rate >= 0.20) score += 20;
    else if(rate >= 0.10) score += 10;
    else if(rate < 0) score -= 20;
  } else if(s.totalOut > 0){
    // 🆕 CORRECTION : un mois à 0 FCFA de revenu mais avec des dépenses
    // n'était jamais pénalisé (la pénalité n'existait que dans le cas totalIn>0).
    score -= 20;
  }

  if(coffres.length > 0) score += 10;
  if(shoots.some(s => s.payment === 'paye')) score += 10;
  if(clients.length >= 3) score += 10;

  // 🆕 CORRECTION : on comptait tout le prix des séances impayées (pas juste
  // le reste à payer) et on comptait aussi les séances annulées.
  const pendingTotal = shoots
    .filter(s => s.payment === 'impaye' && s.status !== 'annule')
    .reduce((a,b) => a + Math.max(0, Number(b.price || 0) - Number(b.montant_recu || 0)), 0);
  if(pendingTotal > 0 && s.totalIn > 0 && pendingTotal > s.totalIn * 0.5) score -= 15;

  return Math.max(0, Math.min(100, score));
}

function renderHealthScore(){
  const score = computeHealthScore();
  const el = document.getElementById('healthScore');
  const title = document.getElementById('healthTitle');
  const text = document.getElementById('healthText');
  if(!el) return;

  let color = 'var(--accent)';
  if(score >= 75) color = 'var(--green)';
  else if(score >= 50) color = 'var(--yellow)';
  else color = 'var(--red)';

  el.style.background = `conic-gradient(${color} 0% ${score}%, var(--card2) ${score}% 100%)`;
  el.innerHTML = `<span>${score}</span>`;

  if(title && text){
    if(score >= 75){ title.textContent = '🌟 Excellente santé'; text.textContent = 'Continue !'; }
    else if(score >= 50){ title.textContent = '👍 Bonne santé'; text.textContent = 'Quelques ajustements.'; }
    else { title.textContent = '⚠ À améliorer'; text.textContent = 'Concentre-toi sur l\'épargne.'; }
  }
}

function renderRevDepDonut(){
  const s = computeStats();
  const total = s.totalIn + s.totalOut;
  const donut = document.getElementById('donutRevDep');
  const centerText = document.getElementById('donutRevDepText');
  const legend = document.getElementById('legendRevDep');
  if(!donut) return;

  if(total === 0){
    donut.style.background = 'conic-gradient(var(--card2) 0% 100%)';
    if(centerText) centerText.textContent = '--';
    if(legend) legend.innerHTML = '<div class="empty" style="padding:0">Aucune donnée</div>';
    return;
  }

  const pctIn = (s.totalIn / total) * 100;
  donut.style.background = `conic-gradient(var(--chart-1) 0% ${pctIn}%, var(--chart-2) ${pctIn}% 100%)`;
  if(centerText) centerText.innerHTML = `<div><div style="font-size:14px">${Math.round(pctIn)}%</div><div style="font-size:9px;color:var(--muted)">Revenus</div></div>`;

  if(legend) legend.innerHTML = `
    <div class="legend-item"><div class="legend-dot" style="background:var(--chart-1)"></div><div class="legend-label">Revenus</div><div class="legend-value">${fmt(s.totalIn)}</div></div>
    <div class="legend-item"><div class="legend-dot" style="background:var(--chart-2)"></div><div class="legend-label">Dépenses</div><div class="legend-value">${fmt(s.totalOut)}</div></div>`;
}

function renderShootTypesChart(){
  const el = document.getElementById('shootTypesChart');
  if(!el) return;
  if(shoots.length === 0){ el.innerHTML = '<div class="empty">Aucune séance enregistrée</div>'; return; }

  const byType = {};
  shoots.forEach(s => { byType[s.type] = (byType[s.type] || 0) + 1; });
  const entries = Object.entries(byType).sort((a,b) => b[1] - a[1]);
  const total = shoots.length;

  el.innerHTML = entries.map(([type, count]) => {
    const pct = (count / total) * 100;
    return `<div class="cat-row"><div class="top"><span>📸 ${type}</span><span>${count} · ${pct.toFixed(0)}%</span></div><div class="bar"><div style="width:${pct}%;background:var(--chart-1)"></div></div></div>`;
  }).join('');
}

function renderBars6m(){
  const el = document.getElementById('bars6m');
  if(!el) return;

  const now = new Date();
  const months = [];
  for(let i = 5; i >= 0; i--){
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d.toISOString().slice(0,7);
    const label = d.toLocaleDateString('fr-FR', {month:'short'});
    const totalIn  = txs.filter(t => t.type === 'revenu'  && t.date.startsWith(key) && !t.cancelled).reduce((a,b) => a + Number(b.amount), 0);
    const totalOut = txs.filter(t => t.type === 'depense' && t.date.startsWith(key) && !t.cancelled).reduce((a,b) => a + Number(b.amount), 0);
    months.push({ label, totalIn, totalOut });
  }

  const max = Math.max(...months.map(m => Math.max(m.totalIn, m.totalOut)), 1);
  el.innerHTML = months.map(m => {
    const hIn  = (m.totalIn  / max) * 100;
    const hOut = (m.totalOut / max) * 100;
    return `<div class="bar-6m">
      <div class="bar-6m-pair">
        <div class="bar-6m-col" title="Revenus : ${fmt(m.totalIn)}">
          <div class="bar-6m-value">${m.totalIn > 0 ? Math.round(m.totalIn/1000)+'k' : ''}</div>
          <div class="bar-6m-fill" style="height:${hIn}%;background:var(--chart-1)"></div>
        </div>
        <div class="bar-6m-col" title="Dépenses : ${fmt(m.totalOut)}">
          <div class="bar-6m-value">${m.totalOut > 0 ? Math.round(m.totalOut/1000)+'k' : ''}</div>
          <div class="bar-6m-fill" style="height:${hOut}%;background:var(--chart-2)"></div>
        </div>
      </div>
      <div class="bar-label">${m.label}</div>
    </div>`;
  }).join('');
}

function renderSuggestions(){
  const el = document.getElementById('suggestions');
  if(!el) return;

  const s = computeStats();
  const suggestions = [];

  if(s.totalIn > 0 && s.savingsRate < SAVINGS_TARGET){
    const missing = (s.totalIn * SAVINGS_TARGET) - (s.totalIn * s.savingsRate);
    suggestions.push({icon:'💰', title:'Augmente ton épargne', body:`Encore ${fmt(missing)}.`});
  }
  // 🆕 CORRECTION : même logique que computeHealthScore — reste à payer réel,
  // et on exclut les séances annulées.
  const pending = shoots
    .filter(s => s.payment === 'impaye' && s.status !== 'annule')
    .reduce((a,b) => a + Math.max(0, Number(b.price || 0) - Number(b.montant_recu || 0)), 0);
  if(pending > 0) suggestions.push({icon:'📞', title:'Relance tes clients', body:`${fmt(pending)} à encaisser.`});
  if(clients.length === 0) suggestions.push({icon:'👥', title:'Ajoute tes clients', body:'Commence par tes clients.'});
  if(coffres.length === 0) suggestions.push({icon:'🎯', title:'Crée un objectif', body:'50 000 FCFA pour commencer.'});

  if(suggestions.length === 0){ el.innerHTML = '<div class="empty">Tout est en ordre ! 🎉</div>'; return; }

  el.innerHTML = suggestions.slice(0, 5).map(sg => `<div class="suggestion"><div class="icon">${sg.icon}</div><div class="title">${sg.title}</div><div class="body">${sg.body}</div></div>`).join('');
}

// ============================================================
// HISTORIQUE
// ============================================================
let selectedTxIds = new Set();

function populateHistFilters(){
  const monthSelect = document.getElementById('histMonth');
  const catSelect = document.getElementById('histCategory');
  if(!monthSelect || !catSelect) return;

  const months = [...new Set(txs.map(t => t.date.slice(0,7)))].sort().reverse();
  const previousMonth = monthSelect.value;
  monthSelect.innerHTML = '<option value="all">Tous les mois</option>' + months.map(m => {
    const [y, mo] = m.split('-');
    const label = new Date(y, mo-1, 1).toLocaleDateString('fr-FR', {month:'long', year:'numeric'});
    return `<option value="${m}">${label}</option>`;
  }).join('');
  if(previousMonth && [...monthSelect.options].some(o => o.value === previousMonth)) monthSelect.value = previousMonth;

  const cats = [...new Set(txs.map(t => t.category))].sort();
  const previousCat = catSelect.value;
  catSelect.innerHTML = '<option value="all">Toutes les catégories</option>' + cats.map(c => `<option value="${escH(c)}">${escH(c)}</option>`).join('');
  if(previousCat && [...catSelect.options].some(o => o.value === previousCat)) catSelect.value = previousCat;
}

// ---- Réinitialiser les filtres de date (historique) ----
function resetHistDates(){
  const from = document.getElementById('histDateFrom');
  const to = document.getElementById('histDateTo');
  if(from) from.value = '';
  if(to) to.value = '';
  renderHistory();
  showToast('Dates effacées');
}
function getFilteredTx(){
  const monthEl = document.getElementById('histMonth');
  const typeEl = document.getElementById('histType');
  const catEl = document.getElementById('histCategory');
  const searchEl = document.getElementById('histSearch');
  const sortEl = document.getElementById('histSort');
  const dateFromEl = document.getElementById('histDateFrom');
  const dateToEl = document.getElementById('histDateTo');
  if(!monthEl || !typeEl || !catEl) return [];

  const month = monthEl.value;
  const type = typeEl.value;
  const cat = catEl.value;
  const search = (searchEl?.value || '').trim().toLowerCase();
  const sort = sortEl?.value || 'date-desc';
  const dateFrom = dateFromEl?.value || '';
  const dateTo = dateToEl?.value || '';

  let filtered = txs.filter(t => {
    if(month !== 'all' && !t.date.startsWith(month)) return false;
    if(type !== 'all' && t.type !== type) return false;
    if(cat !== 'all' && t.category !== cat) return false;
    if(dateFrom && t.date < dateFrom) return false;
    if(dateTo && t.date > dateTo) return false;
    if(search){
      const haystack = [
        t.category,
        t.note,
        t.client_name,
        t.prestation_type,
        t.location,
        t.payment_method
      ].filter(Boolean).join(' ').toLowerCase();
      if(!haystack.includes(search)) return false;
    }
    return true;
  });

  // Tri
  filtered.sort((a, b) => {
    switch(sort){
      case 'date-asc':
        return (a.date || '').localeCompare(b.date || '');
      case 'amount-desc':
        return Number(b.amount || 0) - Number(a.amount || 0);
      case 'amount-asc':
        return Number(a.amount || 0) - Number(b.amount || 0);
      case 'type':
        if(a.type !== b.type) return a.type === 'revenu' ? -1 : 1;
        return (b.date || '').localeCompare(a.date || '');
      case 'date-desc':
      default:
        return (b.date || '').localeCompare(a.date || '');
    }
  });

  return filtered;
}
function renderHistory(){
  const filtered = getFilteredTx();
  // 🆕 CORRECTION : les transactions annulées restent visibles dans la liste
  // (barrées), mais ne doivent plus compter dans les totaux affichés en haut.
  const totalIn = filtered.filter(t => t.type === 'revenu' && !t.cancelled).reduce((s,t) => s + Number(t.amount), 0);
  const totalOut = filtered.filter(t => t.type === 'depense' && !t.cancelled).reduce((s,t) => s + Number(t.amount), 0);

  const cEl = document.getElementById('histCount');
  const iEl = document.getElementById('histIn');
  const oEl = document.getElementById('histOut');
  if(cEl) cEl.textContent = filtered.length;
  if(iEl) iEl.textContent = fmt(totalIn);
  if(oEl) oEl.textContent = fmt(totalOut);

  const el = document.getElementById('histList');
  if(!el) return;
  if(filtered.length === 0){
    el.innerHTML = '<div class="empty">Aucune transaction</div>';
    const selAll = document.getElementById('histSelectAll');
    if(selAll) selAll.checked = false;
    return;
  }

  el.innerHTML = filtered.map(t => {
        const dateObj = new Date(t.created_at || t.date);
    const d = dateObj.toLocaleDateString('fr-FR', {day:'2-digit', month:'short', year:'numeric'}) + ' à ' + dateObj.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit', second:'2-digit'});
    const sign = t.type === 'revenu' ? '+' : '-';
    const cls = t.type === 'revenu' ? 'pos' : 'neg';
    const checked = selectedTxIds.has(t.id) ? 'checked' : '';
    const isCancelled = !!t.cancelled;

    const details = [];
    if(t.client_name) details.push('👤 ' + t.client_name);
    if(t.prestation_type) details.push('📸 ' + t.prestation_type);
    if(t.payment_method) details.push('💳 ' + t.payment_method);
    if(t.location) details.push('📍 ' + t.location);
    if(t.photo_count) details.push('📷 ' + t.photo_count);
    if(t.amount_type && t.amount_type !== 'complet') details.push('💰 ' + (t.amount_type === 'acompte' ? 'Acompte' : 'Solde'));

    return `<div class="hist-item ${isCancelled ? 'cancelled' : ''}" onclick="ouvrirDetailTx(${t.id}, event)" style="cursor:pointer; ${isCancelled ? 'opacity:0.5;' : ''}">
      <input type="checkbox" class="hist-check" data-id="${t.id}" ${checked} onchange="toggleTxSelect(${t.id}, this.checked); event.stopPropagation();">
      <div class="hist-content">
        <div class="hist-top">
          <span class="hist-cat" style="${isCancelled ? 'text-decoration:line-through;' : ''}">${escH(t.category)}${isCancelled ? ' <span style="font-size:10px;color:var(--red);font-weight:700">ANNULÉE</span>' : ''}</span>
          <span class="hist-amt ${cls}" style="${isCancelled ? 'text-decoration:line-through;' : ''}">${sign}${fmt(t.amount)}</span>
        </div>
        <div class="hist-bottom">${d}${t.note ? ' · ' + t.note : ''}</div>
        ${details.length > 0 ? `<div style="font-size:11px;color:var(--accent);margin-top:3px">${details.join(' · ')}</div>` : ''}
      </div>
      <div style="display:flex;align-items:center;gap:4px">
        ${isCancelled
          ? `<button class="hist-del" style="color:var(--green)" onclick="event.stopPropagation();restaurerTx(${t.id})" title="Restaurer">↺</button>`
          : `<button class="hist-del" onclick="event.stopPropagation();annulerTx(${t.id})" title="Annuler">🚫</button>`
        }
        <span style="color:var(--muted);font-size:18px">›</span>
      </div>
    </div>`;
  }).join('');
}

function ouvrirDetailTx(txId, event){
  if(event) event.stopPropagation();
  const t = txs.find(x => x.id === txId);
  if(!t){ alert('Transaction introuvable'); return; }

  const existing = document.getElementById('detailTxModal');
  if(existing) existing.remove();

  const isRevenu = t.type === 'revenu';
  const sign = isRevenu ? '+' : '-';
  const color = isRevenu ? 'var(--green)' : 'var(--red)';
    const dateObj = new Date(t.created_at || t.date);
  const dateStr = dateObj.toLocaleDateString('fr-FR', {weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'}) + ' à ' + dateObj.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit', second:'2-digit'});

  const details = [];
  if(t.client_name) details.push(['👤 Client', t.client_name]);
  if(t.prestation_type) details.push(['📸 Prestation', t.prestation_type]);
  if(t.payment_method) details.push(['💳 Mode de paiement', t.payment_method]);
  if(t.location) details.push(['📍 Lieu', t.location]);
  if(t.photo_count) details.push(['📷 Nombre de photos', t.photo_count + ' photos']);
  if(t.duration_hours) details.push(['⏱ Durée', t.duration_hours + 'h']);
  if(t.amount_type){
    const labels = {complet: 'Complet', acompte: 'Acompte', solde: 'Solde restant'};
    details.push(['💰 Type de paiement', labels[t.amount_type] || t.amount_type]);
  }
  if(t.details) details.push(['📝 Détails', t.details]);

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'detailTxModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>📋 Détail de la transaction</h3>
        <button class="close" onclick="fermerDetailTx()">×</button>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 12%,transparent),color-mix(in srgb,var(--accent) 6%,transparent));border-radius:14px;padding:18px;margin-bottom:16px;text-align:center">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">${isRevenu ? 'Revenu' : 'Dépense'}</div>
        <div style="font-size:32px;font-weight:800;color:${color};letter-spacing:-1px">${sign}${fmt(t.amount)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:6px">${dateStr}</div>
      </div>

      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:12px">
        <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">Catégorie</div>
        <div style="font-weight:700;font-size:15px">${t.category || 'Non spécifiée'}</div>
      </div>

      ${t.note ? `
        <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:12px">
          <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">Note</div>
          <div style="font-size:14px;line-height:1.5">${escH(t.note)}</div>
        </div>
      ` : ''}

      ${details.length > 0 ? `
        <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:12px">
          <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:8px">Détails</div>
          ${details.map(([label, value]) => `
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px">
              <span style="color:var(--muted)">${label}</span>
              <span style="font-weight:600;text-align:right;max-width:60%">${value}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:16px">
        <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">Référence</div>
        <div style="font-family:monospace;font-size:12px;color:var(--accent)">TX-${String(t.id).padStart(5, '0')}</div>
      </div>

      <div style="display:grid;gap:8px">
        ${t.client_id ? `
          <button class="btn-ghost" style="margin:0;width:100%" onclick="fermerDetailTx(); showTab('photo', null);">
            👤 Voir ce client dans Photo
          </button>
        ` : ''}
        <button class="btn-ghost" style="margin:0;width:100%;border-color:var(--yellow);color:var(--yellow)" onclick="fermerDetailTx(); setTimeout(() => resetTx(${t.id}), 200);">
          ↺ Remettre le montant à 0
        </button>
        ${t.cancelled
          ? `<button class="btn-primary" style="margin:0;width:100%;background:linear-gradient(135deg,var(--green),#10b981);color:#000" onclick="fermerDetailTx(); setTimeout(() => restaurerTx(${t.id}), 200);">
              ↺ Restaurer cette transaction
            </button>`
          : `<button class="btn-ghost" style="margin:0;width:100%;border-color:var(--red);color:var(--red)" onclick="fermerDetailTx(); setTimeout(() => annulerTx(${t.id}), 200);">
              🚫 Annuler cette transaction
            </button>`
        }
        <button class="btn-ghost" style="margin:0;width:100%;border-color:var(--red);color:var(--red);opacity:0.7" onclick="fermerDetailTx(); setTimeout(() => delTxFromHistory(${t.id}), 200);">
          🗑 Supprimer définitivement
        </button>
        <button class="btn-primary" style="margin:0;width:100%" onclick="fermerDetailTx()">
          Fermer
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

function fermerDetailTx(){
  const m = document.getElementById('detailTxModal');
  if(m) m.remove();
}

function toggleTxSelect(id, checked){
  if(checked) selectedTxIds.add(id); else selectedTxIds.delete(id);
  const filtered = getFilteredTx();
  const allChecked = filtered.length > 0 && filtered.every(t => selectedTxIds.has(t.id));
  const selAll = document.getElementById('histSelectAll');
  if(selAll) selAll.checked = allChecked;
}

function toggleSelectAll(){
  const chk = document.getElementById('histSelectAll');
  if(!chk) return;
  const isChecked = chk.checked;
  const filtered = getFilteredTx();
  if(isChecked) filtered.forEach(t => selectedTxIds.add(t.id));
  else filtered.forEach(t => selectedTxIds.delete(t.id));
  renderHistory();
}

async function deleteSelected(){
  if(selectedTxIds.size === 0){ alert("Aucune transaction sélectionnée"); return; }
  if(!await agConfirm(`Supprimer ${selectedTxIds.size} transaction(s) ?`)) return;

  const ids = [...selectedTxIds];
  for(const id of ids) await dbDelete('transactions', id);
  txs = txs.filter(t => !selectedTxIds.has(t.id));
  selectedTxIds.clear();
  populateHistFilters();
  renderHistory();
  refreshAll();
}

async function deleteAllFiltered(){
  const filtered = getFilteredTx();
  if(filtered.length === 0){ alert("Aucune transaction à supprimer"); return; }
  if(!await agConfirm(`⚠ Supprimer ${filtered.length} transaction(s) ?`)) return;
  if(!await agConfirm(`Confirmer ?`)) return;

  for(const t of filtered) await dbDelete('transactions', t.id);
  const ids = new Set(filtered.map(t => t.id));
  txs = txs.filter(t => !ids.has(t.id));
  selectedTxIds.clear();
  populateHistFilters();
  renderHistory();
  refreshAll();
}

async function delTxFromHistory(id){
  if(!await agConfirm("Supprimer cette transaction ?")) return;
  const ok = await dbDelete('transactions', id);
  if(!ok) return;
  txs = txs.filter(t => t.id !== id);
  selectedTxIds.delete(id);
  populateHistFilters();
  renderHistory();
  refreshAll();
}

// ============================================================
// RESET UNE TRANSACTION À 0 (sans la supprimer)
// ============================================================
async function resetTx(txId){
  const t = txs.find(x => x.id === txId);
  if(!t){ alert('Transaction introuvable'); return; }

  // Une entrée déjà répartie dans les coffres ne peut pas être mise à 0 (l'argent resterait dans les coffres)
  if(txs.some(x => x.details === 'rep:' + txId && !x.cancelled)){
    alert("Cette entrée a été répartie dans tes coffres.\n\nAnnule plutôt l'entrée : la répartition sera annulée aussi et l'argent sortira des coffres.");
    return;
  }

  if(!await agConfirm(`Remettre "${t.category}" à 0 ?\n\nLe montant sera mis à zéro mais la ligne restera visible dans l'historique.`)) return;

  const result = await dbUpdate('transactions', txId, {
    amount: 0,
    note: (t.note || '') + ' [remis à 0]'
  });
  if(!result) return;

  const idx = txs.findIndex(x => x.id === txId);
  if(idx >= 0) txs[idx] = result;

  populateHistFilters();
  renderHistory();
  refreshAll();
  showToast('Transaction remise à 0');
}

// ============================================================
// SUPPRESSION = ANNULATION (restaurable)
// ============================================================
async function annulerTx(txId){
  const t = txs.find(x => x.id === txId);
  if(!t){ alert('Transaction introuvable'); return; }

  if(t.cancelled){
    alert('Cette transaction est déjà annulée.');
    return;
  }

  if(!await agConfirm(`Annuler cette transaction ?\n\nElle restera visible mais barrée, et tu pourras la restaurer.`)) return;

  const result = await dbUpdate('transactions', txId, {
    cancelled: true,
    cancelled_at: new Date().toISOString()
  });
  if(!result) return;

  const idx = txs.findIndex(x => x.id === txId);
  if(idx >= 0) txs[idx] = result;

  populateHistFilters();
  renderHistory();
  refreshAll();
  showToast('Transaction annulée (restaurable)');
}

async function restaurerTx(txId){
  const t = txs.find(x => x.id === txId);
  if(!t){ alert('Transaction introuvable'); return; }

  if(!t.cancelled){
    alert('Cette transaction n\'est pas annulée.');
    return;
  }

  const result = await dbUpdate('transactions', txId, {
    cancelled: false,
    cancelled_at: null
  });
  if(!result) return;

  const idx = txs.findIndex(x => x.id === txId);
  if(idx >= 0) txs[idx] = result;

  populateHistFilters();
  renderHistory();
  refreshAll();
  showToast('Transaction restaurée');
}

function downloadFile(content, filename, mimeType){
  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportHistoryCSV(){
  const filtered = getFilteredTx();
  if(filtered.length === 0){ alert("Aucune transaction à exporter"); return; }

    const header = "Date;Type;Catégorie;Montant;Note\n";
    const rows = filtered.map(t => {
    const note = (t.note || '').replace(/;/g, ',').replace(/"/g, '""');
    const dateObj = t.created_at ? new Date(t.created_at) : new Date(t.date);
    const fullDate = dateObj.toLocaleDateString('fr-FR') + ' ' + dateObj.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit', second:'2-digit'});
    return `"${fullDate}";${t.type};${t.category};${t.amount};"${note}"`;
  }).join('\n');

  downloadFile(header + rows, `transactions-${todayStr()}.csv`, 'text/csv;charset=utf-8;');
}

function exportHistoryJSON(){
  const filtered = getFilteredTx();
  if(filtered.length === 0){ alert("Aucune transaction à exporter"); return; }
  downloadFile(JSON.stringify(filtered, null, 2), `transactions-${todayStr()}.json`, 'application/json');
}

function exportHistoryPDF(){
  const filtered = getFilteredTx();
    // Correction : on va nettoyer les données avant de les mettre dans le PDF
  if(filtered.length === 0){ alert("Aucune transaction à exporter"); return; }
  if(!window.jspdf || !window.jspdf.jsPDF){ alert("PDF non chargé"); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  if(window.hzPdf && window.hzPdf.sombre) window.hzPdf.sombre(doc);

  doc.setFillColor(13, 15, 12);
  doc.rect(0, 0, 210, 30, 'F');
  if(window.hzPdf) window.hzPdf.logoClair(doc, 210 - 14 - 34, 9.0, 34);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text("Historique des transactions", 14, 15);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text("Super App Henzo · " + new Date().toLocaleDateString('fr-FR'), 14, 23);

  const totalIn = filtered.filter(t => t.type === 'revenu').reduce((s,t) => s + Number(t.amount), 0);
  const totalOut = filtered.filter(t => t.type === 'depense').reduce((s,t) => s + Number(t.amount), 0);

  doc.setTextColor(60, 60, 60);
  doc.setFontSize(11);
  doc.text(`Revenus : ${fmt(totalIn)}  |  Dépenses : ${fmt(totalOut)}  |  Solde : ${fmt(totalIn-totalOut)}`, 14, 45);

    const rows = filtered.map(t => [
    (t.created_at ? new Date(t.created_at) : new Date(t.date)).toLocaleDateString('fr-FR') + ' ' + (t.created_at ? new Date(t.created_at) : new Date(t.date)).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'}),
    t.type === 'revenu' ? 'Revenu' : 'Dépense',
    nettoyerPourPDF(t.category),
    (t.type === 'revenu' ? '+' : '-') + nettoyerPourPDF(fmt(t.amount)),
    nettoyerPourPDF(t.note || '')
  ]);

  doc.autoTable({
    startY: 52,
    head: [['Date', 'Type', 'Catégorie', 'Montant', 'Note']],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [108, 140, 255], textColor: 255, fontStyle: 'bold' },
    bodyStyles: { fontSize: 9, textColor: 40 }
  });

  doc.save(`historique-${todayStr()}.pdf`);
}

// ============================================================
// BUSINESS
// ============================================================
function generateIdeas(){
  const shuffled = [...LOCAL_IDEAS].sort(() => Math.random() - 0.5).slice(0, 5);
  const el = document.getElementById('ideasList');
  if(!el) return;

  el.innerHTML = shuffled.map((i) => `
    <div class="idea">
      <div class="t">💡 ${i.t}</div>
      <div class="d">${i.d}</div>
      <div>${i.tags.map(t => `<span class="tag${t === 'Premium' ? ' tag-premium' : ''}">${t}</span>`).join('')}</div>
      <button class="btn-ghost" style="margin-top:8px;font-size:13px;padding:8px" onclick='saveIdea(${JSON.stringify(i).replace(/'/g, "&#39;")})'>⭐ Sauvegarder</button>
    </div>`).join('');
}

async function saveIdea(idea){
  if(savedIdeas.some(x => x.title === idea.t)){ alert("Déjà sauvegardée"); return; }
  const result = await dbInsert('saved_ideas', {title: idea.t, description: idea.d, tags: idea.tags});
  if(!result) return;
  savedIdeas.unshift(result);
  refreshAll();
}

async function delSavedIdea(id){
  const ok = await dbDelete('saved_ideas', id);
  if(!ok) return;
  savedIdeas = savedIdeas.filter(i => i.id !== id);
  refreshAll();
}

function renderSavedIdeas(){
  const el = document.getElementById('savedIdeasList');
  if(!el) return;
  if(savedIdeas.length === 0){ el.innerHTML = '<div class="empty">Aucune idée sauvegardée</div>'; return; }

  el.innerHTML = savedIdeas.map(i => `<div class="idea"><div class="t">⭐ ${escH(i.title)}</div><div class="d">${escH(i.description || '')}</div><button class="btn-ghost" style="margin-top:8px;font-size:12px;padding:6px" onclick="delSavedIdea(${i.id})">× Retirer</button></div>`).join('');
}

// ============================================================
// IDÉES IA
// ============================================================
function formatIdeasText(text){
  if(!text) return '<div class="empty">Pas de contenu</div>';

  let safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = safe.split('\n');

  let sections = [];
  let currentSection = null;
  let currentContent = [];
  const sectionRegex = /^\s*(\d+)\s*[.)]\s*(.+?)$/;
  const boldRegex = /\*\*(.+?)\*\*/g;

  lines.forEach(line => {
    const match = line.match(sectionRegex);
    if(match){
      if(currentSection !== null || currentContent.length > 0){
        sections.push({num: currentSection, content: currentContent.join('\n').trim()});
      }
      currentSection = match[1];
      currentContent = [match[2]];
    } else {
      currentContent.push(line);
    }
  });
  if(currentSection !== null || currentContent.length > 0){
    sections.push({num: currentSection, content: currentContent.join('\n').trim()});
  }
  sections = sections.filter(s => s.content);
  if(sections.length === 0) sections = [{num: null, content: safe}];

  return sections.map(s => {
    let content = s.content;
    let title = '';
    let body = content;

    const titleMatch = content.match(/^([^:\n]{2,100}?)(?:\s*:\s*|\n)([\s\S]+)$/);
    if(titleMatch){
      title = titleMatch[1].replace(/\*\*/g, '').trim();
      body = titleMatch[2];
    } else {
      title = content.replace(/\*\*/g, '').substring(0, 100);
      body = '';
    }

    body = body.replace(boldRegex, '<strong>$1</strong>').replace(/→/g, '•');

    return `<div class="ai-section">${s.num ? `<div class="ai-section-title"><span class="ai-section-num">${s.num}</span>${title}</div>` : ''}${!s.num && title ? `<div class="ai-section-title">${title}</div>` : ''}${body.trim() ? `<div class="ai-section-body">${body.trim().replace(/\n/g, '<br>')}</div>` : ''}</div>`;
  }).join('');
}

async function loadIdeasAI(){
  try {
    const user = await getCurrentUser();
    if(!user) return;

    const { data, error } = await sb.from('user_settings').select('ideas_ai, ideas_ai_date').eq('user_id', user.id).maybeSingle();
    if(error || !data || !data.ideas_ai) return;

    localStorage.setItem('ideas_ai_last', data.ideas_ai);
    localStorage.setItem('ideas_ai_last_date', data.ideas_ai_date || '');

    const outEl = document.getElementById('ideasAIOutput');
    if(outEl) outEl.innerHTML = formatIdeasText(data.ideas_ai);
    const cpBtn = document.getElementById('ideasCopyBtn');
    const pdfBtn = document.getElementById('ideasPdfBtn');
    const clBtn = document.getElementById('ideasClearBtn');
    if(cpBtn) cpBtn.disabled = false;
    if(pdfBtn) pdfBtn.disabled = false;
    if(clBtn) clBtn.disabled = false;

    if(data.ideas_ai_date){
      const dateEl = document.getElementById('ideasLastUpdate');
      if(dateEl){
        dateEl.textContent = '🕐 Dernière génération : ' + data.ideas_ai_date;
        dateEl.classList.add('visible');
      }
    }
  } catch(e){ console.warn('loadIdeasAI error:', e); }
}

async function saveIdeasAI(text){
  const dateStr = new Date().toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});
  localStorage.setItem('ideas_ai_last', text);
  localStorage.setItem('ideas_ai_last_date', dateStr);
  try {
    const user = await getCurrentUser();
    if(!user) return;
    await sb.from('user_settings').upsert({ user_id: user.id, ideas_ai: text, ideas_ai_date: dateStr }, { onConflict: 'user_id' });
  } catch(e){ console.warn('saveIdeasAI error:', e); }
}

async function clearIdeasAI(){
  if(!await agConfirm('Effacer les idées IA ?')) return;
  localStorage.removeItem('ideas_ai_last');
  localStorage.removeItem('ideas_ai_last_date');
  try {
    const user = await getCurrentUser();
    if(user) await sb.from('user_settings').update({ ideas_ai: null, ideas_ai_date: null }).eq('user_id', user.id);
  } catch(e){}

  const outEl = document.getElementById('ideasAIOutput');
  if(outEl) outEl.innerHTML = '<div class="empty">Clique sur <strong>Générer</strong>.</div>';
  const dateEl = document.getElementById('ideasLastUpdate');
  if(dateEl) dateEl.classList.remove('visible');
  const cpBtn = document.getElementById('ideasCopyBtn');
  const pdfBtn = document.getElementById('ideasPdfBtn');
  const clBtn = document.getElementById('ideasClearBtn');
  if(cpBtn) cpBtn.disabled = true;
  if(pdfBtn) pdfBtn.disabled = true;
  if(clBtn) clBtn.disabled = true;
}

async function copyIdeasAI(){
  const text = localStorage.getItem('ideas_ai_last');
  if(!text){ alert('Aucune idée à copier'); return; }
  try {
    await navigator.clipboard.writeText(text);
    const btn = document.getElementById('ideasCopyBtn');
    if(btn){
      btn.textContent = '✅ Copié !';
      setTimeout(() => btn.textContent = '📋 Copier', 2000);
    }
  } catch(e){
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
}

function exportIdeasAIPDF(){
  const text = localStorage.getItem('ideas_ai_last');
  const date = localStorage.getItem('ideas_ai_last_date');
  if(!text){ alert('Aucune idée à exporter'); return; }
  if(!window.jspdf || !window.jspdf.jsPDF){ alert('PDF non chargé'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFillColor(13, 15, 12);
  doc.rect(0, 0, 210, 32, 'F');
  if(window.hzPdf) window.hzPdf.logoClair(doc, 210 - 14 - 34, 10.0, 34);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text("Idées de business IA", 14, 16);
  doc.setFontSize(10);
  if(date) doc.text(date, 14, 24);

  const cleanText = nettoyerPourPDF(text.replace(/\*\*/g, '').replace(/→/g, '-'));
  doc.setTextColor(19, 21, 15);
  doc.setFontSize(11);
  const splitText = doc.splitTextToSize(cleanText, 180);
  let y = 42;
  const pageHeight = doc.internal.pageSize.height - 15;

  splitText.forEach(line => {
    if(y > pageHeight){ doc.addPage(); y = 15; }
    doc.text(line, 14, y);
    y += 6;
  });

  doc.save(`idees-ia-${todayStr()}.pdf`);
}

async function generateAIIdeas(){
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}
  if(!cfg || !cfg.key){ alert("Configure ta clé dans l'onglet IA"); return; }

  const out = document.getElementById('ideasAIOutput');
  if(!out) return;
  out.innerHTML = '<div class="empty">⏳ Génération en cours...</div>';

  const summary = buildSummary();
  const prompt = `Voici le profil : ${summary}\n\nGénère 5 idées de business CONCRÈTES et ADAPTÉES (photographe).\nFormat strict :\n1. [Titre]\n   • [Description]\n   • Revenu potentiel: [fourchette FCFA]\n   • Difficulté: Facile/Moyenne/Difficile\n(etc.)\n\nN'utilise PAS d'astérisques.`;

  try {
    const text = await callAI(prompt);
    if(!text || !text.trim()){ out.innerHTML = '<div class="empty">❌ Pas de réponse.</div>'; return; }

    await saveIdeasAI(text);
    out.innerHTML = formatIdeasText(text);

    const cpBtn = document.getElementById('ideasCopyBtn');
    const pdfBtn = document.getElementById('ideasPdfBtn');
    const clBtn = document.getElementById('ideasClearBtn');
    if(cpBtn) cpBtn.disabled = false;
    if(pdfBtn) pdfBtn.disabled = false;
    if(clBtn) clBtn.disabled = false;

    const dateEl = document.getElementById('ideasLastUpdate');
    if(dateEl){
      dateEl.textContent = '🕐 Dernière génération : ' + new Date().toLocaleString('fr-FR');
      dateEl.classList.add('visible');
    }
  } catch(e){
    out.innerHTML = `<div class="empty">❌ ${e.message}</div>`;
  }
}

// ============================================================
// CITATIONS
// ============================================================
function newQuote(){
  const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];

  const emoji1 = document.getElementById('quoteEmoji');
  const text1 = document.getElementById('quoteText');
  const auth1 = document.getElementById('quoteAuthor');
  if(emoji1) emoji1.textContent = q.e;
  if(text1) text1.textContent = '"' + q.q + '"';
  if(auth1) auth1.textContent = q.a;

  const emoji2 = document.getElementById('dashQuoteEmoji');
  const text2 = document.getElementById('dashQuoteText');
  const auth2 = document.getElementById('dashQuoteAuthor');
  if(emoji2) emoji2.textContent = q.e;
  if(text2) text2.textContent = '"' + q.q + '"';
  if(auth2) auth2.textContent = q.a;
}

// ============================================================
// NOTIFICATIONS AUTOMATIQUES
// ============================================================
const NOTIF_MESSAGES = {
  morning: [
    {i:'🌅', t:'Bonjour !', m:'Nouvelle journée, nouvelle opportunité.'},
    {i:'☀️', t:'C\'est le matin !', m:'La discipline du matin fait la réussite du soir.'},
    {i:'🚀', t:'Debout !', m:'Les gagnants se lèvent avant les autres.'},
    {i:'💪', t:'Coucou !', m:'Sois meilleur que hier.'},
    {i:'🔥', t:'Allez !', m:'Ta seule limite, c\'est toi-même.'}
  ],
  midday: [
    {i:'💰', t:'Conseil finance', m:'Avant chaque achat, demande-toi : "En ai-je vraiment besoin ?"'},
    {i:'📸', t:'Astuce photo', m:'Publie 1 photo de ton travail aujourd\'hui.'},
    {i:'💡', t:'Idée business', m:'Un client satisfait = 3 recommandations.'},
    {i:'🎯', t:'Focus', m:'Écris tes 3 priorités du jour.'},
    {i:'💎', t:'Conseil', m:'Épargner 1000 FCFA/jour = 30 000 FCFA/mois.'}
  ],
  evening: [
    {i:'🌙', t:'Bilan du jour', m:'As-tu épargné quelque chose aujourd\'hui ?'},
    {i:'💰', t:'Pense à épargner', m:'Ouvre ton app et ajoute tes transactions.'},
    {i:'🎯', t:'Objectifs', m:'Chaque jour sans épargne est un jour de retard.'},
    {i:'🔥', t:'Discipline', m:'Le succès est un choix quotidien.'},
    {i:'💪', t:'Repose-toi', m:'Le repos est aussi productif que le travail.'}
  ]
};

function getNotificationMessage(type){
  const dayIndex = Math.floor(Date.now() / 86400000);
  const messages = NOTIF_MESSAGES[type];
  return messages[dayIndex % messages.length];
}

async function toggleNotifications(){
  // Bloquées par l'appareil : on explique comment les autoriser (le navigateur ne redemande plus)
  if(('Notification' in window) && Notification.permission === 'denied'){ updateNotifButton(); return; }
  // Déjà activées : on ouvre les réglages des notifications (heures, catégories) au lieu de tout couper
  if(isNotifEnabled()){
    if(typeof otNotifs === 'function'){ otNotifs('motivation'); return; }
    localStorage.removeItem('notif_enabled'); updateNotifButton(); return;
  }

  if(!('Notification' in window)){ 
    const st = document.getElementById('notifStatus');
    if(st) st.innerHTML = notifAideRefus().replace('Les notifications sont bloquées sur cet appareil.', "Ce navigateur ne gère pas les notifications.");
    return; 
  }

  const permission = await Notification.requestPermission();
  if(permission !== 'granted'){ 
    const st = document.getElementById('notifStatus');
    if(st) st.innerHTML = permission === 'denied' ? notifAideRefus() : "Tu n'as pas encore répondu. Touche à nouveau le bouton et choisis « Autoriser ».";
    if(permission === 'denied') updateNotifButton();
    return; 
  }

  try {
    const OneSignal = window.OneSignal;
    if(OneSignal){
      await OneSignal.User.PushSubscription.optIn();
      const user = await getCurrentUser();
      if(user && user.email) await OneSignal.login(user.email);
    }
    localStorage.setItem('notif_enabled', '1');
    updateNotifButton();
    setTimeout(registerOneSignalPlayer, 2000);
    await showLocalNotification('🔥 Notifications activées', 'Tu recevras tes rappels sur tous tes appareils 💪');
  } catch(e){
    console.error('OneSignal error:', e);
    const st = document.getElementById('notifStatus');
    if(st) st.textContent = '❌ ' + e.message;
  }
}

async function testerNotification(){
  if(!isNotifEnabled()){ alert('Active d\'abord les notifications'); return; }
  const msg = getNotificationMessage('midday');
  await showLocalNotification(msg.i + ' ' + msg.t, msg.m);
  afficherPopupNotif(msg.i + ' ' + msg.t, msg.m, msg.i, 6000);
}

async function checkAutomaticNotifications(){
  // Désactivé : les messages de motivation sont envoyés par le serveur, aux heures choisies dans Notifications
  return;
  if(!isNotifEnabled()) return;
  if(!('Notification' in window) || Notification.permission !== 'granted') return;

  const now = new Date();
  const hh = now.getHours();
  const mm = now.getMinutes();
  const todayKey = now.toISOString().slice(0,10);

  if(hh === 8 && mm >= 0 && mm < 5){
    const key = `notif_morning_${todayKey}`;
    if(!localStorage.getItem(key)){
      const msg = getNotificationMessage('morning');
      await showLocalNotification(msg.i + ' ' + msg.t, msg.m);
      afficherPopupNotif(msg.i + ' ' + msg.t, msg.m, msg.i, 6000);
      localStorage.setItem(key, '1');
    }
  }
  if(hh === 13 && mm >= 0 && mm < 5){
    const key = `notif_midday_${todayKey}`;
    if(!localStorage.getItem(key)){
      const msg = getNotificationMessage('midday');
      await showLocalNotification(msg.i + ' ' + msg.t, msg.m);
      afficherPopupNotif(msg.i + ' ' + msg.t, msg.m, msg.i, 6000);
      localStorage.setItem(key, '1');
    }
  }
  if(hh === 20 && mm >= 0 && mm < 5){
    const key = `notif_evening_${todayKey}`;
    if(!localStorage.getItem(key)){
      const msg = getNotificationMessage('evening');
      await showLocalNotification(msg.i + ' ' + msg.t, msg.m);
      afficherPopupNotif(msg.i + ' ' + msg.t, msg.m, msg.i, 6000);
      localStorage.setItem(key, '1');
    }
  }
}

function enableNotifications(){ toggleNotifications(); }

async function checkDailyReminders(){
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  if(!isNotifEnabled()) return;

  const today = todayStr();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  for(const r of reminders){
    if(r.sent || r.due_date || !r.time) continue;
    const [h, m] = r.time.split(':').map(Number);
    const rMin = h * 60 + m;
    const key = `reminder_${r.id}_${today}`;
    if(!localStorage.getItem(key) && Math.abs(nowMin - rMin) <= 5){
      await showLocalNotification("⏰ Rappel", r.text);
      localStorage.setItem(key, '1');
    }
  }
}

async function checkShootReminders(){
  // Désactivé : les rappels de séance viennent du serveur (réglages Notifications et cloche de chaque séance)
  return;
  if(!isNotifEnabled()) return;
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  if(!shoots || shoots.length === 0) return;

  const now = new Date();
  const hh = now.getHours();
  const mm = now.getMinutes();

  for(const s of shoots){
    if(!s.date) continue;
    if(s.status === 'annule' || s.status === 'shoote') continue;

    const shootDate = new Date(s.date);
    const diffMs = shootDate - now;
    const diffHours = diffMs / (1000 * 60 * 60);
    const diffDays = diffMs / (1000 * 60 * 60 * 24);

    const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
    const clientName = client ? ' · ' + client.name : '';
    const location = s.location ? ' 📍 ' + s.location : '';
    const timeStr = shootDate.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'});
    const dateStr = shootDate.toLocaleDateString('fr-FR', {weekday:'long', day:'2-digit', month:'long'});

    if(diffDays > 6.5 && diffDays < 7.5 && hh === 20 && mm < 5){
      const key = `shoot_j7_${s.id}`;
      if(!localStorage.getItem(key)){
        await showLocalNotification('📸 Shoot dans 1 semaine !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`);
        afficherPopupNotif('📸 Shoot dans 1 semaine !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`, '📸', 10000);
        localStorage.setItem(key, '1');
      }
    }
    if(diffDays > 3.5 && diffDays < 4.5 && hh === 20 && mm < 5){
      const key = `shoot_j4_${s.id}`;
      if(!localStorage.getItem(key)){
        await showLocalNotification('📸 Shoot dans 4 jours !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`);
        afficherPopupNotif('📸 Shoot dans 4 jours !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`, '📸', 10000);
        localStorage.setItem(key, '1');
      }
    }
    if(diffDays > 1.5 && diffDays < 2.5 && hh === 20 && mm < 5){
      const key = `shoot_j2_${s.id}`;
      if(!localStorage.getItem(key)){
        await showLocalNotification('📸 Shoot dans 2 jours !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`);
        afficherPopupNotif('📸 Shoot dans 2 jours !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`, '📸', 10000);
        localStorage.setItem(key, '1');
      }
    }
    if(diffDays > 0.5 && diffDays < 1.5 && hh === 20 && mm < 5){
      const key = `shoot_j1_${s.id}`;
      if(!localStorage.getItem(key)){
        await showLocalNotification('📸 Shoot DEMAIN !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`);
        afficherPopupNotif('📸 Shoot DEMAIN !', `${s.type}${clientName} · ${dateStr} à ${timeStr}${location}`, '📸', 12000);
        localStorage.setItem(key, '1');
      }
    }
    if(diffHours > 2.75 && diffHours < 3.25){
      const key = `shoot_h3_${s.id}`;
      if(!localStorage.getItem(key)){
        await showLocalNotification('⏰ Shoot dans 3h !', `${s.type}${clientName} à ${timeStr}${location}`);
        afficherPopupNotif('⏰ Shoot dans 3h !', `${s.type}${clientName} à ${timeStr}${location}`, '⏰', 12000);
        localStorage.setItem(key, '1');
      }
    }
  }
}

// ============================================================
// MODULE RAPPELS NORMAUX
// ============================================================
const REMINDER_TYPES_FIXES = ['perso','rdv','appel','paiement','Autre'];

function onReminderTypeChange(){
  const valEl = document.getElementById('reminderType');
  const wrap = document.getElementById('reminderCustomTypeWrap');
  if(!valEl || !wrap) return;
  wrap.style.display = (valEl.value === 'Autre') ? 'block' : 'none';
}

function openReminderModal(id){
  editingReminderId = id || null;
  const r = id ? reminders.find(x => x.id === id) : null;

  document.getElementById('reminderModalTitle').textContent = r ? '✏️ Modifier' : '⏰ Nouveau rappel';
  document.getElementById('reminderSubmit').textContent = r ? '💾 Enregistrer' : '➕ Créer';

  if(r){
    let savedType = r.type || 'perso';
    if(REMINDER_TYPES_FIXES.includes(savedType)){
      document.getElementById('reminderType').value = savedType;
      document.getElementById('reminderCustomType').value = '';
    } else {
      document.getElementById('reminderType').value = 'Autre';
      document.getElementById('reminderCustomType').value = savedType;
    }
    document.getElementById('reminderText').value = r.text || '';
    if(r.due_date){
      const d = new Date(r.due_date);
      document.getElementById('reminderDate').value = d.toISOString().slice(0,10);
      document.getElementById('reminderTime').value = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
    } else {
      document.getElementById('reminderDate').value = new Date().toISOString().slice(0,10);
      document.getElementById('reminderTime').value = r.time || '09:00';
    }
  } else {
    document.getElementById('reminderType').value = 'perso';
    document.getElementById('reminderCustomType').value = '';
    document.getElementById('reminderText').value = '';
    document.getElementById('reminderDate').value = new Date().toISOString().slice(0,10);
    document.getElementById('reminderTime').value = '09:00';
  }

  onReminderTypeChange();
  document.getElementById('reminderModalBg').classList.add('show');
}

function closeReminderModal(){
  document.getElementById('reminderModalBg').classList.remove('show');
  editingReminderId = null;
}

async function saveReminder(){
  const text = document.getElementById('reminderText').value.trim();
  const time = document.getElementById('reminderTime').value;
  const date = document.getElementById('reminderDate').value;
  let type = document.getElementById('reminderType').value;

  if(!text){ alert("Écris un message"); return; }
  if(!date){ alert("Choisis une date"); return; }
  if(!time){ alert("Choisis une heure"); return; }

  if(type === 'Autre'){
    const custom = document.getElementById('reminderCustomType').value.trim();
    if(custom) type = custom;
    else { alert("Précise le type"); return; }
  }

  const dueDate = new Date(date + 'T' + time + ':00').toISOString();

  if(editingReminderId){
    const result = await dbUpdate('reminders', editingReminderId, {text, time, type, due_date: dueDate, sent: false});
    if(!result) return;
    const idx = reminders.findIndex(r => r.id === editingReminderId);
    if(idx >= 0) reminders[idx] = result;
    closeReminderModal();
    refreshAll();
    alert('✅ Rappel modifié !');
    return;
  }

  const result = await dbInsert('reminders', {text, time, type, due_date: dueDate, sent: false});
  if(!result) return;
  reminders.push(result);
  closeReminderModal();
  refreshAll();
  alert('✅ Rappel créé !\nMême app fermée 🔔');
}

async function delReminder(id){
  const ok = await dbDelete('reminders', id);
  if(!ok) return;
  reminders = reminders.filter(r => r.id !== id);
  refreshAll();
}

function renderReminders(){
  const el = document.getElementById('remindersList');
  if(!el) return;
  if(reminders.length === 0){ el.innerHTML = '<div class="empty">Aucun rappel. Crées-en un !</div>'; return; }

  const fixedIcons = {perso:'🔔', rdv:'📅', appel:'📞', paiement:'💰', Autre:'✏️'};
  const sorted = [...reminders].sort((a,b) => {
    const da = a.due_date || a.created_at || '';
    const db_ = b.due_date || b.created_at || '';
    return da.localeCompare(db_);
  });

  el.innerHTML = sorted.map(r => {
    const icon = fixedIcons[r.type] || '✏️';
    const now = new Date();
    const due = r.due_date ? new Date(r.due_date) : null;

    let statusBadge = '';
    let statusClass = '';

    if(r.sent){ statusBadge = '✅ Envoyé'; statusClass = 'sent'; }
    else if(due && due < now){ statusBadge = '⏱ En cours'; statusClass = 'pending'; }
    else if(due){
      const diff = due - now;
      const hours = Math.floor(diff / 3600000);
      const days = Math.floor(hours / 24);
      if(hours < 1) statusBadge = '⏱ Moins d\'1h';
      else if(hours < 24) statusBadge = `⏱ Dans ${hours}h`;
      else statusBadge = `📅 Dans ${days}j`;
    }

    const dateStr = due ? due.toLocaleString('fr-FR', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'}) : r.time || '';

    return `<div class="reminder ${statusClass}">
      <div class="reminder-icon">${icon}</div>
      <div class="reminder-content">
        <div class="reminder-text">${escH(r.text)}</div>
        <div class="reminder-meta">
          <span>${dateStr}</span>
          ${statusBadge ? `<span class="reminder-badge">${statusBadge}</span>` : ''}
        </div>
      </div>
      <div class="reminder-actions">
        <button class="reminder-edit" onclick="openReminderModal(${r.id})" title="Modifier">✏️</button>
        <button class="reminder-del" onclick="delReminder(${r.id})" title="Supprimer">×</button>
      </div>
    </div>`;
  }).join('');
}

// ============================================================
// RAPPELS D'OBJECTIFS
// ============================================================
const GOAL_MOTIVATION_MESSAGES = [
  '💪 Chaque petit geste compte. Épargne aujourd\'hui !',
  '🔥 Ton futur toi te remerciera. Allez !',
  '🎯 Un pas de plus vers ton objectif.',
  '💎 Discipline d\'aujourd\'hui, liberté de demain.',
  '🚀 Chaque franc épargné te rapproche du but.',
  '⭐ Sois fier de ce que tu construis.',
  '🌟 Ton objectif t\'attend. Ne lâche pas !',
  '💰 1000 FCFA par jour = 365 000 FCFA par an.',
  '🏆 Les gagnants sont ceux qui persistent.',
  '💪 Tu es plus fort que la tentation.',
  '🌱 Petit à petit, l\'oiseau fait son nid.',
  '🎯 La régularité bat l\'intensité.',
  '🔥 Ne t\'arrête pas maintenant !',
  '✨ Ton avenir se construit aujourd\'hui.',
  '🎁 Fais-toi ce cadeau : épargne aujourd\'hui.'
];

const DAILY_TIPS = [
  {i:'💰', t:'Astuce épargne', m:'Épargne 10% de chaque revenu dès qu\'il rentre.'},
  {i:'📸', t:'Astuce business', m:'Un client satisfait = 3 recommandations.'},
  {i:'🎯', t:'Astuce objectif', m:'Découpe ton objectif en paliers de 25%.'},
  {i:'📊', t:'Astuce analyse', m:'Vérifie tes dépenses chaque dimanche.'},
  {i:'💡', t:'Astuce business', m:'Vends un service avant de créer un produit.'},
  {i:'🛡️', t:'Astuce fonds', m:'Garde 3 mois de dépenses en fonds d\'urgence.'},
  {i:'⚡', t:'Astuce action', m:'Fais une action par jour vers ton objectif.'},
  {i:'🧠', t:'Astuce mental', m:'Pense à long terme, agis à court terme.'},
  {i:'🎁', t:'Astuce plaisir', m:'Récompense-toi quand tu atteins un palier.'},
  {i:'📈', t:'Astuce investissement', m:'Investis dans ce qui te rapporte du temps.'}
];

function onGoalFrequencyChange(){
  const el = document.getElementById('goalReminderFrequency');
  const wrap = document.getElementById('goalReminderDayWrap');
  if(!el || !wrap) return;
  wrap.style.display = (el.value === 'weekly') ? 'block' : 'none';
}

async function openGoalReminderModal(id){
  editingGoalReminderId = id || null;
  const r = id ? goalReminders.find(x => x.id === id) : null;

  const sel = document.getElementById('goalReminderGoal');
  if(!sel) return;

  sel.innerHTML = '<option value="">-- Choisir un objectif --</option>' + coffres.map(c => `<option value="${c.id}">${getCoffreEmoji(c.name)} ${escH(c.name)}</option>`).join('');

  document.getElementById('goalReminderModalTitle').textContent = r ? '✏️ Modifier le rappel' : '⏰ Nouveau rappel d\'épargne';
  document.getElementById('goalReminderSubmit').textContent = '💾 Enregistrer';

  if(r){
    sel.value = r.goal_id || '';
    document.getElementById('goalReminderMessage').value = r.message || '';
    document.getElementById('goalReminderFrequency').value = r.frequency || 'daily';
    document.getElementById('goalReminderTime').value = r.time || '20:00';
    if(r.day_of_week !== null && r.day_of_week !== undefined){ document.getElementById('goalReminderDay').value = String(r.day_of_week); }
  } else {
    sel.value = coffres[0]?.id || '';
    const randomMsg = GOAL_MOTIVATION_MESSAGES[Math.floor(Math.random() * GOAL_MOTIVATION_MESSAGES.length)];
    document.getElementById('goalReminderMessage').value = randomMsg;
    document.getElementById('goalReminderFrequency').value = 'daily';
    document.getElementById('goalReminderTime').value = '20:00';
    document.getElementById('goalReminderDay').value = '1';
  }

  onGoalFrequencyChange();
  document.getElementById('goalReminderModalBg').classList.add('show');
}

function closeGoalReminderModal(){
  document.getElementById('goalReminderModalBg').classList.remove('show');
  editingGoalReminderId = null;
}

async function saveGoalReminder(){
  const goalId = parseInt(document.getElementById('goalReminderGoal').value);
  const message = document.getElementById('goalReminderMessage').value.trim();
  const frequency = document.getElementById('goalReminderFrequency').value;
  const time = document.getElementById('goalReminderTime').value;
  const dayOfWeek = frequency === 'weekly' ? parseInt(document.getElementById('goalReminderDay').value) : null;

  if(!goalId){ alert('Choisis un objectif'); return; }
  if(!message){ alert('Écris un message de motivation'); return; }
  if(!time){ alert('Choisis une heure'); return; }

  const data = {goal_id: goalId, message, frequency, time, day_of_week: dayOfWeek};

  if(editingGoalReminderId){
    const result = await dbUpdate('goal_reminders', editingGoalReminderId, data);
    if(!result) return;
    const idx = goalReminders.findIndex(r => r.id === editingGoalReminderId);
    if(idx >= 0) goalReminders[idx] = result;
    closeGoalReminderModal();
    renderGoalReminders();
    showToast('Rappel modifié');
  } else {
    const result = await dbInsert('goal_reminders', data);
    if(!result) return;
    goalReminders.push(result);
    closeGoalReminderModal();
    renderGoalReminders();
    showToast('Rappel créé !');
  }
}

async function deleteGoalReminder(id){
  if(!await agConfirm('Supprimer ce rappel ?')) return;
  const ok = await dbDelete('goal_reminders', id);
  if(!ok) return;
  goalReminders = goalReminders.filter(r => r.id !== id);
  renderGoalReminders();
  showToast('Rappel supprimé');
}

function renderGoalReminders(){
  const el = document.getElementById('goalRemindersList');
  if(!el) return;
  if(goalReminders.length === 0){ el.innerHTML = '<div class="empty">Aucun rappel. Crées-en un !</div>'; return; }

  const freqLabels = { daily: '🔁 Tous les jours', weekly: '📅 Chaque semaine' };
  const dayLabels = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
  const sorted = [...goalReminders].sort((a,b) => (a.time || '').localeCompare(b.time || ''));

  el.innerHTML = sorted.map(r => {
    const goal = coffres.find(c => c.id === r.goal_id);
    const goalName = goal ? goal.name : 'Objectif supprimé';
    const emoji = goal ? getCoffreEmoji(goal.name) : '🎯';

    let freqText = freqLabels[r.frequency] || '🔁';
    if(r.frequency === 'weekly' && r.day_of_week !== null && r.day_of_week !== undefined){
      freqText += ' · ' + (dayLabels[r.day_of_week] || '');
    }

    return `<div class="goal-reminder-item">
      <div class="left">
        <div class="title">${emoji} ${escH(goalName)}</div>
        <div class="sub">
          <span>${escH(r.message)}</span>
          <span class="badge-freq">⏰ ${escH(r.time)}</span>
          <span class="badge-freq">${freqText}</span>
        </div>
      </div>
      <div class="actions">
        <button onclick="openGoalReminderModal(${r.id})" title="Modifier">✏️</button>
        <button class="del" onclick="deleteGoalReminder(${r.id})" title="Supprimer">×</button>
      </div>
    </div>`;
  }).join('');
}

async function checkGoalReminders(){
  if(typeof isNotifEnabled === 'function' && !isNotifEnabled()) return;
  if(goalReminders.length === 0) return;

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayKey = now.toISOString().slice(0,10);
  const todayDow = now.getDay();

  for(const r of goalReminders){
    if(!r.time) continue;
    if(r.frequency === 'weekly'){
      if(r.day_of_week === null || r.day_of_week === undefined) continue;
      if(parseInt(r.day_of_week) !== todayDow) continue;
    }

    const [h, m] = r.time.split(':').map(Number);
    const rMin = h * 60 + m;
    const key = `goal_reminder_${r.id}_${todayKey}`;

    if(!localStorage.getItem(key) && Math.abs(nowMin - rMin) <= 2){
      const goal = coffres.find(c => c.id === r.goal_id);
      const title = '🎯 ' + (goal ? goal.name : 'Objectif');
      if(typeof showLocalNotification === 'function'){ await showLocalNotification(title, r.message); }
      localStorage.setItem(key, '1');
    }
  }
}

// ============================================================
// SUGGESTIONS INTELLIGENTES POUR LES OBJECTIFS
// ============================================================
function renderGoalSuggestions(){
  const el = document.getElementById('goalSuggestions');
  if(!el) return;
  if(coffres.length === 0){ el.innerHTML = '<div class="empty">Crée un objectif pour voir les suggestions.</div>'; return; }

  const suggestions = [];
  const s = computeStats();

  coffres.forEach(c => {
    const current = Number(c.current || 0);
    const goal = Number(c.goal || 1);
    const pct = (current / goal) * 100;
    const rest = goal - current;

    if(pct >= 100){
      suggestions.push({cls:'good', icon:'🏆', title:`"${escH(c.name)}" atteint !`, body:`Félicitations ! Fixe-toi un nouveau défi.`});
      return;
    }
    if(pct === 0){
      suggestions.push({cls:'urgent', icon:'🚀', title:`Démarre "${escH(c.name)}"`, body:`Commence par <strong>${fmt(goal * 0.05)}</strong> (5%).`});
      return;
    }

    if(c.target_date){
      const days = Math.ceil((new Date(c.target_date) - new Date()) / 86400000);
      if(days > 0 && days < 30){
        suggestions.push({cls:'urgent', icon:'⏱', title:`Deadline proche : ${escH(c.name)}`, body:`Reste <strong>${days} jours</strong> pour économiser <strong>${fmt(rest)}</strong>. Soit ${fmt(rest/days)}/jour.`});
      } else if(days > 0){
        const perMonth = (rest / days) * 30;
        suggestions.push({cls:'', icon:'📊', title:`Rythme pour "${escH(c.name)}"`, body:`Épargne <strong>${fmt(perMonth)}</strong> par mois pour finir à temps.`});
      } else {
        suggestions.push({cls:'urgent', icon:'⚠️', title:`Deadline dépassée : ${escH(c.name)}`, body:`Reste <strong>${fmt(rest)}</strong>. Replanifie une date cible.`});
      }
    } else {
      suggestions.push({cls:'', icon:'📈', title:`${escH(c.name)} : ${pct.toFixed(0)}%`, body:`Reste <strong>${fmt(rest)}</strong>. Ajoute ${fmt(rest/4)} chaque semaine.`});
    }
  });

  if(s.totalIn > 0){
    const monthlyPotential = s.totalIn * SAVINGS_TARGET;
    const totalMonthlyTarget = coffres.reduce((sum, c) => {
      if(!c.target_date) return sum;
      const days = Math.ceil((new Date(c.target_date) - new Date()) / 86400000);
      if(days <= 0) return sum;
      return sum + ((Number(c.goal) - Number(c.current)) / days) * 30;
    }, 0);

    if(totalMonthlyTarget > monthlyPotential){
      suggestions.push({cls:'urgent', icon:'⚠️', title:'Budget épargne serré', body:`Objectifs : <strong>${fmt(totalMonthlyTarget)}/mois</strong>. Capacité : ${fmt(monthlyPotential)}.`});
    } else if(totalMonthlyTarget > 0){
      suggestions.push({cls:'good', icon:'✅', title:'Budget épargne OK', body:`Objectifs : ${fmt(totalMonthlyTarget)}/mois. Capacité : <strong>${fmt(monthlyPotential)}</strong>.`});
    }
  }

  if(suggestions.length === 0){ el.innerHTML = '<div class="empty">Continue à ajouter de l\'épargne !</div>'; return; }

  el.innerHTML = suggestions.slice(0, 6).map(sg => `<div class="goal-suggestion ${sg.cls}"><div class="icon">${sg.icon}</div><div class="title">${sg.title}</div><div class="body">${sg.body}</div></div>`).join('');
}

// ============================================================
// MON ARGENT EN DÉTAIL (Dashboard détaillé)
// ============================================================
function renderMoneyDetails(){
  const el = document.getElementById('moneyDetailsCard');
  if(!el) return;

  const ym = monthKey();
  const monthTx = txs.filter(t => t.date && t.date.startsWith(ym) && !t.cancelled);

  // SECTION 1 : D'OÙ VIENT L'ARGENT
  const revenus = monthTx.filter(t => t.type === 'revenu');
  const totalIn = revenus.reduce((s,t) => s + Number(t.amount || 0), 0);

  const sourcesMap = {};
  revenus.forEach(t => {
    const key = t.prestation_type || t.category || 'Autre';
    if(!sourcesMap[key]) sourcesMap[key] = { total: 0, count: 0 };
    sourcesMap[key].total += Number(t.amount || 0);
    sourcesMap[key].count++;
  });
  const sources = Object.entries(sourcesMap).sort((a,b) => b[1].total - a[1].total);

  // SECTION 2 : OÙ VA L'ARGENT
  const depenses = monthTx.filter(t => t.type === 'depense');
  const totalOut = depenses.reduce((s,t) => s + Number(t.amount || 0), 0);

  const catsMap = {};
  depenses.forEach(t => {
    const key = t.category || 'Autre';
    if(!catsMap[key]) catsMap[key] = { total: 0, count: 0 };
    catsMap[key].total += Number(t.amount || 0);
    catsMap[key].count++;
  });
  const cats = Object.entries(catsMap).sort((a,b) => b[1].total - a[1].total);

  // SECTION 3 : ÉPARGNE PAR OBJECTIF
  const totalEpargne = coffres.reduce((sum, c) => sum + Number(c.current || 0), 0);
  const objectifsActifs = coffres.filter(c => Number(c.current) < Number(c.goal));

  // SECTION 4 : ARGENT À VENIR
  const seancesEnCours = shoots.filter(s => {
    const prix = Number(s.price || 0);
    const recu = Number(s.montant_recu || 0);
    return prix > 0 && recu < prix && s.status !== 'annule';
  });
  const totalAttente = seancesEnCours.reduce((sum, s) =>
    sum + Math.max(0, Number(s.price) - Number(s.montant_recu || 0)), 0);

  let html = '';

  // BLOC 1 : Revenus
  html += `
    <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 10%,transparent),color-mix(in srgb,var(--green) 2%,transparent));border-radius:14px;padding:16px;margin-bottom:14px;border:1px solid color-mix(in srgb,var(--green) 25%,transparent)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div>
          <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700">💰 Argent reçu</div>
          <div style="font-size:11px;color:var(--muted);margin-top:2px">${revenus.length} entrée${revenus.length > 1 ? 's' : ''} ce mois</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:24px;font-weight:800;color:var(--green);letter-spacing:-1px">${fmt(totalIn)}</div>
        </div>
      </div>
      ${sources.length > 0 ? sources.slice(0, 5).map(([name, data]) => {
        const pct = totalIn > 0 ? (data.total / totalIn * 100) : 0;
        return `
          <div style="margin-top:10px">
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
              <span style="color:var(--text)">• ${name}</span>
              <span style="color:var(--green);font-weight:700">${fmt(data.total)} <span style="color:var(--muted);font-weight:400">(${pct.toFixed(0)}%)</span></span>
            </div>
            <div style="height:4px;background:color-mix(in srgb,var(--green) 12%,transparent);border-radius:2px;overflow:hidden">
              <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--green),#6ee7b7);border-radius:2px"></div>
            </div>
          </div>
        `;
      }).join('') : '<div style="font-size:12px;color:var(--muted);text-align:center;padding:8px">Aucun revenu ce mois</div>'}
    </div>
  `;

  // BLOC 2 : Dépenses
  html += `
    <div style="background:linear-gradient(135deg,rgba(255,107,107,.10),rgba(255,107,107,.02));border-radius:14px;padding:16px;margin-bottom:14px;border:1px solid rgba(255,107,107,.25)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div>
          <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700">💸 Argent sorti</div>
          <div style="font-size:11px;color:var(--muted);margin-top:2px">${depenses.length} sortie${depenses.length > 1 ? 's' : ''} ce mois</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:24px;font-weight:800;color:var(--red);letter-spacing:-1px">${fmt(totalOut)}</div>
        </div>
      </div>
      ${cats.length > 0 ? cats.slice(0, 6).map(([name, data]) => {
        const pct = totalOut > 0 ? (data.total / totalOut * 100) : 0;
        return `
          <div style="margin-top:10px">
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
              <span style="color:var(--text)">• ${name}</span>
              <span style="color:var(--red);font-weight:700">${fmt(data.total)} <span style="color:var(--muted);font-weight:400">(${pct.toFixed(0)}%)</span></span>
            </div>
            <div style="height:4px;background:rgba(255,107,107,.12);border-radius:2px;overflow:hidden">
              <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--red),#ff9b9b);border-radius:2px"></div>
            </div>
          </div>
        `;
      }).join('') : '<div style="font-size:12px;color:var(--muted);text-align:center;padding:8px">Aucune dépense ce mois</div>'}
    </div>
  `;

  // BLOC 3 : Épargne
  if(totalEpargne > 0){
    html += `
      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 10%,transparent),color-mix(in srgb,var(--accent) 2%,transparent));border-radius:14px;padding:16px;margin-bottom:14px;border:1px solid color-mix(in srgb,var(--accent) 25%,transparent)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div>
            <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700">🎯 Argent épargné</div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px">${coffres.length} objectif${coffres.length > 1 ? 's' : ''} · ${objectifsActifs.length} en cours</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:24px;font-weight:800;color:var(--accent);letter-spacing:-1px">${fmt(totalEpargne)}</div>
          </div>
        </div>
        ${coffres.slice(0, 4).map(c => {
          const current = Number(c.current || 0);
          const goal = Number(c.goal || 1);
          const pct = Math.min(100, (current / goal) * 100);
          const emoji = c.emoji || getCoffreEmoji(c.name);
          const isMoney = (c.goal_type || 'money') === 'money';
          const unit = c.unit || 'FCFA';
          const valStr = isMoney ? fmt(current) : current + ' ' + unit;
          const goalStr = isMoney ? fmt(goal) : goal + ' ' + unit;
          const color = pct >= 100 ? 'var(--green)' : pct >= 50 ? 'var(--accent)' : 'var(--yellow)';
          return `
            <div style="margin-top:10px">
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text)">${escH(emoji)} ${escH(c.name)}</span>
                <span style="color:${color};font-weight:700">${valStr} <span style="color:var(--muted);font-weight:400">/ ${goalStr}</span></span>
              </div>
              <div style="height:4px;background:color-mix(in srgb,var(--accent) 12%,transparent);border-radius:2px;overflow:hidden">
                <div style="height:100%;width:${pct}%;background:${color};border-radius:2px"></div>
              </div>
            </div>
          `;
        }).join('')}
        ${coffres.length > 4 ? `<div style="font-size:11px;color:var(--muted);text-align:center;margin-top:8px">+${coffres.length - 4} autre${coffres.length - 4 > 1 ? 's' : ''}</div>` : ''}
      </div>
    `;
  }

  // BLOC 4 : À venir
  if(seancesEnCours.length > 0){
    html += `
      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--gold) 10%,transparent),color-mix(in srgb,var(--gold) 2%,transparent));border-radius:14px;padding:16px;margin-bottom:14px;border:1px solid color-mix(in srgb,var(--gold) 25%,transparent)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div>
            <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700">⏳ Argent à venir</div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px">${seancesEnCours.length} séance${seancesEnCours.length > 1 ? 's' : ''} en attente de paiement</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:24px;font-weight:800;color:var(--yellow);letter-spacing:-1px">${fmt(totalAttente)}</div>
          </div>
        </div>
        ${seancesEnCours.slice(0, 4).map(s => {
          const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
          const reste = Number(s.price) - Number(s.montant_recu || 0);
          const pct = Number(s.price) > 0 ? (Number(s.montant_recu || 0) / Number(s.price) * 100) : 0;
          const d = new Date(s.date);
          const dateStr = d.toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
          return `
            <div style="margin-top:10px">
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text)">📸 ${escH(s.type)}${client ? ' · ' + escH(client.name) : ''} <span style="color:var(--muted);font-size:11px">(${dateStr})</span></span>
                <span style="color:var(--yellow);font-weight:700">${fmt(reste)}</span>
              </div>
              <div style="height:4px;background:color-mix(in srgb,var(--gold) 12%,transparent);border-radius:2px;overflow:hidden">
                <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--accent),var(--accent-2));border-radius:2px"></div>
              </div>
            </div>
          `;
        }).join('')}
        ${seancesEnCours.length > 4 ? `<div style="font-size:11px;color:var(--muted);text-align:center;margin-top:8px">+${seancesEnCours.length - 4} autre${seancesEnCours.length - 4 > 1 ? 's' : ''}</div>` : ''}
        <button class="btn-ghost" style="margin-top:12px;width:100%;font-size:12px" onclick="showTab('photo', null)">
          📸 Voir toutes les séances
        </button>
      </div>
    `;
  }

  // RÉSUMÉ FINAL
  const solde = totalIn - totalOut;
  html += `
    <div style="background:var(--card2);border-radius:14px;padding:16px;border:1px solid var(--border)">
      <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700;text-align:center;margin-bottom:12px">📊 Résumé du mois</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div style="text-align:center;padding:10px;background:color-mix(in srgb,var(--green) 8%,transparent);border-radius:10px">
          <div style="font-size:11px;color:var(--muted);margin-bottom:2px">Reçu</div>
          <div style="font-size:16px;font-weight:800;color:var(--green)">${fmt(totalIn)}</div>
        </div>
        <div style="text-align:center;padding:10px;background:rgba(255,107,107,.08);border-radius:10px">
          <div style="font-size:11px;color:var(--muted);margin-bottom:2px">Sorti</div>
          <div style="font-size:16px;font-weight:800;color:var(--red)">${fmt(totalOut)}</div>
        </div>
        <div style="text-align:center;padding:10px;background:color-mix(in srgb,var(--accent) 8%,transparent);border-radius:10px">
          <div style="font-size:11px;color:var(--muted);margin-bottom:2px">Épargné</div>
          <div style="font-size:16px;font-weight:800;color:var(--accent)">${fmt(totalEpargne)}</div>
        </div>
        <div style="text-align:center;padding:10px;background:color-mix(in srgb,var(--gold) 8%,transparent);border-radius:10px">
          <div style="font-size:11px;color:var(--muted);margin-bottom:2px">Solde net</div>
          <div style="font-size:16px;font-weight:800;color:${solde >= 0 ? 'var(--green)' : 'var(--red)'}">${fmt(solde)}</div>
        </div>
      </div>
      <button class="btn-ghost" style="margin-top:14px;width:100%;font-size:13px" onclick="showTab('historique', null)">
        📜 Voir tout l'historique détaillé
      </button>
    </div>
  `;

  el.innerHTML = html;
}
// ============================================================
// VUE GLOBALE DU DASHBOARD
// ============================================================
function renderGlobalOverview(){
  const totalIn = txs.filter(t => t.type === 'revenu' && !t.cancelled).reduce((a,b) => a + Number(b.amount), 0);
  const totalOut = txs.filter(t => t.type === 'depense' && !t.cancelled).reduce((a,b) => a + Number(b.amount), 0);
  const totalSaved = coffres.reduce((sum, c) => sum + Number(c.current || 0), 0);
  const goalsDone = coffres.filter(c => Number(c.current) >= Number(c.goal)).length;

  const el1 = document.getElementById('globalTotalIn');
  const el2 = document.getElementById('globalTotalOut');
  const el3 = document.getElementById('globalBalance');
  const el4 = document.getElementById('globalSaved');
  const el5 = document.getElementById('globalGoalsDone');
  const el6 = document.getElementById('globalClients');

  if(el1) el1.textContent = fmt(totalIn);
  if(el2) el2.textContent = fmt(totalOut);
  if(el3) el3.textContent = fmt(totalIn - totalOut);
  if(el4) el4.textContent = fmt(totalSaved);
  if(el5) el5.textContent = goalsDone + ' / ' + coffres.length;
  if(el6) el6.textContent = clients.length;

  const analysisEl = document.getElementById('globalAnalysis');
  if(!analysisEl) return;
  if(txs.length === 0){ analysisEl.innerHTML = '<div class="empty">Ajoute des transactions pour voir l\'analyse globale.</div>'; return; }

  const lines = [];
  const months = new Set(txs.map(t => t.date.slice(0,7))).size;
  const avgMonthly = months > 0 ? totalIn / months : 0;
  const savingsRate = totalIn > 0 ? ((totalIn - totalOut) / totalIn * 100) : 0;

  lines.push(`<div class="insight ${savingsRate >= 20 ? 'good' : savingsRate >= 0 ? 'warn' : 'bad'}"><div class="title">📊 Taux d'épargne global : ${savingsRate.toFixed(0)}%</div><div>${savingsRate >= 20 ? 'Excellent ! Tu épargnes bien.' : savingsRate >= 0 ? 'Peut mieux faire. Vise 20%.' : 'Attention, tu dépenses plus que tu ne gagnes.'}</div></div>`);
  lines.push(`<div class="insight"><div class="title">💵 Revenu moyen mensuel</div><div>${fmt(avgMonthly)} sur ${months} mois d'activité</div></div>`);

  if(coffres.length > 0){
    const totalGoal = coffres.reduce((sum, c) => sum + Number(c.goal), 0);
    const pct = totalGoal > 0 ? (totalSaved / totalGoal * 100) : 0;
    lines.push(`<div class="insight ${pct >= 50 ? 'good' : 'warn'}"><div class="title">🎯 Progression globale des objectifs</div><div>${pct.toFixed(0)}% (${fmt(totalSaved)} / ${fmt(totalGoal)})</div></div>`);
  }

  analysisEl.innerHTML = lines.join('');
}

function renderDailyTip(){
  const el = document.getElementById('dailyTip');
  if(!el) return;
  const todayIndex = Math.floor(Date.now() / 86400000) % DAILY_TIPS.length;
  const tip = DAILY_TIPS[todayIndex];
  el.innerHTML = `<div class="icon">${tip.i}</div><div class="title">${tip.t}</div><div class="body">${tip.m}</div>`;
}

function renderDashboardGoalReminders(){
  const card = document.getElementById('dashboardGoalRemindersCard');
  const el = document.getElementById('dashboardGoalRemindersList');
  if(!card || !el) return;
  if(goalReminders.length === 0){ card.style.display = 'none'; return; }

  card.style.display = 'block';
  const sorted = [...goalReminders].sort((a,b) => (a.time || '').localeCompare(b.time || ''));
  const freqLabels = { daily: '🔁 Quotidien', weekly: '📅 Hebdo' };

  el.innerHTML = sorted.slice(0, 3).map(r => {
    const goal = coffres.find(c => c.id === r.goal_id);
    const goalName = goal ? goal.name : 'Objectif';
    const emoji = goal ? getCoffreEmoji(goal.name) : '🎯';
    return `<div class="goal-reminder-item"><div class="left"><div class="title">${emoji} ${escH(goalName)}</div><div class="sub"><span>⏰ ${escH(r.time)}</span><span class="badge-freq">${freqLabels[r.frequency] || ''}</span></div></div></div>`;
  }).join('') + (goalReminders.length > 3 ? `<div style="text-align:center;font-size:12px;color:var(--muted);margin-top:8px">+${goalReminders.length - 3} autre(s)</div>` : '');
}

function renderDashboardGoals(){
  const card = document.getElementById('dashboardGoalsCard');
  const el = document.getElementById('dashboardGoalsList');
  if(!card || !el) return;

  const active = coffres.filter(c => Number(c.current) < Number(c.goal));
  if(active.length === 0){ card.style.display = 'none'; return; }

  card.style.display = 'block';
  el.innerHTML = active.slice(0, 3).map(c => {
    const current = Number(c.current || 0);
    const goal = Number(c.goal || 1);
    const pct = Math.min(100, (current / goal) * 100);
    const color = getProgressionColor(pct);
    const emoji = getCoffreEmoji(c.name);
    return `<div class="top-goal-item"><div class="left"><div class="title">${emoji} ${escH(c.name)}</div><div class="sub">${fmt(current)} / ${fmt(goal)} · ${pct.toFixed(0)}%</div></div><div class="progress-mini"><div style="width:${pct}%;background:${color}"></div></div><div style="font-size:11px;color:${color};font-weight:700;margin-left:6px">${pct.toFixed(0)}%</div></div>`;
  }).join('');
}

// 🆕 Bandeau "Prochaines séances" du Tableau : les rendez-vous des 7
// prochains jours (ni annulés, ni déjà shootés), le plus proche en premier.
function renderDashboardUpcoming(){
  const card = document.getElementById('upcomingShootsCard');
  const list = document.getElementById('upcomingShootsList');
  if(!card || !list) return;

  const now = new Date();
  const nowStr = now.toISOString().slice(0,16);
  const limiteStr = new Date(now.getTime() + 7*24*60*60*1000).toISOString().slice(0,16);

  const prochaines = (shoots || [])
    .filter(s => s.date && s.date >= nowStr && s.date <= limiteStr && s.status !== 'annule' && s.status !== 'shoote')
    .sort((a,b) => (a.date || '').localeCompare(b.date || ''));

  if(prochaines.length === 0){ card.style.display = 'none'; return; }
  card.style.display = 'block';

  list.innerHTML = prochaines.map(s => {
    const client  = s.client_id ? clients.find(c => c.id === s.client_id) : null;
    const d       = new Date(s.date);
    const heure   = d.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'});
    const urgence = (typeof urgenceSeance === 'function') ? urgenceSeance(s.date) : '';
    return `<div onclick="showTab('photo', null)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div>
        <div style="font-weight:700;font-size:13px">📸 ${escH(s.type)}${client ? ' · ' + escH(client.name) : ''}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px">${heure}${s.location ? ' · 📍 ' + escH(s.location) : ''}</div>
      </div>
      <div style="font-size:11px;font-weight:700;color:var(--accent);white-space:nowrap">${urgence}</div>
    </div>`;
  }).join('');
}
// ============================================================
// MODULE IA
// ============================================================
function toggleAiConfig(){
  const body = document.getElementById('aiConfigBody');
  const arrow = document.getElementById('aiConfigArrow');
  if(!body || !arrow) return;
  const isOpen = body.style.display !== 'none';
  body.style.display = isOpen ? 'none' : 'block';
  arrow.classList.toggle('open', !isOpen);
}

function formatAnalysisText(text){
  if(!text) return '<div class="empty">Pas de contenu</div>';

  let safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = safe.split('\n');

  let sections = [];
  let currentSection = null;
  let currentContent = [];
  const sectionRegex = /^\s*(\d+)\s*[.)]\s*(.+?)$/;
  const boldRegex = /\*\*(.+?)\*\*/g;

  lines.forEach(line => {
    const match = line.match(sectionRegex);
    if(match){
      if(currentSection !== null || currentContent.length > 0){
        sections.push({num: currentSection, content: currentContent.join('\n').trim()});
      }
      currentSection = match[1];
      currentContent = [match[2]];
    } else {
      currentContent.push(line);
    }
  });
  if(currentSection !== null || currentContent.length > 0){
    sections.push({num: currentSection, content: currentContent.join('\n').trim()});
  }
  sections = sections.filter(s => s.content);
  if(sections.length === 0) sections = [{num: null, content: safe}];

  function detectColor(content){
    const lower = content.toLowerCase();
    if(/attention|danger|déficit|négatif|perte|sous-évalu|trop|⚠|🚨/i.test(content)) return 'bad';
    if(/surveille|serré|faible|augmente/i.test(lower)) return 'warn';
    if(/excellent|bravo|bon|félicitation|bien|progrès|solide|🏆|🌟/i.test(content)) return 'good';
    return '';
  }

  return sections.map(s => {
    let content = s.content;
    let title = '';
    let body = content;

    const titleMatch = content.match(/^([^:]{2,80}?)\s*:\s*([\s\S]+)$/);
    if(titleMatch){
      title = titleMatch[1].replace(/\*\*/g, '').trim();
      body = titleMatch[2];
    } else {
      const firstLineBreak = content.indexOf('\n');
      if(firstLineBreak > 0 && firstLineBreak < 100){
        title = content.substring(0, firstLineBreak).replace(/\*\*/g, '').trim();
        body = content.substring(firstLineBreak + 1);
      } else {
        title = content.replace(/\*\*/g, '').substring(0, 80);
        body = '';
      }
    }

    body = body.replace(boldRegex, '<strong>$1</strong>');
    const color = detectColor(s.content);

    return `<div class="ai-section ${color}">${s.num ? `<div class="ai-section-title"><span class="ai-section-num">${s.num}</span>${title}</div>` : ''}${!s.num && title ? `<div class="ai-section-title">${title}</div>` : ''}${body.trim() ? `<div class="ai-section-body">${body.trim().replace(/\n/g, '<br>')}</div>` : ''}</div>`;
  }).join('');
}

async function loadSavedAnalysis(){
  try {
    const user = await getCurrentUser();
    if(!user) return;

    const { data, error } = await sb.from('user_settings').select('ai_analysis, ai_analysis_date').eq('user_id', user.id).maybeSingle();
    if(error || !data || !data.ai_analysis) return;

    localStorage.setItem('ai_last_analysis', data.ai_analysis);
    localStorage.setItem('ai_last_analysis_date', data.ai_analysis_date || '');

    const outEl = document.getElementById('aiOutput');
    if(outEl) outEl.innerHTML = formatAnalysisText(data.ai_analysis);
    const cpBtn = document.getElementById('aiCopyBtn');
    const pdfBtn = document.getElementById('aiPdfBtn');
    const clBtn = document.getElementById('aiClearBtn');
    if(cpBtn) cpBtn.disabled = false;
    if(pdfBtn) pdfBtn.disabled = false;
    if(clBtn) clBtn.disabled = false;

    if(data.ai_analysis_date){
      const dateEl = document.getElementById('aiLastUpdate');
      if(dateEl){
        dateEl.textContent = '🕐 Dernière analyse : ' + data.ai_analysis_date;
        dateEl.classList.add('visible');
      }
    }
  } catch(e){ console.warn('loadSavedAnalysis error:', e); }
}

async function saveAnalysis(text){
  const dateStr = new Date().toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});
  localStorage.setItem('ai_last_analysis', text);
  localStorage.setItem('ai_last_analysis_date', dateStr);
  try {
    const user = await getCurrentUser();
    if(!user) return;
    await sb.from('user_settings').upsert({ user_id: user.id, ai_analysis: text, ai_analysis_date: dateStr }, { onConflict: 'user_id' });
  } catch(e){}
}

async function clearAnalysis(){
  if(!await agConfirm('Effacer l\'analyse ?')) return;
  localStorage.removeItem('ai_last_analysis');
  localStorage.removeItem('ai_last_analysis_date');
  try {
    const user = await getCurrentUser();
    if(user) await sb.from('user_settings').update({ ai_analysis: null, ai_analysis_date: null }).eq('user_id', user.id);
  } catch(e){}

  const outEl = document.getElementById('aiOutput');
  if(outEl) outEl.innerHTML = '<div class="empty">Clique sur <strong>Analyser</strong>.</div>';
  const dateEl = document.getElementById('aiLastUpdate');
  if(dateEl) dateEl.classList.remove('visible');
  const cpBtn = document.getElementById('aiCopyBtn');
  const pdfBtn = document.getElementById('aiPdfBtn');
  const clBtn = document.getElementById('aiClearBtn');
  if(cpBtn) cpBtn.disabled = true;
  if(pdfBtn) pdfBtn.disabled = true;
  if(clBtn) clBtn.disabled = true;
}

async function copyAnalysis(){
  const text = localStorage.getItem('ai_last_analysis');
  if(!text){ alert('Aucune analyse à copier'); return; }
  try {
    await navigator.clipboard.writeText(text);
    const btn = document.getElementById('aiCopyBtn');
    if(btn){
      btn.textContent = '✅ Copié !';
      setTimeout(() => btn.textContent = '📋 Copier', 2000);
    }
  } catch(e){
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
}

function exportAnalysisPDF(){
  const text = localStorage.getItem('ai_last_analysis');
  const date = localStorage.getItem('ai_last_analysis_date');
  if(!text){ alert('Aucune analyse à exporter'); return; }
  if(!window.jspdf || !window.jspdf.jsPDF){ alert('PDF non chargé'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFillColor(13, 15, 12);
  doc.rect(0, 0, 210, 32, 'F');
  if(window.hzPdf) window.hzPdf.logoClair(doc, 210 - 14 - 34, 10.0, 34);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text("Analyse financière IA", 14, 16);
  doc.setFontSize(10);
  if(date) doc.text(date, 14, 24);

    const cleanText = nettoyerPourPDF(text.replace(/\*\*/g, ''));
  doc.setTextColor(19, 21, 15);
  doc.setFontSize(11);
  const splitText = doc.splitTextToSize(cleanText, 180);
  let y = 42;
  const pageHeight = doc.internal.pageSize.height - 15;

  splitText.forEach(line => {
    if(y > pageHeight){ doc.addPage(); y = 15; }
    doc.text(line, 14, y);
    y += 6;
  });

  doc.save(`analyse-ia-${todayStr()}.pdf`);
}

async function saveAiConfig(){
  const providerEl = document.getElementById('aiProvider');
  const keyEl = document.getElementById('aiKey');
  const urlEl = document.getElementById('aiUrl');
  if(!providerEl || !keyEl || !urlEl) return;

  const provider = providerEl.value;
  const key = keyEl.value.trim();
  const url = urlEl.value.trim();
  if(!key){ alert("Colle ta clé"); return; }

  const cfg = {provider, key, url};
  localStorage.setItem('aiConfig', JSON.stringify(cfg));

  try {
    const user = await getCurrentUser();
    if(user){ await sb.from('user_settings').upsert({ user_id: user.id, ai_config: cfg }, { onConflict: 'user_id' }); }
  } catch(e){}

  updateAiStatus();
  alert("Enregistré et synchronisé !");
}

function updateAiStatus(){
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}

  const el = document.getElementById('aiStatus');
  if(!el) return;

  if(cfg && cfg.key){
    el.textContent = 'connectée';
    el.classList.add('on');
    const pv = document.getElementById('aiProvider');
    const kv = document.getElementById('aiKey');
    const uv = document.getElementById('aiUrl');
    if(pv) pv.value = cfg.provider;
    if(kv) kv.value = cfg.key;
    if(uv && cfg.url) uv.value = cfg.url;
  } else {
    el.textContent = 'non configurée';
    el.classList.remove('on');
  }
  toggleCustomUrl();
}

async function loadAiConfigFromSupabase(){
  try {
    const user = await getCurrentUser();
    if(!user) return;

    const { data, error } = await sb.from('user_settings').select('ai_config').eq('user_id', user.id).maybeSingle();
    if(error || !data || !data.ai_config) return;

    localStorage.setItem('aiConfig', JSON.stringify(data.ai_config));
    updateAiStatus();
  } catch(e){}
}

function toggleCustomUrl(){
  const sel = document.getElementById('aiProvider');
  if(!sel) return;
  const isCustom = sel.value === 'custom';
  const lbl = document.getElementById('aiUrlLabel');
  const inp = document.getElementById('aiUrl');
  if(lbl) lbl.style.display = isCustom ? 'block' : 'none';
  if(inp) inp.style.display = isCustom ? 'block' : 'none';
}

function buildSummary(){
  const s = computeStats();
  const lines = [
    `Devise: ${CURRENCY}`,
    `Mois: ${s.ym}`,
    `Revenus: ${Math.round(s.totalIn)}`,
    `Dépenses: ${Math.round(s.totalOut)}`,
    `Solde: ${Math.round(s.bal)}`,
    `Taux épargne: ${(s.savingsRate * 100).toFixed(1)}%`
  ];

  if(s.sortedCats.length) lines.push('Répartition: ' + s.sortedCats.map(([c,a]) => `${c}=${Math.round(a)}`).join(', '));

  if(coffres.length){
    lines.push("Objectifs:");
    coffres.forEach(c => lines.push(`- ${c.name}: ${Math.round(c.current)}/${Math.round(c.goal)} (${((c.current/c.goal)*100).toFixed(0)}%)`));
  }

  if(shoots.length){
    const ym = monthKey();
    const ms = shoots.filter(s => s.date && s.date.startsWith(ym));
    lines.push(`Séances photo ce mois: ${ms.length}`);
    const r = ms.filter(s => s.payment === 'paye').reduce((a,b) => a + Number(b.price), 0);
    lines.push(`Revenus photo: ${Math.round(r)}`);
  }

  if(clients.length) lines.push(`Clients: ${clients.length}`);
  if(inspirations.length) lines.push(`Inspirations: ${inspirations.length}`);
  if(notes.length) lines.push(`Notes: ${notes.length}`);

  const recent = [...txs].sort((a,b) => b.date.localeCompare(a.date)).slice(0, 15);
  if(recent.length){
    lines.push('Transactions récentes:');
    recent.forEach(t => lines.push(`- ${t.date} ${t.type} ${t.category} ${Math.round(t.amount)}${t.note?' ('+t.note+')':''}`));
  }
  return lines.join('\n');
}

async function callAI(prompt){
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}
  if(!cfg || !cfg.key) throw new Error("Configure ta clé dans l'onglet IA");

  if(cfg.provider === 'anthropic'){
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: AI_MODELS.anthropic,
        max_tokens: 1500,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const j = await r.json();
    if(j.error) throw new Error(j.error.message);
    return j.content?.[0]?.text || '';
  }

  if(cfg.provider === 'gemini'){
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${AI_MODELS.gemini}:generateContent?key=${cfg.key}`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({contents: [{parts: [{text: prompt}]}]})
    });
    const j = await r.json();
    if(j.error) throw new Error(j.error.message);
    return j.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  const url = cfg.provider === 'custom' && cfg.url ? cfg.url : 'https://api.openai.com/v1/chat/completions';
  const r = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.key}`},
    body: JSON.stringify({
      model: AI_MODELS.openai,
      messages: [
        { role: 'system', content: 'Tu es un conseiller financier personnel direct.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7
    })
  });
  const j = await r.json();
  if(j.error) throw new Error(j.error.message);
  return j.choices?.[0]?.message?.content || '';
}

async function askAI(){
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}
  if(!cfg || !cfg.key){ alert("Configure ta clé dans cette page"); return; }

  const out = document.getElementById('aiOutput');
  if(!out) return;
  out.innerHTML = '<div class="empty">⏳ Analyse en cours...</div>';

  const summary = buildSummary();
  const prompt = `Tu es un conseiller financier personnel. Voici le résumé :\n\n${summary}\n\nAnalyse en français, en 8 points numérotés :\n1. Diagnostic global\n2. Taux d'épargne\n3. Poste à surveiller\n4. Prévision fin de mois\n5. Combien épargner ce mois\n6. Une idée de business adaptée\n7. Action immédiate aujourd'hui\n8. Encouragement personnalisé\n\nConcret, chiffré. N'utilise PAS d'astérisques.`;

  try {
    const text = await callAI(prompt);
    if(!text || !text.trim()){ out.innerHTML = '<div class="empty">❌ Pas de réponse.</div>'; return; }

    await saveAnalysis(text);
    out.innerHTML = formatAnalysisText(text);

    const cpBtn = document.getElementById('aiCopyBtn');
    const pdfBtn = document.getElementById('aiPdfBtn');
    const clBtn = document.getElementById('aiClearBtn');
    if(cpBtn) cpBtn.disabled = false;
    if(pdfBtn) pdfBtn.disabled = false;
    if(clBtn) clBtn.disabled = false;

    const dateEl = document.getElementById('aiLastUpdate');
    if(dateEl){
      dateEl.textContent = '🕐 Dernière analyse : ' + new Date().toLocaleString('fr-FR');
      dateEl.classList.add('visible');
    }
  } catch(e){
    out.innerHTML = `<div class="empty">❌ ${e.message}</div>`;
  }
}

// ============================================================
// CHAT IA
// ============================================================
let chatHistory = [];
let chatSending = false;

async function getChatStorageKey(){
  const user = await getCurrentUser();
  return 'chat_history_' + (user?.email || 'anon');
}

async function loadChatHistory(){
  try {
    const user = await getCurrentUser();
    if(user){
      const { data, error } = await sb.from('user_settings')
        .select('chat_history')
        .eq('user_id', user.id)
        .maybeSingle();

      if(!error && data && Array.isArray(data.chat_history)){
        chatHistory = data.chat_history;
        const key = await getChatStorageKey();
        localStorage.setItem(key, JSON.stringify(chatHistory));
        return;
      }
    }
  } catch(e){
    console.warn('loadChatHistory Supabase error:', e);
  }

  try {
    const key = await getChatStorageKey();
    const raw = localStorage.getItem(key);
    chatHistory = raw ? JSON.parse(raw) : [];
  } catch(e){ chatHistory = []; }
}

async function saveChatHistory(){
  const toSave = chatHistory.slice(-50);
  chatHistory = toSave;

  try {
    const key = await getChatStorageKey();
    localStorage.setItem(key, JSON.stringify(toSave));
  } catch(e){}

  try {
    const user = await getCurrentUser();
    if(user){
      await sb.from('user_settings').upsert(
        { user_id: user.id, chat_history: toSave },
        { onConflict: 'user_id' }
      );
    }
  } catch(e){
    console.warn('saveChatHistory Supabase error:', e);
  }
}

async function openChat(){
  await loadChatHistory();
  document.getElementById('chatModalBg').classList.add('show');

  if(chatHistory.length === 0){
    const user = await getCurrentUser();
    const s = computeStats();
    const firstName = (user?.email || '').split('@')[0] || 'toi';

    const welcome = `Salut ${firstName} ! 👋\n\nJe suis ton assistant IA. Je connais déjà ta situation :\n• Solde du mois : ${fmt(s.bal)}\n• Revenus : ${fmt(s.totalIn)} | Dépenses : ${fmt(s.totalOut)}\n• ${clients.length} clients · ${shoots.length} séances · ${coffres.length} objectifs\n\nPose-moi n\'importe quelle question ! 💪`;
    chatHistory.push({ role: 'assistant', content: welcome, ts: Date.now() });
    await saveChatHistory();
  }

  renderChatMessages();
  setTimeout(() => document.getElementById('chatInput')?.focus(), 300);
}

function closeChat(){ document.getElementById('chatModalBg').classList.remove('show'); }

function sendSuggestion(text){
  const input = document.getElementById('chatInput');
  if(input){ input.value = text; sendChatMessage(); }
}

async function sendChatMessage(){
  if(chatSending) return;

  const input = document.getElementById('chatInput');
  const btn = document.getElementById('chatSendBtn');
  const text = (input?.value || '').trim();
  if(!text) return;

  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}
  if(!cfg || !cfg.key){ alert("Configure d'abord ta clé API IA."); return; }

  chatSending = true;
  input.value = '';
  input.style.height = 'auto';
  btn.disabled = true;

  chatHistory.push({ role: 'user', content: text, ts: Date.now() });
  await saveChatHistory();
  renderChatMessages();

  const loadingMsg = document.createElement('div');
  loadingMsg.className = 'chat-msg assistant typing';
  loadingMsg.id = 'chatLoading';
  loadingMsg.textContent = 'Analyse en cours';
  document.getElementById('chatMessages').appendChild(loadingMsg);
  scrollChatToBottom();

  try {
    const response = await callChatAI(text);
    document.getElementById('chatLoading')?.remove();
    chatHistory.push({ role: 'assistant', content: response, ts: Date.now() });
    await saveChatHistory();
    renderChatMessages();
  } catch(e){
    document.getElementById('chatLoading')?.remove();
    chatHistory.push({ role: 'assistant', content: '❌ Erreur : ' + e.message, ts: Date.now() });
    renderChatMessages();
  } finally {
    chatSending = false;
    btn.disabled = false;
  }
}

function buildChatContext(){
  const s = computeStats();
  const lines = [];

  lines.push('=== SITUATION FINANCIÈRE ===');
  lines.push(`Mois : ${s.ym}`);
  lines.push(`Revenus : ${Math.round(s.totalIn)} ${CURRENCY}`);
  lines.push(`Dépenses : ${Math.round(s.totalOut)} ${CURRENCY}`);
  lines.push(`Solde : ${Math.round(s.bal)} ${CURRENCY}`);
  lines.push(`Taux d'épargne : ${(s.savingsRate * 100).toFixed(1)}%`);

  if(s.sortedCats.length > 0){
    lines.push('');
    lines.push('=== DÉPENSES PAR CATÉGORIE ===');
    s.sortedCats.slice(0, 8).forEach(([cat, amt]) => {
      const pct = (amt / s.totalOut * 100).toFixed(0);
      lines.push(`• ${cat} : ${Math.round(amt)} (${pct}%)`);
    });
  }

  if(coffres.length > 0){
    lines.push('');
    lines.push('=== OBJECTIFS ===');
    coffres.forEach(c => {
      const pct = ((c.current / c.goal) * 100).toFixed(0);
      lines.push(`• ${c.name} : ${Math.round(c.current)}/${Math.round(c.goal)} (${pct}%)`);
    });
  }

  if(clients.length > 0){
    lines.push('');
    lines.push(`=== CLIENTS (${clients.length}) ===`);
    clients.slice(0, 10).forEach(c => {
      lines.push(`• ${c.name}${c.city ? ' (' + c.city + ')' : ''}${c.phone ? ' · ' + c.phone : ''}`);
    });
  }

  if(shoots.length > 0){
    lines.push('');
    lines.push('=== SÉANCES PHOTO ===');
    const sorted = [...shoots].sort((a,b) => (b.date || '').localeCompare(a.date || '')).slice(0, 10);
    sorted.forEach(sh => {
      const client = sh.client_id ? clients.find(c => c.id === sh.client_id) : null;
      const dateStr = sh.date ? new Date(sh.date).toLocaleDateString('fr-FR') : '?';
      lines.push(`• ${dateStr} · ${sh.type}${client ? ' avec ' + client.name : ''} · ${Math.round(sh.price)} · ${sh.payment === 'paye' ? 'payé' : 'impayé'}`);
    });
  }

  if(notes.length > 0){
    lines.push('');
    lines.push(`=== NOTES (${notes.filter(n => !n.archived).length} actives) ===`);
    notes.filter(n => !n.archived).slice(0, 8).forEach(n => {
      lines.push(`• [${n.category}] ${n.title || n.content.substring(0,60)}`);
    });
  }

  const recentTx = [...txs].sort((a,b) => b.date.localeCompare(a.date)).slice(0, 15);
  if(recentTx.length > 0){
    lines.push('');
    lines.push('=== TRANSACTIONS RÉCENTES ===');
    recentTx.forEach(t => {
      const sign = t.type === 'revenu' ? '+' : '-';
      lines.push(`• ${t.date} ${sign}${Math.round(t.amount)} · ${t.category}${t.note ? ' (' + t.note + ')' : ''}`);
    });
  }

  return lines.join('\n');
}

async function callChatAI(userMessage){
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}
  if(!cfg || !cfg.key) throw new Error("Configure ta clé IA");

  const context = buildChatContext();
  const recentHistory = chatHistory
    .filter(m => m.role === 'user' || m.role === 'assistant')
    .slice(-20)
    .map(m => ({ role: m.role, content: m.content }));

  if(recentHistory.length > 0 && recentHistory[recentHistory.length - 1].role === 'user'){
    recentHistory.pop();
  }

  const systemPrompt = `Tu es un assistant financier personnel, direct et concret.\n\nVoici TOUTES les données de l'utilisateur :\n\n${context}\n\nRÈGLES :\n- Réponds en français, clair et amical.\n- Base-toi sur ces données réelles.\n- Conseils CONCRETS et CHIFFRÉS.\n- Emojis avec modération.\n- N'utilise PAS d'astérisques **.`;

  const messages = [
    { role: 'user', content: systemPrompt + '\n\nRéponds juste "OK".' },
    { role: 'assistant', content: 'OK.' },
    ...recentHistory,
    { role: 'user', content: userMessage }
  ];

  if(cfg.provider === 'anthropic'){
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: AI_MODELS.anthropic,
        max_tokens: 1500,
        system: systemPrompt,
        messages: messages.slice(2)
      })
    });
    const j = await r.json();
    if(j.error) throw new Error(j.error.message);
    return j.content?.[0]?.text || 'Pas de réponse';
  }

  if(cfg.provider === 'gemini'){
    const geminiMessages = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${AI_MODELS.gemini}:generateContent?key=${cfg.key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: geminiMessages })
    });
    const j = await r.json();
    if(j.error) throw new Error(j.error.message);
    return j.candidates?.[0]?.content?.parts?.[0]?.text || 'Pas de réponse';
  }

  const url = cfg.provider === 'custom' && cfg.url ? cfg.url : 'https://api.openai.com/v1/chat/completions';
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${cfg.key}`
    },
    body: JSON.stringify({ model: AI_MODELS.openai, messages, temperature: 0.7, max_tokens: 1500 })
  });
  const j = await r.json();
  if(j.error) throw new Error(j.error.message);
  return j.choices?.[0]?.message?.content || 'Pas de réponse';
}

function renderChatMessages(){
  const el = document.getElementById('chatMessages');
  if(!el) return;

  if(chatHistory.length === 0){ el.innerHTML = '<div class="empty">Commence la conversation !</div>'; return; }

  el.innerHTML = chatHistory.map((m, idx) => {
    const isUser = m.role === 'user';
    const content = (m.content || '').replace(/\n/g, '<br>');
    return `<div class="chat-msg ${isUser ? 'user' : 'assistant'}"><div>${content}</div><div class="chat-msg-footer"><button class="chat-msg-btn" onclick="copyChatMessage(${idx})" title="Copier">📋</button></div></div>`;
  }).join('');

  scrollChatToBottom();
}

function scrollChatToBottom(){
  const el = document.getElementById('chatMessages');
  if(el) setTimeout(() => { el.scrollTop = el.scrollHeight; }, 50);
}

function copyChatMessage(idx){
  const m = chatHistory[idx];
  if(!m) return;
  const text = m.content;
  if(navigator.clipboard){
    navigator.clipboard.writeText(text).then(() => showToast('Copié !')).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text){
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  showToast('Copié !');
}

function copyFullChat(){
  if(chatHistory.length === 0){ alert('Aucun message'); return; }
  const text = chatHistory.map(m => {
    const who = m.role === 'user' ? '👤 TOI' : '🤖 IA';
    return `${who} :\n${m.content}`;
  }).join('\n\n─────────\n\n');

  if(navigator.clipboard){
    navigator.clipboard.writeText(text).then(() => showToast('Tout copié !')).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

async function clearChat(){
  if(!await agConfirm('Effacer toute la conversation sur TOUS tes appareils ?')) return;
  chatHistory = [];

  try {
    const key = await getChatStorageKey();
    localStorage.removeItem(key);
  } catch(e){}

  try {
    const user = await getCurrentUser();
    if(user){
      await sb.from('user_settings').upsert(
        { user_id: user.id, chat_history: [] },
        { onConflict: 'user_id' }
      );
    }
  } catch(e){
    console.warn('clearChat Supabase error:', e);
  }

  renderChatMessages();
  closeChat();
  setTimeout(() => openChat(), 200);
}

function cleanTextForPDF(text){
  if(!text) return '';
  return String(text)
    .replace(/[\u{1F300}-\u{1F9FF}]/gu, '')
    .replace(/[\u{2600}-\u{27BF}]/gu, '')
    .replace(/[\u{1F000}-\u{1F02F}]/gu, '')
    .replace(/[\u{1F0A0}-\u{1F0FF}]/gu, '')
    .replace(/[\u{1F100}-\u{1F1FF}]/gu, '')
    .replace(/[\u{1F200}-\u{1F2FF}]/gu, '')
    .replace(/[\u{1F600}-\u{1F64F}]/gu, '')
    .replace(/[\u{1F680}-\u{1F6FF}]/gu, '')
    .replace(/[\u{1F900}-\u{1F9FF}]/gu, '')
    .replace(/[\u{1FA00}-\u{1FAFF}]/gu, '')
    .replace(/[\u{2300}-\u{23FF}]/gu, '')
    .replace(/[\u{25A0}-\u{25FF}]/gu, '')
    .replace(/[\u{2190}-\u{21FF}]/gu, '->')
    .replace(/[—–]/g, '-')
    .replace(/['']/g, "'")
    .replace(/[""]/g, '"')
    .replace(/…/g, '...')
    .replace(/\u202F|\u00A0|\u2009/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim();
}

function exportChatPDF(){
  if(chatHistory.length === 0){ alert('Aucun message à exporter'); return; }
  if(!window.jspdf || !window.jspdf.jsPDF){ alert('PDF non chargé'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  if(window.hzPdf && window.hzPdf.sombre) window.hzPdf.sombre(doc);
  const pageWidth = 182;
  const margin = 14;
  let y = 20;

  doc.setFillColor(13, 15, 12);
  doc.rect(0, 0, 210, 28, 'F');
  if(window.hzPdf) window.hzPdf.logoClair(doc, 210 - 14 - 34, 8.0, 34);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Conversation avec l\'IA', margin, 14);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(new Date().toLocaleString('fr-FR'), margin, 22);

  y = 38;

  chatHistory.forEach(m => {
    const isUser = m.role === 'user';
    const who = isUser ? 'TOI' : 'IA';
    const dateStr = m.ts ? new Date(m.ts).toLocaleString('fr-FR', {hour: '2-digit', minute: '2-digit'}) : '';

        const cleanContent = nettoyerPourPDF(cleanTextForPDF(m.content || ''));

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    if(isUser){ doc.setTextColor(108, 140, 255); }
    else { doc.setTextColor(46, 180, 100); }

    if(y > 270){ doc.addPage(); y = 20; }
    doc.text(who + (dateStr ? '  -  ' + dateStr : ''), margin, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(19, 21, 15);
    doc.setFontSize(10);

    const lines = doc.splitTextToSize(cleanContent, pageWidth);
    lines.forEach(line => {
      if(y > 275){ doc.addPage(); y = 20; }
      doc.text(line, margin, y);
      y += 5;
    });

    y += 6;
  });

  const pageCount = doc.internal.getNumberOfPages();
  for(let i = 1; i <= pageCount; i++){
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(168, 171, 157);
    doc.text('Conversation exportée depuis Super App Henzo', 105, 290, { align: 'center' });
  }

  doc.save(`chat-ia-${todayStr()}.pdf`);
}

function showToast(message){
  const toast = document.createElement('div');
  toast.textContent = message;
  toast.style.cssText = `position: fixed; top: 20px; left: 50%; transform: translateX(-50%); background: var(--green); color: #000; padding: 10px 20px; border-radius: 20px; font-size: 13px; font-weight: 700; z-index: 999; box-shadow: 0 4px 20px rgba(0,0,0,.3);`;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity .3s';
    setTimeout(() => toast.remove(), 300);
  }, 1500);
}

// ============================================================
// MODULE ÉPARGNE PERSO
// ============================================================
function ouvrirEpargnePerso(coffreId) {
  const coffre = coffres.find(c => c.id === coffreId);
  if(!coffre) return;

  localStorage.setItem('epargne_en_cours', JSON.stringify({coffreId: coffreId, ts: Date.now()}));
  afficherModalEpargne(coffreId);
}

function afficherModalEpargne(coffreId) {
  const coffre = coffres.find(c => c.id === coffreId);
  if(!coffre) return;

  const existing = document.getElementById('epargnePersoModal');
  if(existing) existing.remove();

  const rest = Number(coffre.goal) - Number(coffre.current);

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'epargnePersoModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>🎯 Épargner dans "${escH(coffre.name)}"</h3>
        <button class="close" onclick="fermerEpargnePerso()">×</button>
      </div>
      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:14px">
        <div style="font-size:12px;color:var(--muted);margin-bottom:6px">Progression actuelle</div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div style="font-size:16px;font-weight:700;color:var(--green)">${fmt(coffre.current)}</div>
          <div style="font-size:13px;color:var(--muted)">/ ${fmt(coffre.goal)}</div>
        </div>
        <div style="font-size:12px;color:var(--yellow);margin-top:6px">Reste : ${fmt(rest)}</div>
      </div>
      <div style="background:linear-gradient(135deg,rgba(29,200,255,.15),rgba(108,140,255,.08));border-radius:12px;padding:14px;margin-bottom:14px;border:1px solid var(--wave)">
        <div style="font-weight:700;font-size:14px;margin-bottom:8px">📱 Étape 1 : Ouvre Wave</div>
        <div style="font-size:12px;color:var(--muted);line-height:1.5;margin-bottom:12px">Fais ton virement de ton compte Wave vers ton <strong>Coffre Wave</strong>. Puis reviens ici pour enregistrer.</div>
        <button class="btn-primary" style="margin:0;width:100%;background:var(--wave);color:#000;font-weight:700" onclick="ouvrirAppWave()">📲 Ouvrir Wave</button>
      </div>
      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:14px">
        <div style="font-weight:700;font-size:14px;margin-bottom:8px">✅ Étape 2 : J'ai épargné</div>
        <label>Combien as-tu épargné ? (FCFA)</label>
        <input type="number" id="epargneMontant" placeholder="Ex: 5000" inputmode="decimal" autofocus>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:10px">
          <button class="btn-ghost" style="margin:0;padding:8px;font-size:12px" onclick="setEpargneMontant(1000)">1 000</button>
          <button class="btn-ghost" style="margin:0;padding:8px;font-size:12px" onclick="setEpargneMontant(2000)">2 000</button>
          <button class="btn-ghost" style="margin:0;padding:8px;font-size:12px" onclick="setEpargneMontant(5000)">5 000</button>
          <button class="btn-ghost" style="margin:0;padding:8px;font-size:12px" onclick="setEpargneMontant(10000)">10 000</button>
          <button class="btn-ghost" style="margin:0;padding:8px;font-size:12px" onclick="setEpargneMontant(25000)">25 000</button>
          <button class="btn-ghost" style="margin:0;padding:8px;font-size:12px" onclick="setEpargneMontant(${Math.round(rest)})">Reste</button>
        </div>
        <button class="btn-primary" style="margin-top:14px;background:var(--green);width:100%" onclick="validerEpargnePerso(${coffreId})">✅ J'ai épargné</button>
      </div>
      <button class="btn-ghost" onclick="fermerEpargnePerso()">Annuler</button>
    </div>
  `;
  document.body.appendChild(modal);
  setTimeout(() => document.getElementById('epargneMontant')?.focus(), 300);
}

function setEpargneMontant(m) {
  const input = document.getElementById('epargneMontant');
  if(input) { input.value = m; input.focus(); }
}

function ouvrirAppWave() {
  const ua = navigator.userAgent.toLowerCase();
  const isMobile = /android|iphone|ipad|ipod/.test(ua);

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'waveInstructionsModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap"><h3>📱 Ouvre l'app Wave</h3><button class="close" onclick="fermerInstructionsWave()">×</button></div>
      <div style="text-align:center;padding:20px 0 10px">
        <div style="font-size:60px;margin-bottom:12px">💙</div>
        <div style="font-size:15px;color:var(--muted);line-height:1.6;margin-bottom:20px">Pour faire ton virement, ouvre <strong>manuellement</strong> l'application Wave sur ton téléphone, puis :</div>
      </div>
      <div style="background:var(--card2);border-radius:12px;padding:16px;margin-bottom:16px">
        <div style="display:flex;gap:12px;margin-bottom:12px"><div style="font-size:22px;font-weight:700;color:var(--accent)">1</div><div style="font-size:14px;line-height:1.5">Ouvre l'app <strong>Wave</strong> sur ton écran d'accueil</div></div>
        <div style="display:flex;gap:12px;margin-bottom:12px"><div style="font-size:22px;font-weight:700;color:var(--accent)">2</div><div style="font-size:14px;line-height:1.5">Va dans ton <strong>Coffre</strong> (icône rose)</div></div>
        <div style="display:flex;gap:12px;margin-bottom:12px"><div style="font-size:22px;font-weight:700;color:var(--accent)">3</div><div style="font-size:14px;line-height:1.5">Fais ton <strong>virement</strong> du montant souhaité</div></div>
        <div style="display:flex;gap:12px"><div style="font-size:22px;font-weight:700;color:var(--green)">4</div><div style="font-size:14px;line-height:1.5">Reviens ici et clique sur <strong>"✅ J'ai épargné"</strong></div></div>
      </div>
      ${isMobile
        ? `<button class="btn-primary" style="background:var(--wave);color:#000;font-weight:700;width:100%;margin-bottom:8px" onclick="tenterOuvrirWave()">📲 Essayer d'ouvrir Wave</button>`
        : `<div style="background:color-mix(in srgb,var(--yellow) 15%,transparent);border-radius:10px;padding:12px;font-size:13px;color:var(--yellow);text-align:center;margin-bottom:12px">⚠️ Cette action fonctionne uniquement depuis un téléphone</div>`
      }
      <button class="btn-ghost" style="width:100%;margin:0" onclick="fermerInstructionsWave()">J'ai compris</button>
    </div>
  `;
  document.body.appendChild(modal);
}

function tenterOuvrirWave(){
  try { window.location.href = 'wave://'; } catch(e){}
  setTimeout(() => { fermerInstructionsWave(); }, 800);
}

function fermerInstructionsWave(){
  const modal = document.getElementById('waveInstructionsModal');
  if(modal) modal.remove();
}

function fermerEpargnePerso(){
  const modal = document.getElementById('epargnePersoModal');
  if(modal) modal.remove();
  localStorage.removeItem('epargne_en_cours');
}

async function validerEpargnePerso(coffreId) {
  const montant = parseFloat(document.getElementById('epargneMontant').value);
  if(!montant || montant <= 0){ alert('Entre un montant valide'); return; }

  const coffre = coffres.find(c => c.id === coffreId);
  if(!coffre) return;

  const newCurrent = Number(coffre.current || 0) + montant;
  const result = await dbUpdate('goals', coffreId, {current: newCurrent});
  if(!result){ alert('Erreur lors de la mise à jour'); return; }

  coffre.current = newCurrent;
  fermerEpargnePerso();
  refreshAll();
  showToast(fmt(montant) + ' épargné dans "' + coffre.name + '"');

  if(newCurrent >= Number(coffre.goal)){
    setTimeout(() => alert('🎉 FÉLICITATIONS !\nTu as atteint ton objectif "' + coffre.name + '" !'), 500);
  }
}

function verifierEpargneEnCours() {
  const saved = localStorage.getItem('epargne_en_cours');
  if(!saved) return;

  try {
    const data = JSON.parse(saved);
    if(Date.now() - data.ts < 30 * 60 * 1000) {
      if(typeof coffres !== 'undefined' && coffres.length > 0) {
        setTimeout(() => {
          afficherModalEpargne(data.coffreId);
          showToast('Reprends ton épargne là où tu t\'étais arrêté');
        }, 1000);
      }
    } else {
      localStorage.removeItem('epargne_en_cours');
    }
  } catch(e) {
    localStorage.removeItem('epargne_en_cours');
  }
}

document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'visible') {
    const saved = localStorage.getItem('epargne_en_cours');
    if(saved) {
      const modal = document.getElementById('epargnePersoModal');
      if(!modal) verifierEpargneEnCours();
    }
  }
});

// ============================================================
// LIEN DE PAIEMENT CLIENT
// ============================================================
function genererLienPaiementClient(shootId) {
  const shoot = shoots.find(s => s.id === shootId);
  if(!shoot) return;
  const client = shoot.client_id ? clients.find(c => c.id === shoot.client_id) : null;
  const clientName = client ? client.name : '';
  const clientPhone = client ? (client.phone || '') : '';

  let shootDateLocal = '';
  if(shoot.date){
    const d = new Date(shoot.date);
    const tzOffset = d.getTimezoneOffset() * 60000;
    shootDateLocal = new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
  }

  ouvrirCreerLien({
    clientName: clientName,
    clientPhone: clientPhone,
    description: shoot.type + (clientName ? ' · ' + clientName : ''),
    totalAmount: Math.round(shoot.price),
    paymentType: 'complet',
    shootType: shoot.type || '',
    shootDate: shootDateLocal,
    shootLocation: shoot.location || '',
    shootNotes: shoot.notes || '',
    photoCount: shoot.photo_count || ''
  });
}

async function loadPaymentLinks() {
  try {
    const user = await getCurrentUser();
    if(!user) return;
    const { data, error } = await sb.from('payment_links').select('*').order('created_at', {ascending: false});
    if(error) { console.warn('loadPaymentLinks:', error); return; }
    paymentLinks = data || [];
    await chargerPreuvesPaiement();
  } catch(e) { console.warn('loadPaymentLinks error:', e); }
}

// ============================================================
// CAPTURES DE PAIEMENT envoyées par les clients (Orange Money, Moov Money...)
// (voir supabase/preuves-paiement.sql ; sans ce script, rien n'est affiché)
// ============================================================
let preuvesParLien = {};
async function chargerPreuvesPaiement() {
  preuvesParLien = {};
  try {
    const { data, error } = await sb.from('payment_proofs').select('*').order('created_at', { ascending: true });
    if(error || !data) return;
    data.forEach(p => { (preuvesParLien[p.link_id] = preuvesParLien[p.link_id] || []).push(p); });
  } catch(e) { /* table absente : fonction non installée, on ignore */ }
}

async function voirPreuvesLien(id) {
  const link = paymentLinks.find(l => l.id === id);
  const preuves = preuvesParLien[id] || [];
  if(!link || !preuves.length) { alert('Aucune capture pour ce lien'); return; }
  const ancien = document.getElementById('preuvesModal'); if(ancien) ancien.remove();
  const modal = document.createElement('div');
  modal.className = 'modal-bg show'; modal.id = 'preuvesModal';
  modal.innerHTML = `<div class="modal">
    <div class="modal-wrap"><h3>📎 Capture de paiement</h3><button class="close" onclick="document.getElementById('preuvesModal').remove()">×</button></div>
    <div style="font-size:13px;margin-bottom:10px"><b>${link.client_name}</b> · ${fmt(link.amount)} · <span style="font-family:monospace">PL-${String(link.id).padStart(4, '0')}</span></div>
    <div id="preuvesImages" style="display:grid;gap:10px"><div style="color:var(--muted);font-size:13px">Chargement…</div></div>
    <div style="display:grid;gap:8px;margin-top:14px">
      ${link.status === 'pending' ? `<button class="btn-primary" style="margin:0;background:var(--green);color:#000" onclick="document.getElementById('preuvesModal').remove();marquerLienPaye(${link.id})">✅ J'ai vérifié : confirmer le paiement</button>` : ''}
      <button class="btn-ghost" style="margin:0;border-color:var(--red);color:var(--red)" onclick="supprimerPreuvesLien(${link.id})">🗑 Supprimer les captures</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
  const zone = document.getElementById('preuvesImages');
  zone.innerHTML = '';
  for(const pr of preuves){
    const { data, error } = await sb.storage.from('preuves-paiement').createSignedUrl(pr.chemin, 3600);
    const bloc = document.createElement('div');
    const quand = new Date(pr.created_at).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    bloc.innerHTML = `<div style="font-size:11px;color:var(--muted);margin-bottom:4px">${pr.methode || 'Paiement'} · reçue le ${quand}</div>`;
    if(error || !data){
      bloc.innerHTML += '<div style="color:var(--red);font-size:12px">Capture introuvable</div>';
    } else {
      const a = document.createElement('a'); a.href = data.signedUrl; a.target = '_blank'; a.rel = 'noopener';
      const img = document.createElement('img'); img.src = data.signedUrl; img.alt = 'Capture de paiement';
      img.style.cssText = 'width:100%;border-radius:12px;border:1px solid var(--border-2)';
      a.appendChild(img); bloc.appendChild(a);
    }
    zone.appendChild(bloc);
  }
}

async function supprimerPreuvesLien(id) {
  const preuves = preuvesParLien[id] || [];
  if(!preuves.length) return;
  if(!await agConfirm('Supprimer définitivement ' + (preuves.length > 1 ? 'les ' + preuves.length + ' captures' : 'la capture') + ' de ce paiement ?')) return;
  try {
    await sb.storage.from('preuves-paiement').remove(preuves.map(p => p.chemin));
    await sb.from('payment_proofs').delete().eq('link_id', id);
  } catch(e) { console.warn('supprimerPreuvesLien:', e); }
  delete preuvesParLien[id];
  const m = document.getElementById('preuvesModal'); if(m) m.remove();
  renderPaymentLinks();
  showToast('Captures supprimées');
}

function ouvrirCreerLien(prefill) {
  prefill = prefill || {};

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'creerLienModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>🔗 Créer un lien de paiement</h3>
        <button class="close" onclick="fermerCreerLien()">×</button>
      </div>

      <div style="background:linear-gradient(135deg,rgba(29,200,255,.15),rgba(108,140,255,.08));border:1px solid var(--wave);border-radius:12px;padding:12px;margin-bottom:14px">
        <div style="font-weight:700;font-size:13px;margin-bottom:6px;color:var(--wave)">📌 Étape préalable</div>
        <div style="font-size:12px;color:var(--muted);line-height:1.5">Avant de créer ce lien, ouvre l'app Wave et génère un lien de paiement pour ce client.</div>
        <button class="btn-ghost" style="margin-top:10px;width:100%;padding:8px;font-size:12px;background:var(--wave);color:#000;border-color:var(--wave);font-weight:700" onclick="ouvrirAppWave()">📱 Ouvrir Wave</button>
      </div>

      <label>Nom du client</label>
      <div style="display:flex;gap:6px;align-items:stretch">
        <input type="text" id="lienClientName" placeholder="Ex: M. Kouassi" list="lienClientsList" autocomplete="off" style="flex:1" value="${(prefill.clientName || '').replace(/"/g, '&quot;')}" oninput="syncLienClientPhone()">
        <button type="button" onclick="ouvrirNouveauClientLien()" style="width:auto;padding:0 16px;margin:0;background:var(--green);color:#000;border:none;border-radius:10px;font-weight:800;font-size:18px;cursor:pointer;flex-shrink:0" title="Créer un nouveau client">➕</button>
      </div>
      <datalist id="lienClientsList">
        ${clients.map(c => `<option value="${escH(c.name)}">`).join('')}
      </datalist>

      <div id="lienNewClientWrap" style="display:none;background:var(--card2);border-radius:12px;padding:12px;margin-top:10px;border:1px solid var(--green)">
        <div style="font-size:12px;color:var(--green);font-weight:700;margin-bottom:10px">➕ Nouveau client rapide</div>

        <label style="margin-top:0">Nom complet *</label>
        <input type="text" id="lienNewClientName" placeholder="Ex: Awa Kouassi">

        <label>Téléphone (optionnel)</label>
        <input type="tel" id="lienNewClientPhone" placeholder="Ex: 07 00 00 00 00">

        <label>Ville (optionnel)</label>
        <input type="text" id="lienNewClientCity" placeholder="Ex: Abidjan" list="lienNewClientCityList" autocomplete="off">
        <datalist id="lienNewClientCityList"></datalist>

        <div style="display:flex;gap:6px;margin-top:12px">
          <button type="button" class="btn-ghost" style="margin:0;flex:1;font-size:13px" onclick="annulerNouveauClientLien()">Annuler</button>
          <button type="button" class="btn-primary" style="margin:0;flex:2;background:var(--green);font-size:13px" onclick="sauverNouveauClientLien()">✅ Créer le client</button>
        </div>
      </div>

      <label>Téléphone (optionnel)</label>
      <input type="tel" id="lienClientPhone" placeholder="Ex: 07 00 00 00 00" value="${(prefill.clientPhone || '').replace(/"/g, '&quot;')}">

      <label>Description de la prestation</label>
      <input type="text" id="lienDesc" placeholder="Ex: Shooting mariage 15 octobre" value="${(prefill.description || '').replace(/"/g, '&quot;')}">

      <label>Type de prestation (optionnel)</label>
      <input type="text" id="lienShootType" placeholder="Ex: Mariage, Portrait, Studio..." value="${(prefill.shootType || '').replace(/"/g, '&quot;')}">

      <label>Date & heure du shoot (optionnel)</label>
      <input type="datetime-local" id="lienShootDate" value="${prefill.shootDate || ''}">

      <label>Lieu du shoot (optionnel)</label>
      <input type="text" id="lienShootLocation" placeholder="Ex: Cocody, Abidjan" value="${(prefill.shootLocation || '').replace(/"/g, '&quot;')}">

      <div class="row" style="gap:8px">
        <div style="flex:1">
          <label>Durée (h)</label>
          <input type="number" id="lienShootDuration" placeholder="Ex: 4" step="0.5" inputmode="decimal" value="${prefill.shootDuration || ''}">
        </div>
        <div style="flex:1">
          <label>Nb photos</label>
          <input type="number" id="lienPhotoCount" placeholder="Ex: 250" inputmode="numeric" value="${prefill.photoCount || ''}">
        </div>
      </div>

      <label>Notes libres (optionnel)</label>
      <input type="text" id="lienShootNotes" placeholder="Ex: Retouches incluses, album 30 pages" value="${(prefill.shootNotes || '').replace(/"/g, '&quot;')}">

      <label>Mode de paiement</label>
      <select id="lienPaymentMethod" onchange="changerMoyenLien()">
        <option value="Wave">💙 Wave</option>
        <option value="Espèces">💵 Espèces</option>
        <option value="Orange Money">🟠 Orange Money</option>
        <option value="MTN Money">🟡 MTN Money</option>
        <option value="Moov Money">🔵 Moov Money</option>
        <option value="Virement bancaire">🏦 Virement</option>
        <option value="Chèque">📝 Chèque</option>
      </select>

      <label>Montant total de la prestation (FCFA)</label>
      <input type="number" id="lienTotalAmount" placeholder="Ex: 100000" inputmode="decimal" oninput="mettreAJourMontant('total')" value="${prefill.totalAmount || ''}">

            <label>Type de paiement</label>
      <select id="lienPaymentType" onchange="mettreAJourMontant('type')">
        <option value="acompte30"${prefill.paymentType === 'acompte30' ? ' selected' : ''}>💰 Acompte 30%</option>
        <option value="acompte50"${(!prefill.paymentType || prefill.paymentType === 'acompte50') ? ' selected' : ''}>💰 Acompte 50%</option>
        <option value="complet"${prefill.paymentType === 'complet' ? ' selected' : ''}>✅ Paiement complet (100%)</option>
        <option value="libre"${prefill.paymentType === 'libre' ? ' selected' : ''}>💵 Montant libre</option>
      </select>

      <div id="montantFlexBox" style="margin-top:10px">
        <label for="lienMontantFlex">💰 Montant à recevoir (FCFA), sans les frais</label>
        <div style="display:flex;gap:8px;align-items:center">
          <input type="number" id="lienMontantFlex" placeholder="Ex: 5000" inputmode="decimal" oninput="mettreAJourMontant('flex')" style="flex:2;font-size:18px;font-weight:700;text-align:center;color:var(--green)">
          <div id="lienPourcentFlex" style="flex:1;text-align:center;background:var(--card2);border-radius:10px;padding:12px;font-weight:800;font-size:18px;color:var(--accent)">0%</div>
        </div>
        <div style="font-size:11px;color:var(--muted);margin-top:6px;text-align:center">
          Tape un montant ou choisis un % : l'app calcule l'autre automatiquement
        </div>
      </div>

      <div id="fraisBloc" style="margin-top:12px;background:var(--card2);border-radius:12px;padding:12px">
        <label style="display:flex;gap:10px;align-items:center;margin:0;cursor:pointer">
          <input type="checkbox" id="lienFraisInclus" checked onchange="mettreAJourMontant('frais')" style="width:20px;height:20px;margin:0;flex:none">
          <span style="font-weight:700;font-size:13px;line-height:1.4">Ajouter les frais de paiement au montant du client</span>
        </label>
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px">
          <span style="font-size:12px;color:var(--muted);flex:1">Taux des frais du moyen choisi (%)</span>
          <input type="number" id="lienFraisTaux" value="${agEsc(String(tauxDefautMoyen('Wave')))}" step="0.1" min="0" max="20" inputmode="decimal" style="width:90px;text-align:center;margin:0" oninput="memoriserTauxMoyen((document.getElementById('lienPaymentMethod')||{}).value||'Wave', this.value);mettreAJourMontant('frais')">
        </div>
      </div>
      <div id="montantCalcule" style="background:linear-gradient(135deg,rgba(46,204,113,.15),rgba(108,140,255,.08));border-radius:12px;padding:14px;margin-top:14px;display:none">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Le client devra payer</div>
        <div id="montantCalculeValue" style="font-weight:700;color:var(--green);font-size:22px">...</div>
        <div id="montantCalculeDetail" style="font-size:12px;color:var(--muted);margin-top:6px;line-height:1.6"></div>
      </div>
      <label style="margin-top:14px">🔗 Lien Wave (automatique)</label>
      <input type="url" id="lienWaveUrl" placeholder="Laisse vide : le lien est créé avec le bon montant">
      <div style="font-size:11px;color:var(--muted);margin-top:6px;line-height:1.5">L'app crée toute seule le lien Wave avec le montant exact du paiement, rien à copier depuis Wave. Tu peux quand même coller un lien Wave si tu préfères : son montant sera vérifié.</div>

      <button class="btn-primary" style="background:var(--wave);color:#000;font-weight:700;margin-top:14px" onclick="genererLienPersonnalise()">🚀 Générer le lien</button>
    </div>
  `;
  document.body.appendChild(modal);
  setTimeout(() => {
    if(prefill.totalAmount) mettreAJourMontant();
    document.getElementById('lienClientName')?.focus();
  }, 300);
}

function fermerCreerLien(){
  const m = document.getElementById('creerLienModal');
  if(m) m.remove();
}

// Taux de frais par moyen de paiement (en %) : réglables dans le formulaire, mémorisés par moyen
const TAUX_FRAIS_DEFAUT = { 'Wave': 1, 'Orange Money': 1.5, 'Moov Money': 1.5, 'MTN Money': 1 };
function tauxDefautMoyen(m) {
  let t = NaN;
  try {
    const v = localStorage.getItem('frais_taux_' + m);
    if(v !== null && v !== '') t = parseFloat(v);
    else if(m === 'Wave' && localStorage.getItem('wave_frais_taux')) t = parseFloat(localStorage.getItem('wave_frais_taux'));
  } catch(e) {}
  if(isNaN(t)) t = TAUX_FRAIS_DEFAUT[m] != null ? TAUX_FRAIS_DEFAUT[m] : 1;
  return (t >= 0 && t < 50) ? t : 1;
}
function memoriserTauxMoyen(m, t) {
  t = parseFloat(t);
  if(!(t >= 0 && t < 50)) return;
  try { localStorage.setItem('frais_taux_' + m, String(t)); if(m === 'Wave') localStorage.setItem('wave_frais_taux', String(t)); } catch(e) {}
}
function fmtTaux(t) { return String(Math.round(Number(t) * 10) / 10).replace('.', ','); }
// Le moyen de paiement change : le taux proposé change aussi
function changerMoyenLien() {
  const m = (document.getElementById('lienPaymentMethod') || {}).value || 'Wave';
  const el = document.getElementById('lienFraisTaux');
  if(el) el.value = tauxDefautMoyen(m);
  mettreAJourMontant('frais');
}

// Frais de paiement : le client paie un peu plus pour que tu reçoives exactement le montant voulu
function tauxFraisLien() {
  const el = document.getElementById('lienFraisTaux');
  let t = el ? parseFloat(el.value) : NaN;
  if(isNaN(t)){ try { t = parseFloat(localStorage.getItem('wave_frais_taux') || '1'); } catch(e){ t = 1; } }
  return (t >= 0 && t < 50) ? t : 1;
}
function calculFraisLien(net, inclure, taux) {
  net = Math.round(Number(net) || 0);
  if(!inclure || net <= 0 || !(taux > 0)) return { net: net, frais: 0, total: net };
  const total = Math.ceil(net / (1 - taux / 100));
  return { net: net, frais: total - net, total: total };
}

function mettreAJourMontant(source) {
  const totalEl = document.getElementById('lienTotalAmount');
  const typeEl = document.getElementById('lienPaymentType');
  const flexEl = document.getElementById('lienMontantFlex');
  const pctEl = document.getElementById('lienPourcentFlex');
  const box = document.getElementById('montantCalcule');
  const value = document.getElementById('montantCalculeValue');

  if(!totalEl || !typeEl || !box || !value) return;

  const total = parseFloat(totalEl.value) || 0;
  const type = typeEl.value;

  // Étape 1 : le montant à payer suit le montant total et le type (acompte 30 %, 50 %, complet),
  // tant que l'utilisateur ne tape pas lui-même un montant dans le champ « montant à payer ».
  const lastType = typeEl.dataset.lastType || '';
  const typeChanged = lastType !== type;
  const doitRecalculer = source !== 'frais' && (source === 'type' || source === 'total' || (!source && typeChanged));

  if(doitRecalculer && flexEl){
    if(type === 'acompte30'){
      flexEl.value = total > 0 ? Math.round(total * 0.30) : '';
    } else if(type === 'acompte50'){
      flexEl.value = total > 0 ? Math.round(total * 0.50) : '';
    } else if(type === 'complet'){
      flexEl.value = total > 0 ? Math.round(total) : '';
    } else if(type === 'libre' && source === 'type'){
      flexEl.value = '';
    }
  }
  typeEl.dataset.lastType = type;

  // Étape 2 : lire le montant final
  let montantFinal = flexEl ? (parseFloat(flexEl.value) || 0) : 0;

  // Étape 3 : DÉTECTION AUTO — seulement quand l'utilisateur tape lui-même le montant à payer
  // et qu'il ne correspond plus au type choisi : on passe en « Montant libre ».
  if(source === 'flex' && total > 0 && montantFinal > 0 && type !== 'libre'){
    let montantAttendu = 0;
    if(type === 'acompte30') montantAttendu = Math.round(total * 0.30);
    else if(type === 'acompte50') montantAttendu = Math.round(total * 0.50);
    else if(type === 'complet') montantAttendu = Math.round(total);

    if(montantAttendu > 0 && montantFinal !== montantAttendu){
      typeEl.value = 'libre';
      typeEl.dataset.lastType = 'libre';
    }
  }

  // Étape 4 : mettre à jour le badge %
  if(pctEl){
    if(total > 0 && montantFinal > 0){
      const pct = (montantFinal / total) * 100;
      pctEl.textContent = pct.toFixed(1).replace('.0', '') + '%';
      pctEl.style.color = pct > 100 ? 'var(--red)' : 'var(--accent)';
    } else {
      pctEl.textContent = '0%';
      pctEl.style.color = 'var(--muted)';
    }
  }

  // Étape 5 : afficher le récap "Le client devra payer"
  if(!total || total <= 0 || montantFinal <= 0){
    box.style.display = 'none';
    return;
  }

  const inclureFrais = !!(document.getElementById('lienFraisInclus') || {}).checked;
  const calc = calculFraisLien(montantFinal, inclureFrais, tauxFraisLien());
  const nf = new Intl.NumberFormat('fr-FR');
  value.textContent = nf.format(calc.total) + ' FCFA';
  const detail = document.getElementById('montantCalculeDetail');
  if(detail) detail.innerHTML = calc.frais > 0
    ? 'Tu reçois <b style="color:var(--text)">' + nf.format(calc.net) + ' FCFA</b> · frais de paiement (' + fmtTaux(tauxFraisLien()) + ' %) inclus : ' + nf.format(calc.frais) + ' FCFA'
    : 'Tu reçois <b style="color:var(--text)">' + nf.format(calc.net) + ' FCFA</b> (sans frais ajoutés)';
  box.style.display = 'block';
    // 🆕 Afficher le bouton "Calculer les frais Wave" quand il y a un montant
  const fraisBox = document.getElementById('fraisWaveBox');
  const fraisResult = document.getElementById('fraisWaveResult');
  if(fraisBox && montantFinal > 0){
    fraisBox.style.display = 'block';
  } else if(fraisBox){
    fraisBox.style.display = 'none';
    if(fraisResult) fraisResult.style.display = 'none';
  }
}

function syncLienClientPhone(){
  const nameInput = document.getElementById('lienClientName');
  const phoneInput = document.getElementById('lienClientPhone');
  if(!nameInput || !phoneInput) return;
  const name = nameInput.value.trim().toLowerCase();
  if(!name) return;
  const found = clients.find(c => c.name.toLowerCase() === name);
  if(found && found.phone){ phoneInput.value = found.phone; }
}

function ouvrirNouveauClientLien(){
  const wrap = document.getElementById('lienNewClientWrap');
  if(!wrap) return;
  wrap.style.display = 'block';

  const dl = document.getElementById('lienNewClientCityList');
  if(dl && typeof VILLES_CI !== 'undefined'){
    dl.innerHTML = VILLES_CI.map(v => `<option value="${v}">`).join('');
  }

  setTimeout(() => document.getElementById('lienNewClientName')?.focus(), 150);
}

function annulerNouveauClientLien(){
  const wrap = document.getElementById('lienNewClientWrap');
  if(wrap) wrap.style.display = 'none';
  const n = document.getElementById('lienNewClientName');
  const p = document.getElementById('lienNewClientPhone');
  const c = document.getElementById('lienNewClientCity');
  if(n) n.value = '';
  if(p) p.value = '';
  if(c) c.value = '';
}

async function sauverNouveauClientLien(){
  const name = (document.getElementById('lienNewClientName')?.value || '').trim();
  const phone = (document.getElementById('lienNewClientPhone')?.value || '').trim();
  const city = (document.getElementById('lienNewClientCity')?.value || '').trim();

  if(!name){
    alert('Le nom du client est requis');
    document.getElementById('lienNewClientName')?.focus();
    return;
  }

  const result = await dbInsert('clients', {
    name, phone: phone || null, email: null, city: city || null, notes: null
  });

  if(!result) return;

  clients.unshift(result);

  const nameInput = document.getElementById('lienClientName');
  const phoneInput = document.getElementById('lienClientPhone');
  if(nameInput) nameInput.value = result.name;
  if(phoneInput && result.phone) phoneInput.value = result.phone;

  const dl = document.getElementById('lienClientsList');
  if(dl){ dl.innerHTML = clients.map(c => `<option value="${escH(c.name)}">`).join(''); }

  annulerNouveauClientLien();

  if(typeof renderClients === 'function') renderClients();
  if(typeof refreshAll === 'function') refreshAll();

  showToast('✅ Client créé : ' + result.name);
}

async function genererLienPersonnalise() {
  const clientName = document.getElementById('lienClientName').value.trim();
  const clientPhone = document.getElementById('lienClientPhone').value.trim();
  const totalAmount = parseFloat(document.getElementById('lienTotalAmount').value);
  const desc = document.getElementById('lienDesc').value.trim() || 'Paiement';
  let paymentType = document.getElementById('lienPaymentType').value;
  // Si on a collé tout le message de Wave (« Veuillez payer ... https://pay.wave.com/... »), on ne garde que le lien
  const waveBrut = document.getElementById('lienWaveUrl').value.trim();
  const waveTrouve = waveBrut.match(/https?:\/\/pay\.wave\.com\/[^\s"'<>]+/i);
  const waveLink = waveTrouve ? waveTrouve[0].replace(/[.,;:)\]]+$/, '') : waveBrut;

  const shootType = document.getElementById('lienShootType').value.trim();
  const shootDate = document.getElementById('lienShootDate').value || null;
  const shootLocation = document.getElementById('lienShootLocation').value.trim();
  const shootDuration = parseFloat(document.getElementById('lienShootDuration').value) || null;
  const photoCount = parseInt(document.getElementById('lienPhotoCount').value) || null;
  const shootNotes = document.getElementById('lienShootNotes').value.trim();
  const paymentMethod = document.getElementById('lienPaymentMethod').value || 'Wave';

  if(!clientName) { alert('Entrez le nom du client'); return; }
  if(!totalAmount || totalAmount <= 0) { alert('Entrez le montant total'); return; }
  if(waveLink && !waveLink.includes('pay.wave.com')) { alert('Le lien Wave semble invalide. Il doit contenir "pay.wave.com", ou laisse le champ vide.'); return; }

   // 🆕 Lire le montant depuis le champ flex en priorité
  const flexEl = document.getElementById('lienMontantFlex');
  let montant = flexEl ? (parseFloat(flexEl.value) || 0) : 0;

  // Fallback : si le champ flex est vide, on calcule selon le type
  if(montant <= 0){
    if(paymentType === 'acompte30') montant = totalAmount * 0.30;
    else if(paymentType === 'acompte50') montant = totalAmount * 0.50;
    else montant = totalAmount;
  }

  // 🆕 Sécurité : si le type n'est pas "libre" mais que le montant diffère du calcul normal → passe en libre
  if(paymentType !== 'libre'){
    let montantAttendu = totalAmount;
    if(paymentType === 'acompte30') montantAttendu = totalAmount * 0.30;
    else if(paymentType === 'acompte50') montantAttendu = totalAmount * 0.50;

    if(Math.abs(montant - montantAttendu) > 1){
      paymentType = 'libre';
    }
  }

  // Mode de paiement choisi : MTN n'est pas encore proposé aux clients sur la page de paiement
  if(paymentMethod === 'MTN Money' && !confirm('MTN Money n\'est pas encore proposé à tes clients sur la page de paiement.\n\nOK = créer quand même le lien (le client paiera avec Wave ou Orange / Moov)\nAnnuler = revenir au formulaire')) return;

  // Lien Wave : créé automatiquement avec le montant exact, ou vérifié si tu en as collé un
  // (pas de lien en ligne pour espèces, chèque, virement : seulement l'enregistrement du paiement)
  const inclureFrais = !!(document.getElementById('lienFraisInclus') || {}).checked && moyenEnLigne(paymentMethod);
  const tauxLien = tauxFraisLien();
  const calcFrais = calculFraisLien(montant, inclureFrais, tauxLien);
  // Le lien Wave est toujours calculé avec le taux de WAVE (même si le lien est pour Orange ou Moov)
  const calcWave = paymentMethod === 'Wave' ? calcFrais : calculFraisLien(montant, inclureFrais, tauxDefautMoyen('Wave'));
  const montantFinal = calcWave.total;   // montant du lien Wave (frais Wave compris)
  let waveFinal = waveLink;
  if(!moyenEnLigne(paymentMethod) && paymentMethod !== 'MTN Money'){
    waveFinal = '';
  } else if(!waveFinal){
    const idWave = (typeof BRAND !== 'undefined' && BRAND.waveId) ? BRAND.waveId : '';
    if(!idWave){ alert('ID marchand Wave introuvable : colle un lien Wave dans le champ.'); return; }
    waveFinal = 'https://pay.wave.com/m/' + idWave + '/c/ci/?amount=' + montantFinal;
  } else {
    try {
      const u = new URL(waveFinal);
      const dansLien = parseFloat(u.searchParams.get('amount'));
      if(!dansLien || Math.round(dansLien) !== montantFinal){
        const ok = confirm('Attention : le lien Wave est à ' + (dansLien ? new Intl.NumberFormat('fr-FR').format(dansLien) + ' FCFA' : 'un montant libre') + ', mais ce paiement est à ' + new Intl.NumberFormat('fr-FR').format(montantFinal) + ' FCFA.\n\nOK = corriger le lien avec ' + new Intl.NumberFormat('fr-FR').format(montantFinal) + ' FCFA\nAnnuler = revenir au formulaire');
        if(!ok) return;
        u.searchParams.set('amount', String(montantFinal));
        waveFinal = u.toString();
      }
    } catch(e) { /* lien non analysable : on le garde tel quel */ }
  }

  const result = await dbInsert('payment_links', {
    client_name: clientName,
    client_phone: clientPhone || null,
    description: desc,
    amount: Math.round(montant),
    frais: calcFrais.frais,
    taux_frais: calcFrais.frais > 0 ? tauxLien : 0,
    total_amount: Math.round(totalAmount),
    payment_type: paymentType,
    wave_link: waveFinal,
    status: 'pending',
    shoot_type: shootType || null,
    shoot_date: shootDate ? new Date(shootDate).toISOString() : null,
    shoot_location: shootLocation || null,
    shoot_duration: shootDuration,
    photo_count: photoCount,
    shoot_notes: shootNotes || null,
    payment_method: paymentMethod
  });

  if(!result) return;

  paymentLinks.unshift(result);
  fermerCreerLien();
  afficherLienGenere(result);
  renderPaymentLinks();
}

// Le lien court n'est envoyé que s'il marche vraiment pour un client (lecture anonyme avec le code secret).
// Renvoie le code à mettre dans le lien, ou '' (alors on envoie le lien long, qui fonctionne toujours).
async function codeLienCourt(id) {
  try {
    const rc = await sb.rpc('lien_code', { p_id: id });
    const code = rc && !rc.error && typeof rc.data === 'string' ? rc.data : '';
    if(!code) return '';
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/lien_paiement`, {
      method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: id, p_code: code }), signal: ctl.signal
    });
    clearTimeout(t);
    if(!r.ok) return '';
    const j = await r.json(); const row = Array.isArray(j) ? j[0] : j;
    return row && Number(row.amount) > 0 ? code : '';
  } catch(e) { return ''; }
}

// Moyens de paiement avec un lien en ligne. Les autres (espèces, chèque, virement) : pas de lien.
const MOYENS_EN_LIGNE = ['Wave', 'Orange Money', 'Moov Money'];
function moyenEnLigne(m) { return MOYENS_EN_LIGNE.indexOf(m || 'Wave') >= 0; }

async function afficherLienGenere(link) {
  const ref = 'PL-' + String(link.id).padStart(4, '0');

  const params = new URLSearchParams({
    n: link.client_name || '',
    m: link.amount || 0,
    t: link.total_amount || 0,
    d: link.description || 'Paiement',
    ty: link.payment_type || 'complet',
    pm: link.payment_method || 'Wave',
    f: link.frais || 0,
    r: link.taux_frais || 0,
    w: link.wave_link || '',
    ref: ref
  });
  // Lien court et sécurisé : client.henzostudio.com/p/PL-0034-3fa9c1d2 (numéro + code secret, détail lu dans la base).
  // Le lien long reste disponible en secours (copier le lien de secours) si besoin.
  const lienLong = `${CLIENT_URL}/pay.html?${params.toString()}`;
  const enLigne = moyenEnLigne(link.payment_method);
  const codeCourt = enLigne ? await codeLienCourt(link.id) : '';
  const lien = codeCourt ? `${CLIENT_URL}/p/${ref}-${codeCourt}` : lienLong;

  window.__lienCourant = {
    lien: lien,
    lienLong: lienLong,
    enLigne: enLigne,
    frais: Number(link.frais) || 0,
    tauxFrais: Number(link.taux_frais) || 0,
    clientName: link.client_name || 'Client',
    desc: link.description || 'Paiement',
    montant: link.amount || 0,
    phone: link.client_phone || '',
    ref: ref,
    paymentType: link.payment_type || 'complet',
    totalAmount: link.total_amount || 0,
    shootDate: link.shoot_date || null,
    shootLocation: link.shoot_location || '',
    shootType: link.shoot_type || '',
    photoCount: link.photo_count || null,
    shootDuration: link.shoot_duration || null,
    paymentMethod: link.payment_method || ''
  };

  const typeLabels = {
    'complet': '✅ Paiement complet',
    'acompte30': '💰 Acompte 30%',
    'acompte50': '💰 Acompte 50%',
    'solde': '📌 Solde restant'
  };

  const existing = document.getElementById('lienGenereModal');
  if(existing) existing.remove();

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'lienGenereModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap"><h3>✅ Lien créé</h3><button class="close" onclick="fermerLienGenere()">×</button></div>
      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:16px">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Client</div>
        <div style="font-weight:700;margin-bottom:10px">${link.client_name}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Prestation</div>
        <div style="font-weight:600;margin-bottom:10px">${escH(link.description)}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Type</div>
        <div style="font-weight:600;margin-bottom:10px">${typeLabels[link.payment_type] || 'Paiement'}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Montant à payer</div>
        <div style="font-weight:700;color:var(--green);font-size:22px;margin-bottom:6px">${fmt(Number(link.amount) + Number(link.frais || 0))}</div>
        ${Number(link.frais) > 0 ? `<div style="font-size:12px;color:var(--muted);margin-bottom:4px">dont ${fmt(link.frais)} de frais de paiement${Number(link.taux_frais) > 0 ? ' (' + fmtTaux(link.taux_frais) + ' %)' : ''} · tu reçois ${fmt(link.amount)}</div>` : ''}
        ${link.total_amount && link.total_amount > link.amount ? `<div style="font-size:12px;color:var(--muted)">sur un total de ${fmt(link.total_amount)}</div>` : ''}
        <div style="font-size:12px;color:var(--muted);margin:10px 0 4px">Référence</div>
        <div style="font-family:monospace;font-weight:600">${ref}</div>
      </div>
      ${enLigne ? `
      <div style="background:var(--card2);border-radius:10px;padding:12px;margin-bottom:14px">
        <div style="font-size:11px;color:var(--muted);margin-bottom:6px">🔗 Lien à envoyer au client</div>
        <div style="font-family:monospace;font-size:11px;color:var(--accent);word-break:break-all">${lien}</div>
      </div>
      <div style="background:rgba(29,200,255,.1);border-radius:10px;padding:10px;margin-bottom:14px;font-size:11px;color:var(--muted)">
        🔒 Le client verra ton portail Henzo. ${link.payment_method === 'Orange Money' || link.payment_method === 'Moov Money' ? 'La page s\'ouvre sur <b>' + link.payment_method + '</b> en premier ; il peut aussi payer avec Wave.' : 'Il sera redirigé vers ton lien Wave ; il peut aussi payer avec Orange Money ou Moov Money.'}
      </div>
      <div style="display:grid;gap:8px">
        <button class="btn-primary" style="margin:0;background:var(--green);width:100%" onclick="envoyerLienWhatsAppActuel()">💬 Envoyer via WhatsApp</button>
        <button class="btn-ghost" style="margin:0;width:100%" onclick="copierLienPersoActuel()">📋 Copier le lien</button>
        <button class="btn-ghost" style="margin:0;width:100%;font-size:12px;opacity:.8" onclick="copierLienSecoursActuel()">🛟 Copier le lien de secours (long)</button>
        <button class="btn-ghost" style="margin:0;width:100%" onclick="apercuLienActuel()">👁️ Aperçu</button>
      </div>` : `
      <div style="background:rgba(201,179,126,.12);border-radius:10px;padding:12px;margin-bottom:14px;font-size:12px;color:var(--muted);line-height:1.6">
        💵 <b style="color:var(--text)">Paiement par ${link.payment_method}</b> : pas de lien en ligne pour ce moyen.<br>
        Le paiement est enregistré en attente. Quand tu l'as reçu, ouvre-le dans la liste des liens et touche « Marquer payé ».
      </div>
      <div style="display:grid;gap:8px">
        <button class="btn-primary" style="margin:0;background:var(--green);width:100%" onclick="envoyerLienWhatsAppActuel()">💬 Envoyer le récapitulatif au client</button>
      </div>`}
    </div>
  `;
  document.body.appendChild(modal);
}

function fermerLienGenere(){
  const m = document.getElementById('lienGenereModal');
  if(m) m.remove();
}

function envoyerLienWhatsAppActuel() {
  const data = window.__lienCourant;
  if(!data) { alert('Erreur : lien introuvable'); return; }
  // 🆕 Calcul intelligent du type selon le % réel
  const montantPaye = Number(data.montant) || 0;
  const montantTotal = Number(data.totalAmount) || 0;
  const pct = montantTotal > 0 ? Math.round((montantPaye / montantTotal) * 100) : 0;

  let typeInfo;
  if(pct >= 100){
    typeInfo = {icon: '✅', label: 'Paiement complet'};
  } else if(pct === 50){
    typeInfo = {icon: '💰', label: 'Acompte 50%'};
  } else if(pct === 30){
    typeInfo = {icon: '💰', label: 'Acompte 30%'};
  } else {
    typeInfo = {icon: '💵', label: 'Acompte ' + pct + '%'};
  }

  let message = `Bonjour ${(window.hzPrenomDeNom ? hzPrenomDeNom(data.clientName) : data.clientName)} 👋,\n\n`;
  message += data.enLigne === false ? `Voici le récapitulatif de votre paiement :\n\n` : `Voici votre lien de paiement sécurisé :\n\n`;
  message += `📝 *Prestation :* ${data.desc}\n`;

  if(data.shootDate){
    const d = new Date(data.shootDate);
    const dateStr = d.toLocaleDateString('fr-FR', {weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'});
    const timeStr = d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
    message += `📅 *Date :* ${dateStr} à ${timeStr}\n`;
  }
  if(data.shootLocation){ message += `📍 *Lieu :* ${data.shootLocation}\n`; }
  if(data.shootDuration){ message += `⏱ *Durée :* ${data.shootDuration}h\n`; }
  if(data.photoCount){ message += `📷 *Photos :* ${data.photoCount}\n`; }
  message += `\n`;

  message += `${typeInfo.icon} *${typeInfo.label}*\n`;
  message += `💵 *Montant à payer :* ${fmt(Number(data.montant) + Number(data.frais || 0))}${data.frais > 0 ? ' (frais de paiement inclus' + (data.tauxFrais > 0 ? ' : ' + fmtTaux(data.tauxFrais) + ' %' : '') + ')' : ''}\n`;

  if(data.totalAmount && data.totalAmount > data.montant){
    const reste = data.totalAmount - data.montant;
    message += `\n📊 *Détail du paiement :*\n`;
    message += `• Total prestation : ${fmt(data.totalAmount)}\n`;
    message += `• Vous payez maintenant : ${fmt(data.montant)}\n`;
    message += `• Reste à payer plus tard : ${fmt(reste)}\n`;
  }

  if(data.ref){ message += `\n📄 *Référence :* ${data.ref}\n`; }

  if(data.enLigne === false){
    message += `\n💳 *Mode de paiement :* ${data.paymentMethod}\n\n`;
  } else {
    if(data.paymentMethod && data.paymentMethod !== 'Wave') message += `\n💳 *Mode de paiement :* ${data.paymentMethod}\n`;
    message += `\n👉 *Cliquez ici pour payer :*\n${data.lien}\n\n`;
  }
  message += `Merci pour votre confiance !\n`;
  message += `HENZO STUDIO 📸`;

  let url;
  if(data.phone) {
    const clean = data.phone.replace(/[^0-9]/g, '');
    const fullPhone = clean.startsWith('225') ? clean : '225' + clean;
    url = `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
  } else {
    url = `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  window.open(url, '_blank');
}

function copierLienPersoActuel() {
  const data = window.__lienCourant;
  if(!data) return;

  if(navigator.clipboard) {
    navigator.clipboard.writeText(data.lien).then(() => showToast('Lien copié'));
  } else {
    const ta = document.createElement('textarea');
    ta.value = data.lien;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('Lien copié');
  }
}

function copierLienSecoursActuel() {
  const data = window.__lienCourant;
  if(!data || !data.lienLong) return;
  if(navigator.clipboard) navigator.clipboard.writeText(data.lienLong).then(() => showToast('Lien de secours copié'));
  else { const ta = document.createElement('textarea'); ta.value = data.lienLong; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); showToast('Lien de secours copié'); }
}

function apercuLienActuel() {
  const data = window.__lienCourant;
  if(!data) return;
  window.open(data.lien, '_blank');
}

// ============================================================
// REÇU PDF CLIENT
// ============================================================
function ouvrirRecuModal(linkId) {
  const l = paymentLinks.find(x => x.id === linkId);
  if(!l) { alert('Lien introuvable'); return; }

  const existing = document.getElementById('recuModal');
  if(existing) existing.remove();

  const ref = 'PL-' + String(l.id).padStart(4, '0');
  const paidDate = l.paid_at
    ? new Date(l.paid_at).toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'})
    : new Date().toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});

  const typeLabels = {
    'complet': '✅ Paiement complet',
    'acompte30': '💰 Acompte 30%',
    'acompte50': '💰 Acompte 50%',
    'solde': '📌 Solde restant'
  };

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'recuModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>✅ Paiement reçu</h3>
        <button class="close" onclick="fermerRecuModal()">×</button>
      </div>

      <div style="text-align:center;margin-bottom:20px">
        <div style="width:80px;height:80px;border-radius:50%;background:linear-gradient(135deg,var(--green),#10b981);color:var(--on-green,#0d0f0c);display:inline-flex;align-items:center;justify-content:center;font-size:42px;box-shadow:0 10px 30px color-mix(in srgb,var(--green) 40%,transparent)">✓</div>
      </div>

      <div style="background:var(--card2);border-radius:14px;padding:16px;margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted);font-size:12px">Client</span>
          <span style="font-weight:600">${l.client_name || '-'}</span>
        </div>
        ${l.client_phone ? `
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted);font-size:12px">Téléphone</span>
          <span style="font-weight:600">${l.client_phone}</span>
        </div>` : ''}
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted);font-size:12px">Prestation</span>
          <span style="font-weight:600;text-align:right">${l.description || 'Paiement'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted);font-size:12px">Type</span>
          <span style="font-weight:600">${typeLabels[l.payment_type] || 'Paiement'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted);font-size:12px">Montant payé</span>
          <span style="font-weight:800;color:var(--green);font-size:16px">${fmt(l.amount)}</span>
        </div>
        ${l.total_amount && l.total_amount > l.amount ? `
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted);font-size:12px">Total prestation</span>
          <span style="font-weight:600">${fmt(l.total_amount)}</span>
        </div>` : ''}
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted);font-size:12px">Référence</span>
          <span style="font-family:monospace;color:var(--gold-soft);font-weight:700">${ref}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:8px 0">
          <span style="color:var(--muted);font-size:12px">Payé le</span>
          <span style="font-weight:600;font-size:12px">${paidDate}</span>
        </div>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--gold) 12%,transparent),color-mix(in srgb,var(--gold) 5%,transparent));border:1px solid color-mix(in srgb,var(--gold) 25%,transparent);border-radius:12px;padding:12px;margin-bottom:16px;font-size:12px;color:var(--gold-soft);line-height:1.5">
        📄 <strong>Génère le reçu PDF</strong> et envoie-le au client pour qu'il ait une preuve officielle de son paiement.
      </div>

      <div style="display:grid;gap:8px">
        <button class="btn-primary" style="margin:0;background:linear-gradient(135deg,#25D366,#128C7E);width:100%;color:#fff" onclick="envoyerRecuWhatsApp(${l.id})">
          💬 Envoyer le reçu sur WhatsApp
        </button>
        <button class="btn-primary" style="margin:0;background:var(--accent);color:var(--on-accent,#0d0f0c);width:100%" onclick="telechargerRecuClient(${l.id})">
          ⬇️ Télécharger le reçu PDF
        </button>
        <button class="btn-ghost" style="margin:0;width:100%" onclick="fermerRecuModal()">
          Fermer
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

function fermerRecuModal() {
  const m = document.getElementById('recuModal');
  if(m) m.remove();
}

function genererRecuPDFClient(link) {
  if(!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('Le générateur de PDF n\'est pas chargé. Vérifie ta connexion.');
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  if(window.hzPdf && window.hzPdf.sombre) window.hzPdf.sombre(doc);
  const pageWidth = 210;
  const margin = 14;
  const ref = 'PL-' + String(link.id).padStart(4, '0');
  const paidDate = link.paid_at ? new Date(link.paid_at) : new Date();

  const cleanStr = (s) => String(s || '')
    .replace(/[\u202F\u00A0\u2009]/g, ' ')
    .replace(/[—–]/g, '-')
    .replace(/['']/g, "'")
    .replace(/[""]/g, '"')
    .replace(/…/g, '...');

  const formatNum = (n) => cleanStr(new Intl.NumberFormat('fr-FR').format(Math.round(n)));

  const typeLabels = {
    'complet': 'Paiement complet',
    'acompte30': 'Acompte 30%',
    'acompte50': 'Acompte 50%',
    'solde': 'Solde restant'
  };

  // En-tête charte Henzo Studio : logo à gauche, titre à droite, filet vert olive
  const H = window.hzPdf || null;
  const lh = H ? H.logo(doc, margin, 12, 46) : 0;
  if(!lh){
    doc.setTextColor(19, 21, 15);
    doc.setFont('times', 'bold');
    doc.setFontSize(20);
    doc.text('HENZO STUDIO', margin, 22);
  }

  doc.setTextColor(19, 21, 15);
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.text('Reçu de paiement', pageWidth - margin, 20, { align: 'right' });

  doc.setTextColor(92, 95, 84);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('N° ' + ref, pageWidth - margin, 27, { align: 'right' });
  doc.text(paidDate.toLocaleDateString('fr-FR'), pageWidth - margin, 33, { align: 'right' });

  doc.setDrawColor(95, 110, 58);
  doc.setLineWidth(0.6);
  doc.line(margin, 40, pageWidth - margin, 40);

  doc.setFillColor(234, 231, 223);
  doc.roundedRect(margin, 50, pageWidth - margin * 2, 14, 2, 2, 'F');
  doc.setTextColor(95, 110, 58);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('PAIEMENT REÇU ET CONFIRMÉ', pageWidth / 2, 59, { align: 'center' });

  let y = 78;
  const colWidth = (pageWidth - margin * 2 - 6) / 2;

  doc.setTextColor(92, 95, 84);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('ÉMETTEUR', margin, y);

  doc.setTextColor(19, 21, 15);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('HENZO STUDIO', margin, y + 6);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(92, 95, 84);
  doc.text('Studio photo & vidéo', margin, y + 12);
  doc.text('Ahougnansou, Bouaké · Côte d\'Ivoire', margin, y + 17);
  doc.text('+225 01 70 99 89 64', margin, y + 22);
  doc.text('contact@henzostudio.com', margin, y + 27);
  doc.setTextColor(95, 110, 58);
  doc.text('henzostudio.com', margin, y + 32);

  const colRight = margin + colWidth + 6;
  doc.setTextColor(92, 95, 84);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('CLIENT', colRight, y);

  doc.setTextColor(19, 21, 15);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(cleanStr(link.client_name) || '-', colRight, y + 6);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(92, 95, 84);
  if(link.client_phone) doc.text('Tel : ' + cleanStr(link.client_phone), colRight, y + 12);

  y += 42;

  doc.setDrawColor(226, 224, 214);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  doc.setTextColor(92, 95, 84);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('DÉTAILS DE LA PRESTATION', margin, y);
  y += 8;

  const details = [];
  const typeShoot = cleanStr(link.shoot_type);
  let descr = cleanStr(link.description);
  // Le type est souvent répété au début de la description (« Dot · Mr ... ») : on l'enlève
  if(typeShoot && descr.toLowerCase().indexOf(typeShoot.toLowerCase()) === 0) descr = descr.slice(typeShoot.length).replace(/^[\s·\-:]+/, '');
  if(descr && cleanStr(link.client_name) && descr.toLowerCase() === cleanStr(link.client_name).toLowerCase()) descr = '';
  if(typeShoot) details.push(['Prestation', typeShoot]);
  if(descr) details.push(['Détail', descr]);
  if(!typeShoot && !descr) details.push(['Prestation', 'Paiement']);

  if(link.shoot_date){
    const d = new Date(link.shoot_date);
    const dateStr = d.toLocaleDateString('fr-FR', {weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'});
    const timeStr = d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
    details.push(['Date du shoot', dateStr]);
    if(d.getHours() || d.getMinutes()) details.push(['Heure', timeStr]);
  }
  if(link.shoot_location) details.push(['Lieu', cleanStr(link.shoot_location)]);
  if(link.shoot_duration) details.push(['Durée', link.shoot_duration + ' h']);
  if(link.photo_count) details.push(['Nombre de photos', link.photo_count + ' photos']);
  if(link.payment_method) details.push(['Mode de paiement', cleanStr(link.payment_method)]);

  doc.setTextColor(19, 21, 15);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  details.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(92, 95, 84);
    doc.text(label + ' :', margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(19, 21, 15);
    const valueLines = doc.splitTextToSize(value, pageWidth - margin * 2 - 50);
    doc.text(valueLines, margin + 45, y);
    y += Math.max(6, valueLines.length * 5);
    // filet léger entre les lignes, pour une lecture plus claire
    doc.setDrawColor(236, 234, 226);
    doc.setLineWidth(0.2);
    doc.line(margin, y - 2.6, pageWidth - margin, y - 2.6);

    if(y > 240){ doc.addPage(); y = 20; }
  });

  if(link.shoot_notes){
    y += 4;
    doc.setDrawColor(226, 224, 214);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(92, 95, 84);
    doc.setFontSize(8);
    doc.text('NOTES', margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(19, 21, 15);
    doc.setFontSize(10);
    const noteLines = doc.splitTextToSize(cleanStr(link.shoot_notes), pageWidth - margin * 2);
    noteLines.forEach(line => {
      if(y > 270){ doc.addPage(); y = 20; }
      doc.text(line, margin, y);
      y += 5;
    });
  }

  y += 6;
  doc.setFontSize(10);
  doc.setTextColor(92, 95, 84);
  doc.setFont('helvetica', 'normal');
  doc.text('Type de paiement : ' + (typeLabels[link.payment_type] || 'Paiement'), margin, y);

  if(link.created_at){
    const createdStr = new Date(link.created_at).toLocaleDateString('fr-FR');
    doc.text('Lien émis le : ' + createdStr, pageWidth - margin, y, { align: 'right' });
  }

  y += 14;

  const boxHeight = 48;
  doc.setFillColor(234, 231, 223);
  doc.roundedRect(margin, y, pageWidth - margin * 2, boxHeight, 3, 3, 'F');

  doc.setDrawColor(95, 110, 58);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, pageWidth - margin * 2, boxHeight, 3, 3, 'S');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(92, 95, 84);
  doc.text('MONTANT PAYÉ', margin + 8, y + 13);

  doc.setFontSize(24);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(95, 110, 58);
  // Le client a payé le montant + les frais de paiement : c'est ce montant qui figure sur le reçu
  const fraisRecu = Number(link.frais) || 0;
  const amountStr = formatNum(Number(link.amount) + fraisRecu) + ' FCFA';
  doc.text(amountStr, margin + 8, y + 32);
  if(fraisRecu > 0){
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(92, 95, 84);
    doc.text('dont frais de paiement' + (Number(link.taux_frais) > 0 ? ' (' + String(Math.round(Number(link.taux_frais) * 10) / 10).replace('.', ',') + ' %)' : '') + ' : ' + formatNum(fraisRecu) + ' FCFA', margin + 8, y + 37.5);
  }

  if(link.total_amount && link.total_amount > link.amount) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(92, 95, 84);
    const totalStr = 'sur un total de ' + formatNum(link.total_amount) + ' FCFA';
    const restStr = 'Reste à payer : ' + formatNum(link.total_amount - link.amount) + ' FCFA';
    doc.text(totalStr, margin + 8, y + 42);
    doc.text(restStr, pageWidth - margin - 8, y + 42, { align: 'right' });
  } else {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(92, 95, 84);
    doc.text('Paiement intégral', margin + 8, y + 42);
  }

  y += boxHeight + 6;

  doc.setDrawColor(226, 224, 214);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);

  doc.setFontSize(9);
  doc.setTextColor(92, 95, 84);
  doc.setFont('helvetica', 'normal');
  doc.text('Ce reçu atteste du paiement reçu par HENZO STUDIO.', pageWidth / 2, y + 7, { align: 'center' });
  doc.text('Merci pour votre confiance !', pageWidth / 2, y + 12, { align: 'center' });

  // Coordonnées juste sous le remerciement (position fixe avant : elles se chevauchaient)
  doc.setFontSize(8);
  doc.setTextColor(95, 110, 58);
  doc.text('contact@henzostudio.com  ·  +225 01 70 99 89 64  ·  henzostudio.com', pageWidth / 2, y + 19, { align: 'center' });

  return doc;
}

function telechargerRecuClient(linkId) {
  const link = paymentLinks.find(x => x.id === linkId);
  if(!link) { alert('Lien introuvable'); return; }

  try {
    const doc = genererRecuPDFClient(link);
    const ref = 'PL-' + String(link.id).padStart(4, '0');
    const safeName = (link.client_name || 'client').replace(/[^a-zA-Z0-9]/g, '-');
    doc.save(`Recu-${ref}-${safeName}.pdf`);
    showToast('Reçu téléchargé');
  } catch(e) {
    console.error(e);
    alert('Erreur PDF : ' + e.message);
  }
}

async function envoyerRecuWhatsApp(linkId) {
  const link = paymentLinks.find(x => x.id === linkId);
  if(!link) { alert('Lien introuvable'); return; }

  const ref = 'PL-' + String(link.id).padStart(4, '0');
  const amountStr = fmt(link.amount);

  const message =
    `Bonjour ${(window.hzPrenomDeNom ? hzPrenomDeNom(link.client_name || '') : link.client_name || '')} 👋,\n\n` +
    `Merci pour votre paiement de ${amountStr} 💚\n\n` +
    `📝 Prestation : ${link.description || 'Paiement'}\n` +
    `📄 Référence : ${ref}\n` +
    `✅ Statut : PAYÉ\n\n` +
    `Vous trouverez votre reçu en pièce jointe 📎\n\n` +
    `Merci pour votre confiance !\n` +
    `HENZO STUDIO 📸`;

  let waUrl;
  if(link.client_phone) {
    const clean = link.client_phone.replace(/[^0-9]/g, '');
    const fullPhone = clean.startsWith('225') ? clean : '225' + clean;
    waUrl = `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
  } else {
    waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  }

  try {
    const doc = genererRecuPDFClient(link);
    const pdfBlob = doc.output('blob');
    const fileName = `Recu-${ref}.pdf`;
    const file = new File([pdfBlob], fileName, { type: 'application/pdf' });

    if(navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: 'Reçu Henzo Studio',
        text: message
      });
      showToast('Reçu partagé');
      return;
    }
  } catch(shareErr) {
    if(shareErr.name === 'AbortError') return;
    console.warn('Web Share indisponible, fallback WhatsApp Web:', shareErr);
  }

  try {
    const doc = genererRecuPDFClient(link);
    doc.save(`Recu-${ref}.pdf`);
    setTimeout(() => { window.open(waUrl, '_blank'); }, 500);
    showToast('Reçu téléchargé · Ajoute-le sur WhatsApp');
  } catch(e) {
    console.error(e);
    alert('Erreur PDF : ' + e.message);
  }
}

// Retrouve la séance d'un lien de paiement (même client, même type, même jour si connu)
function seanceDuLien(link){
  if(link.shoot_id) return shoots.find(s => s.id === link.shoot_id) || null;
  if(!link.shoot_type) return null;
  const nom = String(link.client_name || '').trim().toLowerCase();
  const jour = link.shoot_date ? new Date(link.shoot_date).toDateString() : null;
  const liste = seancesAPayer().filter(s => {
    const c = s.client_id ? clients.find(x => x.id === s.client_id) : null;
    if(!c || String(c.name).trim().toLowerCase() !== nom) return false;
    if(s.type !== link.shoot_type) return false;
    if(jour && s.date && new Date(s.date).toDateString() !== jour) return false;
    return true;
  });
  return liste.length === 1 ? liste[0] : null;
}

async function marquerLienPaye(id) {
  const link = paymentLinks.find(l => l.id === id);
  if(!link) { alert('Lien introuvable'); return; }

  // Lien d'une séance : on passe par la fenêtre "Paiement reçu" (le lien est marqué payé à la fin)
  const seance = seanceDuLien(link);
  if(seance){
    openPaiementSeance(seance.id, { montant: Number(link.amount), method: link.payment_method || 'Wave', linkId: link.id });
    return;
  }

  if(!await agConfirm(`Confirmer que tu as reçu ${fmt(link.amount)} pour "${link.description}" ?`)) return;

  const result = await dbUpdate('payment_links', id, {
    status: 'paid',
    paid_at: new Date().toISOString()
  });
  if(!result) return;

  const idx = paymentLinks.findIndex(l => l.id === id);
  if(idx >= 0) paymentLinks[idx] = result;

  const txResult = await dbInsert('transactions', {
    type: 'revenu',
    amount: Number(link.amount),
    category: 'Shooting photo',
    note: (link.description || 'Paiement') + ' · ' + (link.client_name || ''),
    date: todayStr()
  });

  if(txResult){ txs.unshift(txResult); }

  renderPaymentLinks();
  refreshAll();
  showToast(fmt(link.amount) + ' ajouté aux revenus');

  setTimeout(() => {
    demarrerAssistant({
      amount: Number(link.amount),
      prestationType: link.description || 'Paiement',
      clientName: link.client_name || '',
      location: '',
      source: 'Lien de paiement'
    });
  }, 500);
}

function ouvrirModifierLien(id) {
  const l = paymentLinks.find(x => x.id === id);
  if(!l){ alert('Lien introuvable'); return; }
  const paye = l.status === 'paid';
  const ancien = document.getElementById('modifLienModal'); if(ancien) ancien.remove();
  const e = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const taux = Number(l.taux_frais) > 0 ? Number(l.taux_frais) : tauxDefautMoyen(l.payment_method || 'Wave');
  const methodes = ['Wave', 'Orange Money', 'Moov Money', 'MTN Money', 'Espèces', 'Virement bancaire', 'Chèque'];
  const typeInit = ['acompte30', 'acompte50', 'complet', 'libre'].indexOf(l.payment_type) >= 0 ? l.payment_type : 'libre';
  const modal = document.createElement('div');
  modal.className = 'modal-bg show'; modal.id = 'modifLienModal';
  modal.innerHTML = `<div class="modal">
    <div class="modal-wrap"><h3>✏️ Modifier le lien</h3><button class="close" onclick="document.getElementById('modifLienModal').remove()">×</button></div>
    <div style="font-size:12px;color:var(--muted);margin-bottom:10px;font-family:monospace">PL-${String(l.id).padStart(4, '0')}${paye ? ' · déjà payé : montant et moyen verrouillés' : ''}</div>
    <label>Nom du client</label>
    <input type="text" id="mlNom" value="${e(l.client_name)}">
    <label>Téléphone du client</label>
    <input type="tel" id="mlTel" value="${e(l.client_phone)}" inputmode="tel">
    <label>Description</label>
    <input type="text" id="mlDesc" value="${e(l.description)}">
    <label>Montant total de la prestation (FCFA)</label>
    <input type="number" id="mlTotal" value="${e(l.total_amount || '')}" inputmode="decimal" oninput="majModifLien('total')" ${paye ? 'disabled' : ''}>
    <label>Type de paiement</label>
    <select id="mlType" onchange="majModifLien('type')" ${paye ? 'disabled' : ''}>
      <option value="acompte30"${typeInit === 'acompte30' ? ' selected' : ''}>💰 Acompte 30%</option>
      <option value="acompte50"${typeInit === 'acompte50' ? ' selected' : ''}>💰 Acompte 50%</option>
      <option value="complet"${typeInit === 'complet' ? ' selected' : ''}>✅ Paiement complet (100%)</option>
      <option value="libre"${typeInit === 'libre' ? ' selected' : ''}>💵 Montant libre</option>
    </select>
    <label>Montant à recevoir (FCFA), sans les frais</label>
    <div style="display:flex;gap:8px;align-items:center">
      <input type="number" id="mlMontant" value="${e(l.amount)}" inputmode="decimal" oninput="majModifLien('flex')" style="flex:2" ${paye ? 'disabled' : ''}>
      <div id="mlPct" style="flex:1;text-align:center;background:var(--card2);border-radius:10px;padding:12px;font-weight:800;color:var(--accent)">0%</div>
    </div>
    <label>Mode de paiement</label>
    <select id="mlMethode" onchange="(function(){var t=document.getElementById('mlTaux'); if(t) t.value=tauxDefautMoyen(document.getElementById('mlMethode').value);})();majModifLien('frais')" ${paye ? 'disabled' : ''}>${methodes.map(m => `<option value="${m}"${(l.payment_method || 'Wave') === m ? ' selected' : ''}>${m}</option>`).join('')}</select>
    ${paye ? '' : `<div style="margin-top:12px;background:var(--card2);border-radius:12px;padding:12px">
      <label style="display:flex;gap:10px;align-items:center;margin:0;cursor:pointer">
        <input type="checkbox" id="mlFrais" ${(Number(l.frais) > 0 || moyenEnLigne(l.payment_method)) ? 'checked' : ''} onchange="majModifLien('frais')" style="width:20px;height:20px;margin:0;flex:none">
        <span style="font-size:13px;font-weight:700">Ajouter les frais de paiement au montant du client</span></label>
      <div style="display:flex;gap:8px;align-items:center;margin-top:8px">
        <span style="font-size:12px;color:var(--muted);flex:1">Taux des frais du moyen choisi (%)</span>
        <input type="number" id="mlTaux" value="${taux}" step="0.1" min="0" max="20" inputmode="decimal" style="width:90px;text-align:center;margin:0" oninput="memoriserTauxMoyen((document.getElementById('mlMethode')||{}).value||'Wave', this.value);majModifLien('frais')">
      </div>
    </div>
    <div id="mlRecap" style="background:linear-gradient(135deg,rgba(46,204,113,.15),rgba(108,140,255,.08));border-radius:12px;padding:14px;margin-top:12px">
      <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Le client devra payer</div>
      <div id="mlRecapValeur" style="font-weight:700;color:var(--green);font-size:22px">...</div>
      <div id="mlRecapDetail" style="font-size:12px;color:var(--muted);margin-top:6px;line-height:1.6"></div>
    </div>`}
    <div style="font-size:11px;color:var(--muted);margin-top:10px;line-height:1.5">Après l'enregistrement, le nouveau lien s'affiche pour que tu puisses le renvoyer au client. Un ancien lien déjà envoyé peut garder l'ancien montant : utilise le nouveau.</div>
    <button class="btn-primary" style="margin-top:14px;width:100%" onclick="enregistrerModifLien(${l.id})">💾 Enregistrer</button>
  </div>`;
  document.body.appendChild(modal);
  majModifLien('init');
}

// Met à jour le montant à recevoir, les frais et le récapitulatif dans la fenêtre « Modifier » (même logique que la création)
function majModifLien(source) {
  const g = x => document.getElementById(x);
  if(!g('mlTotal') || !g('mlMontant')) return;
  const total = parseFloat(g('mlTotal').value) || 0;
  const type = g('mlType') ? g('mlType').value : 'libre';
  if(source === 'total' || source === 'type'){
    if(type === 'acompte30' && total > 0) g('mlMontant').value = Math.round(total * 0.30);
    else if(type === 'acompte50' && total > 0) g('mlMontant').value = Math.round(total * 0.50);
    else if(type === 'complet' && total > 0) g('mlMontant').value = Math.round(total);
  }
  let montant = parseFloat(g('mlMontant').value) || 0;
  if(source === 'flex' && total > 0 && type !== 'libre'){
    const attendu = type === 'acompte30' ? Math.round(total * 0.30) : type === 'acompte50' ? Math.round(total * 0.50) : Math.round(total);
    if(montant !== attendu) g('mlType').value = 'libre';
  }
  const pct = g('mlPct');
  if(pct){
    pct.textContent = total > 0 && montant > 0 ? ((montant / total) * 100).toFixed(1).replace('.0', '') + '%' : '0%';
    pct.style.color = total > 0 && montant > total ? 'var(--red)' : 'var(--accent)';
  }
  if(!g('mlRecap')) return;
  const methode = g('mlMethode') ? g('mlMethode').value : 'Wave';
  const inclure = !!(g('mlFrais') || {}).checked && moyenEnLigne(methode);
  const calc = calculFraisLien(montant, inclure, (() => { const t = parseFloat((g('mlTaux') || {}).value); return (t >= 0 && t < 50) ? t : 1; })());
  const nf = new Intl.NumberFormat('fr-FR');
  g('mlRecapValeur').textContent = montant > 0 ? nf.format(calc.total) + ' FCFA' : '—';
  g('mlRecapDetail').innerHTML = montant <= 0 ? '' : (calc.frais > 0
    ? 'Tu reçois <b style="color:var(--text)">' + nf.format(calc.net) + ' FCFA</b> · frais de paiement (' + fmtTaux((() => { const t = parseFloat((g('mlTaux') || {}).value); return (t >= 0 && t < 50) ? t : 1; })()) + ' %) inclus : ' + nf.format(calc.frais) + ' FCFA'
    : 'Tu reçois <b style="color:var(--text)">' + nf.format(calc.net) + ' FCFA</b> (sans frais ajoutés)');
}

async function enregistrerModifLien(id) {
  const l = paymentLinks.find(x => x.id === id);
  if(!l) return;
  const nom = document.getElementById('mlNom').value.trim();
  if(!nom){ alert('Entre le nom du client'); return; }
  const patch = {
    client_name: nom,
    client_phone: document.getElementById('mlTel').value.trim() || null,
    description: document.getElementById('mlDesc').value.trim() || 'Paiement'
  };
  if(l.status !== 'paid'){
    const total = parseFloat(document.getElementById('mlTotal').value) || 0;
    const montant = parseFloat(document.getElementById('mlMontant').value) || 0;
    const methode = document.getElementById('mlMethode').value || 'Wave';
    if(montant <= 0){ alert('Entre le montant à recevoir'); return; }
    if(total > 0 && montant > total){ alert('Le montant à recevoir ne peut pas dépasser le total de la prestation'); return; }
    const inclure = !!(document.getElementById('mlFrais') || {}).checked && moyenEnLigne(methode);
    let taux = parseFloat((document.getElementById('mlTaux') || {}).value);
    if(!(taux >= 0 && taux < 50)) taux = 1;
    const calc = calculFraisLien(montant, inclure, taux);
    // Le lien Wave utilise toujours le taux de WAVE
    const calcW = methode === 'Wave' ? calc : calculFraisLien(montant, inclure, tauxDefautMoyen('Wave'));
    let wave = '';
    if(moyenEnLigne(methode) || methode === 'MTN Money'){
      const idWave = (typeof BRAND !== 'undefined' && BRAND.waveId) ? BRAND.waveId : '';
      wave = idWave ? 'https://pay.wave.com/m/' + idWave + '/c/ci/?amount=' + calcW.total : (l.wave_link || '');
      // lien Wave collé à la main à l'origine : on corrige seulement son montant
      if(l.wave_link && idWave && l.wave_link.indexOf(idWave) < 0){
        try { const u = new URL(l.wave_link); u.searchParams.set('amount', String(calcW.total)); wave = u.toString(); } catch(x){ wave = l.wave_link; }
      }
    }
    const type = document.getElementById('mlType').value || 'libre';
    Object.assign(patch, { total_amount: Math.round(total || montant), amount: Math.round(montant), frais: calc.frais, taux_frais: calc.frais > 0 ? taux : 0, payment_method: methode, wave_link: wave, payment_type: type });
  }
  const result = await dbUpdate('payment_links', id, patch);
  if(!result) return;
  const idx = paymentLinks.findIndex(x => x.id === id);
  if(idx >= 0) paymentLinks[idx] = result;
  const m = document.getElementById('modifLienModal'); if(m) m.remove();
  renderPaymentLinks();
  showToast('Lien modifié : le client paiera ' + fmt(Number(result.amount) + Number(result.frais || 0)));
  // On affiche tout de suite le lien à jour, pour le renvoyer au client
  afficherLienGenere(result);
}

async function supprimerLien(id) {
  if(!await agConfirm('Supprimer ce lien ?')) return;
  const ok = await dbDelete('payment_links', id);
  if(!ok) return;
  paymentLinks = paymentLinks.filter(l => l.id !== id);
  renderPaymentLinks();
}

// Sélection de plusieurs liens (pour les supprimer d'un coup)
let modeSelectionLiens = false;
let selectionLiens = new Set();

function basculerSelectionLiens() {
  modeSelectionLiens = !modeSelectionLiens;
  selectionLiens = new Set();
  renderPaymentLinks();
}
function cocherLien(id, coche) {
  if(coche) selectionLiens.add(id); else selectionLiens.delete(id);
  renderPaymentLinks();
}
function toutSelectionnerLiens() {
  if(selectionLiens.size === paymentLinks.length) selectionLiens = new Set();
  else selectionLiens = new Set(paymentLinks.map(l => l.id));
  renderPaymentLinks();
}
async function supprimerSelectionLiens() {
  const ids = Array.from(selectionLiens);
  if(!ids.length) return;
  if(!await agConfirm('Supprimer définitivement ' + ids.length + ' lien' + (ids.length > 1 ? 's' : '') + ' ? Cette action est irréversible.')) return;
  let faits = 0;
  for(const id of ids){
    const preuves = (typeof preuvesParLien !== 'undefined' && preuvesParLien[id]) || [];
    if(preuves.length){
      try { await sb.storage.from('preuves-paiement').remove(preuves.map(p => p.chemin)); await sb.from('payment_proofs').delete().eq('link_id', id); } catch(e){}
    }
    if(await dbDelete('payment_links', id)){ faits++; paymentLinks = paymentLinks.filter(l => l.id !== id); }
  }
  selectionLiens = new Set(); modeSelectionLiens = false;
  renderPaymentLinks();
  showToast(faits + ' lien' + (faits > 1 ? 's' : '') + ' supprimé' + (faits > 1 ? 's' : ''));
}

function renderPaymentLinks() {
  const el = document.getElementById('paymentLinksList');
  if(!el) return;
  if(paymentLinks.length === 0){ el.innerHTML = '<div class="empty">Aucun lien créé</div>'; return; }

  const pending = paymentLinks.filter(l => l.status === 'pending');
  const paid = paymentLinks.filter(l => l.status === 'paid');

  let html = '';
  html += modeSelectionLiens
    ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
        <button class="btn-ghost" style="margin:0;padding:7px 10px;font-size:12px" onclick="toutSelectionnerLiens()">${selectionLiens.size === paymentLinks.length ? '☐ Tout désélectionner' : '☑ Tout sélectionner'}</button>
        <button class="btn-ghost" style="margin:0;padding:7px 10px;font-size:12px;border-color:var(--red);color:var(--red);${selectionLiens.size ? '' : 'opacity:.5'}" onclick="supprimerSelectionLiens()">🗑 Supprimer (${selectionLiens.size})</button>
        <button class="btn-ghost" style="margin:0 0 0 auto;padding:7px 10px;font-size:12px" onclick="basculerSelectionLiens()">Annuler</button>
      </div>`
    : `<div style="display:flex;justify-content:flex-end;margin-bottom:8px"><button class="btn-ghost" style="margin:0;padding:6px 10px;font-size:12px" onclick="basculerSelectionLiens()">☑ Sélectionner</button></div>`;
  if(pending.length > 0){
    html += `<div style="font-size:11px;color:var(--yellow);font-weight:700;text-transform:uppercase;margin-bottom:8px;letter-spacing:1px">⏳ En attente (${pending.length})</div>`;
    html += pending.map(l => renderLienItem(l, false)).join('');
  }
  if(paid.length > 0){
    html += `<div style="font-size:11px;color:var(--green);font-weight:700;text-transform:uppercase;margin:14px 0 8px;letter-spacing:1px">✅ Payés (${paid.length})</div>`;
    html += paid.map(l => renderLienItem(l, true)).join('');
  }
  el.innerHTML = html;
}

function renderLienItem(l, isPaid) {
  const ref = 'PL-' + String(l.id).padStart(4, '0');
  const dateStr = new Date(l.created_at).toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
  const borderColor = isPaid ? 'var(--green)' : 'var(--yellow)';
  const typeLabels = { 'complet': '✅ Complet', 'acompte30': '💰 Acompte 30%', 'acompte50': '💰 Acompte 50%', 'solde': '📌 Solde' };

  const coche = modeSelectionLiens
    ? `<input type="checkbox" ${selectionLiens.has(l.id) ? 'checked' : ''} onchange="cocherLien(${l.id}, this.checked)" style="width:22px;height:22px;flex:none;margin:2px 4px 0 0">`
    : '';
  return `<div style="background:var(--card2);border-radius:12px;padding:12px;margin-bottom:8px;border-left:3px solid ${borderColor}${modeSelectionLiens && selectionLiens.has(l.id) ? ';outline:2px solid var(--accent)' : ''}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;gap:8px">
      ${coche}
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;font-size:14px;margin-bottom:2px">${l.client_name}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">${l.description || 'Paiement'}</div>
        <div style="font-size:11px;color:var(--accent);font-weight:600">${typeLabels[l.payment_type] || 'Paiement'}</div>
      </div>
      <div style="text-align:right;flex-shrink:0">
        <div style="font-weight:700;color:${isPaid ? 'var(--green)' : 'var(--yellow)'};font-size:15px">${fmt(l.amount)}</div>
        ${Number(l.frais) > 0 ? `<div style="font-size:10px;color:var(--muted)">+ ${fmt(l.frais)} de frais${Number(l.taux_frais) > 0 ? ' (' + fmtTaux(l.taux_frais) + ' %)' : ''}</div>` : ''}
        ${l.total_amount && l.total_amount > l.amount ? `<div style="font-size:10px;color:var(--muted)">/ ${fmt(l.total_amount)}</div>` : ''}
        <div style="font-size:10px;color:var(--muted);font-family:monospace;margin-top:2px">${ref}</div>
      </div>
    </div>
    <div style="font-size:11px;color:var(--muted);margin-bottom:8px">📅 ${dateStr}${l.client_phone ? ' · 📞 ' + l.client_phone : ''}</div>
    ${(preuvesParLien[l.id] || []).length ? `<button class="btn-ghost" style="width:100%;margin:0 0 8px;padding:8px;font-size:12px;font-weight:700;background:rgba(108,140,255,.12);color:var(--accent);border-color:var(--accent)" onclick="voirPreuvesLien(${l.id})">📎 ${(preuvesParLien[l.id] || []).length > 1 ? (preuvesParLien[l.id] || []).length + ' captures reçues' : 'Capture reçue'} : voir et confirmer</button>` : ''}
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      ${!isPaid
        ? `<button class="btn-ghost" style="flex:1;margin:0;padding:6px;font-size:11px;background:rgba(46,204,113,.1);color:var(--green);border-color:var(--green)" onclick="marquerLienPaye(${l.id})">✅ Paiement reçu</button>`
        : `<button class="btn-ghost" style="flex:1;margin:0;padding:6px;font-size:11px;background:color-mix(in srgb,var(--gold) 12%,transparent);color:var(--gold-soft);border-color:var(--gold-soft);font-weight:700" onclick="ouvrirRecuModal(${l.id})">📄 Voir le reçu</button>`
      }
      <button class="btn-ghost" style="flex:1;margin:0;padding:6px;font-size:11px" onclick="revOirLien(${l.id})">🔗 Revoir</button>
      <button class="btn-ghost" style="flex:1;margin:0;padding:6px;font-size:11px" onclick="ouvrirModifierLien(${l.id})">✏️ Modifier</button>
      <button class="btn-ghost" style="margin:0;padding:6px;font-size:11px;border-color:var(--red);color:var(--red)" onclick="supprimerLien(${l.id})">🗑</button>
    </div>
  </div>`;
}

function revOirLien(id) {
  const l = paymentLinks.find(x => x.id === id);
  if(l) afficherLienGenere(l);
}

// ============================================================
// GUIDE FINANCIER INTELLIGENT
// ============================================================
const REGLES_REPARTITION = {
  'mariage':    { epargne: 30, charges: 40, libre: 30, icon: '💍', label: 'Mariage' },
  'dot':        { epargne: 30, charges: 40, libre: 30, icon: '💐', label: 'Dot' },
  'studio':     { epargne: 25, charges: 45, libre: 30, icon: '🎬', label: 'Studio' },
  'shooting':   { epargne: 20, charges: 50, libre: 30, icon: '📸', label: 'Shooting' },
  'corporate':  { epargne: 25, charges: 45, libre: 30, icon: '💼', label: 'Corporate' },
  'drone':      { epargne: 30, charges: 40, libre: 30, icon: '🚁', label: 'Drone' },
  'default':    { epargne: 20, charges: 50, libre: 30, icon: '💰', label: 'Paiement' }
};

function detecterTypePrestation(description){
  const d = (description || '').toLowerCase();
  if(d.includes('mariage'))    return 'mariage';
  if(d.includes('dot'))        return 'dot';
  if(d.includes('studio'))     return 'studio';
  if(d.includes('corporate') || d.includes('pme') || d.includes('entreprise')) return 'corporate';
  if(d.includes('drone'))      return 'drone';
  if(d.includes('shooting') || d.includes('shoot') || d.includes('séance') || d.includes('seance')) return 'shooting';
  return 'default';
}

function ouvrirGuideRepartition(linkId) {
  const link = paymentLinks.find(l => l.id === linkId);
  if(!link) return;

  const existing = document.getElementById('guideRepartitionModal');
  if(existing) existing.remove();

  const montant = Number(link.amount);
  const type = detecterTypePrestation(link.description);
  const regle = REGLES_REPARTITION[type];

  const epargne = Math.round(montant * regle.epargne / 100);
  const charges = Math.round(montant * regle.charges / 100);
  const libre = montant - epargne - charges;

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'guideRepartitionModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>🧠 Guide de répartition</h3>
        <button class="close" onclick="fermerGuideRepartition()">×</button>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 15%,transparent),color-mix(in srgb,var(--accent) 10%,transparent));border-radius:14px;padding:16px;margin-bottom:16px;text-align:center">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Montant reçu</div>
        <div style="font-size:32px;font-weight:800;color:var(--green);letter-spacing:-1px">${fmt(montant)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:6px">${regle.icon} ${regle.label} · ${escH(link.client_name || '')}</div>
      </div>

      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:16px">
        <div style="font-size:12px;color:var(--muted);margin-bottom:10px">💡 Suggestion automatique :</div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
          <div><div style="font-weight:700;color:var(--green);font-size:14px">💰 Épargne</div><div style="font-size:11px;color:var(--muted)">${regle.epargne}% · Priorité absolue</div></div>
          <div style="font-weight:800;color:var(--green);font-size:16px">${fmt(epargne)}</div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
          <div><div style="font-weight:700;color:var(--yellow);font-size:14px">🏠 Charges</div><div style="font-size:11px;color:var(--muted)">${regle.charges}% · Loyer, transport</div></div>
          <div style="font-weight:800;color:var(--yellow);font-size:16px">${fmt(charges)}</div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0">
          <div><div style="font-weight:700;color:var(--accent);font-size:14px">🎉 Libre</div><div style="font-size:11px;color:var(--muted)">${regle.libre}% · Plaisir</div></div>
          <div style="font-weight:800;color:var(--accent);font-size:16px">${fmt(libre)}</div>
        </div>
      </div>

      <div style="display:grid;gap:8px">
        <button class="btn-primary" style="margin:0;background:linear-gradient(135deg,var(--green),#10b981);width:100%;color:#000;font-weight:800" onclick="appliquerRepartition(${link.id}, ${epargne})">
          ✅ Appliquer l'épargne (${fmt(epargne)})
        </button>
        <button class="btn-ghost" style="margin:0;width:100%" onclick="fermerGuideRepartition()">Plus tard</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

async function appliquerRepartition(linkId, montantEpargne){
  if(!await agConfirm(`Créer une épargne de ${fmt(montantEpargne)} ?`)) return;

  const result = await dbInsert('transactions', {
    type: 'depense',
    amount: montantEpargne,
    category: 'Épargne',
    note: 'Épargne automatique (guide)',
    date: todayStr()
  });

  if(!result){ alert('Erreur lors de la création'); return; }

  txs.unshift(result);
  fermerGuideRepartition();
  refreshAll();
  showToast(fmt(montantEpargne) + ' placé en épargne ! 🎯');
}

function fermerGuideRepartition(){
  const m = document.getElementById('guideRepartitionModal');
  if(m) m.remove();
}

// ============================================================
// POPUP CUSTOM DANS L'APP
// ============================================================
function afficherPopupNotif(title, message, emoji = '🔔', duration = 10000){
  if(!duration || duration < 8000) duration = 10000;

  const old = document.getElementById('henzoPopup');
  if(old) old.remove();

  if(!document.getElementById('henzoPopupStyles')){
    const style = document.createElement('style');
    style.id = 'henzoPopupStyles';
    style.textContent = `
      @keyframes popupEmojiPulse{
        0%, 100%{ transform:scale(1); }
        50%{ transform:scale(1.08); }
      }
      @keyframes popupSoftGlow{
        0%, 100%{ box-shadow: 0 20px 48px rgba(0,0,0,.60), 0 0 0 1px rgba(255,255,255,.06) inset, 0 0 30px color-mix(in srgb,var(--accent) 20%,transparent); }
        50%      { box-shadow: 0 20px 48px rgba(0,0,0,.60), 0 0 0 1px rgba(255,255,255,.06) inset, 0 0 50px color-mix(in srgb,var(--accent) 45%,transparent); }
      }
    `;
    document.head.appendChild(style);
  }

  const popup = document.createElement('div');
  popup.id = 'henzoPopup';
  popup.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%) translateY(-180%) scale(0.85);
    max-width: 92%;
    width: 400px;
    background: linear-gradient(135deg, #141822 0%, #1c2130 100%);
    border: 1px solid color-mix(in srgb,var(--accent) 45%,transparent);
    border-radius: 18px;
    padding: 16px 18px 20px 18px;
    z-index: 99999;
    display: flex;
    align-items: center;
    gap: 14px;
    transition: transform .6s cubic-bezier(.34,1.56,.64,1), opacity .4s ease;
    opacity: 0;
    pointer-events: auto;
    cursor: pointer;
    overflow: hidden;
    animation: popupSoftGlow 3s ease-in-out infinite;
  `;
  popup.innerHTML = `
    <div style="width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--pink));display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0;box-shadow:0 8px 20px color-mix(in srgb,var(--accent) 45%,transparent);animation: popupEmojiPulse 2s ease-in-out infinite;">${emoji}</div>
    <div style="flex:1;min-width:0">
      <div style="font-weight:700;font-size:14px;color:var(--text);margin-bottom:3px">${title}</div>
      <div style="font-size:13px;color:var(--muted);line-height:1.4">${message}</div>
    </div>
    <button onclick="event.stopPropagation();fermerPopupNotif()" style="background:rgba(255,255,255,.08);border:none;color:var(--muted);width:28px;height:28px;border-radius:50%;cursor:pointer;font-size:16px;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:background .2s;">×</button>
    <div id="henzoPopupProgress" style="position:absolute;bottom:0;left:0;height:3px;background:linear-gradient(90deg,var(--accent),var(--pink));width:100%;border-radius:0 0 18px 18px;"></div>
  `;

  popup.onclick = () => fermerPopupNotif();
  document.body.appendChild(popup);

  requestAnimationFrame(() => {
    popup.style.transform = 'translateX(-50%) translateY(0) scale(1)';
    popup.style.opacity = '1';
  });

  const bar = popup.querySelector('#henzoPopupProgress');
  if(bar){
    bar.style.transition = 'width ' + duration + 'ms linear';
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { bar.style.width = '0%'; });
    });
  }

  if(navigator.vibrate){
    try { navigator.vibrate([100, 50, 100]); } catch(e){}
  }

  window.__popupTimer = setTimeout(() => { fermerPopupNotif(); }, duration);
}

function fermerPopupNotif(){
  const popup = document.getElementById('henzoPopup');
  if(!popup) return;
  if(window.__popupTimer){
    clearTimeout(window.__popupTimer);
    window.__popupTimer = null;
  }
  popup.style.transform = 'translateX(-50%) translateY(-180%) scale(0.9)';
  popup.style.opacity = '0';
  setTimeout(() => popup.remove(), 500);
}

function testerPopupNotif(){
  const msg = getNotificationMessage('midday');
  afficherPopupNotif(msg.i + ' ' + msg.t, msg.m, msg.i, 6000);
}

// ============================================================
// MODULE ENTRÉE D'ARGENT DÉTAILLÉE
// ============================================================
let currentRevenueType = 'complet';

function openRevenueModal(){
  const modal = document.getElementById('revenueModalBg');
  if(!modal) return;

  document.getElementById('revAmount').value = '';
  document.getElementById('revClientName').value = '';
  document.getElementById('revPrestationType').value = 'Mariage';
  document.getElementById('revPaymentMethod').value = 'Wave';
  document.getElementById('revLocation').value = '';
  document.getElementById('revDuration').value = '';
  document.getElementById('revPhotoCount').value = '';
  document.getElementById('revDetails').value = '';

  const now = new Date();
  const localISO = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,16);
  document.getElementById('revDate').value = localISO;

  const dl = document.getElementById('revClientsList');
  if(dl){ dl.innerHTML = clients.map(c => `<option value="${escH(c.name)}">`).join(''); }

  setRevenueType('complet');

  const body = document.getElementById('revDetailsBody');
  if(body) body.style.display = 'none';
  const arrow = document.getElementById('revDetailsArrow');
  if(arrow) arrow.classList.remove('open');

  modal.classList.add('show');
  setTimeout(() => document.getElementById('revAmount')?.focus(), 300);
}

function closeRevenueModal(){
  const modal = document.getElementById('revenueModalBg');
  if(modal) modal.classList.remove('show');
}

function setRevenueType(type){
  currentRevenueType = type;
  document.getElementById('revTypeComplet').classList.toggle('active', type === 'complet');
  document.getElementById('revTypeAcompte').classList.toggle('active', type === 'acompte');
  document.getElementById('revTypeSolde').classList.toggle('active', type === 'solde');
}

function toggleRevenueDetails(){
  const body = document.getElementById('revDetailsBody');
  const arrow = document.getElementById('revDetailsArrow');
  if(!body) return;
  const isOpen = body.style.display !== 'none';
  body.style.display = isOpen ? 'none' : 'block';
  if(arrow) arrow.classList.toggle('open', !isOpen);
}

// Séances qui attendent encore un paiement (non annulées, pas entièrement payées)
function seancesAPayer(){
  return shoots.filter(s => s.status !== 'annule' && Number(s.price || 0) > 0 && Number(s.montant_recu || 0) < Number(s.price || 0));
}

// Fenêtre "Pour quelle séance ?" : renvoie l'id de la séance, 'none' (aucune) ou null (fermée)
function choisirSeancePourEntree(clientName){
  const liste = seancesAPayer();
  if(!liste.length) return Promise.resolve('none');
  const cn = String(clientName || '').toLowerCase();
  const nomClient = s => { const c = s.client_id ? clients.find(x => x.id === s.client_id) : null; return c ? c.name : ''; };
  liste.sort((a, b) => {
    const ma = cn && nomClient(a).toLowerCase() === cn ? 0 : 1;
    const mb = cn && nomClient(b).toLowerCase() === cn ? 0 : 1;
    return (ma - mb) || String(b.date || '').localeCompare(String(a.date || ''));
  });
  return new Promise(resolve => {
    document.getElementById('choixSeanceModal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'modal-bg show';
    modal.id = 'choixSeanceModal';
    modal.style.zIndex = '999998';
    const fin = v => { modal.remove(); resolve(v); };
    modal.onclick = e => { if(e.target === modal) fin(null); };
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-wrap">
          <h3>Pour quelle séance ?</h3>
          <button class="close" data-v="__close">×</button>
        </div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:12px;line-height:1.5">Si cet argent paie une séance, choisis-la : l'app note le paiement sur la séance et couvre ses charges.</div>
        <div style="max-height:55vh;overflow-y:auto">
          ${liste.map(s => {
            const d = s.date ? new Date(s.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '';
            const reste = Number(s.price || 0) - Number(s.montant_recu || 0);
            const nc = nomClient(s);
            return `<button type="button" class="btn-ghost" data-v="${s.id}" style="margin:0 0 6px;width:100%;padding:12px;text-align:left;border-radius:10px">
              <div style="font-weight:700;font-size:14px">📸 ${s.type || 'Séance'}${nc ? ' · ' + nc : ''}</div>
              <div style="font-size:11px;color:var(--muted)">${d}${d ? ' · ' : ''}reste à payer ${fmt(reste)}</div>
            </button>`;
          }).join('')}
        </div>
        <button type="button" class="btn-ghost" data-v="none" style="margin-top:8px;width:100%">Aucune séance</button>
      </div>`;
    modal.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => {
      const v = b.dataset.v;
      fin(v === '__close' ? null : v === 'none' ? 'none' : Number(v));
    }));
    document.body.appendChild(modal);
  });
}

let _saveRevenueBusy = false;
async function saveRevenue(){
  if(_saveRevenueBusy) return;
  const amount = parseFloat(document.getElementById('revAmount').value);
  if(!amount || amount <= 0){ alert('Indique un montant valide'); return; }

  const clientName = document.getElementById('revClientName').value.trim();
  const prestationType = document.getElementById('revPrestationType').value;
  const paymentMethod = document.getElementById('revPaymentMethod').value;
  const dateInput = document.getElementById('revDate').value;
  const location = document.getElementById('revLocation').value.trim();
  const duration = parseFloat(document.getElementById('revDuration').value) || null;
  const photoCount = parseInt(document.getElementById('revPhotoCount').value) || null;
  const details = document.getElementById('revDetails').value.trim();
  const accountId = Number(document.getElementById('agRevAccount')?.value) || (typeof agGuessAccount === 'function' && typeof agActiveAccounts === 'function' && agActiveAccounts().length ? agGuessAccount(paymentMethod) : null);

  // Catégorie "Shooting photo" : est-ce le paiement d'une séance ?
  _saveRevenueBusy = true;
  let choix;
  try { choix = await choisirSeancePourEntree(clientName); } finally { _saveRevenueBusy = false; }
  if(choix === null) return; // fenêtre fermée : rien ne se passe
  if(choix !== 'none'){
    closeRevenueModal();
    openPaiementSeance(choix, { montant: amount, method: paymentMethod, accountId });
    return;
  }

  let clientId = null;
  if(clientName){
    const existing = clients.find(c => c.name.toLowerCase() === clientName.toLowerCase());
    if(existing) clientId = existing.id;
  }

  const noteParts = [];
  if(clientName) noteParts.push(clientName);
  noteParts.push(prestationType);
  const noteSummary = noteParts.join(' · ');

  const now = new Date();
  const data = {
    type: 'revenu',
    amount: amount,
    category: 'Shooting photo',
    note: noteSummary,
    date: dateInput ? dateInput.slice(0,10) : todayStr(),
    created_at: now.toISOString(),
    client_id: clientId,
    client_name: clientName || null,
    payment_method: paymentMethod,
    prestation_type: prestationType,
    location: location || null,
    amount_type: currentRevenueType,
    duration_hours: duration,
    photo_count: photoCount,
    details: details || null
  };
  if(accountId) data.account_id = accountId;

  const btn = document.querySelector('#revenueModalBg .btn-primary[onclick*="saveRevenue"]');
  _saveRevenueBusy = true;
  if(btn){ btn.disabled = true; btn.style.opacity = '0.5'; }
  let result = null;
  try {
    result = await dbInsert('transactions', data);
  } finally {
    _saveRevenueBusy = false;
    if(btn){ btn.disabled = false; btn.style.opacity = '1'; }
  }
  if(!result) return;

  txs.unshift(result);
  closeRevenueModal();
  refreshAll();
  showToast('💰 ' + fmt(amount) + ' enregistré');

  // Une seule fenêtre ensuite : la répartition 50/30/20 sur le montant de l'entrée,
  // depuis le même compte que l'entrée. La fermer = rien n'est rangé.
  if(result.account_id){
    setTimeout(() => {
      ouvrirRepartitionPaiement({
        kind: 'entree', revenuId: result.id, montant: amount, aRepartir: amount,
        accountId: result.account_id,
        label: prestationType + (clientName ? ' · ' + clientName : '')
      });
    }, 400);
  }
}

function formatTxDetail(t){
  const parts = [];
  if(t.client_name) parts.push('👤 ' + t.client_name);
  if(t.prestation_type) parts.push('📸 ' + t.prestation_type);
  if(t.payment_method && t.payment_method !== 'Espèces') parts.push('💳 ' + t.payment_method);
  if(t.location) parts.push('📍 ' + t.location);
  if(t.photo_count) parts.push('📷 ' + t.photo_count + ' photos');
  if(t.duration_hours) parts.push('⏱ ' + t.duration_hours + 'h');
  return parts.join(' · ');
}

// ============================================================
// ASSISTANT FINANCIER CONVERSATIONNEL
// ============================================================
let assistantData = null;
let assistantStep = 0;
let assistantAnswers = {};

function getSourceIcon(source){
  if(!source) return '💰';
  const s = source.toLowerCase();
  if(s.includes('séance') || s.includes('seance')) return '📸';
  if(s.includes('lien')) return '🔗';
  if(s.includes('entrée')) return '💰';
  return '💰';
}

function demarrerAssistant(data){
  assistantData = data;
  assistantStep = 0;
  assistantAnswers = {
    hasCharges: null,
    chargesAmount: 0,
    chargesDetails: '',
    hasGoal: null,
    goalId: null,
    epargneAmount: 0,
    epargnePercent: 0,
    freeAmount: 0,
    useAI: false
  };

  const modal = document.getElementById('assistantModalBg');
  if(modal) modal.classList.add('show');

  renderAssistantStep();
}

function closeAssistant(){
  const modal = document.getElementById('assistantModalBg');
  if(modal) modal.classList.remove('show');
  assistantData = null;
  assistantStep = 0;
}

function detecterTypeFromPrestation(prestationType){
  const d = (prestationType || '').toLowerCase();
  if(d.includes('mariage')) return 'mariage';
  if(d.includes('dot')) return 'dot';
  if(d.includes('studio')) return 'studio';
  if(d.includes('corporate')) return 'corporate';
  if(d.includes('drone')) return 'drone';
  if(d.includes('shoot') || d.includes('extérieur') || d.includes('événement') || d.includes('evenement')) return 'shooting';
  return 'default';
}

function renderAssistantStep(){
  const el = document.getElementById('assistantStep');
  const bar = document.getElementById('assistantProgressBar');
  if(!el) return;

  const totalSteps = 4;
  const progress = (assistantStep / totalSteps) * 100;
  if(bar) bar.style.width = progress + '%';

  const m = assistantData.amount;
  const regle = REGLES_REPARTITION[detecterTypeFromPrestation(assistantData.prestationType)];

  if(assistantStep === 0){
    el.innerHTML = `
      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 15%,transparent),color-mix(in srgb,var(--accent) 10%,transparent));border-radius:14px;padding:18px;margin-bottom:20px;text-align:center">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Entrée enregistrée</div>
        <div style="font-size:32px;font-weight:800;color:var(--green);letter-spacing:-1px">${fmt(m)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:6px">
          ${getSourceIcon(assistantData.source)} ${assistantData.source || 'Entrée'} · ${assistantData.prestationType}${assistantData.clientName ? ' · ' + assistantData.clientName : ''}
        </div>
      </div>

      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:20px;font-size:14px;line-height:1.6;color:var(--text)">
        Bonjour Henzo 👋<br><br>
        Je vais te poser <strong>4 questions rapides</strong> pour t'aider à répartir intelligemment cet argent.<br><br>
        Ça prend <strong>moins d'1 minute</strong>. Prêt ?
      </div>

      <button class="btn-primary" style="margin:0;width:100%;padding:16px;font-size:16px" onclick="assistantNext()">🚀 C'est parti !</button>
      <button class="btn-ghost" style="margin-top:8px;width:100%" onclick="closeAssistant()">Ignorer</button>
    `;
    return;
  }

  if(assistantStep === 1){
    el.innerHTML = `
      <div style="font-size:13px;color:var(--muted);margin-bottom:6px">Question 1 / 4</div>
      <div style="font-size:17px;font-weight:700;line-height:1.4;margin-bottom:16px">
        💸 As-tu des <strong>charges</strong> liées à cette prestation ?<br>
        <span style="font-size:13px;color:var(--muted);font-weight:400">(transport, assistant, location matériel, repas client...)</span>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 10%,transparent),color-mix(in srgb,var(--accent-2) 5%,transparent));border-left:3px solid var(--accent);border-radius:10px;padding:12px;margin-bottom:16px;font-size:12px;color:var(--muted);line-height:1.5">
        💡 <strong>Exemple :</strong> Un mariage à Bouaké = 15 000 FCFA de transport + 10 000 FCFA d'assistant.
      </div>

      <div class="type-toggle" style="margin-bottom:14px">
        <button type="button" id="aChargesNon" class="${assistantAnswers.hasCharges === false ? 'active' : ''}" onclick="assistantSetCharges(false)">❌ Non, aucune</button>
        <button type="button" id="aChargesOui" class="${assistantAnswers.hasCharges === true ? 'active' : ''}" onclick="assistantSetCharges(true)">✅ Oui</button>
      </div>

      <div id="assistantChargesBox" style="display:${assistantAnswers.hasCharges === true ? 'block' : 'none'}">
        <label>Montant total des charges (FCFA)</label>
        <input type="number" id="assistantChargesAmount" inputmode="decimal" placeholder="Ex: 25000" value="${assistantAnswers.chargesAmount || ''}" oninput="assistantUpdateChargesAmount()">

        <label>Détail des charges (optionnel)</label>
        <textarea id="assistantChargesDetails" rows="2" placeholder="Ex: 15k transport + 10k assistant">${assistantAnswers.chargesDetails || ''}</textarea>
      </div>

      <button class="btn-primary" style="margin-top:14px;width:100%;padding:14px" onclick="assistantValidateCharges()">Continuer →</button>
    `;
    return;
  }

  if(assistantStep === 2){
    const activeGoals = coffres.filter(c => Number(c.current) < Number(c.goal));

    el.innerHTML = `
      <div style="font-size:13px;color:var(--muted);margin-bottom:6px">Question 2 / 4</div>
      <div style="font-size:17px;font-weight:700;line-height:1.4;margin-bottom:16px">
        🎯 Sur quel <strong>objectif d'épargne</strong> veux-tu mettre une partie de cet argent ?
      </div>

      ${activeGoals.length === 0 ? `
        <div style="background:color-mix(in srgb,var(--gold) 12%,transparent);border:1px solid color-mix(in srgb,var(--gold) 30%,transparent);border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;color:var(--gold-soft);line-height:1.5">
          ⚠️ Tu n'as pas encore d'objectif actif.
        </div>
      ` : `
        <div style="display:grid;gap:8px;margin-bottom:16px">
          ${activeGoals.map(c => {
            const pct = (Number(c.current) / Number(c.goal) * 100).toFixed(0);
            const emoji = c.emoji || getCoffreEmoji(c.name);
            const unit = c.unit || 'FCFA';
            const isMoney = (c.goal_type || 'money') === 'money';
            const goalStr = isMoney ? fmt(c.goal) : c.goal + ' ' + unit;
            const currentStr = isMoney ? fmt(c.current) : c.current + ' ' + unit;
            const selected = assistantAnswers.goalId === c.id;
            return `
              <button type="button" onclick="assistantSetGoal(${c.id})" style="background:${selected ? 'linear-gradient(135deg,color-mix(in srgb,var(--accent) 20%,transparent),color-mix(in srgb,var(--accent) 8%,transparent))' : 'var(--card2)'};border:1px solid ${selected ? 'var(--accent)' : 'var(--border)'};border-radius:12px;padding:12px 14px;text-align:left;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;font-family:inherit;color:var(--text);width:100%;">
                <div style="flex:1;min-width:0">
                  <div style="font-weight:700;font-size:14px;margin-bottom:3px">${escH(emoji)} ${escH(c.name)}</div>
                  <div style="font-size:11px;color:var(--muted)">${currentStr} / ${goalStr} · ${pct}%</div>
                </div>
                ${selected ? '<div style="color:var(--accent);font-size:22px;font-weight:700">✓</div>' : ''}
              </button>
            `;
          }).join('')}
          <button type="button" onclick="assistantSetGoal(null)" style="background:${assistantAnswers.goalId === null ? 'linear-gradient(135deg,color-mix(in srgb,var(--accent) 20%,transparent),color-mix(in srgb,var(--accent) 8%,transparent))' : 'var(--card2)'};border:1px solid ${assistantAnswers.goalId === null ? 'var(--accent)' : 'var(--border)'};border-radius:12px;padding:12px 14px;text-align:center;cursor:pointer;font-family:inherit;color:var(--text);width:100%;font-weight:600;font-size:13px;">🤷 Aucun objectif pour l'instant</button>
        </div>
      `}

      <button class="btn-primary" style="margin-top:10px;width:100%;padding:14px" onclick="assistantNext()">Continuer →</button>
    `;
    return;
  }

  if(assistantStep === 3){
    const suggested = Math.round(m * regle.epargne / 100);
    const userAmount = assistantAnswers.epargneAmount || suggested;

    el.innerHTML = `
      <div style="font-size:13px;color:var(--muted);margin-bottom:6px">Question 3 / 4</div>
      <div style="font-size:17px;font-weight:700;line-height:1.4;margin-bottom:16px">
        💰 Combien veux-tu <strong>épargner</strong> sur ce montant ?
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 12%,transparent),color-mix(in srgb,var(--accent) 5%,transparent));border-radius:12px;padding:12px 14px;margin-bottom:16px;font-size:13px;color:var(--text);line-height:1.5">
        💡 <strong>Suggestion pour ${regle.label} :</strong> ${regle.epargne}% = <strong style="color:var(--green)">${fmt(suggested)}</strong>
      </div>

      <label>Montant à épargner (FCFA)</label>
      <input type="number" id="assistantEpargneAmount" inputmode="decimal" value="${userAmount}" placeholder="0" oninput="assistantUpdateEpargne()" style="font-size:20px;font-weight:700;text-align:center;color:var(--green)">

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px">
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="assistantQuickEpargne(${Math.round(m*0.1)})">10%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="assistantQuickEpargne(${Math.round(m*0.2)})">20%</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px;background:color-mix(in srgb,var(--green) 10%,transparent);color:var(--green);border-color:var(--green)" onclick="assistantQuickEpargne(${suggested})">${regle.epargne}% ✓</button>
        <button class="btn-ghost" style="margin:0;padding:8px;font-size:11px" onclick="assistantQuickEpargne(${Math.round(m*0.5)})">50%</button>
      </div>

      <button class="btn-primary" style="margin-top:16px;width:100%;padding:14px" onclick="assistantValidateEpargne()">Continuer →</button>
    `;
    return;
  }

  if(assistantStep === 4){
    const charges = assistantAnswers.chargesAmount || 0;
    const epargne = assistantAnswers.epargneAmount || 0;
    const libre = m - charges - epargne;

    if(libre < 0){
      el.innerHTML = `
        <div style="text-align:center;padding:20px 0">
          <div style="font-size:60px;margin-bottom:10px">⚠️</div>
          <div style="font-size:18px;font-weight:700;margin-bottom:10px">Attention !</div>
          <div style="color:var(--muted);font-size:14px;line-height:1.6;margin-bottom:20px">Tes charges + épargne dépassent le montant reçu.<br>Réajuste pour continuer.</div>
          <button class="btn-ghost" onclick="assistantStep=3;renderAssistantStep()">← Modifier</button>
        </div>
      `;
      return;
    }

    const goalObj = assistantAnswers.goalId ? coffres.find(c => c.id === assistantAnswers.goalId) : null;
    const goalName = goalObj ? (goalObj.emoji || getCoffreEmoji(goalObj.name)) + ' ' + goalObj.name : null;

    el.innerHTML = `
      <div style="font-size:13px;color:var(--muted);margin-bottom:6px">Récapitulatif</div>
      <div style="font-size:17px;font-weight:700;line-height:1.4;margin-bottom:16px">✨ Voici ta répartition intelligente</div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 12%,transparent),color-mix(in srgb,var(--accent) 6%,transparent));border-radius:14px;padding:16px;margin-bottom:16px;text-align:center">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Montant reçu</div>
        <div style="font-size:28px;font-weight:800;color:var(--green);letter-spacing:-1px">${fmt(m)}</div>
      </div>

      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:16px">
        ${charges > 0 ? `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
            <div><div style="font-weight:700;color:var(--yellow);font-size:14px">🏠 Charges</div><div style="font-size:11px;color:var(--muted)">${assistantAnswers.chargesDetails || 'Frais liés à la prestation'}</div></div>
            <div style="font-weight:800;color:var(--yellow);font-size:16px">-${fmt(charges)}</div>
          </div>
        ` : ''}

        ${epargne > 0 ? `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
            <div><div style="font-weight:700;color:var(--green);font-size:14px">💰 Épargne</div><div style="font-size:11px;color:var(--muted)">${goalName || 'Réserve générale'}</div></div>
            <div style="font-weight:800;color:var(--green);font-size:16px">-${fmt(epargne)}</div>
          </div>
        ` : ''}

        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0">
          <div><div style="font-weight:700;color:var(--accent);font-size:14px">🎉 Pour toi</div><div style="font-size:11px;color:var(--muted)">Reste à utiliser librement</div></div>
          <div style="font-weight:800;color:var(--accent);font-size:18px">${fmt(libre)}</div>
        </div>
      </div>

      <div style="display:grid;gap:8px">
        <button class="btn-primary" style="margin:0;background:linear-gradient(135deg,var(--green),#10b981);width:100%;color:#000;font-weight:800;padding:16px" onclick="assistantAppliquer()">✅ Créer les transactions</button>
        <button class="btn-ghost" style="margin:0;width:100%" onclick="closeAssistant()">Juste enregistrer sans répartition</button>
      </div>
    `;
    return;
  }
}

function assistantNext(){
  assistantStep++;
  renderAssistantStep();
}

function assistantSetCharges(has){
  assistantAnswers.hasCharges = has;
  const box = document.getElementById('assistantChargesBox');
  if(box) box.style.display = has ? 'block' : 'none';
  const non = document.getElementById('aChargesNon');
  const oui = document.getElementById('aChargesOui');
  if(non) non.classList.toggle('active', !has);
  if(oui) oui.classList.toggle('active', has);
}

function assistantUpdateChargesAmount(){
  const val = parseFloat(document.getElementById('assistantChargesAmount').value) || 0;
  assistantAnswers.chargesAmount = val;
}

function assistantValidateCharges(){
  if(assistantAnswers.hasCharges === null){
    alert('Choisis Oui ou Non');
    return;
  }
  if(assistantAnswers.hasCharges){
    const val = parseFloat(document.getElementById('assistantChargesAmount').value) || 0;
    if(val <= 0){
      alert('Indique un montant de charges');
      return;
    }
    assistantAnswers.chargesAmount = val;
    assistantAnswers.chargesDetails = document.getElementById('assistantChargesDetails').value.trim();
  } else {
    assistantAnswers.chargesAmount = 0;
    assistantAnswers.chargesDetails = '';
  }
  assistantNext();
}

function assistantSetGoal(id){
  assistantAnswers.goalId = id;
  renderAssistantStep();
}

function assistantUpdateEpargne(){
  const val = parseFloat(document.getElementById('assistantEpargneAmount').value) || 0;
  assistantAnswers.epargneAmount = val;
}

function assistantQuickEpargne(amount){
  const input = document.getElementById('assistantEpargneAmount');
  if(input){
    input.value = amount;
    assistantAnswers.epargneAmount = amount;
  }
}

function assistantValidateEpargne(){
  const val = parseFloat(document.getElementById('assistantEpargneAmount').value) || 0;
  const m = assistantData.amount;
  const charges = assistantAnswers.chargesAmount || 0;

  if(val < 0){ alert('Montant invalide'); return; }
  if(val + charges > m){
    alert('Épargne + charges dépassent le montant reçu');
    return;
  }
  assistantAnswers.epargneAmount = val;
  assistantNext();
}

async function assistantAppliquer(){
  const charges = assistantAnswers.chargesAmount || 0;
  const epargne = assistantAnswers.epargneAmount || 0;
  const goalId = assistantAnswers.goalId;

  let txCreated = 0;

  if(charges > 0){
    const chargeResult = await dbInsert('transactions', {
      type: 'depense',
      amount: charges,
      category: 'Business',
      note: 'Charges prestation · ' + (assistantAnswers.chargesDetails || ''),
      date: todayStr(),
      payment_method: 'Interne'
    });
    if(chargeResult){
      txs.unshift(chargeResult);
      txCreated++;
    }
  }

  if(epargne > 0){
    const epargneResult = await dbInsert('transactions', {
      type: 'depense',
      amount: epargne,
      category: 'Épargne',
      note: 'Épargne automatique (assistant)',
      date: todayStr(),
      payment_method: 'Interne'
    });
    if(epargneResult){
      txs.unshift(epargneResult);
      txCreated++;
    }

    if(goalId){
      const goal = coffres.find(c => c.id === goalId);
      if(goal){
        const newCurrent = Number(goal.current || 0) + epargne;
        const upd = await dbUpdate('goals', goalId, {current: newCurrent});
        if(upd){ goal.current = newCurrent; }
      }
    }
  }

  closeAssistant();
  refreshAll();

  const msg = txCreated > 0
    ? `✅ Répartition appliquée · ${txCreated} transaction${txCreated > 1 ? 's' : ''} créée${txCreated > 1 ? 's' : ''}`
    : 'Enregistré sans répartition';
  showToast(msg);
}

// ============================================================
// INITIALISATION
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('chatInput');
  if(input){
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    });
  }
  const aiProvider = document.getElementById('aiProvider');
  if(aiProvider){ aiProvider.addEventListener('change', toggleCustomUrl); }
});

if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('message', (event) => {
    if(event.data && event.data.type === 'notification-click'){
      window.focus();
      if(event.data.url) window.location.href = event.data.url;
    }
  });
}

setInterval(() => {
  checkAutomaticNotifications();
  checkDailyReminders();
  checkNoteReminders();
  checkGoalReminders();
  checkShootReminders();
}, 60000);

function init(){
  if(typeof initCoach === 'function') initCoach();
  setType('depense');
  setupAutocomplete('shootLocation', 'shootLocationList');
  setupAutocomplete('clientCity', 'clientCityList');
  setupAutocomplete('revLocation', 'revLocationList');
  populateHistFilters();
  refreshAll();
  updateAiStatus();
  newQuote();
  updateNotifButton();
  loadSavedAnalysis();
  loadIdeasAI();
  renderInspirations();
  renderNotes();
  renderGoalReminders();
  renderGoalSuggestions();
  renderGlobalOverview();
  renderDailyTip();
  renderDashboardGoalReminders();
  renderDashboardGoals();
  loadSuggestionIAEpargne();
  loadAiConfigFromSupabase();
  loadPaymentLinks().then(() => renderPaymentLinks());

  setTimeout(updateShootStatuses, 1500);
  setTimeout(registerOneSignalPlayer, 2000);
  setTimeout(checkNoteReminders, 3000);
  setTimeout(verifierEpargneEnCours, 2000);

  setTimeout(() => {
    checkAutomaticNotifications();
    checkDailyReminders();
    checkGoalReminders();
    checkShootReminders();
  }, 2500);
}
// ============================================================
// RECHERCHE GLOBALE (cherche dans toute l'app)
// ============================================================
function ouvrirRechercheGlobale(){
  const existing = document.getElementById('rechercheGlobaleModal');
  if(existing) existing.remove();

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'rechercheGlobaleModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>🔍 Recherche globale</h3>
        <button class="close" onclick="fermerRechercheGlobale()">×</button>
      </div>

      <input type="text" id="rechercheGlobaleInput" placeholder="Tape un mot-clé..." autocomplete="off" oninput="lancerRechercheGlobale()" style="font-size:16px;padding:14px">

      <div id="rechercheGlobaleResults" style="margin-top:16px"></div>
    </div>
  `;
  document.body.appendChild(modal);
  setTimeout(() => document.getElementById('rechercheGlobaleInput')?.focus(), 200);
}

function fermerRechercheGlobale(){
  const m = document.getElementById('rechercheGlobaleModal');
  if(m) m.remove();
}

function lancerRechercheGlobale(){
  const q = (document.getElementById('rechercheGlobaleInput')?.value || '').trim().toLowerCase();
  const el = document.getElementById('rechercheGlobaleResults');
  if(!el) return;

  if(q.length < 2){
    el.innerHTML = '<div class="empty" style="padding:20px">Tape au moins 2 caractères</div>';
    return;
  }

  const results = {
    transactions: [],
    clients: [],
    shoots: [],
    coffres: [],
    notes: [],
    inspirations: [],
    reminders: []
  };

  // Transactions
  txs.forEach(t => {
    const haystack = [t.category, t.note, t.client_name, t.prestation_type, t.location, t.payment_method].filter(Boolean).join(' ').toLowerCase();
    if(haystack.includes(q)) results.transactions.push(t);
  });

  // Clients
  clients.forEach(c => {
    const haystack = [c.name, c.phone, c.email, c.city, c.notes].filter(Boolean).join(' ').toLowerCase();
    if(haystack.includes(q)) results.clients.push(c);
  });

  // Séances
  shoots.forEach(s => {
    const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
    const haystack = [s.type, s.location, s.notes, client?.name].filter(Boolean).join(' ').toLowerCase();
    if(haystack.includes(q)) results.shoots.push(s);
  });

  // Objectifs
  coffres.forEach(c => {
    const haystack = [c.name, c.why, c.description].filter(Boolean).join(' ').toLowerCase();
    if(haystack.includes(q)) results.coffres.push(c);
  });

  // Notes
  notes.forEach(n => {
    const haystack = [n.title, n.content, (n.tags || []).join(' ')].filter(Boolean).join(' ').toLowerCase();
    if(haystack.includes(q)) results.notes.push(n);
  });

  // Inspirations
  inspirations.forEach(i => {
    const haystack = [i.name, i.why, i.city, i.platform, (i.tags || []).join(' ')].filter(Boolean).join(' ').toLowerCase();
    if(haystack.includes(q)) results.inspirations.push(i);
  });

  // Rappels
  reminders.forEach(r => {
    if((r.text || '').toLowerCase().includes(q)) results.reminders.push(r);
  });

  const total = Object.values(results).reduce((sum, arr) => sum + arr.length, 0);

  if(total === 0){
    el.innerHTML = '<div class="empty" style="padding:24px">Aucun résultat pour "' + q + '"</div>';
    return;
  }

  let html = `<div style="font-size:12px;color:var(--muted);text-align:center;margin-bottom:14px">${total} résultat${total > 1 ? 's' : ''}</div>`;

  // Transactions
  if(results.transactions.length > 0){
    html += `<div style="font-size:11px;color:var(--accent);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px">💰 Transactions (${results.transactions.length})</div>`;
    html += results.transactions.slice(0, 5).map(t => {
      const d = new Date(t.date).toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
      const sign = t.type === 'revenu' ? '+' : '-';
      const color = t.type === 'revenu' ? 'var(--green)' : 'var(--red)';
      return `<div onclick="fermerRechercheGlobale();showTab('historique', null);setTimeout(() => ouvrirDetailTx(${t.id}), 400)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div style="flex:1;min-width:0">
          <div style="font-weight:600;font-size:13px">${escH(t.category)}${t.note ? ' · ' + escH(t.note.substring(0, 30)) : ''}</div>
          <div style="font-size:11px;color:var(--muted)">${d}</div>
        </div>
        <div style="color:${color};font-weight:700;font-size:13px">${sign}${fmt(t.amount)}</div>
      </div>`;
    }).join('');
  }

  // Clients
  if(results.clients.length > 0){
    html += `<div style="font-size:11px;color:var(--accent);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 8px">👥 Clients (${results.clients.length})</div>`;
    html += results.clients.slice(0, 5).map(c => `
      <div onclick="fermerRechercheGlobale();showTab('photo', null)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer">
        <div style="font-weight:600;font-size:13px">👤 ${escH(c.name)}</div>
        <div style="font-size:11px;color:var(--muted)">${c.phone || ''}${c.city ? ' · 📍 ' + c.city : ''}</div>
      </div>
    `).join('');
  }

  // Séances
  if(results.shoots.length > 0){
    html += `<div style="font-size:11px;color:var(--accent);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 8px">📸 Séances (${results.shoots.length})</div>`;
    html += results.shoots.slice(0, 5).map(s => {
      const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
      const d = new Date(s.date).toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
      return `<div onclick="fermerRechercheGlobale();showTab('photo', null)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer">
        <div style="font-weight:600;font-size:13px">📸 ${escH(s.type)}${client ? ' · ' + escH(client.name) : ''}</div>
        <div style="font-size:11px;color:var(--muted)">${d} · ${fmt(s.price)}</div>
      </div>`;
    }).join('');
  }

  // Objectifs
  if(results.coffres.length > 0){
    html += `<div style="font-size:11px;color:var(--accent);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 8px">🎯 Objectifs (${results.coffres.length})</div>`;
    html += results.coffres.slice(0, 5).map(c => {
      const pct = ((Number(c.current) / Number(c.goal)) * 100).toFixed(0);
      const emoji = c.emoji || getCoffreEmoji(c.name);
      return `<div onclick="fermerRechercheGlobale();showTab('objectifs', null)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer">
        <div style="font-weight:600;font-size:13px">${escH(emoji)} ${escH(c.name)}</div>
        <div style="font-size:11px;color:var(--muted)">${pct}% · ${fmt(c.current)} / ${fmt(c.goal)}</div>
      </div>`;
    }).join('');
  }

  // Notes
  if(results.notes.length > 0){
    html += `<div style="font-size:11px;color:var(--accent);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 8px">📝 Notes (${results.notes.length})</div>`;
    html += results.notes.slice(0, 5).map(n => `
      <div onclick="fermerRechercheGlobale();showTab('notes', null)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer">
        <div style="font-weight:600;font-size:13px">📝 ${n.title || (n.content || '').substring(0, 40)}</div>
        <div style="font-size:11px;color:var(--muted)">${n.priority || ''}</div>
      </div>
    `).join('');
  }

  // Inspirations
  if(results.inspirations.length > 0){
    html += `<div style="font-size:11px;color:var(--accent);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 8px">💫 Inspirations (${results.inspirations.length})</div>`;
    html += results.inspirations.slice(0, 5).map(i => `
      <div onclick="fermerRechercheGlobale();showTab('inspiration', null)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer">
        <div style="font-weight:600;font-size:13px">💫 ${escH(i.name)}</div>
        <div style="font-size:11px;color:var(--muted)">${i.category || ''}${i.city ? ' · 📍 ' + i.city : ''}</div>
      </div>
    `).join('');
  }

  // Rappels
  if(results.reminders.length > 0){
    html += `<div style="font-size:11px;color:var(--accent);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 8px">⏰ Rappels (${results.reminders.length})</div>`;
    html += results.reminders.slice(0, 5).map(r => `
      <div onclick="fermerRechercheGlobale();showTab('motiv', null)" style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer">
        <div style="font-weight:600;font-size:13px">⏰ ${escH(r.text)}</div>
        <div style="font-size:11px;color:var(--muted)">${r.time || ''}</div>
      </div>
    `).join('');
  }

  el.innerHTML = html;
}

// ============================================================
// DÉFIS QUOTIDIENS AMÉLIORÉS (avec impact + variété + focus)
// ============================================================
const DEFIS_POOL = {
  epargne: [
    { i:'💰', t:'Épargne 1000 FCFA aujourd\'hui', d:'Chaque petit geste compte. Même 1000 FCFA x 30 jours = 30 000 FCFA par mois.' },
    { i:'🏦', t:'Mets 10% de chaque entrée de côté', d:'La règle d\'or : paie-toi en PREMIER avant de dépenser.' },
    { i:'🎯', t:'Alimente ton objectif principal', d:'Un petit versement aujourd\'hui te rapproche du but.' },
    { i:'🛑', t:'Zéro dépense impulsive aujourd\'hui', d:'Chaque achat non essentiel évité = de l\'argent gagné.' },
    { i:'📊', t:'Vérifie ton solde du mois', d:'Comprendre où tu en es te permet de mieux avancer.' }
  ],
  business: [
    { i:'📸', t:'Publie une photo de ton travail', d:'Ta visibilité attire les clients. Une publication par jour = 30 par mois.' },
    { i:'📞', t:'Contacte 1 ancien client', d:'Un client satisfait = 3 recommandations. Prends de ses nouvelles.' },
    { i:'🎁', t:'Propose une offre spéciale à un client', d:'Une remise limitée dans le temps déclenche souvent la décision.' },
    { i:'💼', t:'Note 3 idées business dans l\'app', d:'Les bonnes idées viennent quand tu les écris.' },
    { i:'🌟', t:'Demande un témoignage à un client', d:'Les avis clients rassurent les futurs acheteurs.' }
  ],
  discipline: [
    { i:'📝', t:'Note TOUTES tes dépenses aujourd\'hui', d:'Même 100 FCFA. Tu verras où part ton argent.' },
    { i:'🧘', t:'Prends 5 min pour toi', d:'Un esprit reposé prend de meilleures décisions.' },
    { i:'📵', t:'Pas de réseaux sociaux pendant 2h', d:'Ce temps peut servir à avancer sur tes objectifs.' },
    { i:'🍽️', t:'Prépare ton repas maison', d:'Cuisiner coûte moins cher que commander.' },
    { i:'🌅', t:'Lève-toi 30 min plus tôt', d:'Les gagnants se lèvent avant les autres.' }
  ],
  photo: [
    { i:'📷', t:'Nettoie ton matériel photo', d:'Un objectif propre = des photos nettes.' },
    { i:'🎨', t:'Retouche 3 anciennes photos', d:'Améliore ton portfolio en quelques minutes.' },
    { i:'📚', t:'Regarde 1 tutoriel photo', d:'L\'apprentissage continu fait la différence.' },
    { i:'💾', t:'Sauvegarde tes photos du mois', d:'Ne perds jamais ton travail à cause d\'un disque plein.' },
    { i:'🌳', t:'Repère un nouveau lieu de shooting', d:'La variété des lieux attire plus de clients.' }
  ]
};

function getDefiDuJourAmeliore(){
  const today = new Date();
  const dayKey = today.toISOString().slice(0,10);

  // Détermine la catégorie selon le jour de la semaine
  const dayOfWeek = today.getDay();
  let categorie;
  if(dayOfWeek === 0 || dayOfWeek === 6) categorie = 'photo';       // Week-end : focus photo
  else if(dayOfWeek === 1) categorie = 'epargne';                    // Lundi : épargne
  else if(dayOfWeek === 3) categorie = 'business';                   // Mercredi : business
  else categorie = 'discipline';                                     // Autres : discipline

  const liste = DEFIS_POOL[categorie];
  const dayIndex = Math.floor(new Date(dayKey).getTime() / 86400000) % liste.length;
  return { categorie, ...liste[dayIndex] };
}

// Override de la fonction existante renderDefiDuJour
window.renderDefiDuJour = function(){
  const today = new Date();
  const dayKey = today.toISOString().slice(0,10);
  const defi = getDefiDuJourAmeliore();

  const defiEl = document.getElementById('defiText');
  const dateEl = document.getElementById('defiDate');
  const btnEl = document.getElementById('defiBtn');
  const streakEl = document.getElementById('defiStreak');

  if(defiEl){
    defiEl.innerHTML = `<div style="font-size:32px;margin-bottom:10px;text-align:center">${defi.i}</div>
      <div style="font-size:16px;font-weight:700;margin-bottom:8px;text-align:center">${defi.t}</div>
      <div style="font-size:13px;color:var(--muted);line-height:1.5;text-align:center">${defi.d}</div>`;
    if(dateEl) dateEl.textContent = today.toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
  }

  const doneKey = `defi_${dayKey}`;
  if(btnEl){
    if(localStorage.getItem(doneKey)){
      btnEl.classList.add('done');
      btnEl.textContent = '✅ Défi relevé !';
    } else {
      btnEl.classList.remove('done');
      btnEl.textContent = '✓ J\'ai relevé le défi';
    }
  }

  let streak = 0;
  let d = new Date(today);
  while(true){
    const k = `defi_${d.toISOString().slice(0,10)}`;
    if(localStorage.getItem(k)){ streak++; d.setDate(d.getDate()-1); }
    else break;
  }
  if(streakEl) streakEl.textContent = streak > 0 ? `🔥 Série : ${streak} jour${streak>1?'s':''} d'affilée !` : '';
};

// ============================================================
// ANALYSE AUTO D'UNE ENTRÉE D'ARGENT
// ============================================================
async function analyserEntreeArgent(amount, prestationType, clientName){
  // Sugère une répartition en % selon le type de prestation
  const regle = REGLES_REPARTITION[detecterTypePrestation(prestationType)] || REGLES_REPARTITION.default;

  const epargne = Math.round(amount * regle.epargne / 100);
  const charges = Math.round(amount * regle.charges / 100);
  const libre = amount - epargne - charges;

  return {
    epargne,
    charges,
    libre,
    regle,
    message: `Pour ${prestationType}, la suggestion est : ${regle.epargne}% épargne (${fmt(epargne)}), ${regle.charges}% charges (${fmt(charges)}), ${(100 - regle.epargne - regle.charges)}% libre (${fmt(libre)}).`
  };
}
// ============================================================
// CADENAS SUR LES COFFRES
// ============================================================
async function toggleCadenasCoffre(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;

  // Si déjà bloqué → débloquer
  if(estCoffreBloque(c)){
    await debloquerCoffre(coffreId);
    return;
  }

  // Sinon → bloquer
  await bloquerCoffre(coffreId);
}
async function deverrouillerCoffre(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;

  if(!await agConfirm(`Déverrouiller "${c.name}" ?\n\nCet objectif était bloqué pour t'aider à ne pas y toucher. Es-tu sûr(e) ?`)) return;

  const result = await dbUpdate('goals', coffreId, {
    locked: false,
    locked_at: null
  });

  if(!result){ alert('Erreur'); return; }

  c.locked = false;
  c.locked_at = null;

  refreshAll();
  showToast('🔓 Objectif déverrouillé');
}

// Modification de ouvrirEpargnePerso pour vérifier le cadenas
const _oldOuvrirEpargnePerso = window.ouvrirEpargnePerso;
window.ouvrirEpargnePerso = function(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(c && c.locked){
    alert(`🔒 "${c.name}" est verrouillé.\n\nDéverrouille-le d'abord si tu veux y ajouter de l'argent.`);
    return;
  }
  if(typeof _oldOuvrirEpargnePerso === 'function') return _oldOuvrirEpargnePerso(coffreId);
};

// ============================================================
// ÉPARGNE LIBRE (sans objectif)
// ============================================================
async function getEpargneLibreTotal(){
  // Somme des transactions d'épargne qui ne sont PAS liées à un objectif
  const epargneTxs = txs.filter(t => t.category === 'Épargne' && t.type === 'depense');
  const total = epargneTxs.reduce((sum, t) => sum + Number(t.amount || 0), 0);

  // Retirer les versements déjà comptés dans les objectifs (via note "· nom objectif")
  // Pour simplifier, on compte TOUT ce qui est catégorie Épargne
  return { total, count: epargneTxs.length };
}

function renderEpargneLibre(){
  const el = document.getElementById('epargneLibreDisplay');
  if(!el) return;

  const { total, count } = getEpargneLibreTotal();

  if(total <= 0){
    el.innerHTML = `<div class="empty" style="padding:16px">Aucune épargne libre pour l'instant</div>`;
    return;
  }

  el.innerHTML = `
    <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--green) 12%,transparent),color-mix(in srgb,var(--accent) 6%,transparent));border-radius:14px;padding:16px;text-align:center">
      <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;margin-bottom:6px">Total épargne libre</div>
      <div style="font-size:28px;font-weight:800;color:var(--green);letter-spacing:-1px">${fmt(total)}</div>
      <div style="font-size:11px;color:var(--muted);margin-top:4px">${count} versement${count > 1 ? 's' : ''}</div>
    </div>
  `;
}

async function ajouterEpargneLibre(){
  const montantStr = await agPrompt('💰 Combien veux-tu ajouter à ton épargne libre ?\n\n(Ex: 5000)', '');
  if(montantStr === null) return;

  const montant = parseFloat(montantStr);
  if(!montant || montant <= 0){ alert('Montant invalide'); return; }

  const noteStr = await agPrompt('📝 Petite note (optionnel) ?', 'Épargne libre');
  const note = noteStr === null ? 'Épargne libre' : (noteStr.trim() || 'Épargne libre');

  const result = await dbInsert('transactions', {
    type: 'depense',
    amount: montant,
    category: 'Épargne',
    note: note,
    date: todayStr(),
    payment_method: 'Interne'
  });

  if(!result){ alert('Erreur'); return; }

  txs.unshift(result);
  refreshAll();
  showToast(`✅ ${fmt(montant)} ajouté à ton épargne libre`);
}

async function retirerEpargneLibre(){
  const { total } = getEpargneLibreTotal();

  if(total <= 0){
    alert('Tu n\'as pas d\'épargne libre à retirer.');
    return;
  }

  const montantStr = await agPrompt(`➖ Combien veux-tu retirer ?\n\nDisponible : ${fmt(total)}\n\n(Ex: 5000)`, '');
  if(montantStr === null) return;

  const montant = parseFloat(montantStr);
  if(!montant || montant <= 0){ alert('Montant invalide'); return; }
  if(montant > total){ alert('Montant supérieur à ton épargne libre'); return; }

  const motifStr = await agPrompt('📝 Motif du retrait ?', '');
  const motif = motifStr === null ? '' : motifStr.trim();

  const result = await dbInsert('transactions', {
    type: 'revenu',
    amount: montant,
    category: 'Retrait épargne',
    note: motif || 'Retrait épargne libre',
    date: todayStr(),
    payment_method: 'Interne'
  });

  if(!result){ alert('Erreur'); return; }

  txs.unshift(result);
  refreshAll();
  showToast(`✅ ${fmt(montant)} retiré de ton épargne libre`);
}

function voirHistoriqueEpargneLibre(){
  const epargneTxs = txs.filter(t => t.category === 'Épargne' || t.category === 'Retrait épargne')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const existing = document.getElementById('histoEpargneModal');
  if(existing) existing.remove();

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'histoEpargneModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>📜 Historique épargne</h3>
        <button class="close" onclick="document.getElementById('histoEpargneModal').remove()">×</button>
      </div>

      ${epargneTxs.length === 0
        ? '<div class="empty" style="padding:24px">Aucun mouvement d\'épargne</div>'
        : epargneTxs.map(t => {
            const d = new Date(t.date).toLocaleDateString('fr-FR', {day:'2-digit', month:'short', year:'numeric'});
            const isRetrait = t.category === 'Retrait épargne';
            const color = isRetrait ? 'var(--red)' : 'var(--green)';
            const sign = isRetrait ? '-' : '+';
            return `
              <div style="background:var(--card2);border-radius:10px;padding:10px 12px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px">
                <div style="flex:1;min-width:0">
                  <div style="font-size:13px;font-weight:600">${t.note || t.category}</div>
                  <div style="font-size:11px;color:var(--muted)">${d}</div>
                </div>
                <div style="color:${color};font-weight:700;font-size:14px">${sign}${fmt(t.amount)}</div>
              </div>
            `;
          }).join('')
      }

      <button class="btn-ghost" style="margin-top:16px;width:100%" onclick="document.getElementById('histoEpargneModal').remove()">Fermer</button>
    </div>
  `;
  document.body.appendChild(modal);
}

// ============================================================
// MOTIVATION PERSONNALISÉE
// ============================================================
function getMotivationPersonnalisee(){
  const now = new Date();
  const hour = now.getHours();

  // Trouve l'objectif le plus "urgent" (celui qui a le moins de temps ou le plus proche du but)
  let motivation = null;

  if(coffres.length > 0){
    // Priorité : objectif proche du but + deadline proche
    const scored = coffres
      .filter(c => Number(c.current) < Number(c.goal))
      .map(c => {
        const pct = (Number(c.current) / Number(c.goal)) * 100;
        const rest = Number(c.goal) - Number(c.current);
        let urgency = pct; // Plus pct élevé = plus proche du but

        if(c.target_date){
          const days = Math.ceil((new Date(c.target_date) - now) / 86400000);
          if(days > 0 && days < 30) urgency += 50; // Bonus si deadline proche
          if(days < 0) urgency += 100; // Très urgent si en retard
        }
        return { c, pct, rest, urgency };
      })
      .sort((a, b) => b.urgency - a.urgency);

    if(scored.length > 0){
      const top = scored[0];
      const emoji = top.c.emoji || getCoffreEmoji(top.c.name);

      if(top.pct >= 90){
        motivation = { emoji: '🎉', title: 'Dernière ligne droite !', text: `${emoji} "${top.c.name}" est à ${top.pct.toFixed(0)}%. Il te reste ${fmt(top.rest)}. Tu y es presque !` };
      } else if(top.pct >= 50){
        motivation = { emoji: '💪', title: 'Plus de la moitié !', text: `${emoji} "${top.c.name}" est à ${top.pct.toFixed(0)}%. Continue, chaque franc compte.` };
      } else if(top.pct > 0){
        motivation = { emoji: '🌱', title: 'Bon démarrage !', text: `${emoji} "${top.c.name}" est à ${top.pct.toFixed(0)}%. Reste ${fmt(top.rest)} pour finir.` };
      } else {
        motivation = { emoji: '🚀', title: 'Il faut commencer !', text: `${emoji} "${top.c.name}" t'attend. Un petit versement aujourd'hui peut tout changer.` };
      }
    }
  }

  // Si pas d'objectif → message selon l'heure
  if(!motivation){
    if(hour < 12){
      motivation = { emoji: '🌅', title: 'Bonjour Henzo !', text: 'Chaque matin est une nouvelle chance de faire mieux qu\'hier. Commence par créer un objectif !' };
    } else if(hour < 18){
      motivation = { emoji: '☀️', title: 'Bon après-midi !', text: 'Prends 2 minutes pour noter tes dépenses du jour. Tu verras où part ton argent.' };
    } else {
      motivation = { emoji: '🌙', title: 'Bonsoir Henzo', text: 'Ce soir, demande-toi : qu\'est-ce que j\'ai fait aujourd\'hui pour mon futur ?' };
    }
  }

  return motivation;
}

function afficherMotivationPersonnalisee(){
  const motiv = getMotivationPersonnalisee();
  const iconEl = document.getElementById('motivIcon');
  const titleEl = document.getElementById('motivTitle');
  const textEl = document.getElementById('motivText');

  if(iconEl) iconEl.textContent = motiv.emoji;
  if(titleEl) titleEl.textContent = motiv.title;
  if(textEl) textEl.textContent = motiv.text;
}

// Override de renderMotivationJour pour utiliser la version personnalisée
const _oldRenderMotivationJour = window.renderMotivationJour;
window.renderMotivationJour = function(){
  afficherMotivationPersonnalisee();
};

// Override de renderCoffres pour ajouter l'épargne libre
const _oldRenderCoffres = window.renderCoffres;
window.renderCoffres = function(){
  if(typeof _oldRenderCoffres === 'function') _oldRenderCoffres();
  renderEpargneLibre();
};

// ============================================================
// PROJECTIONS DU MOIS
// ============================================================
function renderProjections(){
  const el = document.getElementById('projectionsCard');
  if(!el) return;

  const now = new Date();
  const ym = monthKey();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  const dayOfMonth = now.getDate();
  const daysLeft = daysInMonth - dayOfMonth;

  const monthTx = txs.filter(t => t.date && t.date.startsWith(ym) && !t.cancelled);
  const totalIn = monthTx.filter(t => t.type === 'revenu').reduce((s,t) => s + Number(t.amount || 0), 0);
  const totalOut = monthTx.filter(t => t.type === 'depense').reduce((s,t) => s + Number(t.amount || 0), 0);

  // Projection : rythme actuel × jours restants
  const avgInPerDay = dayOfMonth > 0 ? totalIn / dayOfMonth : 0;
  const avgOutPerDay = dayOfMonth > 0 ? totalOut / dayOfMonth : 0;
  const projectedIn = avgInPerDay * daysInMonth;
  const projectedOut = avgOutPerDay * daysInMonth;
  const projectedBalance = projectedIn - projectedOut;

  // Séances prévues (non payées mais planifiées)
  const shootsPlanifies = shoots.filter(s => {
    if(s.status === 'annule' || s.status === 'shoote') return false;
    const d = new Date(s.date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const caPrevu = shootsPlanifies.reduce((sum, s) => {
    const prix = Number(s.price || 0);
    const recu = Number(s.montant_recu || 0);
    return sum + Math.max(0, prix - recu);
  }, 0);

  const totalProjete = projectedIn + caPrevu;

  if(monthTx.length === 0 && shootsPlanifies.length === 0){
    el.innerHTML = '<div class="empty" style="padding:20px">Ajoute des transactions et des séances pour voir tes projections.</div>';
    return;
  }

  el.innerHTML = `
    <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 12%,transparent),color-mix(in srgb,var(--green) 6%,transparent));border-radius:14px;padding:16px;margin-bottom:12px">
      <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700;margin-bottom:6px">💰 CA projeté fin de mois</div>
      <div style="font-size:28px;font-weight:800;color:var(--green);letter-spacing:-1px">${fmt(totalProjete)}</div>
      <div style="font-size:12px;color:var(--muted);margin-top:6px">
        Rythme actuel (${fmt(totalIn)}) + séances à venir (${fmt(caPrevu)})
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
      <div style="background:color-mix(in srgb,var(--green) 8%,transparent);border-radius:10px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted);margin-bottom:4px">Encaissé</div>
        <div style="font-size:16px;font-weight:800;color:var(--green)">${fmt(totalIn)}</div>
      </div>
      <div style="background:rgba(255,107,107,.08);border-radius:10px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted);margin-bottom:4px">Dépensé</div>
        <div style="font-size:16px;font-weight:800;color:var(--red)">${fmt(totalOut)}</div>
      </div>
    </div>

    <div style="background:var(--card2);border-radius:12px;padding:14px">
      <div style="font-size:12px;color:var(--muted);margin-bottom:8px">📊 Détail projections</div>
      <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
        <span style="color:var(--muted)">Revenus projetés (rythme)</span>
        <span style="font-weight:700;color:var(--green)">${fmt(projectedIn)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
        <span style="color:var(--muted)">Dépenses projetées</span>
        <span style="font-weight:700;color:var(--red)">${fmt(projectedOut)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
        <span style="color:var(--muted)">Séances prévues</span>
        <span style="font-weight:700;color:var(--yellow)">${shootsPlanifies.length}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0 0;margin-top:6px;font-size:14px">
        <span style="font-weight:700">💚 Solde projeté fin de mois</span>
        <span style="font-weight:800;color:${projectedBalance >= 0 ? 'var(--green)' : 'var(--red)'}">${fmt(projectedBalance)}</span>
      </div>
    </div>

    <div style="font-size:12px;color:var(--muted);text-align:center;margin-top:12px;line-height:1.5">
      ⏱ Il reste ${daysLeft} jour${daysLeft > 1 ? 's' : ''} dans le mois
    </div>
  `;
}

// ============================================================
// SUGGESTIONS IA D'ÉPARGNE PERSONNALISÉES (avec sauvegarde)
// ============================================================
async function demanderSuggestionIAEpargne(){
  const el = document.getElementById('iaEpargneCard');
  if(!el) return;

  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}

  if(!cfg || !cfg.key){
    el.innerHTML = `
      <div style="background:color-mix(in srgb,var(--gold) 12%,transparent);border:1px solid color-mix(in srgb,var(--gold) 30%,transparent);border-radius:12px;padding:14px;font-size:13px;color:var(--gold-soft);line-height:1.5">
        ⚠️ Configure d'abord ta clé IA dans l'onglet 🤖 IA pour recevoir des suggestions personnalisées.
      </div>
    `;
    return;
  }

  el.innerHTML = '<div style="text-align:center;padding:20px;color:var(--muted)">🤖 Analyse en cours...</div>';

  const s = computeStats();
  const activeGoals = coffres.filter(c => Number(c.current) < Number(c.goal));
  const epargneLibre = getEpargneLibreTotal();

  const prompt = `Tu es un conseiller financier personnel d'Henzo, photographe en Côte d'Ivoire.

Situation actuelle :
- Revenus ce mois : ${Math.round(s.totalIn)} FCFA
- Dépenses ce mois : ${Math.round(s.totalOut)} FCFA
- Solde : ${Math.round(s.bal)} FCFA
- Taux d'épargne : ${(s.savingsRate * 100).toFixed(1)}%
- Objectifs actifs : ${activeGoals.length}
${activeGoals.map(c => `  • ${c.name} : ${Math.round(c.current)}/${Math.round(c.goal)} FCFA`).join('\n')}
- Épargne libre : ${Math.round(epargneLibre.total)} FCFA

Donne une suggestion PERSONNALISÉE en français, maximum 120 mots, structurée ainsi :
1. Combien épargner cette semaine
2. Sur quel objectif prioritaire
3. Une astuce concrète pour y arriver

Sois direct, chiffré, encourageant. Pas d'astérisques.`;

  try {
    const text = await callAI(prompt);
    if(!text || !text.trim()){
      el.innerHTML = '<div class="empty">❌ Pas de réponse.</div>';
      return;
    }

    await saveSuggestionIAEpargne(text);
    afficherSuggestionIAEpargne(text);

  } catch(e){
    el.innerHTML = `<div style="color:var(--red);font-size:13px;padding:12px">❌ ${e.message}</div>`;
  }
}

// ---- Sauvegarde + chargement ----
async function saveSuggestionIAEpargne(text){
  const dateStr = new Date().toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});
  localStorage.setItem('ia_epargne_last', text);
  localStorage.setItem('ia_epargne_last_date', dateStr);
  try {
    const user = await getCurrentUser();
    if(!user) return;
    await sb.from('user_settings').upsert(
      { user_id: user.id, ia_epargne: text, ia_epargne_date: dateStr },
      { onConflict: 'user_id' }
    );
  } catch(e){ console.warn('saveSuggestionIAEpargne error:', e); }
}

async function loadSuggestionIAEpargne(){
  try {
    const user = await getCurrentUser();
    if(!user) return;

    const { data, error } = await sb.from('user_settings')
      .select('ia_epargne, ia_epargne_date')
      .eq('user_id', user.id)
      .maybeSingle();

    if(error || !data || !data.ia_epargne) return;

    localStorage.setItem('ia_epargne_last', data.ia_epargne);
    localStorage.setItem('ia_epargne_last_date', data.ia_epargne_date || '');

    afficherSuggestionIAEpargne(data.ia_epargne, data.ia_epargne_date);
  } catch(e){ console.warn('loadSuggestionIAEpargne error:', e); }
}

function afficherSuggestionIAEpargne(text, dateStr){
  const el = document.getElementById('iaEpargneCard');
  if(!el) return;

  const formatted = text.replace(/\n/g, '<br>');
  el.innerHTML = `
    <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 10%,transparent),color-mix(in srgb,var(--accent-2) 5%,transparent));border-left:3px solid var(--accent);border-radius:12px;padding:14px;font-size:13px;line-height:1.7">
      ${formatted}
    </div>
  `;

  // Afficher la date
  const dateEl = document.getElementById('iaEpargneLastUpdate');
  const date = dateStr || localStorage.getItem('ia_epargne_last_date');
  if(dateEl && date){
    dateEl.textContent = '🕐 Dernière suggestion : ' + date;
    dateEl.classList.add('visible');
  }

  // Activer les boutons
  const cpBtn = document.getElementById('iaEpargneCopyBtn');
  const pdfBtn = document.getElementById('iaEpargnePdfBtn');
  const clBtn = document.getElementById('iaEpargneClearBtn');
  if(cpBtn) cpBtn.disabled = false;
  if(pdfBtn) pdfBtn.disabled = false;
  if(clBtn) clBtn.disabled = false;
}

// ---- Boutons Copier / PDF / Effacer ----
async function copierSuggestionIAEpargne(){
  const text = localStorage.getItem('ia_epargne_last');
  if(!text){ alert('Aucune suggestion à copier'); return; }
  try {
    await navigator.clipboard.writeText(text);
    const btn = document.getElementById('iaEpargneCopyBtn');
    if(btn){
      btn.textContent = '✅ Copié !';
      setTimeout(() => btn.textContent = '📋 Copier', 2000);
    }
    showToast('Suggestion copiée');
  } catch(e){
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('Suggestion copiée');
  }
}

function exportSuggestionIAEpargnePDF(){
  const text = localStorage.getItem('ia_epargne_last');
  const date = localStorage.getItem('ia_epargne_last_date');
  if(!text){ alert('Aucune suggestion à exporter'); return; }
  if(!window.jspdf || !window.jspdf.jsPDF){ alert('PDF non chargé'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  if(window.hzPdf && window.hzPdf.sombre) window.hzPdf.sombre(doc);

  doc.setFillColor(13, 15, 12);
  doc.rect(0, 0, 210, 32, 'F');
  if(window.hzPdf) window.hzPdf.logoClair(doc, 210 - 14 - 34, 10.0, 34);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text("Suggestion IA - Épargne", 14, 16);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  if(date) doc.text(date, 14, 24);

  const cleanText = text.replace(/\*\*/g, '').replace(/[—–]/g, '-');
  doc.setTextColor(19, 21, 15);
  doc.setFontSize(11);
  const splitText = doc.splitTextToSize(cleanText, 180);
  let y = 42;
  const pageHeight = doc.internal.pageSize.height - 15;

  splitText.forEach(line => {
    if(y > pageHeight){ doc.addPage(); y = 15; }
    doc.text(line, 14, y);
    y += 6;
  });

  doc.save(`suggestion-epargne-${todayStr()}.pdf`);
  showToast('PDF téléchargé');
}

async function effacerSuggestionIAEpargne(){
  if(!await agConfirm('Effacer la suggestion IA sur tous tes appareils ?')) return;

  localStorage.removeItem('ia_epargne_last');
  localStorage.removeItem('ia_epargne_last_date');

  try {
    const user = await getCurrentUser();
    if(user){
      await sb.from('user_settings')
        .update({ ia_epargne: null, ia_epargne_date: null })
        .eq('user_id', user.id);
    }
  } catch(e){ console.warn(e); }

  const el = document.getElementById('iaEpargneCard');
  if(el) el.innerHTML = '<div class="empty">Clique sur <strong>Analyser</strong> pour recevoir une suggestion personnalisée.</div>';

  const dateEl = document.getElementById('iaEpargneLastUpdate');
  if(dateEl) dateEl.classList.remove('visible');

  const cpBtn = document.getElementById('iaEpargneCopyBtn');
  const pdfBtn = document.getElementById('iaEpargnePdfBtn');
  const clBtn = document.getElementById('iaEpargneClearBtn');
  if(cpBtn) cpBtn.disabled = true;
  if(pdfBtn) pdfBtn.disabled = true;
  if(clBtn) clBtn.disabled = true;

  showToast('Suggestion effacée');
}

// ============================================================
// NOTIFICATIONS ACTIONNABLES (clic → ouvre la bonne action)
// ============================================================
function ouvrirActionDepuisNotif(actionType, param){
  switch(actionType){
    case 'e pargner':
    case 'epargner':
      showTab('objectifs', null);
      setTimeout(() => {
        if(coffres.length > 0) ouvrirEpargnePerso(coffres[0].id);
      }, 400);
      break;
    case 'seance':
      showTab('photo', null);
      break;
    case 'client':
      showTab('photo', null);
      break;
    case 'note':
      showTab('notes', null);
      break;
    case 'transaction':
      showTab('historique', null);
      break;
    case 'objectif':
      showTab('objectifs', null);
      break;
    default:
      // Ouvre le dashboard par défaut
      showTab('dash', null);
  }
}

// Vérifie si l'URL contient une action au chargement
function verifierActionURL(){
  const params = new URLSearchParams(window.location.search);
  const action = params.get('action');
  const param = params.get('param');

  if(action){
    setTimeout(() => {
      ouvrirActionDepuisNotif(action, param);
      // Nettoie l'URL
      window.history.replaceState({}, '', window.location.pathname);
    }, 800);
  }
}

// Override de init pour ajouter les nouvelles fonctions
const _oldInit = window.init;
window.init = function(){
  if(typeof _oldInit === 'function') _oldInit();
  renderProjections();
  renderEpargneLibre();
  verifierActionURL();
};

// Override de refreshAll pour inclure les projections
const _oldRefreshAll = window.refreshAll;
window.refreshAll = function(){
  if(typeof _oldRefreshAll === 'function') _oldRefreshAll();
  renderProjections();
  renderEpargneLibre();
};
// ============================================================
// PHASE 1 — SYSTÈME DE COFFRES INTELLIGENTS
// Types + Détection auto + Blocage intelligent
// ============================================================

// ---- 4 TYPES DE COFFRES ----
const COFFRE_TYPES = {
  reserve: {
    id: 'reserve',
    label: '🛡️ Réserve / Urgence',
    icon: '🛡️',
    color: '#ff6b6b',
    desc: 'Ta bouée de sauvetage. Argent bloqué pour les imprévus.',
    lockLevel: 3,          // 3 = auto-bloqué total
    autoLock: true,        // Bloqué automatiquement
    message: {
      short: 'Cet argent est ta sécurité. N\'y touche pas.',
      long: 'Ce coffre est ta BOUÉE DE SAUVETAGE.\n\nC\'est ce qui te permet de :\n• Ne pas paniquer en cas d\'imprévu (santé, panne, urgence)\n• Ne pas t\'endetter pour un accident de la vie\n• Dormir tranquille la nuit\n\nSi tu le casses maintenant, que se passera-t-il si ta moto tombe en panne demain ?'
    }
  },
  objectif: {
    id: 'objectif',
    label: '🎯 Objectif / Long terme',
    icon: '🎯',
    color: '#6b8eff',
    desc: 'Un objectif précis à atteindre. Blocage suggéré.',
    lockLevel: 2,          // 2 = suggéré
    autoLock: false,
    message: {
      short: 'Cet argent travaille pour ton objectif. Continue !',
      long: 'Ce coffre, c\'est ton RÊVE en construction.\n\nChaque franc que tu retires aujourd\'hui, c\'est un jour de plus avant de l\'avoir.\n\nTu es sur la bonne voie. Ne lâche pas maintenant.'
    }
  },
  entreprise: {
    id: 'entreprise',
    label: '💼 Entreprise / Charges',
    icon: '💼',
    color: '#a8ab9d',
    desc: 'Pour les charges de ton activité. Libre mais chaque retrait est noté.',
    lockLevel: 1,          // 1 = pas de blocage mais noté
    autoLock: false,
    message: {
      short: 'Cet argent sert à ton activité. Utilise-le bien.',
      long: 'Ce coffre finance ton ACTIVITÉ.\n\nChaque retrait doit avoir une raison : loyer, transport, matériel, assistant...\n\nL\'app va noter où va ton argent pour que tu puisses voir si ton entreprise est rentable.'
    }
  },
  perso: {
    id: 'perso',
    label: '🎉 Perso / Plaisir',
    icon: '🎉',
    color: '#34d399',
    desc: 'Ton argent personnel. Totalement libre.',
    lockLevel: 0,          // 0 = pas de blocage
    autoLock: false,
    message: {
      short: 'Fais-toi plaisir, tu l\'as mérité.',
      long: 'Cet argent est pour TOI.\n\nTu as travaillé dur. Tu peux l\'utiliser librement pour tes sorties, tes envies, tes cadeaux.\n\nProfite ! 🎉'
    }
  }
};

// Types personnalisés (stockés en local + Supabase)
let COFFRE_TYPES_PERSO = [];
try {
  const saved = localStorage.getItem('coffre_types_perso');
  if(saved) COFFRE_TYPES_PERSO = JSON.parse(saved);
} catch(e){}

function getCoffreType(typeId){
  if(COFFRE_TYPES[typeId]) return COFFRE_TYPES[typeId];
  const perso = COFFRE_TYPES_PERSO.find(t => t.id === typeId);
  if(perso) return perso;
  return COFFRE_TYPES.objectif; // défaut
}

// ---- DÉTECTION INTELLIGENTE DU TYPE SELON LE NOM ----
function detecterTypeCoffre(nom){
  const n = (nom || '').toLowerCase();

  // Réserve / Urgence
  const motsReserve = ['urgence', 'secours', 'sécurité', 'securite', 'imprévu', 'imprevu', 'accident', 'maladie', 'santé', 'sante', 'médecine', 'medecine', 'hôpital', 'hopital', 'pharmacie', 'panne', 'réparation', 'reparation'];
  if(motsReserve.some(m => n.includes(m))) return 'reserve';

  // Entreprise / Charges
  const motsEntreprise = ['loyer', 'charges', 'transport', 'essence', 'carburant', 'assistant', 'makeup', 'maquillage', 'matériel', 'materiel', 'studio', 'local', 'bureau', 'publicité', 'publicite', 'marketing', 'abonnement', 'internet', 'téléphone', 'telephone', 'impôts', 'impots', 'taxes', 'facture', 'matériel photo', 'location'];
  if(motsEntreprise.some(m => n.includes(m))) return 'entreprise';

  // Objectif / Long terme
  const motsObjectif = ['appareil', 'objectif', 'boitier', 'drone', 'ordinateur', 'voiture', 'moto', 'villa', 'maison', 'terrain', 'voyage', 'vacances', 'formation', 'diplôme', 'diplome', 'investissement', 'matériel premium', 'studio pro', 'fond'];
  if(motsObjectif.some(m => n.includes(m))) return 'objectif';

  // Perso
  const motsPerso = ['sortie', 'plaisir', 'cadeau', 'fête', 'fete', 'resto', 'restaurant', 'cinéma', 'cinema', 'shopping', 'vêtement', 'vetement', 'chaussure', 'jeu', 'loisir'];
  if(motsPerso.some(m => n.includes(m))) return 'perso';

  // Par défaut : objectif
  return 'objectif';
}

// ---- ANALYSE INTELLIGENTE D'UN COFFRE ----
function analyserCoffre(nom){
  const typeId = detecterTypeCoffre(nom);
  const type = getCoffreType(typeId);

  return {
    typeId,
    type,
    lockLevel: type.lockLevel,
    autoLock: type.autoLock,
    recommandation: type.autoLock
      ? '🔒 Ce coffre sera BLOQUÉ AUTOMATIQUEMENT pour te protéger.'
      : type.lockLevel === 2
        ? '🔒 Il est RECOMMANDÉ de bloquer ce coffre jusqu\'à 100%.'
        : '🔓 Ce coffre reste libre d\'accès.'
  };
}

// ---- AFFICHAGE DYNAMIQUE DANS LA MODALE DE CRÉATION ----
function afficherAnalyseCoffre(){
  const nom = (document.getElementById('coffreName')?.value || '').trim();
  const el = document.getElementById('coffreAnalysis');
  if(!el) return;

  if(nom.length < 3){
    el.classList.remove('show');
    el.innerHTML = '';
    return;
  }

  const analyse = analyserCoffre(nom);
  const type = analyse.type;

  el.innerHTML = `
    <div class="ai-line" style="margin-bottom:6px">
      <strong>${type.icon}</strong> 
      Type détecté : <span style="color:${type.color};font-weight:700">${type.label}</span>
    </div>
    <div class="ai-line" style="font-size:11px;line-height:1.5;color:var(--muted);margin-bottom:6px">
      ${type.desc}
    </div>
    <div class="ai-line" style="font-size:12px;font-weight:700;color:${type.lockLevel >= 2 ? 'var(--yellow)' : 'var(--green)'}">
      ${analyse.recommandation}
    </div>
  `;
  el.classList.add('show');
}
// ============================================================
// PHASE 1 — PARTIE 2 : BLOCAGE INTELLIGENT DES COFFRES
// ============================================================

// ---- Récupère le type d'un coffre existant ----
function getTypeCoffre(coffre){
  if(!coffre) return COFFRE_TYPES.objectif;
  return getCoffreType(coffre.type_coffre || 'objectif');
}

// ---- Vérifie si un coffre est bloqué ----
function estCoffreBloque(coffre){
  if(!coffre) return false;
  // Bloqué si auto_locked est true OU lock_level >= 1 (blocage manuel)
  return !!coffre.auto_locked || Number(coffre.lock_level) >= 1;
}

// ---- Bloque un coffre ----
async function bloquerCoffre(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;

  const type = getTypeCoffre(c);
  const msg = `🔒 Bloquer "${c.name}" ?\n\n` +
    `Une fois bloqué :\n` +
    `✅ Tu pourras TOUJOURS ajouter de l'argent\n` +
    `❌ Tu ne pourras PLUS retirer sans raison valable\n\n` +
    `Type : ${type.icon} ${type.label}\n` +
    `Niveau de protection : ${type.lockLevel === 3 ? '🔒🔒🔒 Maximum' : '🔒🔒 Fort'}\n\n` +
    `Confirmer ?`;

  if(!await agConfirm(msg)) return;

  const result = await dbUpdate('goals', coffreId, {
    auto_locked: true,
    lock_level: type.lockLevel,
    locked_at: new Date().toISOString()
  });

  if(!result){ alert('Erreur'); return; }

  c.auto_locked = true;
  c.lock_level = type.lockLevel;
  c.locked_at = new Date().toISOString();

  refreshAll();
  showToast('🔒 Coffre bloqué');
}

// ---- Débloque un coffre ----
async function debloquerCoffre(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;

  const type = getTypeCoffre(c);
  const lockLevel = Number(c.lock_level) || type.lockLevel;

  // Niveau 3 (Réserve) → TRÈS STRICT : 3 confirmations + raison
  if(lockLevel >= 3){
    await debloquerCoffreTresStrict(c, type);
    return;
  }

  // Niveau 2 (Objectif) → STRICT : 2 confirmations + raison
  if(lockLevel === 2){
    await debloquerCoffreStrict(c, type);
    return;
  }

  // Niveau 1 (Entreprise) → SIMPLE : 1 confirmation + raison
  if(lockLevel === 1){
    await debloquerCoffreSimple(c, type);
    return;
  }

  // Niveau 0 (Perso) → LIBRE
  const result = await dbUpdate('goals', coffreId, {
    auto_locked: false,
    lock_level: 0
  });
  if(!result) return;
  c.auto_locked = false;
  c.lock_level = 0;
  refreshAll();
  showToast('🔓 Coffre débloqué');
}

// ---- Déblocage TRÈS STRICT (coffres vitaux) ----
async function debloquerCoffreTresStrict(c, type){
  // Message cognitif personnalisé selon le thème
  const msg = `🛡️ STOP. Réfléchis 10 secondes.\n\n` +
    `Ce coffre "${c.name}" est ta BOUÉE DE SAUVETAGE.\n\n` +
    `C'est ce qui te permet de :\n` +
    `• Ne pas paniquer en cas d'imprévu (santé, panne, urgence)\n` +
    `• Ne pas t'endetter pour un accident de la vie\n` +
    `• Dormir tranquille la nuit\n\n` +
    `Si tu le casses maintenant, que se passera-t-il si ta moto tombe en panne demain ?\n\n` +
    `⚠️ Pour débloquer ce coffre, tu dois :\n` +
    `1. Écrire une raison valable\n` +
    `2. Confirmer 3 fois\n\n` +
    `Confirmation 1/3 : Veux-tu VRAIMENT débloquer ce coffre vital ?`;

  if(!await agConfirm(msg)) return;

  const raison = await agPrompt(
    `📝 Confirmation 2/3 : Écris la RAISON (obligatoire).\n\n` +
    `Pourquoi veux-tu débloquer "${c.name}" ?\n\n` +
    `Sois honnête. Si c'est pour une vraie urgence, c'est ok.\n` +
    `Si c'est pour un caprice, tu vas le regretter.`,
    ''
  );
  if(raison === null) return;
  if(!raison.trim() || raison.trim().length < 10){
    alert('❌ Raison trop courte. Écris au moins 10 caractères.');
    return;
  }

  const confirm3 = await agPrompt(
    `⚠️ Confirmation 3/3 — DERNIÈRE CHANCE.\n\n` +
    `Ta raison : "${raison.trim()}"\n\n` +
    `Ce coffre a actuellement ${fmt(c.current)} / ${fmt(c.goal)}.\n\n` +
    `Pour confirmer, tape EXACTEMENT : OUI JE CONFIRME`,
    ''
  );
  if(confirm3 === null) return;
  if(confirm3.trim().toUpperCase() !== 'OUI JE CONFIRME'){
    alert('❌ Confirmation échouée. Le coffre reste bloqué.');
    return;
  }

  const result = await dbUpdate('goals', coffreId = c.id, {
    auto_locked: false,
    lock_level: 0,
    unlock_reason: raison.trim(),
    unlock_count: (Number(c.unlock_count) || 0) + 1
  });

  if(!result){ alert('Erreur'); return; }

  c.auto_locked = false;
  c.lock_level = 0;
  c.unlock_reason = raison.trim();
  c.unlock_count = (Number(c.unlock_count) || 0) + 1;

  refreshAll();
  showToast('🔓 Coffre débloqué (noté dans l\'historique)');
}

// ---- Déblocage STRICT (objectifs) ----
async function debloquerCoffreStrict(c, type){
  const pct = ((Number(c.current) / Number(c.goal)) * 100).toFixed(0);
  const rest = Number(c.goal) - Number(c.current);

  const msg = `${type.icon} Attention Henzo.\n\n` +
    `Ce coffre "${c.name}" est un OBJECTIF important.\n\n` +
    `Tu es à ${pct}% (${fmt(c.current)} / ${fmt(c.goal)}).\n` +
    `Il te reste ${fmt(rest)} pour l'atteindre.\n\n` +
    `Chaque franc retiré, c'est un jour de plus avant de l'avoir.\n\n` +
    `⚠️ Veux-tu vraiment débloquer ce coffre ?\n\n` +
    `(Il te faudra écrire une raison + confirmer 2 fois)`;

  if(!await agConfirm(msg)) return;

  const raison = await agPrompt(
    `📝 Confirmation 2/2 : Pourquoi veux-tu débloquer "${c.name}" ?\n\n` +
    `(Raison obligatoire, min 5 caractères)`,
    ''
  );
  if(raison === null) return;
  if(!raison.trim() || raison.trim().length < 5){
    alert('❌ Raison trop courte.');
    return;
  }

  const result = await dbUpdate('goals', c.id, {
    auto_locked: false,
    lock_level: 0,
    unlock_reason: raison.trim(),
    unlock_count: (Number(c.unlock_count) || 0) + 1
  });

  if(!result){ alert('Erreur'); return; }

  c.auto_locked = false;
  c.lock_level = 0;
  c.unlock_reason = raison.trim();
  c.unlock_count = (Number(c.unlock_count) || 0) + 1;

  refreshAll();
  showToast('🔓 Coffre débloqué');
}

// ---- Déblocage SIMPLE (entreprise) ----
async function debloquerCoffreSimple(c, type){
  const raison = await agPrompt(
    `${type.icon} Retirer d'un coffre entreprise\n\n` +
    `Tu vas débloquer "${c.name}" pour retirer de l'argent.\n\n` +
    `Pourquoi ? (obligatoire, noté dans l'historique)\n` +
    `Ex: loyer, transport, matériel, assistant...`,
    ''
  );
  if(raison === null) return;
  if(!raison.trim()){
    alert('❌ Raison obligatoire pour les retraits entreprise.');
    return;
  }

  const result = await dbUpdate('goals', c.id, {
    auto_locked: false,
    unlock_reason: raison.trim(),
    unlock_count: (Number(c.unlock_count) || 0) + 1
  });

  if(!result){ alert('Erreur'); return; }

  c.auto_locked = false;
  c.unlock_reason = raison.trim();
  c.unlock_count = (Number(c.unlock_count) || 0) + 1;

  refreshAll();
  showToast('🔓 Retrait noté : ' + raison.trim());
}

// ---- Retirer de l'argent d'un coffre ----
async function retirerCoffre(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c){ alert('Coffre introuvable'); return; }

  // Si bloqué → on demande le déblocage
  if(estCoffreBloque(c)){
    const type = getTypeCoffre(c);
    const lockLevel = Number(c.lock_level) || type.lockLevel;

    if(lockLevel >= 3){
      alert(
        `🔒🔒🔒 COFFRE VITAL BLOQUÉ\n\n` +
        `"${c.name}" est verrouillé au maximum.\n\n` +
        `Pour retirer, tu dois d'abord le débloquer (3 confirmations + raison).\n\n` +
        `Clique sur "🔒 Débloquer" sur le coffre.`
      );
      return;
    }

    if(lockLevel === 2){
      alert(
        `🔒🔒 COFFRE BLOQUÉ\n\n` +
        `"${c.name}" est verrouillé.\n\n` +
        `Pour retirer, tu dois d'abord le débloquer (2 confirmations + raison).\n\n` +
        `Clique sur "🔒 Débloquer" sur le coffre.`
      );
      return;
    }
  }

  // Le coffre est débloqué → on peut retirer
  const montantStr = await agPrompt(
    `💸 Retirer de "${c.name}"\n\n` +
    `Actuellement : ${fmt(c.current)}\n` +
    `Combien veux-tu retirer ?`,
    ''
  );
  if(montantStr === null) return;

  const montant = parseFloat(montantStr);
  if(!montant || montant <= 0){ alert('Montant invalide'); return; }
  if(montant > Number(c.current)){
    alert(`❌ Tu ne peux pas retirer ${fmt(montant)}.\nTu n'as que ${fmt(c.current)} dans ce coffre.`);
    return;
  }

  const type = getTypeCoffre(c);
  let raison = '';
  if(type.id !== 'perso'){
    const raisonStr = await agPrompt(
      `📝 Pourquoi retires-tu ${fmt(montant)} ?\n\n` +
      `(Obligatoire pour ce type de coffre)`,
      ''
    );
    if(raisonStr === null) return;
    raison = raisonStr.trim();
    if(!raison){ alert('Raison obligatoire'); return; }
  }

  const nouveauMontant = Number(c.current) - montant;
  const result = await dbUpdate('goals', coffreId, {
    current: nouveauMontant
  });
  if(!result){ alert('Erreur'); return; }

  // Créer une transaction "Retrait épargne"
  await dbInsert('transactions', {
    type: 'revenu',
    amount: montant,
    category: 'Retrait épargne',
    note: 'Retrait "' + c.name + '"' + (raison ? ' · ' + raison : ''),
    date: todayStr(),
    payment_method: 'Interne'
  });

  c.current = nouveauMontant;
  refreshAll();
  showToast(`💸 ${fmt(montant)} retiré de "${c.name}"`);
}

// ---- Override de ouvrirEpargnePerso pour le blocage ----
const _oldOuvrirEpargnePerso_v2 = window.ouvrirEpargnePerso;
window.ouvrirEpargnePerso = function(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;
  // L'ajout est TOUJOURS autorisé (même bloqué)
  if(typeof _oldOuvrirEpargnePerso_v2 === 'function'){
    return _oldOuvrirEpargnePerso_v2(coffreId);
  }
};

// ---- Blocage auto à la création ----
const _oldSaveCoffre = window.saveCoffre;
window.saveCoffre = async function(){
  const nomEl = document.getElementById('coffreName');
  const nom = (nomEl?.value || '').trim();

  if(!nom){
    // Laisse la fonction originale gérer l'erreur
    if(typeof _oldSaveCoffre === 'function') return _oldSaveCoffre();
    return;
  }

  // Détection du type
  const analyse = analyserCoffre(nom);

  // Si c'est un nouveau coffre ET que c'est un coffre vital (auto-lock), on prévient
  if(!editingCoffreId && analyse.autoLock){
    const confirmMsg = `🛡️ COFFRE VITAL DÉTECTÉ\n\n` +
      `"${nom}" est un coffre vital (${analyse.type.icon} ${analyse.type.label}).\n\n` +
      `Ce coffre sera BLOQUÉ AUTOMATIQUEMENT à la création.\n\n` +
      `✅ Tu pourras toujours AJOUTER de l'argent\n` +
      `❌ Tu ne pourras PAS RETIRER sans 3 confirmations + raison\n\n` +
      `C'est pour te protéger de toi-même. 💪\n\n` +
      `Confirmer la création ?`;

    if(!await agConfirm(confirmMsg)){
      return;
    }
  }

  // Appelle la fonction originale
  if(typeof _oldSaveCoffre === 'function'){
    await _oldSaveCoffre();
  }

  // Récupère le dernier coffre créé (celui qu'on vient d'ajouter)
  const nouveauCoffre = coffres[0];
  if(nouveauCoffre && nouveauCoffre.name === nom){
    // Applique le type et le blocage auto
    const updateData = {
      type_coffre: analyse.typeId
    };

    if(analyse.autoLock){
      updateData.auto_locked = true;
      updateData.lock_level = analyse.lockLevel;
      updateData.locked_at = new Date().toISOString();
    }

    const updated = await dbUpdate('goals', nouveauCoffre.id, updateData);
    if(updated){
      Object.assign(nouveauCoffre, updateData);
    }
  }
};
// ============================================================
// PHASE 1 — PARTIE 5 : COACH INTELLIGENT DES COFFRES
// ============================================================

// ---- Analyse intelligente des coffres ----
function analyserCoffresCoach(){
  const conseils = [];
  const now = new Date();

  coffres.forEach(c => {
    const type = getTypeCoffre(c);
    const bloque = estCoffreBloque(c);
    const current = Number(c.current || 0);
    const goal = Number(c.goal || 0);
    const pct = goal > 0 ? (current / goal) * 100 : 0;
    const rest = goal - current;
    const isMoney = (c.goal_type || 'money') === 'money';

    const fmtVal = (n) => {
      if(isMoney) return fmt(n);
      return Math.round(n) + ' ' + (c.unit || 'unité');
    };

    // 🔴 CAS 1 : Coffre vital (🛡️) NON BLOQUÉ → URGENT
    if(type.id === 'reserve' && !bloque && current > 0){
      conseils.push({
        severity: 'urgent',
        icon: '🛡️',
        title: `Bloque "${c.name}" maintenant`,
        text: `Ce coffre est ta sécurité. Il contient ${fmtVal(current)} mais il n'est pas protégé. N'importe quelle tentation peut le vider. **Bloque-le dès maintenant.**`,
        action: { label: '🔒 Bloquer', fn: () => bloquerCoffre(c.id) }
      });
      return;
    }

    // 🔴 CAS 2 : Coffre vital (🛡️) BLOQUÉ mais VIDE → à remplir
    if(type.id === 'reserve' && bloque && current === 0){
      conseils.push({
        severity: 'warn',
        icon: '🛡️',
        title: `Remplis "${c.name}"`,
        text: `Tu as bien bloqué ce coffre vital, mais il est VIDE. Commence par y mettre un petit montant (même 5 000 FCFA). C'est ta sécurité.`,
        action: { label: '➕ Ajouter', fn: () => ouvrirEpargnePerso(c.id) }
      });
      return;
    }

    // 🔴 CAS 3 : Coffre vital (🛡️) < 30% après 30 jours → alerte
    if(type.id === 'reserve' && c.created_at){
      const days = Math.ceil((now - new Date(c.created_at)) / 86400000);
      if(days > 30 && pct < 30){
        conseils.push({
          severity: 'warn',
          icon: '⏰',
          title: `"${c.name}" est en retard`,
          text: `Ça fait ${days} jours et tu n'es qu'à ${pct.toFixed(0)}%. Ton fonds de sécurité est trop faible. Ajoute ${fmtVal(rest / 4)} cette semaine.`,
          action: { label: '➕ Ajouter', fn: () => ouvrirEpargnePerso(c.id) }
        });
        return;
      }
    }

    // 🟠 CAS 4 : Objectif (🎯) proche du but mais pas bloqué → suggestion
    if(type.id === 'objectif' && pct >= 50 && !bloque){
      conseils.push({
        severity: 'warn',
        icon: '🎯',
        title: `Bloque "${c.name}"`,
        text: `Tu es à ${pct.toFixed(0)}% ! Encore ${fmtVal(rest)} et c'est bon. Si tu le bloques maintenant, tu ne pourras plus reculer. **C'est le moment.**`,
        action: { label: '🔒 Bloquer', fn: () => bloquerCoffre(c.id) }
      });
      return;
    }

    // 🟠 CAS 5 : Objectif (🎯) en retard
    if(type.id === 'objectif' && c.target_date){
      const days = Math.ceil((new Date(c.target_date) - now) / 86400000);
      if(days < 0 && pct < 100){
        conseils.push({
          severity: 'urgent',
          icon: '⚠️',
          title: `Deadline dépassée : "${c.name}"`,
          text: `La date cible est passée. Reste ${fmtVal(rest)}. Soit tu ajoutes de l'argent, soit tu modifies la date.`,
          action: { label: '✏️ Modifier', fn: () => openCoffreModal(c.id) }
        });
        return;
      }
      if(days > 0 && days < 30 && pct < 80){
        const perWeek = (rest / days) * 7;
        conseils.push({
          severity: 'warn',
          icon: '⏱️',
          title: `"${c.name}" dans ${days} jours`,
          text: `Il faut mettre ${fmtVal(perWeek)} par semaine pour finir à temps. Tu es à ${pct.toFixed(0)}%.`,
          action: { label: '➕ Ajouter', fn: () => ouvrirEpargnePerso(c.id) }
        });
        return;
      }
    }

    // 🟢 CAS 6 : Coffre atteint → féliciter
    if(pct >= 100 && !c._felicite){
      conseils.push({
        severity: 'good',
        icon: '🏆',
        title: `"${c.name}" atteint !`,
        text: `Félicitations ! Tu as réussi à économiser ${fmtVal(goal)}. Fixe-toi un nouveau défi ou utilise l'argent pour ce que tu voulais.`,
        action: { label: '🎯 Voir', fn: () => {} }
      });
      return;
    }

    // 🟠 CAS 7 : Coffre entreprise vide depuis longtemps
    if(type.id === 'entreprise' && current === 0 && c.created_at){
      const days = Math.ceil((now - new Date(c.created_at)) / 86400000);
      if(days > 15){
        conseils.push({
          severity: 'warn',
          icon: '💼',
          title: `"${c.name}" est vide`,
          text: `Ça fait ${days} jours et ce coffre d'entreprise est vide. N'oublie pas de provisionner pour tes charges pro.`,
          action: { label: '➕ Ajouter', fn: () => ouvrirEpargnePerso(c.id) }
        });
        return;
      }
    }

    // 🟠 CAS 8 : Coffre débloqué qui recule (retrait récent)
    if(!bloque && current > 0 && c.unlock_reason){
      conseils.push({
        severity: 'warn',
        icon: '👀',
        title: `"${c.name}" a été retiré`,
        text: `Raison notée : "${c.unlock_reason}". N'oublie pas de replacer cet argent quand tu peux.`,
        action: { label: '➕ Ajouter', fn: () => ouvrirEpargnePerso(c.id) }
      });
      return;
    }
  });

  // Trier par sévérité
  const order = { urgent: 0, warn: 1, good: 2 };
  conseils.sort((a, b) => (order[a.severity] || 9) - (order[b.severity] || 9));

  return conseils.slice(0, 5); // Max 5 conseils
}

// ---- Affichage du coach dans l'onglet Objectifs ----
function renderCoachCoffres(){
  let el = document.getElementById('coachCoffresCard');
  
  // Si le conteneur n'existe pas, on le crée au début de l'onglet Objectifs
  if(!el){
    const pageObjectifs = document.getElementById('page-objectifs');
    if(!pageObjectifs) return;
    
    const container = pageObjectifs.querySelector('.container');
    if(!container) return;
    
    el = document.createElement('div');
    el.id = 'coachCoffresCard';
    el.className = 'card';
    el.style.cssText = 'background:linear-gradient(135deg,rgba(139,92,246,.10),color-mix(in srgb,var(--accent) 5%,transparent));border-left:3px solid #8b5cf6';
    container.insertBefore(el, container.firstChild);
  }

  const conseils = analyserCoffresCoach();

  if(conseils.length === 0){
    el.style.display = 'none';
    return;
  }

  el.style.display = 'block';

  const severityColors = {
    urgent: 'var(--red)',
    warn: 'var(--yellow)',
    good: 'var(--green)'
  };

  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h2 style="margin:0;color:#8b5cf6">🧠 Coach des coffres</h2>
      <span style="font-size:11px;color:var(--muted);font-weight:600">${conseils.length} conseil${conseils.length > 1 ? 's' : ''}</span>
    </div>

    ${conseils.map((c, i) => `
      <div style="background:var(--card2);border-radius:12px;padding:12px 14px;margin-bottom:8px;border-left:3px solid ${severityColors[c.severity] || 'var(--accent)'}">
        <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:8px">
          <div style="font-size:22px;flex-shrink:0">${c.icon}</div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:700;font-size:13px;margin-bottom:3px">${escH(c.title)}</div>
            <div style="font-size:12px;color:var(--muted);line-height:1.5">${escH(c.text).replace(/\*\*(.+?)\*\*/g, '<strong style="color:var(--text)">$1</strong>')}</div>
          </div>
        </div>
        ${c.action ? `
          <button class="btn-ghost" style="width:100%;margin:0;padding:8px;font-size:12px;font-weight:700;background:rgba(139,92,246,.10);color:#a78bfa;border-color:#8b5cf6" onclick="coachExecActionCoffre(${i})">
            ${c.action.label}
          </button>
        ` : ''}
      </div>
    `).join('')}
  `;

  // Stocke les conseils pour pouvoir les exécuter
  window.__coachCoffresConseils = conseils;
}

function coachExecActionCoffre(index){
  const conseils = window.__coachCoffresConseils || [];
  const c = conseils[index];
  if(!c || !c.action || typeof c.action.fn !== 'function') return;
  try {
    c.action.fn();
  } catch(e){
    console.warn('coachExecActionCoffre:', e);
  }
}

// ---- Override de renderCoffres pour ajouter le coach ----
const _oldRenderCoffres_v3 = window.renderCoffres;
window.renderCoffres = function(){
  if(typeof _oldRenderCoffres_v3 === 'function') _oldRenderCoffres_v3();
  renderCoachCoffres();
};

// ---- Override de init pour charger le coach ----
const _oldInit_v3 = window.init;
window.init = function(){
  if(typeof _oldInit_v3 === 'function') _oldInit_v3();
  renderCoachCoffres();
};

// ---- Override de refreshAll pour rafraîchir le coach ----
const _oldRefreshAll_v3 = window.refreshAll;
window.refreshAll = function(){
  if(typeof _oldRefreshAll_v3 === 'function') _oldRefreshAll_v3();
  renderCoachCoffres();
};
// ============================================================
// PHASE 1 — PARTIE 6 : RÉPARTITION AUTO + RAPPORT HEBDO
// ============================================================

// ---- Propose une répartition automatique ----
async function proposerRepartitionAuto(montant, source){
  // Vérifier qu'il y a des coffres
  if(coffres.length === 0){
    return; // Pas de coffres → pas de répartition
  }

  const activeGoals = coffres.filter(c => agIsCoffre(c) && Number(c.current) < Number(c.goal));
  if(activeGoals.length === 0) return;

  // Détecter le type de revenu
  const d = (source || '').toLowerCase();
  let regle;
  if(d.includes('mariage')) regle = { reserve: 10, objectif: 25, entreprise: 35, perso: 30, label: 'Mariage' };
  else if(d.includes('shoot') || d.includes('studio') || d.includes('extérieur')) regle = { reserve: 10, objectif: 15, entreprise: 45, perso: 30, label: 'Shooting' };
  else if(d.includes('corporate') || d.includes('pme')) regle = { reserve: 15, objectif: 20, entreprise: 40, perso: 25, label: 'Corporate' };
  else regle = { reserve: 10, objectif: 20, entreprise: 40, perso: 30, label: 'Revenu' };

  // Calculer les montants
  const reserveAmt = Math.round(montant * regle.reserve / 100);
  const objectifAmt = Math.round(montant * regle.objectif / 100);
  const entrepriseAmt = Math.round(montant * regle.entreprise / 100);
  const persoAmt = montant - reserveAmt - objectifAmt - entrepriseAmt;

  // Trouver les coffres par type
  const coffreReserve = activeGoals.find(c => c.type_coffre === 'reserve');
  const coffreObjectif = activeGoals.find(c => c.type_coffre === 'objectif');
  const coffreEntreprise = coffres.find(c => agIsCoffre(c) && c.type_coffre === 'entreprise');
  const coffrePerso = coffres.find(c => agIsCoffre(c) && c.type_coffre === 'perso');

  // Construire la proposition
  const proposition = [];
  if(reserveAmt > 0 && coffreReserve) proposition.push({ type: 'reserve', label: '🛡️ Réserve', montant: reserveAmt, coffre: coffreReserve });
  if(objectifAmt > 0 && coffreObjectif) proposition.push({ type: 'objectif', label: '🎯 Objectif', montant: objectifAmt, coffre: coffreObjectif });
  if(entrepriseAmt > 0 && coffreEntreprise) proposition.push({ type: 'entreprise', label: '💼 Entreprise', montant: entrepriseAmt, coffre: coffreEntreprise });
  if(persoAmt > 0 && coffrePerso) proposition.push({ type: 'perso', label: '🎉 Perso', montant: persoAmt, coffre: coffrePerso });

  // Si aucun coffre ne correspond → on skip
  if(proposition.length === 0) return;

  // Afficher la modale
  afficherModaleRepartitionAuto(montant, source, proposition, regle);
}

function afficherModaleRepartitionAuto(montant, source, proposition, regle){
  const existing = document.getElementById('repartitionAutoModal');
  if(existing) existing.remove();

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'repartitionAutoModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>💡 Proposition de répartition</h3>
        <button class="close" onclick="fermerRepartitionAuto()">×</button>
      </div>

      <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 12%,transparent),color-mix(in srgb,var(--green) 8%,transparent));border-radius:14px;padding:16px;margin-bottom:16px;text-align:center">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Tu viens de recevoir</div>
        <div style="font-size:28px;font-weight:800;color:var(--green);letter-spacing:-1px">${fmt(montant)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:6px">${source || 'Revenu'} · Règle ${regle.label}</div>
      </div>

      <div style="font-size:13px;color:var(--muted);margin-bottom:12px;line-height:1.5">
        Voici ma proposition pour dispatcher intelligemment cet argent dans tes coffres :
      </div>

      <div id="repartitionAutoList">
        ${proposition.map((p, i) => `
          <div style="background:var(--card2);border-radius:12px;padding:12px 14px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:13px">${escH(p.label)}</div>
              <div style="font-size:11px;color:var(--muted);margin-top:2px">${escH(p.coffre.emoji || '🎯')} ${escH(p.coffre.name)}</div>
            </div>
            <div style="text-align:right">
              <input type="number" id="repartAuto-${i}" value="${p.montant}" 
                style="width:100px;padding:6px;font-size:14px;font-weight:700;text-align:right;color:var(--green);background:var(--card);border:1px solid var(--border);border-radius:8px"
                oninput="recalculerRepartAuto(${montant})">
              <div style="font-size:10px;color:var(--muted);margin-top:2px">FCFA</div>
            </div>
          </div>
        `).join('')}
      </div>

      <div id="repartAutoTotal" style="background:var(--card);border-radius:12px;padding:12px;margin-top:12px;text-align:center">
        <div style="font-size:11px;color:var(--muted)">Total alloué</div>
        <div style="font-size:18px;font-weight:800;color:var(--accent)" id="repartAutoTotalValue">${fmt(montant)}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:4px">sur ${fmt(montant)} reçus</div>
      </div>

      <div style="display:grid;gap:8px;margin-top:16px">
        <button class="btn-primary" style="margin:0;background:linear-gradient(135deg,var(--green),#10b981);color:#000;font-weight:800;padding:16px" onclick="validerRepartitionAuto(${montant})">
          ✅ Valider la répartition
        </button>
        <button class="btn-ghost" style="margin:0" onclick="fermerRepartitionAuto()">
          ⏭️ Plus tard (garder en libre)
        </button>
      </div>

      <div style="font-size:11px;color:var(--muted);text-align:center;margin-top:12px;line-height:1.5">
        💡 Tu peux modifier chaque montant. Si tu laisses tout en libre, rien ne change.
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  window.__repartAutoProposition = proposition;
  window.__repartAutoMontant = montant;
}

function recalculerRepartAuto(montantTotal){
  const proposition = window.__repartAutoProposition || [];
  let total = 0;
  proposition.forEach((p, i) => {
    const input = document.getElementById('repartAuto-' + i);
    if(input) total += parseFloat(input.value) || 0;
  });
  const el = document.getElementById('repartAutoTotalValue');
  if(el){
    el.textContent = fmt(total);
    el.style.color = total > montantTotal ? 'var(--red)' : 'var(--accent)';
  }
}

function fermerRepartitionAuto(){
  const m = document.getElementById('repartitionAutoModal');
  if(m) m.remove();
  window.__repartAutoProposition = null;
}

async function validerRepartitionAuto(montantTotal){
  const proposition = window.__repartAutoProposition || [];
  if(proposition.length === 0){ fermerRepartitionAuto(); return; }

  // Récupérer les montants
  const allocations = [];
  let totalAlloue = 0;
  proposition.forEach((p, i) => {
    const input = document.getElementById('repartAuto-' + i);
    const val = input ? parseFloat(input.value) || 0 : 0;
    if(val > 0){
      allocations.push({ ...p, montant: val });
      totalAlloue += val;
    }
  });

  if(totalAlloue > montantTotal){
    alert(`❌ Total alloué (${fmt(totalAlloue)}) supérieur au montant reçu (${fmt(montantTotal)}).`);
    return;
  }

  if(allocations.length === 0){
    fermerRepartitionAuto();
    return;
  }

  // Créer les transactions + mettre à jour les coffres
  for(const a of allocations){
    // Créer la transaction "Épargne"
    await dbInsert('transactions', {
      type: 'depense',
      amount: a.montant,
      category: 'Épargne',
      note: 'Répartition auto · ' + a.coffre.name,
      date: todayStr(),
      payment_method: 'Interne'
    });

    // Mettre à jour le coffre
    const newCurrent = Number(a.coffre.current || 0) + a.montant;
    await dbUpdate('goals', a.coffre.id, { current: newCurrent });
    a.coffre.current = newCurrent;
  }

  fermerRepartitionAuto();
  refreshAll();
  showToast(`✅ ${fmt(totalAlloue)} réparti dans ${allocations.length} coffre${allocations.length > 1 ? 's' : ''}`);
}

// ---- Ancien override de saveRevenue (proposition auto après une entrée) : désactivé.
// Après une entrée, seule la répartition 50/30/20 s'ouvre (voir saveRevenue).

// ---- RAPPORT HEBDO DU COACH ----
async function genererRapportHebdo(){
  const conseils = analyserCoffresCoach();
  const now = new Date();
  
  let rapport = `📊 RAPPORT HEBDO DU COACH\n`;
  rapport += `Semaine du ${now.toLocaleDateString('fr-FR', {day:'2-digit', month:'long', year:'numeric'})}\n\n`;

  // Stats globales
  const totalEpargne = coffres.reduce((s, c) => s + Number(c.current || 0), 0);
  const totalGoal = coffres.reduce((s, c) => s + Number(c.goal || 0), 0);
  const pct = totalGoal > 0 ? ((totalEpargne / totalGoal) * 100).toFixed(0) : 0;

  rapport += `💰 Total épargné : ${fmt(totalEpargne)} / ${fmt(totalGoal)} (${pct}%)\n`;
  rapport += `🎯 Nombre de coffres : ${coffres.length}\n`;
  rapport += `🔒 Coffres bloqués : ${coffres.filter(estCoffreBloque).length}\n\n`;

  if(conseils.length > 0){
    rapport += `🧠 CONSEILS DU COACH :\n`;
    conseils.forEach((c, i) => {
      rapport += `\n${i+1}. ${c.icon} ${c.title}\n${c.text.replace(/\*\*/g, '')}\n`;
    });
  } else {
    rapport += `✅ Tout est en ordre. Continue comme ça !\n`;
  }

  rapport += `\n📅 Prochain rapport dans 7 jours.`;

  return rapport;
}

async function sauvegarderRapportHebdo(rapport){
  const dateStr = new Date().toLocaleString('fr-FR', {day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});
  localStorage.setItem('rapport_hebdo_last', rapport);
  localStorage.setItem('rapport_hebdo_date', dateStr);

  try {
    const user = await getCurrentUser();
    if(!user) return;
    await sb.from('user_settings').upsert(
      { user_id: user.id, rapport_hebdo: rapport, rapport_hebdo_date: dateStr },
      { onConflict: 'user_id' }
    );
  } catch(e){ console.warn('sauvegarderRapportHebdo:', e); }
}

async function verifierRapportHebdo(){
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=dimanche
  const today = now.toISOString().slice(0, 10);
  const lastRapport = localStorage.getItem('rapport_hebdo_date_key');

  // Rapport chaque dimanche
  if(dayOfWeek !== 0) return;
  if(lastRapport === today) return;

  const rapport = await genererRapportHebdo();
  await sauvegarderRapportHebdo(rapport);
  localStorage.setItem('rapport_hebdo_date_key', today);

  // Notification
  if(typeof showLocalNotification === 'function'){
    await showLocalNotification('📊 Rapport hebdo du coach', 'Ouvre l\'app pour voir tes conseils de la semaine !');
  }

  // Popup in-app
  if(typeof afficherPopupNotif === 'function'){
    afficherPopupNotif('📊 Rapport hebdo', 'Ouvre l\'onglet Objectifs pour voir le rapport complet.', '📊', 8000);
  }
}

// ---- Override de init pour ajouter les vérifications ----
const _oldInit_v4 = window.init;
window.init = function(){
  if(typeof _oldInit_v4 === 'function') _oldInit_v4();
  setTimeout(verifierRapportHebdo, 3000);
};
// ============================================================
// EXPORT CLIENTS AVEC DÉTAILS COMPLETS
// ============================================================

// ---- Construire les données enrichies de chaque client ----
function construireDonneesClientsEnrichies(){
  return clients.map(c => {
    // Trouver toutes les séances de ce client
    const clientShoots = shoots.filter(s => s.client_id === c.id);
    
    // Trier par date (plus récent en premier)
    const shootsSorted = [...clientShoots].sort((a,b) => (b.date || '').localeCompare(a.date || ''));
    
    // Calculer les stats
    const totalDepense = clientShoots.reduce((sum, s) => sum + Number(s.montant_recu || 0), 0);
    const totalFacture = clientShoots.reduce((sum, s) => sum + Number(s.price || 0), 0);
    const nombreSeances = clientShoots.length;
    const derniereSeance = shootsSorted[0]?.date || null;
    const premiereSeance = shootsSorted[shootsSorted.length - 1]?.date || null;
    
    // Types de séances (uniques)
    const typesSeances = [...new Set(clientShoots.map(s => s.type).filter(Boolean))];
    
    // Résumé des séances (format compact)
    const seancesResume = shootsSorted.map(s => {
      const d = s.date ? new Date(s.date).toLocaleDateString('fr-FR') : '?';
      return `${d} · ${s.type} · ${fmt(s.price)}${s.montant_recu > 0 ? ' (reçu: ' + fmt(s.montant_recu) + ')' : ''}`;
    }).join(' | ');
    
    return {
      // Infos client
      id: c.id,
      nom: c.name || '',
      telephone: c.phone || '',
      email: c.email || '',
      ville: c.city || '',
      notes: c.notes || '',
      dateAjout: c.created_at ? new Date(c.created_at).toLocaleDateString('fr-FR') : '',
      
      // Stats
      nombreSeances: nombreSeances,
      totalFacture: totalFacture,
      totalDepense: totalDepense,
      derniereSeance: derniereSeance ? new Date(derniereSeance).toLocaleDateString('fr-FR') : 'Aucune',
      premiereSeance: premiereSeance ? new Date(premiereSeance).toLocaleDateString('fr-FR') : 'Aucune',
      typesSeances: typesSeances.join(', '),
      
      // Détails bruts
      seancesResume: seancesResume || 'Aucune séance',
      seancesDetail: shootsSorted.map(s => ({
        date: s.date,
        type: s.type,
        lieu: s.location,
        prix: s.price,
        montantRecu: s.montant_recu,
        statut: s.status,
        paiement: s.payment,
        nbPhotos: s.photo_count,
        notes: s.notes
      }))
    };
  });
}

// ---- EXPORT CSV ----
function exportClientsCSV(){
  if(clients.length === 0){ alert('Aucun client à exporter'); return; }
  
  const donnees = construireDonneesClientsEnrichies();
  
  // En-tête CSV
  const header = [
    'Nom',
    'Téléphone',
    'Email',
    'Ville',
    'Date ajout',
    'Nombre séances',
    'Total facturé',
    'Total encaissé',
    'Dernière séance',
    'Première séance',
    'Types de séances',
    'Notes',
    'Détail des séances'
  ].join(';');
  
  // Lignes
  const rows = donnees.map(c => {
    const cleanStr = (s) => String(s || '').replace(/;/g, ',').replace(/"/g, '""').replace(/\n/g, ' ');
    return [
      `"${cleanStr(c.nom)}"`,
      `"${cleanStr(c.telephone)}"`,
      `"${cleanStr(c.email)}"`,
      `"${cleanStr(c.ville)}"`,
      `"${cleanStr(c.dateAjout)}"`,
      c.nombreSeances,
      c.totalFacture,
      c.totalDepense,
      `"${cleanStr(c.derniereSeance)}"`,
      `"${cleanStr(c.premiereSeance)}"`,
      `"${cleanStr(c.typesSeances)}"`,
      `"${cleanStr(c.notes)}"`,
      `"${cleanStr(c.seancesResume)}"`
    ].join(';');
  });
  
  const csv = header + '\n' + rows.join('\n');
  const blob = new Blob(['\ufeff' + csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clients-henzo-${todayStr()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  showToast(`${clients.length} clients exportés en CSV`);
}

// ---- EXPORT JSON ----
function exportClientsJSON(){
  if(clients.length === 0){ alert('Aucun client à exporter'); return; }
  
  const donnees = construireDonneesClientsEnrichies();
  const json = JSON.stringify({
    export_date: new Date().toISOString(),
    total_clients: donnees.length,
    clients: donnees
  }, null, 2);
  
  const blob = new Blob([json], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clients-henzo-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  showToast(`${clients.length} clients exportés en JSON`);
}

// ---- EXPORT PDF ----
function exportClientsPDF(){
  if(clients.length === 0){ alert('Aucun client à exporter'); return; }
  if(!window.jspdf || !window.jspdf.jsPDF){ alert('PDF non chargé'); return; }
  
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  if(window.hzPdf && window.hzPdf.sombre) window.hzPdf.sombre(doc);
  const pageWidth = 210;
  const margin = 14;
  
  const donnees = construireDonneesClientsEnrichies();
  
  // En-tête
  doc.setFillColor(13, 15, 12);
  doc.rect(0, 0, pageWidth, 30, 'F');
  if(window.hzPdf) window.hzPdf.logoClair(doc, 210 - 14 - 34, 9.0, 34);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('HENZO STUDIO', margin, 15);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text('Base de données clients · ' + new Date().toLocaleDateString('fr-FR'), margin, 24);
  
  let y = 45;
  
  // Stats globales
  const totalClients = donnees.length;
  const totalCA = donnees.reduce((sum, c) => sum + c.totalDepense, 0);
  const totalSeances = donnees.reduce((sum, c) => sum + c.nombreSeances, 0);
  
  doc.setFillColor(241, 239, 233);
  doc.roundedRect(margin, y - 4, pageWidth - margin * 2, 18, 2, 2, 'F');
  doc.setTextColor(50, 50, 50);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
      doc.text(`${totalClients} clients · ${totalSeances} séances · ${nettoyerPourPDF(fmt(totalCA))} encaissés`, margin + 4, y + 6);
  
  y += 25;
  
  // Pour chaque client
  donnees.forEach((c, idx) => {
    // Nouvelle page si nécessaire
    if(y > 240){
      doc.addPage();
      y = 20;
    }
    
    // Fond du bloc client
    doc.setFillColor(250, 250, 252);
    doc.roundedRect(margin, y - 3, pageWidth - margin * 2, 32, 2, 2, 'F');
    
    // Nom
    doc.setTextColor(107, 142, 255);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(c.nom || 'Client sans nom', margin + 4, y + 6);
    
    // Infos
    doc.setTextColor(60, 60, 60);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    
    let ligne1 = [];
    if(c.telephone) ligne1.push('📞 ' + c.telephone);
    if(c.email) ligne1.push('✉ ' + c.email);
    if(c.ville) ligne1.push('📍 ' + c.ville);
    doc.text(ligne1.join('   '), margin + 4, y + 13);
    
    // Stats
    doc.setTextColor(95, 110, 58);
    doc.setFont('helvetica', 'bold');
        doc.text(`${c.nombreSeances} séance(s) · ${nettoyerPourPDF(fmt(c.totalDepense))} encaissés`, margin + 4, y + 20);
    
    if(c.derniereSeance !== 'Aucune'){
      doc.setTextColor(92, 95, 84);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`Dernière séance : ${c.derniereSeance}`, margin + 4, y + 26);
    }
    
    // Notes (si présentes)
    if(c.notes){
      doc.setTextColor(100, 100, 100);
      doc.setFontSize(8);
     const notesLines = doc.splitTextToSize('Note: ' + nettoyerPourPDF(c.notes), pageWidth - margin * 2 - 8);
      notesLines.slice(0, 2).forEach((line, i) => {
        doc.text(line, margin + 4, y + 30 + (i * 4));
      });
    }
    
    y += 38;
  });
  
  // Pied de page
  const pageCount = doc.internal.getNumberOfPages();
  for(let i = 1; i <= pageCount; i++){
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(168, 171, 157);
    doc.text('HENZO STUDIO · ' + (BRAND?.phone || '') + ' · Base de données clients', pageWidth / 2, 290, { align: 'center' });
  }
  
  doc.save(`clients-henzo-${todayStr()}.pdf`);
  showToast(`${clients.length} clients exportés en PDF`);
}
// ============================================================
// NETTOYAGE POUR LES PDF (enlève les emojis)
// ============================================================
function nettoyerPourPDF(texte){
  if(!texte) return '';
  return String(texte)
    // Enlever les emojis (plage Unicode)
    .replace(/[\u{1F300}-\u{1F9FF}]/gu, '')
    .replace(/[\u{2600}-\u{27BF}]/gu, '')
    .replace(/[\u{1F000}-\u{1F02F}]/gu, '')
    .replace(/[\u{1F0A0}-\u{1F0FF}]/gu, '')
    .replace(/[\u{1F100}-\u{1F1FF}]/gu, '')
    .replace(/[\u{1F200}-\u{1F2FF}]/gu, '')
    .replace(/[\u{1F600}-\u{1F64F}]/gu, '')
    .replace(/[\u{1F680}-\u{1F6FF}]/gu, '')
    .replace(/[\u{1F900}-\u{1F9FF}]/gu, '')
    .replace(/[\u{1FA00}-\u{1FAFF}]/gu, '')
    .replace(/[\u{2300}-\u{23FF}]/gu, '')
    .replace(/[\u{25A0}-\u{25FF}]/gu, '')
    .replace(/[\u{2190}-\u{21FF}]/gu, '-')
    // Remplacer les caractères spéciaux par équivalents
    .replace(/[—–]/g, '-')
    .replace(/['']/g, "'")
    .replace(/[""]/g, '"')
    .replace(/…/g, '...')
    .replace(/\u202F|\u00A0|\u2009/g, ' ')
    // Nettoyer les espaces multiples
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================
// CALCUL DES FRAIS WAVE (sur l'acompte uniquement)
// ============================================================
async function calculerFraisWave(){
  const flexEl = document.getElementById('lienMontantFlex');
  const montantAcompte = flexEl ? (parseFloat(flexEl.value) || 0) : 0;
  
  if(montantAcompte <= 0){
    alert('Renseigne d\'abord le montant à payer par le client.');
    return;
  }

  // Le taux par défaut est 1%, mais on peut le modifier
  let tauxFrais = parseFloat(localStorage.getItem('wave_frais_taux') || '1');
  
  // Demander le taux si l'utilisateur veut le modifier
  const tauxSaisi = await agPrompt(
    `💸 Calcul des frais Wave\n\n` +
    `Montant à payer par le client : ${fmt(montantAcompte)}\n\n` +
    `Taux de frais Wave actuel : ${tauxFrais}%\n\n` +
    `Tu peux modifier ce taux si tu veux (ou laisse tel quel et clique OK) :`,
    tauxFrais
  );
  
  if(tauxSaisi === null) return;
  
  const nouveauTaux = parseFloat(tauxSaisi);
  if(!isNaN(nouveauTaux) && nouveauTaux >= 0){
    tauxFrais = nouveauTaux;
    localStorage.setItem('wave_frais_taux', String(tauxFrais));
  }

  // Formule : montant à saisir = acompte / (1 - taux/100)
  const montantAvecFrais = Math.ceil(montantAcompte / (1 - (tauxFrais / 100)));
  const frais = montantAvecFrais - montantAcompte;

  const resultEl = document.getElementById('fraisWaveResult');
  if(!resultEl) return;

  resultEl.style.display = 'block';
  resultEl.innerHTML = `
    <div style="background:linear-gradient(135deg,color-mix(in srgb,var(--gold) 12%,transparent),color-mix(in srgb,var(--gold) 4%,transparent));border:1px solid color-mix(in srgb,var(--gold) 35%,transparent);border-radius:12px;padding:14px">
      <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;font-weight:700">💸 Frais Wave (${tauxFrais}%)</div>
      
      <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
        <span style="color:var(--muted)">Acompte client</span>
        <span style="font-weight:700">${fmt(montantAcompte)}</span>
      </div>
      
      <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
        <span style="color:var(--muted)">Frais Wave</span>
        <span style="font-weight:700;color:var(--yellow)">${fmt(frais)}</span>
      </div>
      
      <div style="display:flex;justify-content:space-between;padding:10px 0 0;margin-top:6px">
        <span style="font-weight:800;font-size:14px;color:var(--gold-soft)">📌 À saisir dans Wave</span>
        <span style="font-weight:800;font-size:20px;color:var(--gold-soft)">${fmt(montantAvecFrais)}</span>
      </div>
      
      <button class="btn-primary" style="margin:12px 0 0;width:100%;background:var(--accent);color:var(--on-accent,#0d0f0c);font-weight:800" onclick="copierMontantWave(${montantAvecFrais})">
        📋 Copier ${fmt(montantAvecFrais)}
      </button>
      
      <div style="font-size:11px;color:var(--muted);text-align:center;margin-top:10px;line-height:1.5">
        Ouvre ton app Wave, crée le lien de paiement avec ce montant,<br>puis colle le lien Wave ci-dessous.
      </div>
    </div>
  `;
}

function copierMontantWave(montant){
  const texte = String(montant);
  if(navigator.clipboard){
    navigator.clipboard.writeText(texte).then(() => {
      showToast('✅ ' + fmt(montant) + ' copié !');
    }).catch(() => fallbackCopierWave(texte));
  } else {
    fallbackCopierWave(texte);
  }
}

function fallbackCopierWave(texte){
  const ta = document.createElement('textarea');
  ta.value = texte;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  showToast('✅ Montant copié !');
}
// ============================================================
// TOGGLE : "Cet objectif a un montant"
// ============================================================
function toggleCoffreHasMoney(){
  const checkbox = document.getElementById('coffreHasMoney');
  const moneyFields = document.getElementById('coffreMoneyFields');
  const titleEl = document.getElementById('coffreModalTitle');
  const submitEl = document.getElementById('coffreSubmit');
  const nameInput = document.getElementById('coffreName');
  
  if(!checkbox || !moneyFields) return;

  if(checkbox.checked){
    moneyFields.style.display = 'block';
    setGoalType('money');
    // Adapter les textes
    if(titleEl && !editingCoffreId) titleEl.textContent = 'Nouveau coffre';
    if(submitEl && !editingCoffreId) submitEl.textContent = 'Créer le coffre';
    if(nameInput) nameInput.placeholder = 'Ex: Coffre Loyer, Coffre Voiture, Coffre Réserve...';
  } else {
    moneyFields.style.display = 'none';
    setGoalType('quantity');
    // Adapter les textes
    if(titleEl && !editingCoffreId) titleEl.textContent = 'Nouvel objectif';
    if(submitEl && !editingCoffreId) submitEl.textContent = 'Créer l\'objectif';
    if(nameInput) nameInput.placeholder = 'Ex: 50 mariages cette année, 100 clients...';
  }
}

// ============================================================
// SYSTÈME DE TOASTS + MODALES DE CONFIRMATION
// ============================================================

// ---- TOASTS ----
function afficherToast(message, type){
  type = type || 'success';
  
  const colors = {
    success: { bg: 'linear-gradient(135deg, #10b981, #059669)', icon: '✅' },
    error:   { bg: 'linear-gradient(135deg, #ef4444, #dc2626)', icon: '❌' },
    warning: { bg: 'linear-gradient(135deg, #5c5f54, #3a3d32)', icon: '⚠️' },
    info:    { bg: 'linear-gradient(135deg, #6b8eff, #4a6ee0)', icon: 'ℹ️' }
  };
  
  const style = colors[type] || colors.success;
  
  // Supprimer les toasts existants pour ne pas surcharger
  document.querySelectorAll('.henzo-toast').forEach(t => {
    if(t.dataset.old === 'true') t.remove();
  });
  
  const toast = document.createElement('div');
  toast.className = 'henzo-toast';
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%) translateY(-120px);
    background: ${style.bg};
    color: #fff;
    padding: 14px 22px;
    border-radius: 14px;
    font-size: 14px;
    font-weight: 600;
    z-index: 999999;
    display: flex;
    align-items: center;
    gap: 10px;
    box-shadow: 0 12px 40px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.1) inset;
    transition: transform .4s cubic-bezier(.34,1.56,.64,1), opacity .3s ease;
    opacity: 0;
    pointer-events: none;
    max-width: 90vw;
    white-space: nowrap;
  `;
  toast.innerHTML = `<span style="font-size:18px">${style.icon}</span><span>${message}</span>`;
  
  document.body.appendChild(toast);
  
  requestAnimationFrame(() => {
    toast.style.transform = 'translateX(-50%) translateY(0)';
    toast.style.opacity = '1';
  });
  
  // Vibration sur mobile
  if(navigator.vibrate){
    try { navigator.vibrate(type === 'error' ? [100, 50, 100] : [50]); } catch(e){}
  }
  
  setTimeout(() => {
    toast.style.transform = 'translateX(-50%) translateY(-120px)';
    toast.style.opacity = '0';
    toast.dataset.old = 'true';
    setTimeout(() => toast.remove(), 500);
  }, 2500);
}

// ---- MODALE DE CONFIRMATION ----
function confirmer(message, options){
  options = options || {};
  
  return new Promise((resolve) => {
    const titre = options.titre || 'Confirmation';
    const texteAnnuler = options.texteAnnuler || 'Annuler';
    const texteConfirmer = options.texteConfirmer || 'Confirmer';
    const typeBouton = options.type || 'danger'; // danger, warning, info
    
    const colors = {
      danger:  { bg: 'linear-gradient(135deg, #ef4444, #dc2626)', icon: '🗑️' },
      warning: { bg: 'linear-gradient(135deg, #5c5f54, #3a3d32)', icon: '⚠️' },
      info:    { bg: 'linear-gradient(135deg, #6b8eff, #4a6ee0)', icon: '❓' }
    };
    const c = colors[typeBouton] || colors.info;
    
    const modal = document.createElement('div');
    modal.className = 'modal-bg show';
    modal.id = 'henzoConfirmModal';
    modal.style.zIndex = '999998';
    modal.innerHTML = `
      <div class="modal" style="max-width:420px;border-radius:20px 20px 0 0">
        <div style="text-align:center;padding:10px 0 20px">
          <div style="font-size:52px;margin-bottom:12px">${c.icon}</div>
          <div style="font-size:18px;font-weight:800;margin-bottom:10px;letter-spacing:-.3px">${titre}</div>
          <div style="font-size:14px;color:var(--muted);line-height:1.6;white-space:pre-wrap;padding:0 10px">${message}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px">
          <button class="btn-ghost" style="margin:0;padding:14px;font-weight:700" onclick="window.__henzoConfirmResolve(false);document.getElementById('henzoConfirmModal').remove();">
            ${texteAnnuler}
          </button>
          <button style="margin:0;padding:14px;font-weight:700;background:${c.bg};color:#fff;border:none;border-radius:10px;cursor:pointer;font-family:inherit;font-size:15px" onclick="window.__henzoConfirmResolve(true);document.getElementById('henzoConfirmModal').remove();">
            ${texteConfirmer}
          </button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Vibration
    if(navigator.vibrate){
      try { navigator.vibrate(50); } catch(e){}
    }
    
    window.__henzoConfirmResolve = (val) => {
      resolve(val);
      delete window.__henzoConfirmResolve;
    };
    
    // Clic sur le fond = annuler
    modal.addEventListener('click', (e) => {
      if(e.target === modal){
        window.__henzoConfirmResolve(false);
        modal.remove();
      }
    });
  });
}

// ---- MODALE D'ALERTE (pour les erreurs importantes) ----
function afficherAlerte(message, options){
  options = options || {};
  return new Promise((resolve) => {
    const titre = options.titre || 'Attention';
    const icone = options.icone || '⚠️';
    
    const modal = document.createElement('div');
    modal.className = 'modal-bg show';
    modal.id = 'henzoAlertModal';
    modal.style.zIndex = '999998';
    modal.innerHTML = `
      <div class="modal" style="max-width:420px;border-radius:20px 20px 0 0">
        <div style="text-align:center;padding:10px 0 20px">
          <div style="font-size:52px;margin-bottom:12px">${icone}</div>
          <div style="font-size:18px;font-weight:800;margin-bottom:10px;letter-spacing:-.3px">${titre}</div>
          <div style="font-size:14px;color:var(--muted);line-height:1.6;white-space:pre-wrap;padding:0 10px">${message}</div>
        </div>
        <button class="btn-primary" style="margin-top:16px;width:100%;padding:14px;font-weight:700" onclick="window.__henzoAlertResolve();document.getElementById('henzoAlertModal').remove();">
          OK
        </button>
      </div>
    `;
    
    document.body.appendChild(modal);
    window.__henzoAlertResolve = () => {
      resolve();
      delete window.__henzoAlertResolve;
    };
    
    modal.addEventListener('click', (e) => {
      if(e.target === modal){
        window.__henzoAlertResolve();
        modal.remove();
      }
    });
  });
}

// ---- RAFRAÎCHIR LA FONCTION showToast EXISTANTE ----
// Redirige l'ancien showToast vers le nouveau
const _ancienShowToast = window.showToast;
window.showToast = function(message){
  afficherToast(message, 'success');
};

// ============================================================
// ONGLETS INTERNES PHOTO
// ============================================================

// ============================================================
// ONGLETS INTERNES PHOTO (Version flèches)
// ============================================================
const PHOTO_TABS = [
  { id: 'seances', icon: '📸', label: 'Séances' },
  { id: 'liens',   icon: '🔗', label: 'Liens' }
];

function switchPhotoTab(tab){
  // L'ancien sous-onglet "Clients" mène maintenant à l'onglet Clients (fiches, messages, promos)
  if(tab === 'clients' && document.getElementById('page-clients') && typeof showTab === 'function'){
    try { localStorage.setItem('photo_active_subtab', 'seances'); } catch(e){}
    showTab('clients');
    window.scrollTo({ top: 0 });
    return;
  }
  // 🆕 Déplacer le bleu sur le bon onglet
  document.querySelectorAll('.photo-subtab').forEach(b => {
    b.classList.remove('active');
    if(b.getAttribute('data-subtab') === tab){
      b.classList.add('active');
    }
  });

  // Masquer toutes les sous-pages
  document.querySelectorAll('.photo-subpage').forEach(p => {
    p.style.display = 'none';
  });

  // Afficher la sous-page active
  const target = document.getElementById('photo-subpage-' + tab);
  if(target){
    target.style.display = 'block';
  }

  // Sauvegarder
  localStorage.setItem('photo_active_subtab', tab);

  // Rafraîchir
  if(tab === 'seances' && typeof renderShoots === 'function') renderShoots();
  if(tab === 'clients' && typeof renderClients === 'function') renderClients();
  if(tab === 'liens' && typeof renderPaymentLinks === 'function') renderPaymentLinks();
}

function photoTabNext(){
  const current = localStorage.getItem('photo_active_subtab') || 'seances';
  const idx = PHOTO_TABS.findIndex(t => t.id === current);
  const nextIdx = (idx + 1) % PHOTO_TABS.length;
  switchPhotoTab(PHOTO_TABS[nextIdx].id);
}

function photoTabPrev(){
  const current = localStorage.getItem('photo_active_subtab') || 'seances';
  const idx = PHOTO_TABS.findIndex(t => t.id === current);
  const prevIdx = (idx - 1 + PHOTO_TABS.length) % PHOTO_TABS.length;
  switchPhotoTab(PHOTO_TABS[prevIdx].id);
}

// Swipe tactile
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('page-photo');
  if(!container) return;

  let touchStartX = 0;
  let touchStartY = 0;

  container.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
  }, { passive: true });

  container.addEventListener('touchend', (e) => {
    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;
    const dx = touchEndX - touchStartX;
    const dy = touchEndY - touchStartY;

    if(Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 60){
      if(dx > 0){
        photoTabPrev();
      } else {
        photoTabNext();
      }
    }
  }, { passive: true });
});

function photoTabNext(){
  const current = localStorage.getItem('photo_active_subtab') || 'seances';
  const idx = PHOTO_TABS.findIndex(t => t.id === current);
  const nextIdx = (idx + 1) % PHOTO_TABS.length;
  switchPhotoTab(PHOTO_TABS[nextIdx].id);
}

function photoTabPrev(){
  const current = localStorage.getItem('photo_active_subtab') || 'seances';
  const idx = PHOTO_TABS.findIndex(t => t.id === current);
  const prevIdx = (idx - 1 + PHOTO_TABS.length) % PHOTO_TABS.length;
  switchPhotoTab(PHOTO_TABS[prevIdx].id);
}

// Swipe tactile (bonus)
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('page-photo');
  if(!container) return;

  let touchStartX = 0;
  let touchStartY = 0;

  container.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
  }, { passive: true });

  container.addEventListener('touchend', (e) => {
    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;
    const dx = touchEndX - touchStartX;
    const dy = touchEndY - touchStartY;

    // Seulement si geste horizontal (plus horizontal que vertical)
    if(Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 60){
      if(dx > 0){
        photoTabPrev();
      } else {
        photoTabNext();
      }
    }
  }, { passive: true });
});
// Restaurer le dernier onglet Photo ouvert
function restorePhotoSubtab(){
  let saved = localStorage.getItem('photo_active_subtab') || 'seances';
  if(saved === 'clients') saved = 'seances';
  // Vérifier que le DOM est prêt
  setTimeout(() => {
    if(document.getElementById('photo-subpage-' + saved)){
      switchPhotoTab(saved);
    }
  }, 100);
}


// ============================================================
// RESET PAIEMENT D'UNE SÉANCE
// ============================================================
async function resetPaiementSeance(shootId){
  const s = shoots.find(x => x.id === shootId);
  if(!s){ alert('Séance introuvable'); return; }

  const recu = Number(s.montant_recu || 0);
  const repartiAvant = Number(s.montant_reparti || 0);

  if(recu <= 0){
    afficherToast('Cette séance n\'a rien à remettre à zéro', 'info');
    return;
  }

  // Les paiements de CETTE séance : par shoot_id ; pour les anciens sans shoot_id,
  // seulement si le client ET le type correspondent et que la date est après la création de la séance.
  const clientName = s.client_id ? (clients.find(c => c.id === s.client_id)?.name || '') : '';
  const debut = String(s.created_at || '').slice(0, 10);
  const memeClient = t => (s.client_id && t.client_id === s.client_id) || (!t.client_id && clientName && String(t.client_name || '').toLowerCase() === clientName.toLowerCase());
  const memeType = t => t.prestation_type ? t.prestation_type === s.type : String(t.note || '').includes(s.type);
  // (les paiements de dette du suivi client sont un surplus : le Reset n'y touche pas)
  const revenus = txs.filter(t => t.type === 'revenu' && !t.cancelled && !String(t.details || '').startsWith('dette:') && (
    t.shoot_id === s.id ||
    (!t.shoot_id && t.category === 'Shooting photo' && memeClient(t) && memeType(t) && (!debut || String(t.date || '') >= debut))
  ));
  const idsRevenus = new Set(revenus.map(t => t.id));
  // Ce qui part avec : les répartitions (rep:<revenu>), les dépenses de charges créées par les paiements,
  // et les répartitions manuelles de la séance (transferts avec shoot_id). Pas les charges "déjà payée".
  const liees = txs.filter(t => !t.cancelled && !idsRevenus.has(t.id) && (
    (String(t.details || '').startsWith('rep:') && idsRevenus.has(Number(String(t.details).slice(4)))) ||
    (t.shoot_id === s.id && t.type === 'transfert') ||
    (t.shoot_id === s.id && t.type === 'depense' && estTxDePaiement(t))
  ));

  // Vérifier d'abord que les coffres ont encore cet argent (un coffre ne devient jamais négatif)
  const retrait = {};
  for(const t of liees){
    if(t.type !== 'transfert') continue;
    if(t.to_goal_id) retrait[t.to_goal_id] = (retrait[t.to_goal_id] || 0) + Number(t.amount || 0);
    if(t.goal_id) retrait[t.goal_id] = (retrait[t.goal_id] || 0) - Number(t.amount || 0);
  }
  for(const [gid, m] of Object.entries(retrait)){
    if(m <= 0) continue;
    const c = coffres.find(x => x.id === Number(gid));
    if(!c){ alert("Impossible : un coffre de cette séance n'existe plus.\nL'argent ne peut pas y être repris."); return; }
    if(Number(c.current || 0) - m < 0){
      alert(`Impossible : il faut reprendre ${fmt(m)} dans le coffre "${c.name}", mais il n'a plus que ${fmt(c.current)}.\n\nRemets d'abord de l'argent dans ce coffre.`);
      return;
    }
  }
  const totalCoffres = Object.values(retrait).reduce((a, m) => a + Math.max(0, m), 0);

  const ok = await confirmer(
    `Remettre les paiements de cette séance à 0 ?\n\n📸 ${s.type}${clientName ? ' · ' + clientName : ''}\n💰 Montant reçu : ${fmt(recu)}\n\n` +
    `✅ La séance repassera à "Impayé"\n` +
    `✅ Les paiements reçus seront annulés (ils restent visibles, barrés, dans l'historique)\n` +
    (totalCoffres > 0 ? `✅ L'argent rangé dans les coffres (${fmt(totalCoffres)}) est aussi retiré des coffres\n` : '') +
    `✅ Les dépenses de charges payées avec ces paiements sont annulées` +
    (Number(s.recu_hors_app || 0) > 0 ? `\n✅ Le "reçu hors app" (${fmt(s.recu_hors_app)}) est remis à 0` : ''),
    {
      titre: '↺ Reset des paiements',
      texteAnnuler: 'Annuler',
      texteConfirmer: '↺ Remettre à 0',
      type: 'warning'
    }
  );
  if(!ok) return;

  // Annuler un revenu annule aussi ses répartitions (details rep:) dans argent.js
  // Le Reset remet lui-même la séance à 0 : on coupe la mise à jour automatique de la séance (argent.js)
  window.__agNoShootSync = true;
  let annulees = 0;
  try {
    annulees = await annulerTransactionsIds(revenus.map(t => t.id));
    annulees += await annulerTransactionsIds(liees.map(t => t.id));
  } finally {
    window.__agNoShootSync = false;
  }

  // Charges : on retire ce que ces paiements avaient couvert (allocation_json du revenu,
  // sinon l'ancienne méthode : les dépenses de charges liées), et on enlève ces dépenses
  let exps = JSON.parse(JSON.stringify(chargesListe(s)));
  for(const rv of revenus) exps = retirerCouvertPaiement(exps, rv, -1, liees.filter(t => t.details === 'rep:' + rv.id));
  exps = exps.map(e => {
    const ids = Array.isArray(e.tx_ids) ? e.tx_ids : [];
    e.tx_ids = ids.filter(id => { const t = txs.find(x => x.id === id); return !(t && estTxDePaiement(t)); });
    // Plus aucun paiement (ni hors app) : plus rien n'est couvert
    e.couvert = 0;
    e.couvert_hors_app = 0;
    return e;
  });

  const upd = await dbUpdate('shoots', shootId, {
    montant_recu: 0,
    montant_reparti: 0,
    recu_hors_app: 0,
    recu_hors_app_at: null,
    repartition_effectuee: false,
    payment: 'impaye',
    shoot_expenses: exps
  });

  if(!upd){
    afficherToast('Erreur lors de la mise à jour', 'error');
    return;
  }

  Object.assign(s, upd);
  s.montant_recu = 0;
  s.montant_reparti = 0;
  s.recu_hors_app = 0;
  s.recu_hors_app_at = null;
  s.payment = 'impaye';
  s.shoot_expenses = exps;

  refreshAll();

  afficherToast(`↺ Reset effectué · ${annulees} transaction${annulees > 1 ? 's' : ''} annulée${annulees > 1 ? 's' : ''}`, 'success');
}

// ============================================================
// COMPRENDRE UN COFFRE (Bouton ℹ️)
// ============================================================
function ouvrirComprendreCoffre(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;

  const type = getTypeCoffre(c);
  const current = Number(c.current || 0);
  const goal = Number(c.goal || 0);
  const pct = goal > 0 ? ((current / goal) * 100).toFixed(0) : 0;
  const rest = Math.max(0, goal - current);
  const isMoney = (c.goal_type || 'money') === 'money';
  const unit = c.unit || 'FCFA';

  // Formatage des montants
  const fmtVal = (n) => isMoney ? fmt(n) : Math.round(n) + ' ' + unit;

  // Génération du conseil du coach (règles simples)
  const conseil = genererConseilCoachSimple(c, current, goal, pct, rest);

  // Description : si elle n'existe pas, on montre le bouton "Générer"
  const hasDescription = c.description && c.description.trim();
  const hasWhy = c.why && c.why.trim();

  const existing = document.getElementById('comprendreCoffreModal');
  if(existing) existing.remove();

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'comprendreCoffreModal';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>📖 Comprendre ce coffre</h3>
        <button class="close" onclick="document.getElementById('comprendreCoffreModal').remove()">×</button>
      </div>

      <!-- EN-TÊTE : type + nom -->
      <div style="background:linear-gradient(135deg,${type.color}22,${type.color}08);border-left:3px solid ${type.color};border-radius:12px;padding:14px;margin-bottom:16px">
        <div style="font-size:11px;font-weight:700;color:${type.color};text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">${type.icon} ${type.label}</div>
        <div style="font-size:18px;font-weight:800;letter-spacing:-.3px">${escH(c.emoji || '🎯')} ${escH(c.name)}</div>
      </div>

      <!-- DESCRIPTION -->
      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:12px">
        <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;font-weight:700">📝 Description</div>
        ${hasDescription
          ? `<div style="font-size:14px;line-height:1.6;color:var(--text)">${escH(c.description)}</div>
             <button class="btn-ghost" style="margin-top:10px;width:100%;font-size:12px;padding:6px" onclick="regenererDescription(${c.id})">🔄 Régénérer</button>`
          : `<div style="font-size:13px;color:var(--muted);text-align:center;padding:10px;font-style:italic">Aucune description pour ce coffre</div>
             <button class="btn-primary" style="margin-top:10px;width:100%;background:linear-gradient(135deg,var(--accent),var(--accent-dk));font-size:13px" onclick="genererDescriptionCoffre(${c.id})">🤖 Générer la description</button>`
        }
      </div>

      <!-- MOTIVATION -->
      ${hasWhy ? `
        <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:12px">
          <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;font-weight:700">💡 Ta motivation</div>
          <div style="font-size:14px;line-height:1.6;color:var(--text);font-style:italic">"${escH(c.why)}"</div>
        </div>
      ` : ''}

      <!-- STATS -->
      <div style="background:var(--card2);border-radius:12px;padding:14px;margin-bottom:12px">
        <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;font-weight:700">📊 Statistiques</div>
        
        <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted)">Progression</span>
          <span style="font-weight:700;color:${pct >= 100 ? 'var(--green)' : pct >= 50 ? 'var(--accent)' : 'var(--yellow)'}">${pct}%</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted)">Montant actuel</span>
          <span style="font-weight:700;color:var(--green)">${fmtVal(current)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted)">Objectif</span>
          <span style="font-weight:700">${fmtVal(goal)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
          <span style="color:var(--muted)">Reste à atteindre</span>
          <span style="font-weight:700;color:var(--yellow)">${fmtVal(rest)}</span>
        </div>
        ${c.target_date ? `
          <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid var(--border)">
            <span style="color:var(--muted)">Date cible</span>
            <span style="font-weight:700">${new Date(c.target_date).toLocaleDateString('fr-FR', {day:'2-digit', month:'long', year:'numeric'})}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px">
            <span style="color:var(--muted)">Jours restants</span>
            <span style="font-weight:700;color:${Math.ceil((new Date(c.target_date) - new Date()) / 86400000) > 0 ? 'var(--green)' : 'var(--red)'}">${Math.ceil((new Date(c.target_date) - new Date()) / 86400000)} jours</span>
          </div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px">
          <span style="color:var(--muted)">Bloqué</span>
          <span style="font-weight:700;color:${estCoffreBloque(c) ? 'var(--yellow)' : 'var(--green)'}">${estCoffreBloque(c) ? '🔒 Oui' : '🔓 Non'}</span>
        </div>
      </div>

      <!-- CONSEIL DU COACH -->
      <div style="background:linear-gradient(135deg,rgba(139,92,246,.15),rgba(139,92,246,.05));border-left:3px solid #8b5cf6;border-radius:12px;padding:14px;margin-bottom:16px">
        <div style="font-size:11px;color:#a78bfa;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;font-weight:700">🧠 Conseil du coach</div>
        <div style="font-size:13px;line-height:1.6;color:var(--text)">${conseil}</div>
      </div>

      <button class="btn-ghost" style="margin:0;width:100%" onclick="document.getElementById('comprendreCoffreModal').remove()">
        Fermer
      </button>
    </div>
  `;
  document.body.appendChild(modal);
}

// ============================================================
// GÉNÉRATION DU CONSEIL COACH (simple, par règles)
// ============================================================
function genererConseilCoachSimple(coffre, current, goal, pct, rest){
  const type = getTypeCoffre(coffre);
  const now = new Date();
  const isMoney = (coffre.goal_type || 'money') === 'money';
  const unit = coffre.unit || 'FCFA';
  const fmtVal = (n) => isMoney ? fmt(n) : Math.round(n) + ' ' + unit;

  // Objectif atteint
  if(pct >= 100){
    return `🏆 Bravo ! Ce coffre est complété à 100%. Tu peux soit fixer un nouvel objectif plus ambitieux, soit utiliser cet argent. Si tu veux le protéger, garde-le bloqué.`;
  }

  // Coffre vide
  if(current === 0){
    return `🌱 Ce coffre est encore vide. Commence par un petit montant, même ${fmtVal(1000)}. L'important c'est de créer l'habitude.`;
  }

  // Réserve non bloquée
  if(type.id === 'reserve' && !estCoffreBloque(coffre)){
    return `🛡️ Attention ! Ce coffre est ta sécurité. Je te conseille fortement de le BLOQUER pour ne pas être tenté de le vider.`;
  }

  // Réserve < 50%
  if(type.id === 'reserve' && pct < 50){
    const missing = rest / 3;
    return `⏰ Ton fonds d'urgence est encore faible (${pct}%). Essaie d'y mettre ${fmtVal(missing)} par mois pour atteindre 100% en 3 mois.`;
  }

  // Date cible dépassée
  if(coffre.target_date){
    const days = Math.ceil((new Date(coffre.target_date) - now) / 86400000);
    if(days < 0 && pct < 100){
      return `⚠️ La date cible est dépassée. Il te reste ${fmtVal(rest)}. Soit tu ajoutes de l'argent, soit tu modifies la date pour être plus réaliste.`;
    }
    if(days > 0 && days < 30 && pct < 80){
      const perDay = rest / days;
      return `⏱ Il te reste ${days} jours. Pour finir à temps, il faudrait mettre ${fmtVal(perDay)} par jour. C'est chaud mais faisable !`;
    }
    if(days > 0 && days < 90){
      const perMonth = (rest / days) * 30;
      return `📅 Il te reste ${days} jours. En mettant ${fmtVal(perMonth)} par mois, tu finis à temps.`;
    }
  }

  // Bon rythme
  if(pct >= 75){
    return `🔥 Tu es à ${pct}% ! Plus que ${fmtVal(rest)} et c'est bon. Ne lâche pas maintenant.`;
  }
  if(pct >= 50){
    return `💪 Tu es à mi-chemin (${pct}%). Continue sur cette lancée, tu vas y arriver.`;
  }
  if(pct >= 25){
    return `✨ Tu es à ${pct}%. Bon démarrage ! Pense à mettre un peu chaque semaine pour garder le rythme.`;
  }

  return `🌱 Tu es à ${pct}%. C'est un début. Continue à alimenter ce coffre régulièrement.`;
}

// ============================================================
// GÉNÉRER UNE DESCRIPTION POUR UN COFFRE ANCIEN
// ============================================================
async function genererDescriptionCoffre(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;

  // Essayer avec l'IA si configurée
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}

  const type = getTypeCoffre(c);
  const goal = Number(c.goal || 0);
  const isMoney = (c.goal_type || 'money') === 'money';
  const unit = c.unit || 'FCFA';
  const goalStr = isMoney ? fmt(goal) : goal + ' ' + unit;

  if(cfg && cfg.key){
    // L'IA génère la description
    afficherToast('🤖 Génération en cours...', 'info');
    
    const prompt = `Tu es un assistant qui aide un photographe ivoirien à gérer ses coffres d'épargne.

Coffre à décrire :
- Nom : "${c.name}"
- Type : ${type.label}
- Objectif : ${goalStr}
${c.why ? `- Motivation déjà notée : "${c.why}"` : ''}

Génère une description COURTE (maximum 3 phrases, 250 caractères max) qui explique à quoi sert ce coffre. 
Réponds en français, ton direct et amical.
Pas d'astérisques, pas de guillemets. Juste la description.`;

    try {
      const text = await callAI(prompt);
      if(text && text.trim()){
        const cleanText = text.trim().replace(/^["']|["']$/g, '');
        await dbUpdate('goals', coffreId, { description: cleanText });
        c.description = cleanText;
        
        // Rafraîchir la modale
        document.getElementById('comprendreCoffreModal')?.remove();
        ouvrirComprendreCoffre(coffreId);
        refreshAll();
        afficherToast('✅ Description générée', 'success');
        return;
      }
    } catch(e){
      console.warn('Erreur IA:', e);
    }
  }

  // Fallback : description simple sans IA
  let description = '';
  if(type.id === 'reserve'){
    description = `Ce coffre sert de réserve d'urgence. Il te protège des imprévus (pannes, santé, accidents). Objectif : atteindre ${goalStr} pour être tranquille.`;
  } else if(type.id === 'entreprise'){
    description = `Ce coffre finance les charges de ton activité. Il sert à payer le loyer, le matériel, les assistants et autres frais professionnels. Objectif : ${goalStr}.`;
  } else if(type.id === 'objectif'){
    description = `Ce coffre te permet d'atteindre un objectif précis : "${c.name}". Objectif à atteindre : ${goalStr}.`;
  } else {
    description = `Ce coffre est pour tes plaisirs personnels. Objectif : ${goalStr}.`;
  }

  // Demander à l'utilisateur de valider
  const ok = await confirmer(
    `Voici la description proposée :\n\n"${description}"\n\nTu peux la modifier après.`,
    {
      titre: '📝 Description proposée',
      texteAnnuler: 'Annuler',
      texteConfirmer: '✓ Valider',
      type: 'info'
    }
  );

  if(!ok) return;

  const result = await dbUpdate('goals', coffreId, { description });
  if(result){
    c.description = description;
    document.getElementById('comprendreCoffreModal')?.remove();
    ouvrirComprendreCoffre(coffreId);
    refreshAll();
    afficherToast('✅ Description ajoutée', 'success');
  }
}

async function regenererDescription(coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c) return;

  const ok = await confirmer(
    'Régénérer la description de ce coffre ?',
    {
      titre: '🔄 Régénérer',
      texteAnnuler: 'Annuler',
      texteConfirmer: '🔄 Régénérer',
      type: 'warning'
    }
  );

  if(!ok) return;
  await genererDescriptionCoffre(coffreId);
}

// ============================================================
// URGENCE DU COFFRE (Question 3)
// ============================================================
function setCoffreUrgency(urgency){
  document.querySelectorAll('#coffreUrgencyUrgent, #coffreUrgencyMoyen, #coffreUrgencyLong').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-urgency') === urgency);
  });
}

function getCoffreUrgency(){
  const active = document.querySelector('#coffreUrgencyUrgent.active, #coffreUrgencyMoyen.active, #coffreUrgencyLong.active');
  return active ? active.getAttribute('data-urgency') : 'moyen';
}

// ============================================================
// GÉNÉRER LA DESCRIPTION À PARTIR DES RÉPONSES
// ============================================================
async function genererDescriptionDepuisReponses(){
  const nameEl = document.getElementById('coffreName');
  const whyEl = document.getElementById('coffreWhy');
  const purposeEl = document.getElementById('coffrePurpose');
  const goalEl = document.getElementById('coffreGoal');
  const descriptionEl = document.getElementById('coffreDescription');

  if(!nameEl || !whyEl || !purposeEl) return;

  const name = nameEl.value.trim();
  const why = whyEl.value.trim();
  const purpose = purposeEl.value.trim();
  const goal = parseFloat(goalEl?.value) || 0;
  const urgency = getCoffreUrgency();

  // Vérifications
  if(!name){
    afficherToast('Remplis d\'abord le nom du coffre', 'error');
    nameEl.focus();
    return;
  }
  if(!why){
    afficherToast('Réponds à la question 1 (Pourquoi ?)', 'error');
    whyEl.focus();
    return;
  }
  if(!purpose){
    afficherToast('Réponds à la question 2 (Pour quoi ?)', 'error');
    purposeEl.focus();
    return;
  }

  // Labels des urgences
  const urgencyLabels = {
    urgent: 'Urgent',
    moyen: 'Moyen terme',
    long: 'Long terme'
  };

  const type = getCoffreType(detecterTypeCoffre(name));
  const goalStr = goal > 0 ? fmt(goal) : '';

  // Essayer avec l'IA si configurée
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('aiConfig')); } catch(e){}

  if(cfg && cfg.key){
    // Afficher le chargement
    if(descriptionEl){
      descriptionEl.value = '🤖 L\'IA rédige la description...';
      descriptionEl.disabled = true;
    }

    const prompt = `Tu es un assistant qui aide un photographe ivoirien à décrire ses coffres d'épargne.

Voici les informations du coffre :
- Nom : "${name}"
- Type : ${type.label}
- Pourquoi ce coffre : "${why}"
- Pour quoi exactement : "${purpose}"
- Urgence : ${urgencyLabels[urgency]}
${goalStr ? `- Objectif à atteindre : ${goalStr}` : ''}

Génère une description COURTE (3 à 4 phrases max, 300 caractères max) qui :
1. Explique CLAIREMENT à quoi sert ce coffre
2. Rappelle POURQUOI tu l'as créé (avec tes mots)
3. Explique l'importance (selon l'urgence)

Réponds en français, ton direct, personnel, encourageant.
Pas d'astérisques, pas de guillemets, pas d'emojis.
Juste la description.`;

    try {
      const text = await callAI(prompt);
      if(text && text.trim()){
        const cleanText = text.trim().replace(/^["']|["']$/g, '');
        if(descriptionEl){
          descriptionEl.value = cleanText;
          descriptionEl.disabled = false;
        }
        afficherToast('✅ Description générée par l\'IA', 'success');
        return;
      }
    } catch(e){
      console.warn('Erreur IA:', e);
    }
    
    // Si l'IA échoue, on passe au fallback
    if(descriptionEl) descriptionEl.disabled = false;
  }

  // Fallback : description simple sans IA
  let description = '';
  if(type.id === 'reserve'){
    description = `Ce coffre sert de réserve d'urgence. ${why}. ${purpose}. Priorité : ${urgencyLabels[urgency].toLowerCase()}.`;
  } else if(type.id === 'entreprise'){
    description = `Ce coffre finance les charges de ton activité. ${why}. ${purpose}.`;
  } else if(type.id === 'objectif'){
    description = `Ce coffre te permet d'atteindre ton objectif : ${why}. ${purpose}.`;
  } else {
    description = `${why}. ${purpose}.`;
  }

  if(goalStr){
    description += ` Objectif : ${goalStr}.`;
  }

  if(descriptionEl){
    descriptionEl.value = description;
  }
  afficherToast('✅ Description générée', 'success');
}
// ============================================================
// FONCTION TEST : Créer les 3 coffres Studio
// ============================================================
async function creerCoffresStudio(){
  console.log('🚀 Début création des coffres Studio...');

  const noms = {
    salaire: 'Salaire photographe',
    studio: 'Revenu Studio',
    epargne: 'Épargne Studio'
  };

  let created = 0;

  // 1. SALAIRE PHOTOGRAPHE
  let salaire = coffres.find(c => c.name === noms.salaire);
  if(!salaire){
    console.log('   → Création : ' + noms.salaire);
    salaire = await dbInsert('goals', {
      name: noms.salaire,
      goal: 999999999,
      current: 0,
      goal_type: 'money',
      unit: 'FCFA',
      emoji: '💰',
      type_coffre: 'perso',
      description: 'Ton salaire de photographe',
      why: 'Avoir un vrai salaire',
      purpose: 'Séparer mon salaire du studio',
      urgency: 'moyen'
    });
    if(salaire){ coffres.unshift(salaire); created++; }
  } else {
    console.log('   → Existe déjà : ' + noms.salaire);
  }

  // 2. REVENU STUDIO
  let studio = coffres.find(c => c.name === noms.studio);
  if(!studio){
    console.log('   → Création : ' + noms.studio);
    studio = await dbInsert('goals', {
      name: noms.studio,
      goal: 999999999,
      current: 0,
      goal_type: 'money',
      unit: 'FCFA',
      emoji: '💼',
      type_coffre: 'entreprise',
      description: 'Le revenu du studio',
      why: 'Financer les charges du studio',
      purpose: 'Payer le fonctionnement du studio',
      urgency: 'urgent'
    });
    if(studio){ coffres.unshift(studio); created++; }
  } else {
    console.log('   → Existe déjà : ' + noms.studio);
  }

  // 3. ÉPARGNE STUDIO
  let epargne = coffres.find(c => c.name === noms.epargne);
  if(!epargne){
    console.log('   → Création : ' + noms.epargne);
    epargne = await dbInsert('goals', {
      name: noms.epargne,
      goal: 999999999,
      current: 0,
      goal_type: 'money',
      unit: 'FCFA',
      emoji: '🛡️',
      type_coffre: 'reserve',
      description: 'L\'épargne du studio',
      why: 'Faire grandir le studio',
      purpose: 'Investir dans le futur',
      urgency: 'moyen'
    });
    if(epargne){ coffres.unshift(epargne); created++; }
  } else {
    console.log('   → Existe déjà : ' + noms.epargne);
  }

  console.log('✅ Terminé. ' + created + ' coffre(s) créé(s).');
  console.log('   Salaire ID :', salaire?.id);
  console.log('   Studio ID  :', studio?.id);
  console.log('   Épargne ID :', epargne?.id);

  if(created > 0 && typeof refreshAll === 'function') refreshAll();

  return { salaire, studio, epargne, created };
}


// ══════════════════════════════════════════════════════════════
// SYSTÈME DE RÉPARTITION DU PAIEMENT (v2 - Bloc complet)
// ══════════════════════════════════════════════════════════════

// Stockage global
let _repIsProcessing = false;
let _repCoffreIds = { salaire: null, studio: null, epargne: null };
let _repShootId = null;

// _repCtx garde en mémoire ce qui sera enregistré à la validation :
//   séance : {kind:'seance', shootId, montant, pourCharges, aRepartir, method, accountId, label, linkId}
//   entrée simple : {kind:'entree', revenuId, montant, aRepartir, accountId, label}
// Fermer la fenêtre = _repCtx oublié, rien n'est enregistré.
let _repCtx = null;

// ──────────────────────────────────────────────────────────────
// 1. OUVRIR LA MODALE DE RÉPARTITION
// ──────────────────────────────────────────────────────────────
async function ouvrirRepartitionPaiement(ctx){
  if(!ctx || !(Number(ctx.aRepartir) > 0)) return;
  _repIsProcessing = false;
  _repCoffreIds = { salaire: null, studio: null, epargne: null };
  _repCtx = ctx;
  _repShootId = ctx.kind === 'seance' ? ctx.shootId : null;

  // Assurer que les 3 coffres existent
  await assurerCoffresStudio();

  // En-tête
  const n = v => new Intl.NumberFormat('fr-FR').format(Math.round(Number(v) || 0));
  const clientEl = document.getElementById('repPaiementClient');
  const montantEl = document.getElementById('repPaiementMontant');
  const detailEl = document.getElementById('repPaiementDetail');
  if(clientEl) clientEl.textContent = ctx.label || 'Entrée';
  if(montantEl) montantEl.textContent = fmt(ctx.aRepartir);
  if(detailEl){
    detailEl.textContent = (ctx.kind === 'seance' && ctx.pourCharges > 0)
      ? `Reçu ${n(ctx.montant)} · Charges -${n(ctx.pourCharges)} · À répartir ${n(ctx.aRepartir)}`
      : `Reçu ${n(ctx.montant)} · À répartir ${n(ctx.aRepartir)}`;
  }

  // Reset des %
  const salairePct = document.getElementById('repSalairePct');
  const studioPct = document.getElementById('repStudioPct');
  const epargnePct = document.getElementById('repEpargnePct');
  if(salairePct) salairePct.value = 50;
  if(studioPct) studioPct.value = 30;
  if(epargnePct) epargnePct.value = 20;

  mettreAJourNomsCoffres();
  recalculerRepartition();

  const btn = document.getElementById('repValiderBtn');
  if(btn){
    btn.style.cursor = 'pointer';
    btn.textContent = '✅ Valider et enregistrer';
  }
  recalculerRepartition();

  const modal = document.getElementById('repartitionPaiementBg');
  if(modal) modal.classList.add('show');
}

// ──────────────────────────────────────────────────────────────
// 2. ASSURER QUE LES 3 COFFRES STUDIO EXISTENT
// ──────────────────────────────────────────────────────────────
async function assurerCoffresStudio(){
  const noms = {
    salaire: 'Salaire photographe',
    studio: 'Revenu Studio',
    epargne: 'Épargne Studio'
  };
  const modeles = {
    salaire: { emoji: '💰', type_coffre: 'perso', description: 'Ton salaire de photographe', why: 'Avoir un vrai salaire', purpose: 'Séparer mon salaire du studio', urgency: 'moyen' },
    studio: { emoji: '💼', type_coffre: 'entreprise', description: 'Le revenu du studio', why: 'Financer les charges du studio', purpose: 'Payer le fonctionnement du studio', urgency: 'urgent' },
    epargne: { emoji: '🛡️', type_coffre: 'reserve', description: 'L\'épargne du studio', why: 'Faire grandir le studio', purpose: 'Investir dans le futur', urgency: 'moyen' }
  };
  // Les ids déjà connus (si Henzo a renommé un coffre, on le retrouve quand même)
  let connus = {};
  try { connus = JSON.parse(localStorage.getItem('rep_coffre_ids') || '{}') || {}; } catch(e){ connus = {}; }

  for(const k of ['salaire', 'studio', 'epargne']){
    let c = coffres.find(x => x.id === Number(connus[k]) && agIsCoffre(x))
         || coffres.find(x => x.name === noms[k] && agIsCoffre(x));
    if(!c){
      c = await dbInsert('goals', { name: noms[k], goal: 999999999, current: 0, goal_type: 'money', unit: 'FCFA', ...modeles[k] });
      if(c) coffres.unshift(c);
    }
    _repCoffreIds[k] = c ? c.id : null;
  }
  try { localStorage.setItem('rep_coffre_ids', JSON.stringify(_repCoffreIds)); } catch(e){}
}

// "Épargne libre" : un vrai coffre, créé s'il n'existe pas
async function assurerCoffreEpargneLibre(){
  let c = coffres.find(x => x.name === 'Épargne libre' && agIsCoffre(x));
  if(c) return c;
  c = await dbInsert('goals', {
    name: 'Épargne libre', goal: 999999999, current: 0, goal_type: 'money', unit: 'FCFA',
    emoji: '💼', type_coffre: 'perso', description: 'Argent mis de côté sans objectif précis',
    why: 'Mettre de côté', purpose: 'Garder une réserve libre', urgency: 'moyen'
  });
  if(c) coffres.unshift(c);
  return c;
}

// ──────────────────────────────────────────────────────────────
// 3. AFFICHER LES NOMS DES COFFRES DANS LA MODALE
// ──────────────────────────────────────────────────────────────
function mettreAJourNomsCoffres(){
  const cSalaire = coffres.find(c => c.id === _repCoffreIds.salaire);
  const cStudio = coffres.find(c => c.id === _repCoffreIds.studio);
  const cEpargne = coffres.find(c => c.id === _repCoffreIds.epargne);

  const el1 = document.getElementById('repSalaireCoffreNom');
  const el2 = document.getElementById('repStudioCoffreNom');
  const el3 = document.getElementById('repEpargneCoffreNom');

  if(el1) el1.textContent = cSalaire ? (cSalaire.emoji || '💰') + ' ' + cSalaire.name : '⚠️ Non assigné';
  if(el2) el2.textContent = cStudio ? (cStudio.emoji || '💼') + ' ' + cStudio.name : '⚠️ Non assigné';
  if(el3) el3.textContent = cEpargne ? (cEpargne.emoji || '🛡️') + ' ' + cEpargne.name : '⚠️ Non assigné';
}

// ──────────────────────────────────────────────────────────────
// 4. RECALCULER LA RÉPARTITION
// Si Henzo tape un montant, on garde les montants et on recalcule les %.
// Sinon on part des % ; la dernière part = total moins les deux autres
// (pour ne jamais rester bloqué à 1 F près).
// ──────────────────────────────────────────────────────────────
function recalculerRepartition(){
  const total = _repCtx ? Math.round(Number(_repCtx.aRepartir) || 0) : 0;
  if(total <= 0) return;
  const g = id => document.getElementById(id);
  const ids = { salaire: ['repSalairePct', 'repSalaireMontant'], studio: ['repStudioPct', 'repStudioMontant'], epargne: ['repEpargnePct', 'repEpargneMontant'] };
  const actif = document.activeElement && document.activeElement.id;
  const tapeMontant = ['repSalaireMontant', 'repStudioMontant', 'repEpargneMontant'].includes(actif);

  let salaire, studio, epargne;
  if(tapeMontant){
    salaire = Math.round(parseFloat(g('repSalaireMontant')?.value) || 0);
    studio = Math.round(parseFloat(g('repStudioMontant')?.value) || 0);
    epargne = Math.round(parseFloat(g('repEpargneMontant')?.value) || 0);
    for(const [k, v] of [['salaire', salaire], ['studio', studio], ['epargne', epargne]]){
      if(ids[k][1] === actif) continue;
      const p = g(ids[k][0]); if(p) p.value = Math.round(v / total * 100);
    }
    const p = Object.values(ids).find(x => x[1] === actif);
    if(p && g(p[0])){ const v = Math.round(parseFloat(g(actif).value) || 0); g(p[0]).value = Math.round(v / total * 100); }
  } else {
    const p1 = parseFloat(g('repSalairePct')?.value) || 0;
    const p2 = parseFloat(g('repStudioPct')?.value) || 0;
    const p3 = parseFloat(g('repEpargnePct')?.value) || 0;
    salaire = Math.round(total * p1 / 100);
    studio = Math.round(total * p2 / 100);
    epargne = (p1 + p2 + p3 === 100) ? total - salaire - studio : Math.round(total * p3 / 100);
    if(g('repSalaireMontant')) g('repSalaireMontant').value = salaire;
    if(g('repStudioMontant')) g('repStudioMontant').value = studio;
    if(g('repEpargneMontant')) g('repEpargneMontant').value = epargne;
  }

  mettreAJourCompteur(total, salaire, studio, epargne);
}

// ──────────────────────────────────────────────────────────────
// 5. METTRE À JOUR LE COMPTEUR + BOUTON
// ──────────────────────────────────────────────────────────────
function mettreAJourCompteur(total, salaire, studio, epargne){
  const totalReparti = salaire + studio + epargne;
  const reste = total - totalReparti;
  const negatif = salaire < 0 || studio < 0 || epargne < 0;

  const box = document.getElementById('repCompteurBox');
  const bar = document.getElementById('repCompteurBar');
  const txt = document.getElementById('repResteText');
  const msg = document.getElementById('repCompteurMessage');
  const btn = document.getElementById('repValiderBtn');

  let couleur, bg, emoji, message, canValidate;

  if(negatif){
    couleur = 'var(--red)';
    bg = 'linear-gradient(90deg, var(--red), #ff8c8c)';
    emoji = '🚩'; message = 'Un montant ne peut pas être négatif';
    canValidate = false;
  } else if(reste === 0){
    couleur = 'var(--green)';
    bg = 'linear-gradient(90deg, var(--green), #10b981)';
    emoji = '✅'; message = 'Prêt à valider';
    canValidate = true;
  } else if(reste > 0){
    couleur = 'var(--yellow)';
    bg = 'linear-gradient(90deg, var(--muted), var(--yellow))';
    emoji = '🟡'; message = 'Il reste ' + fmt(reste) + ' à répartir';
    canValidate = false;
  } else {
    couleur = 'var(--red)';
    bg = 'linear-gradient(90deg, var(--red), #ff8c8c)';
    emoji = '🚩'; message = 'Dépassement de ' + fmt(Math.abs(reste)) + ' - corrige';
    canValidate = false;
  }

  if(box) box.style.borderColor = couleur;
  if(txt){ txt.textContent = fmt(totalReparti) + ' / ' + fmt(total); txt.style.color = couleur; }
  if(msg){ msg.textContent = emoji + ' ' + message; msg.style.color = couleur; }
  if(bar){
    bar.style.background = bg;
    bar.style.width = (total > 0 ? Math.min(100, (totalReparti / total) * 100) : 0) + '%';
  }
  if(btn && !_repIsProcessing){
    btn.disabled = !canValidate;
    btn.style.opacity = canValidate ? '1' : '0.4';
    btn.style.cursor = canValidate ? 'pointer' : 'not-allowed';
  }
}

// ──────────────────────────────────────────────────────────────
// 6. OUVRIR LE SÉLECTEUR DE COFFRES (seulement les coffres d'argent)
// ──────────────────────────────────────────────────────────────
function ouvrirSelecteurCoffre(type){
  let titre = '💰 Choisir un coffre';
  if(type === 'salaire') titre = '💰 Coffre pour Salaire';
  if(type === 'studio') titre = '💼 Coffre pour Studio';
  if(type === 'epargne') titre = '🛡️ Coffre pour Épargne';

  document.getElementById('selecteurCoffreModal')?.remove();

  const liste = coffres.filter(agIsCoffre);
  let listeHTML = '';
  if(liste.length === 0){
    listeHTML = '<div style="text-align:center;padding:20px;color:var(--muted)">Aucun coffre disponible</div>';
  } else {
    listeHTML = liste.map(c => {
      const emoji = c.emoji || '🎯';
      const cur = Number(c.current || 0);
      const goal = Number(c.goal || 0);
      return `<button type="button" class="btn-ghost" style="margin:0;width:100%;padding:14px;text-align:left;font-size:13px;border-radius:10px;margin-bottom:6px" onclick="choisirCoffrePourLigne('${type}', ${c.id})">
        <div style="font-weight:700;font-size:14px;margin-bottom:4px">${escH(emoji)} ${escH(c.name)}</div>
        <div style="font-size:11px;color:var(--muted)">${fmt(cur)}${goal < 1e8 ? ' / ' + fmt(goal) : ''}</div>
      </button>`;
    }).join('');
  }

  const modal = document.createElement('div');
  modal.className = 'modal-bg show';
  modal.id = 'selecteurCoffreModal';
  modal.style.zIndex = '999999';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-wrap">
        <h3>${titre}</h3>
        <button class="close" onclick="document.getElementById('selecteurCoffreModal').remove()">×</button>
      </div>
      <div style="max-height:60vh;overflow-y:auto;margin-bottom:12px">${listeHTML}</div>
      <button class="btn-ghost" style="margin:0;width:100%" onclick="document.getElementById('selecteurCoffreModal').remove()">Annuler</button>
    </div>
  `;
  document.body.appendChild(modal);
}

function choisirCoffrePourLigne(type, coffreId){
  const c = coffres.find(x => x.id === coffreId);
  if(!c || !agIsCoffre(c)) return;
  const emoji = c.emoji || '🎯';
  if(type === 'salaire'){
    _repCoffreIds.salaire = coffreId;
    const el = document.getElementById('repSalaireCoffreNom');
    if(el) el.textContent = emoji + ' ' + c.name;
  }
  if(type === 'studio'){
    _repCoffreIds.studio = coffreId;
    const el = document.getElementById('repStudioCoffreNom');
    if(el) el.textContent = emoji + ' ' + c.name;
  }
  if(type === 'epargne'){
    _repCoffreIds.epargne = coffreId;
    const el = document.getElementById('repEpargneCoffreNom');
    if(el) el.textContent = emoji + ' ' + c.name;
  }
  document.getElementById('selecteurCoffreModal')?.remove();
}

// ──────────────────────────────────────────────────────────────
// 7. FERMER LA MODALE (rien n'est enregistré)
// ──────────────────────────────────────────────────────────────
function fermerRepartitionPaiement(){
  if(_repIsProcessing) return;
  document.getElementById('repartitionPaiementBg').classList.remove('show');
  _repShootId = null;
  _repCtx = null;
}

// ──────────────────────────────────────────────────────────────
// 8. VALIDER LA RÉPARTITION (avec anti-doublon)
// ──────────────────────────────────────────────────────────────
async function validerRepartitionPaiement(){
  if(_repIsProcessing) return;
  const ctx = _repCtx;
  if(!ctx){ afficherToast('Rien à enregistrer', 'error'); return; }

  const total = Math.round(Number(ctx.aRepartir) || 0);
  const salaireM = Math.round(parseFloat(document.getElementById('repSalaireMontant')?.value) || 0);
  const studioM = Math.round(parseFloat(document.getElementById('repStudioMontant')?.value) || 0);
  const epargneM = Math.round(parseFloat(document.getElementById('repEpargneMontant')?.value) || 0);

  if(salaireM < 0 || studioM < 0 || epargneM < 0){ afficherToast('Un montant ne peut pas être négatif', 'error'); return; }
  if(salaireM + studioM + epargneM !== total){ afficherToast('Le total doit être équilibré', 'error'); return; }

  const versements = [
    { id: _repCoffreIds.salaire, montant: salaireM },
    { id: _repCoffreIds.studio, montant: studioM },
    { id: _repCoffreIds.epargne, montant: epargneM }
  ].filter(v => v.montant > 0);
  if(versements.some(v => !v.id || !agIsCoffre(coffres.find(c => c.id === v.id)))){
    afficherToast('Choisis un coffre pour chaque montant', 'error');
    return;
  }

  _repIsProcessing = true;
  const btn = document.getElementById('repValiderBtn');
  if(btn){
    btn.disabled = true;
    btn.style.opacity = '0.5';
    btn.style.cursor = 'wait';
    btn.textContent = '⏳ En cours...';
  }

  let ok = false;
  try {
    ok = await enregistrerPaiement(ctx, versements);
  } catch(e){
    console.error('Erreur validation:', e);
    afficherToast('Erreur : ' + e.message, 'error');
  } finally {
    _repIsProcessing = false;
    if(btn){
      btn.disabled = false;
      btn.style.opacity = '1';
      btn.style.cursor = 'pointer';
      btn.textContent = '✅ Valider et enregistrer';
    }
  }
  if(!ok) return;

  document.getElementById('repartitionPaiementBg').classList.remove('show');
  _repShootId = null;
  _repCtx = null;
  refreshAll();
  if(ctx.kind === 'seance') paiementToast(ctx);
  afficherToast(`✅ ${fmt(total)} rangés dans tes coffres · 💰 ${fmt(salaireM)} · 💼 ${fmt(studioM)} · 🛡️ ${fmt(epargneM)}`, 'success');
}

// ──────────────────────────────────────────────────────────────
// 9. ENREGISTREMENT COMMUN (paiement de séance ou entrée simple)
// ──────────────────────────────────────────────────────────────
// Met de l'argent d'un compte dans un coffre (transfert + montant du coffre)
async function verserDansCoffre({ goalId, amount, accountId, details, shootId, note, date }){
  const c = coffres.find(x => x.id === goalId);
  if(!c || !(amount > 0)) return null;
  const tr = await dbInsert('transactions', {
    _agRaw: true,
    type: 'transfert', category: 'Vers coffre', amount,
    account_id: accountId || null, to_goal_id: c.id,
    details: details || null, shoot_id: shootId || null,
    note: note || null, date: date || todayStr(), payment_method: 'Interne'
  });
  if(!tr) return null;
  txs.unshift(tr);
  const nv = Math.round(Number(c.current || 0) + amount);
  const upd = await dbUpdate('goals', c.id, { current: nv });
  if(upd) c.current = nv;
  return tr;
}

async function enregistrerPaiement(ctx, versements){
  versements = (versements || []).filter(v => v.montant > 0);
  const date = todayStr();

  // Entrée simple (déjà enregistrée) : seulement les transferts vers les coffres
  if(ctx.kind === 'entree'){
    for(const v of versements){
      const c = coffres.find(x => x.id === v.id);
      await verserDansCoffre({ goalId: v.id, amount: v.montant, accountId: ctx.accountId, details: 'rep:' + ctx.revenuId, note: (c ? c.name : 'Coffre') + ' · ' + (ctx.label || 'Entrée'), date });
    }
    return true;
  }

  const s = shoots.find(x => x.id === ctx.shootId);
  if(!s){ alert('Séance introuvable'); return false; }
  const client = s.client_id ? clients.find(c => c.id === s.client_id) : null;
  const clientName = client ? client.name : '';
  const prix = Number(s.price || 0);
  const nouveauRecu = Number(s.montant_recu || 0) + ctx.montant;
  const amountType = nouveauRecu >= prix ? 'complet' : 'acompte';
  const label = (s.type || 'Séance') + (clientName ? ' · ' + clientName : '');

  // Part du paiement prise sur chaque charge (dans l'ordre), gardée dans le revenu (allocation_json)
  // pour pouvoir la retirer ou la remettre si le paiement est annulé ou restauré.
  const exps = JSON.parse(JSON.stringify(chargesListe(s)));
  const allocation = [];
  let resteCharges = Math.round(ctx.pourCharges || 0);
  exps.forEach((e, i) => {
    if(resteCharges <= 0) return;
    const part = Math.min(resteCharges, chargeReste(e));
    if(part <= 0) return;
    allocation.push({ i, part, type: chargeLabel(e) });
    resteCharges -= part;
  });

  // 1. Le revenu, avec le vrai moyen de paiement et le compte choisi
  const rev = await dbInsert('transactions', {
    _agRaw: true,
    type: 'revenu', amount: ctx.montant, category: 'Shooting photo',
    note: label + (amountType === 'acompte' ? ' (acompte)' : ''),
    date, client_id: s.client_id || null, client_name: clientName || null,
    prestation_type: s.type || 'Séance', location: s.location || null,
    payment_method: ctx.method, amount_type: amountType, photo_count: s.photo_count || null,
    account_id: ctx.accountId, shoot_id: s.id,
    allocation_json: allocation.length ? JSON.stringify(allocation) : null
  });
  if(!rev) return false;
  txs.unshift(rev);

  // 2. La part "pour les charges" couvre les charges
  for(const a of allocation){
    const e = exps[a.i];
    e.couvert = chargeCouvert(e) + a.part;
    if(!e.deja_paye){
      // L'argent sort tout de suite du compte pour payer la charge
      const dep = await dbInsert('transactions', {
        _agRaw: true,
        type: 'depense', category: 'Business', amount: a.part,
        note: chargeLabel(e) + ' · ' + label,
        date, payment_method: ctx.method,
        account_id: ctx.accountId, shoot_id: s.id, details: 'rep:' + rev.id
      });
      if(dep){ txs.unshift(dep); e.tx_ids = [...(Array.isArray(e.tx_ids) ? e.tx_ids : []), dep.id]; }
    }
  }

  // 3. Les coffres
  let verse = 0;
  for(const v of versements){
    const c = coffres.find(x => x.id === v.id);
    const tr = await verserDansCoffre({ goalId: v.id, amount: v.montant, accountId: ctx.accountId, details: 'rep:' + rev.id, shootId: s.id, note: (c ? c.name : 'Coffre') + ' · ' + label, date });
    if(tr) verse += v.montant;
  }

  // 4. La séance
  const nouveauReparti = Number(s.montant_reparti || 0) + verse;
  const maj = {
    montant_recu: nouveauRecu,
    montant_reparti: nouveauReparti,
    payment: nouveauRecu >= prix ? 'paye' : 'impaye',
    shoot_expenses: exps
  };
  if(verse > 0) maj.repartition_effectuee = true;
  const upd = await dbUpdate('shoots', s.id, maj);
  if(upd) Object.assign(s, upd); else Object.assign(s, maj);

  // Lien de paiement marqué payé seulement maintenant
  if(ctx.linkId){
    const r = await dbUpdate('payment_links', ctx.linkId, { status: 'paid', paid_at: new Date().toISOString() });
    if(r && typeof paymentLinks !== 'undefined'){
      const i = paymentLinks.findIndex(l => l.id === ctx.linkId);
      if(i >= 0) paymentLinks[i] = r;
      if(typeof renderPaymentLinks === 'function') renderPaymentLinks();
    }
  }
  return true;
}

// ══════════════════════════════════════════════════════════════
// FIN DU SYSTÈME DE RÉPARTITION
// ══════════════════════════════════════════════════════════════
// ============================================================
// ONGLETS INTERNES OBJECTIFS / COFFRES
// ============================================================
function switchObjectifTab(tab){
  // Boutons
  document.querySelectorAll('.objectif-subtab').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-objtab') === tab);
  });

  // Sous-pages
  document.querySelectorAll('.obj-subpage').forEach(p => {
    p.style.display = 'none';
  });

  const target = document.getElementById('obj-subpage-' + tab);
  if(target){
    target.style.display = 'block';
  }

  // Sauvegarder
  localStorage.setItem('objectif_active_subtab', tab);

  // Rafraîchir
  if(tab === 'objectifs' && typeof renderCoffres === 'function') renderCoffres();
  if(tab === 'coffres' && typeof renderCoffres === 'function') renderCoffres();
}

// Restaurer le dernier onglet
function restoreObjectifSubtab(){
  const saved = localStorage.getItem('objectif_active_subtab') || 'objectifs';
  setTimeout(() => {
    if(document.getElementById('obj-subpage-' + saved)){
      switchObjectifTab(saved);
    }
  }, 100);
}

(async function bootstrap(){
  const L = window.hzChargement;           // écran de chargement (chargement.js)
  const loading = document.getElementById('loadingScreen');
  const fermer = vite => { if(L) L.fin(vite); else if(loading) loading.classList.add('hidden'); };
  if(L) L.etape(45, 'Vérification de ta connexion...');
  let user = null;
  try { user = await getCurrentUser(); } catch(e){ user = null; }
  if(user){
    if(L) L.etape(55, 'Ouverture de ta session...');
    try { await startApp(); } finally { fermer(false); }   // 100 % seulement quand les données sont là
  } else {
    showLogin();
    fermer(true);
  }
})();