// ============================================================
// GENRE-PRENOM.JS - L'app sait quel est le PRÉNOM d'un client et si c'est une femme ou un homme
//   hzPrenom(client) / hzPrenomDeNom('Effi Jessica')  -> « Jessica »   (jamais tous les noms dans « Bonjour »)
//   hzGenre(client)                                   -> 'f' | 'm' | null
//   hzCliente(client)                                 -> « cliente » ou « client »
// Ordre de priorité :
//   1. ce que Henzo a choisi lui-même : « Comment tu l'appelles dans tes messages » (crm.appel) et le genre (crm.genre)
//   2. sinon l'app devine : civilité (Mme, Mlle, M.), dictionnaire de prénoms français et ivoiriens, noms de famille connus
//   3. sinon : le mot qui n'est pas un nom de famille connu, ou le premier mot ; genre inconnu = « client »
// Le genre et le prénom choisis sont gardés dans la colonne souple clients.crm (pas de changement de structure).
// ============================================================
(function(){
'use strict';
var nf = function(s){ return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z' -]/g, '').trim(); };
var set = function(s){ var o = {}; s.split(/[\s,]+/).forEach(function(x){ if(x) o[nf(x)] = 1; }); return o; };

// Prénoms féminins (français, chrétiens, ivoiriens : akan, baoulé, dioula, bété, sénoufo...)
var FEM = set('marie aimee jessica marlene nadege mariam mariame mouna ines destinee glorieuse affou affoue awa aya adjoua adjo ama amenan akissi aminata fatou fanta kadi kady salimata nana christelle sandrine estelle grace esther ruth sarah sara linda laura lucie lea emma eva ange angele rosine prisca mireille murielle nicole nathalie karine flora florence chantal cecile carine brigitte beatrice benedicte audrey arlette annick anne anita alice aicha aissata assita bintou djeneba hawa maimouna nabintou ramatou safiatou sita rokia fatoumata habiba helene isabelle jacqueline josiane judith julie justine kenza larissa lydie magalie marcelle marina melanie michelle monique myriam naomie noemie oceane pamela patricia paulette pascaline rachel rebecca reine rita sabine stephanie sylvie tatiana therese valerie vanessa veronique victoire virginie yasmine yvette yvonne zoe effia efi effi abla abena akua yaa esi afua ahou ahoua amoin affi aba ahi adjoba clarisse claudine corinne danielle delphine diane dorcas elodie emilie emmanuelle estelle eunice fabienne gisele gloria henriette irene jeanne joelle josephine karelle kelly laetitia laure laurence liliane lina lise louise madeleine margot marguerite mathilde mauricette maureen merveille micheline nadine nelly noella ophelie pauline priscille raissa romaine rosalie sonia suzanne sylvia tania thais urielle vanina viviane wendy yolande ysabelle zenab zeinab zainab ladi lady melissa jennifer jenny kimberly shanice sephora sephorah rosemonde rosette perpetue jocelyne ghislaine francoise fernande eugenie edith dominique-marie nanan nanaba amelie elisabeth lisa lina ines-marie fanny fatim fatima fatimata aissatou aida alima anne-marie apolline ariane beline berthe blandine bernadette carole cathy catherine celine charlotte christiane christine colette constance cynthia dalila deborah denise doris eliane elise enora esperance evelyne flavie gaelle genevieve georgette gertrude gwladys huguette ida ingrid jade jasmine joanna josette kaoutar leonie lorraine lucienne lucille lucy lydia manuella marceline marianne marielle marthe martine mathide mimi miriam nadia nancy natacha ninon odette olga olive paola pierrette rolande rose rosalinde ruphine salome samira sandra sandy solange sophie stella tabitha teresa tiffany ursule valentine vivianne yanick yannick-f zita');
// Prénoms masculins
var MAS = set('jean pierre paul marc luc mathieu matthieu michel david daniel samuel emmanuel joseph jacques andre alain alfred alexandre antoine armand arnaud aubin bertrand brice christian christophe clement cyril desire didier eric etienne fabrice felix francis francois frederic gabriel gaston georges gerard guillaume henri herve ibrahim idriss issa jeremie jonathan julien kader karim laurent leon lionel louis lucien mamadou moussa mohamed mahamadou ousmane oumar patrick philippe rodrigue roger sekou seydou siaka simon souleymane stephane thierry thomas vincent yves zacharie abdoulaye adama amadou aboubacar bakary drissa lassina lacina brahima sidiki yacouba youssouf alassane ahmed kevin franck frank junior elie elisee eloi fulbert hyacinthe hermann landry wilfried wilfrid serge roland raphael regis rolland sylvain tanoh toussaint valentin cedric jerome maxime nicolas olivier romain sebastien steve kouassi kouame kouadio konan yao koffi kofi kwasi kwame kwabena kojo kwadwo yaw kwaku fiifi brou nguessan n\'guessan kra assi akpa aka ahoua-m abou aboubakar adjei akoto ali amara anicet apollinaire arsene athanase augustin baptiste basile benjamin benoit bernard boris bruno carlos cesar charles claude constant cosme damien denis dieudonne dominique donatien edgar edmond edouard emile enock ephrem ernest eugene evariste fidele firmin florent fortune fulgence gaetan gael gildas gregoire guy hippolyte hugues ismael isidore jacob jeremy joel jules justin lambert leonard leopold lucas ludovic mamady marcel marius martin matthias maurice mickael modeste nestor noel norbert octave omar oscar pacome parfait pascal prosper quentin rachid ralph raymond remi rene richard robert rodolphe ruben salif salomon samba sylla seraphin silvere stanislas tidiane timothee tristan victor vital xavier yann yannick yacine yves-marie zinedine ange-m marcellin theophile fabrice-m wilson ulrich ulysse nathan noe isaac ezechiel eliezer elisha dave dany bryan brandon willy gilbert gerald fernand ferdinand fabien ernest-m ebenezer');
// Noms de famille très courants (Côte d'Ivoire et France) : ils ne sont pas pris pour un prénom quand il y a le choix
var SURN = set('koffi kouassi kouame kouadio konan yao n\'guessan nguessan soro traore coulibaly ouattara diabate fofana bamba kone diallo cisse sylla toure doumbia sangare kamate diomande silue gnagne gnamien brou kra assi akpa ahoua effi aboutou brouh kolo ble bi gbane gohou tape zadi zoukou yapi yapo tano tanoh kacou kakou koua kouakou kouassi-n n\'dri ndri aka akoto amani angoua aka-s boni dje djezou doh gboko gnahore goore guei lago lasme loukou mel meite ouedraogo sanogo sidibe tiemoko yeo zahui zamble yobouet adou allou assamoi dosso keita konate koulibaly sawadogo seri tia traoré bernard martin dubois thomas robert richard petit durand leroy moreau simon laurent lefebvre michel garcia david bertrand roux vincent fournier morel girard andre mercier dupont lambert bonnet francois martinez');
// Mots qui ne sont pas un prénom (métier, entreprise, civilité...) : ils sont ignorés
var JOB = set('make-up makeup make up maquilleuse maquilleur maquillage photographe photo photographie videaste video studio shoot shooting coiffeur coiffeuse coiffure event events evenement agence boutique shop beauty beaute salon cliente client modele model mua dj traiteur wedding mariage deco decor decoration designer styliste couture atelier ma mon mes mon-videaste officiel official pro business infas gar');
var CIV_F = set('mme madame mlle mademoiselle cliente maman tantie');
var CIV_M = set('mr monsieur m. m');
var CIVIL = /^(mr|mme|mlle|monsieur|madame|mademoiselle|dr|me|m\.)(?=\s|$)/i;

function cap(t){ return String(t || '').toLowerCase().replace(/(^|[-'’\s])([a-zà-ÿ])/g, function(m, a, b){ return a + b.toUpperCase(); }); }
function nettoyer(nom){
  return String(nom == null ? '' : nom).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}️‍]/gu, ' ').replace(/[()\[\]{},;:"“”!?*#/\\|@]/g, ' ').replace(/\s+/g, ' ').trim();
}
function estPrenom(t){ var k = nf(t); return !!(FEM[k] || MAS[k]); }

// « Effi Jessica » -> Jessica ; « Marlène Kouassi » -> Marlène ; « Mme Koffi Awa » -> Mme Koffi
function prenomDeNom(nom){
  var n = nettoyer(nom);
  if(!n) return '';
  if(CIVIL.test(n)) return n.split('&')[0].trim().split(/\s+/).slice(0, 2).join(' ');
  var tokens = n.split(' ').filter(Boolean);
  var propres = tokens.filter(function(t){ var k = nf(t); return k && !JOB[k] && !CIV_F[k] && !CIV_M[k]; });
  if(!propres.length) return cap(tokens[0]);
  if(propres.length === 1) return cap(propres[0]);
  // les mots tout en majuscules sont des noms de famille (KOUASSI Jean)
  var maj = propres.filter(function(t){ return t.length > 1 && t === t.toUpperCase() && /[A-ZÀ-Ý]/.test(t); });
  var cand = propres.filter(function(t){ return maj.indexOf(t) < 0; });
  if(!cand.length) cand = propres;
  var connus = cand.filter(estPrenom);
  if(connus.length === 1) return cap(connus[0]);
  if(connus.length > 1){
    var sansFam = connus.filter(function(t){ return !SURN[nf(t)]; });
    return cap((sansFam[0] || connus[0]));
  }
  var sansFam2 = cand.filter(function(t){ return !SURN[nf(t)]; });
  return cap(sansFam2[0] || cand[0]);
}

// 'f' | 'm' | null d'après le nom écrit
function genreDeNom(nom){
  var n = nettoyer(nom); if(!n) return null;
  var mots = n.split(' ').map(function(t){ return nf(t).replace(/\.$/, ''); }).filter(Boolean);
  if(mots.some(function(k){ return CIV_F[k] || k === 'maquilleuse' || k === 'coiffeuse'; })) return 'f';
  if(mots.some(function(k){ return k === 'mr' || k === 'monsieur' || k === 'm' || k === 'maquilleur' || k === 'coiffeur'; })) return 'm';
  var g = function(t){
    var k = nf(t);
    if(k.indexOf('-') > 0){   // Marie-Claire, Jean-Paul : on regarde chaque partie
      var parts = k.split('-').map(function(x){ return FEM[x] && !MAS[x] ? 'f' : MAS[x] && !FEM[x] ? 'm' : null; }).filter(Boolean);
      if(parts.length && parts.every(function(x){ return x === parts[0]; })) return parts[0];
    }
    var f = !!FEM[k], m = !!MAS[k]; return f && !m ? 'f' : m && !f ? 'm' : null;
  };
  var p = prenomDeNom(n);
  var r = g(p);
  if(r) return r;
  var autres = n.split(' ').filter(function(t){ var k = nf(t); return k && !JOB[k] && nf(t) !== nf(p) && !SURN[k]; }).map(g).filter(Boolean);
  var uniq = autres.filter(function(x, i){ return autres.indexOf(x) === i; });
  return uniq.length === 1 ? uniq[0] : null;
}

function crmDe(c){ return (c && c.crm && typeof c.crm === 'object') ? c.crm : {}; }
function prenom(c){
  if(!c) return '';
  if(typeof c === 'string') return prenomDeNom(c);
  var k = crmDe(c);
  if(k.appel) return k.appel;
  return prenomDeNom(c.name);
}
function genre(c){
  if(!c) return null;
  if(typeof c === 'string') return genreDeNom(c);
  var k = crmDe(c);
  if(k.genre === 'f' || k.genre === 'm') return k.genre;
  if(c.genre === 'f' || c.genre === 'm') return c.genre;
  return genreDeNom(c.name) || (k.appel ? genreDeNom(k.appel) : null);
}
function cliente(c){ return genre(c) === 'f' ? 'cliente' : 'client'; }

window.hzPrenomDeNom = prenomDeNom;
window.hzGenreDeNom = genreDeNom;
window.hzPrenom = prenom;
window.hzGenre = genre;
window.hzCliente = cliente;
window.hzLe = function(c){ return genre(c) === 'f' ? 'la' : 'le'; };
window.hzIl = function(c){ return genre(c) === 'f' ? 'elle' : 'il'; };
window.hzGenreLibelle = function(c){ var g = genre(c); return g === 'f' ? 'féminin' : g === 'm' ? 'masculin' : ''; };

// Toutes les aides « prénom » de l'app passent par crmFirst : on la rend plus intelligente
if(typeof crmFirst === 'function'){ crmFirst = function(c){ return prenom(c); }; }
['mkFirst', 'eqFirst', 'ptPrenom', 'exFirst', 'msFirst', 'coFirst'].forEach(function(nom){
  if(typeof window[nom] === 'function' && nom !== 'exFirst' && nom !== 'msFirst' && nom !== 'coFirst'){ try { window[nom] = function(c){ return prenom(c); }; } catch(e){} }
});

// ---------- Les formulaires : « Genre » à côté du nom ----------
var NOMS = ['clientName', 'shootNewClientName', 'lienNewClientName', 'eqEName'];
function ameliorer(input){
  if(!input || input.getAttribute('data-hg')) return;
  input.setAttribute('data-hg', '1');
  var box = document.createElement('div'); box.className = 'hz-genre';
  box.innerHTML = '<label class="hz-gl">Genre <em>(pour accorder les messages : cliente ou client)</em></label>' +
    '<select class="hz-genre-sel" aria-label="Genre"><option value="">Non précisé</option><option value="f">Féminin</option><option value="m">Masculin</option></select>' +
    '<small class="hz-gdet"></small>';
  input.insertAdjacentElement('afterend', box);
  var sel = box.querySelector('select'), det = box.querySelector('.hz-gdet');
  var maj = function(){
    var nom = input.value, p = prenomDeNom(nom), g = genreDeNom(nom);
    if(!nom.trim()){ det.textContent = ''; return; }
    var t = 'Prénom utilisé dans les messages : ' + (p || '...');
    if(sel.value === '' && g) t += ' · genre détecté : ' + (g === 'f' ? 'féminin' : 'masculin');
    det.textContent = t;
  };
  input.addEventListener('input', maj); sel.addEventListener('change', maj); maj();
  box._maj = maj;
}
function scan(){ NOMS.forEach(function(id){ var el = document.getElementById(id); if(el) ameliorer(el); }); }
var t = null;
new MutationObserver(function(){ clearTimeout(t); t = setTimeout(scan, 80); }).observe(document.body, { childList: true, subtree: true });
scan();

// La fiche « Nouveau / Modifier un client » : on remet le genre déjà choisi à l'ouverture
if(typeof openClientModal === 'function'){
  var ouvrir = openClientModal;
  openClientModal = function(id){
    var r = ouvrir.apply(this, arguments);
    try {
      var el = document.getElementById('clientName'); scan();
      // l'encadré « Genre » n'est pas forcément juste après le champ (d'autres boutons s'y ajoutent) : on le cherche par son nom
      var box = el && el.parentNode && el.parentNode.querySelector('.hz-genre'), sel = box && box.querySelector('select');
      if(sel){ var c = id ? (typeof clients !== 'undefined' ? clients : []).filter(function(x){ return x.id === id; })[0] : null; sel.value = (c && c.crm && c.crm.genre) || ''; box._maj && box._maj(); }
    } catch(e){}
    return r;
  };
}

// La fiche « Ajouter / modifier une personne » de l'équipe (equipe.js) : on remet le genre déjà choisi
if(typeof eqEdit === 'function'){
  var ouvrirEq = eqEdit;
  eqEdit = function(id){
    var r = ouvrirEq.apply(this, arguments);
    try {
      scan();
      var el = document.getElementById('eqEName');
      var box = el && el.parentNode && el.parentNode.querySelector('.hz-genre'), sel = box && box.querySelector('select');
      if(sel){ var c = id ? (typeof clients !== 'undefined' ? clients : []).filter(function(x){ return x.id === id; })[0] : null; sel.value = (c && c.crm && c.crm.genre) || ''; box._maj && box._maj(); }
    } catch(e){}
    return r;
  };
}

// À l'enregistrement d'un client depuis ces formulaires : le genre choisi est gardé dans crm.genre
function genreChoisi(){
  var l = Array.prototype.filter.call(document.querySelectorAll('select.hz-genre-sel'), function(s){ return s.offsetParent !== null; });
  return l.length ? l[0].value : null;
}
function avecGenre(table, data, ancien){
  if(table !== 'clients' || !data) return data;
  var g = genreChoisi(); if(g === null) return data;
  var crm = Object.assign({}, (ancien && ancien.crm) || {}, data.crm || {});
  if(g === 'f' || g === 'm') crm.genre = g; else delete crm.genre;
  return Object.assign({}, data, { crm: crm });
}
if(typeof dbInsert === 'function'){ var ins = dbInsert; dbInsert = function(table, data){ return ins.call(this, table, avecGenre(table, data, null)); }; }
if(typeof dbUpdate === 'function'){ var upd = dbUpdate; dbUpdate = function(table, id, data){ var anc = table === 'clients' && typeof clients !== 'undefined' ? clients.filter(function(x){ return x.id === id; })[0] : null; return upd.call(this, table, id, avecGenre(table, data, anc)); }; }

// Fiche client (crm.js) : petite phrase qui montre le prénom et le genre trouvés par l'app
window.crmGenreMaj = function(){
  var n = document.getElementById('crmEName'), s = document.getElementById('crmEGenre'), h = document.getElementById('crmEGenreHint'), ap = document.getElementById('crmEAppel');
  if(!n || !s || !h) return;
  var nom = n.value || '';
  if(!nom.trim()){ h.textContent = ''; return; }
  var p = (ap && ap.value.trim()) || prenomDeNom(nom), g = genreDeNom(nom);
  var t = 'Prénom utilisé dans les messages : ' + (p || '...');
  if(!s.value && g) t += ' · genre détecté : ' + (g === 'f' ? 'féminin' : 'masculin');
  h.textContent = t;
};

var st = document.createElement('style');
st.textContent = '\n' +
'.hz-genre{margin:10px 0 0}\n' +
'.hz-gl{display:block;margin-bottom:6px}.hz-gl em{font-style:normal;font-size:12px;color:var(--muted);font-weight:400}\n' +
'.hz-genre select{width:100%;min-height:46px}\n' +
'.hz-gdet{display:block;margin:6px 2px 0;font-size:12px;line-height:1.4;color:var(--muted)}\n';
document.head.appendChild(st);
})();
