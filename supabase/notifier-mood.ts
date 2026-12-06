// Notification telephone quand le client agit sur les TENUES d'un moodboard (nouvelle fonction : `notifier` n'est pas modifiee).
// type "mood_tenues" : le client a enregistre ses tenues et ses fonds.  type "mood_rep" : le client a repondu a une proposition de fond.
// Le contenu vient de la base (jamais du client). Verifie le lien du moodboard. Reglage : user_preferences.notifs.mood.on === false => rien.
import { createClient } from 'npm:@supabase/supabase-js@2';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
const APP_URL = Deno.env.get('SUPER_APP_URL') || 'https://hyperapp-henzo.vercel.app';
const APP_ID = Deno.env.get('ONESIGNAL_APP_ID') || 'ffeae1bd-248e-42b4-8b54-8d370f9ec4a0';
const KEY = Deno.env.get('ONESIGNAL_REST_KEY') || '';
const recent = new Map<string, number>();
let TH = 'henzo';

async function push(email: string | null, titre: string, texte: string, url: string, bouton: string) {
  if (!KEY) return 'pas de cle';
  const auth = KEY.startsWith('os_v2_') ? `Key ${KEY}` : `Basic ${KEY}`;
  const base = { app_id: APP_ID, headings: { fr: titre, en: titre }, contents: { fr: texte, en: texte }, url, priority: 10, chrome_web_icon: `${APP_URL}/icon-${TH}-clients.png`, chrome_web_badge: `${APP_URL}/notif-badge.png`, chrome_web_image: `${APP_URL}/notif-${TH}-clients.jpg`, web_buttons: [{ id: 'ouvrir', text: bouton, url }] };
  let r = email ? await fetch('https://onesignal.com/api/v1/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: auth }, body: JSON.stringify({ ...base, include_aliases: { external_id: [email] }, target_channel: 'push' }) }) : null;
  let j: Record<string, unknown> = r ? await r.json().catch(() => ({})) : {};
  if (!r || !r.ok || !j.id || (Array.isArray(j.errors) && j.errors.length)) {
    r = await fetch('https://onesignal.com/api/v1/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: auth }, body: JSON.stringify({ ...base, included_segments: ['All'] }) });
    j = await r.json().catch(() => ({}));
  }
  return r.ok ? 'ok' : JSON.stringify(j).slice(0, 200);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ error: 'Requete invalide' }, 400); }
  const type = String(b.type || '');
  if (type !== 'mood_tenues' && type !== 'mood_rep') return json({ error: 'Type inconnu' }, 400);
  const tok = String(b.token || '');
  if (tok.length < 8 || tok.length > 100) return json({ error: 'Lien invalide' }, 403);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: bd } = await db.from('mood_boards').select('id,user_id,title,client_id,tenues,accord_at').eq('share_token', tok).eq('share_on', true).maybeSingle();
  if (!bd) return json({ error: 'Lien inactif' }, 403);
  const cle = type + ':' + bd.id;
  if (Date.now() - (recent.get(cle) || 0) < 2 * 60000) return json({ ok: true, skip: true });
  recent.set(cle, Date.now());
  let prefs: Record<string, unknown> = {};
  try { const { data } = await db.from('user_settings').select('user_preferences').eq('user_id', bd.user_id).limit(1); prefs = ((data || [])[0]?.user_preferences || {}) as Record<string, unknown>; } catch { /* reglages par defaut */ }
  TH = prefs.theme === 'graphite' ? 'graphite' : 'henzo';
  const mo = ((prefs.notifs || {}) as Record<string, Record<string, unknown>>).mood || {};
  if (mo.on === false) return json({ ok: true, skip: 'off' });
  let qui = String(b.nom || '').slice(0, 60);
  if (!qui && bd.client_id) { const { data: c } = await db.from('clients').select('name').eq('id', bd.client_id).maybeSingle(); qui = c?.name || ''; }
  qui = (qui || 'Le client').split(/\s+/)[0];
  const tn = (Array.isArray(bd.tenues) ? bd.tenues : []) as Record<string, unknown>[];
  let texte = '';
  if (type === 'mood_tenues') {
    const att = tn.filter((t) => t.etat === 'client').length;
    texte = `${qui} a choisi ses tenues et ses fonds : ${tn.length} tenue${tn.length > 1 ? 's' : ''}${att ? `, ${att} à valider` : ''}.`;
  } else if (bd.accord_at) {
    texte = `${qui} a accepté : accord conclu, tenues et fonds validés.`;
  } else if (tn.some((t) => t.reponse === 'discuter')) {
    texte = `${qui} veut discuter d'un fond pour une tenue.`;
  } else {
    texte = `${qui} a accepté ta proposition de fond.`;
  }
  let email: string | null = null;
  try { const { data } = await db.auth.admin.getUserById(bd.user_id); email = data?.user?.email || null; } catch { /* sans e-mail : envoi a tous */ }
  const res = await push(email, 'Moodboard : tenues', texte, `${APP_URL}/?tab=mood&mb=${bd.id}`, 'Voir le moodboard');
  return json({ ok: true, push: res });
});
