// Notification telephone quand un client choisit ses photos (portail de depot de la galerie, page choix.html).
// Le serveur de la galerie appelle { n } : un numero a usage unique, valable 2 minutes. Cette fonction va LIRE le texte sur ce serveur :
// un inconnu qui appelle la fonction avec un faux numero ne peut donc rien envoyer, et il n'y a aucun mot de passe a partager.
// Reglage : user_preferences.notifs.choix.on === false => rien. Deploiement : verify_jwt = false (comme notifier-mood).
import { createClient } from 'npm:@supabase/supabase-js@2';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const APP_URL = Deno.env.get('SUPER_APP_URL') || 'https://superapp.henzostudio.com';
const GALERIE_URL = Deno.env.get('GALERIE_URL') || 'https://galerie-client.henzostudio.com';
const APP_ID = Deno.env.get('ONESIGNAL_APP_ID') || 'ffeae1bd-248e-42b4-8b54-8d370f9ec4a0';
const KEY = Deno.env.get('ONESIGNAL_REST_KEY') || '';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Methode' }, 405);
  let n = '';
  try { n = String((await req.json()).n || ''); } catch { return json({ error: 'Requete invalide' }, 400); }
  if (!/^[A-Za-z0-9_-]{24}$/.test(n)) return json({ error: 'Numero invalide' }, 400);
  const g = await fetch(`${GALERIE_URL}/api/choix/notif/${n}`).catch(() => null);
  if (!g || !g.ok) return json({ error: 'Numero inconnu' }, 403);
  const m = await g.json() as { titre: string; texte: string; depot: string };
  if (!KEY) return json({ ok: true, push: 'pas de cle' });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: us, error } = await db.from('user_settings').select('user_id,user_preferences').not('galerie_admin_pwd', 'is', null);   // seulement le compte qui gere la galerie
  if (error) return json({ error: 'Reglages illisibles' }, 500);
  const url = `${APP_URL}/?tab=galerie&depot=${encodeURIComponent(m.depot)}`;
  let push = 'aucun destinataire';
  for (const u of (us || []) as { user_id: string; user_preferences: Record<string, unknown> | null }[]) {
    const p = u.user_preferences || {}, r = ((p.notifs || {}) as Record<string, Record<string, unknown>>).choix || {};
    if (r.on === false) continue;
    const { data } = await db.auth.admin.getUserById(u.user_id); const qui = data?.user?.email; if (!qui) continue;
    const th = p.theme === 'graphite' ? 'graphite' : 'henzo';
    // Jamais d'envoi « a tout le monde » : le message contient le nom d'un client
    const rep = await fetch('https://onesignal.com/api/v1/notifications', { method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: KEY.startsWith('os_v2_') ? `Key ${KEY}` : `Basic ${KEY}` },
      body: JSON.stringify({ app_id: APP_ID, include_aliases: { external_id: [qui] }, target_channel: 'push', headings: { fr: String(m.titre).slice(0, 100), en: String(m.titre).slice(0, 100) }, contents: { fr: String(m.texte).slice(0, 300), en: String(m.texte).slice(0, 300) },
        url, priority: 10, chrome_web_icon: `${APP_URL}/icon-${th}-clients.png`, chrome_web_badge: `${APP_URL}/notif-badge.png`, web_buttons: [{ id: 'ouvrir', text: 'Voir en direct', url }] }) });
    const j = await rep.json().catch(() => ({})); if (rep.ok && j.id) push = 'ok'; else if (push !== 'ok') push = 'refus OneSignal';
  }
  return json({ ok: true, push });
});
