// Rappel du matin : "Pointe tes comptes" (cron "pointage-matin-cron", tous les jours a 8 h, heure de Cote d'Ivoire = UTC).
// Sobre : une notification seulement
//  - le DIMANCHE (bilan du dimanche), sauf si les comptes ont deja ete pointes aujourd'hui ;
//  - ou si le dernier pointage date de 8 jours ou plus (ou n'a jamais eu lieu), au plus une fois tous les 3 jours.
// Rien si user_preferences.rappel_argent === false (meme interrupteur que le rappel du soir), ni si rien n'est encore note.
// Dernier pointage = user_preferences.argent_pointage.dernier, ou la derniere ligne "Ajustement" nommee "Remise à niveau".
// Une seule notification par jour (table notif_etat). Test sans rien envoyer : POST {"dry":true}
import { createClient } from 'npm:@supabase/supabase-js@2';
const APP_URL = Deno.env.get('SUPER_APP_URL') || 'https://hyperapp-henzo.vercel.app';
const APP_ID = Deno.env.get('ONESIGNAL_APP_ID') || 'ffeae1bd-248e-42b4-8b54-8d370f9ec4a0';
const KEY = Deno.env.get('ONESIGNAL_REST_KEY') || '';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const D = 86400000;
const BADGE = `${APP_URL}/notif-badge.png`;
let TH = 'henzo';

async function push(email: string | null, titre: string, texte: string, url: string, bouton = 'Ouvrir') {
  if (!KEY) return 'pas de cle';
  const auth = KEY.startsWith('os_v2_') ? `Key ${KEY}` : `Basic ${KEY}`;
  const base = { app_id: APP_ID, headings: { fr: titre, en: titre }, contents: { fr: texte, en: texte }, url, priority: 10, chrome_web_icon: `${APP_URL}/icon-${TH}-argent.png`, chrome_web_badge: BADGE, chrome_web_image: `${APP_URL}/notif-${TH}-argent.jpg`, web_buttons: [{ id: 'ouvrir', text: bouton, url }] };
  let r = email ? await fetch('https://onesignal.com/api/v1/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: auth }, body: JSON.stringify({ ...base, include_aliases: { external_id: [email] }, target_channel: 'push' }) }) : null;
  let j: Record<string, unknown> = r ? await r.json().catch(() => ({})) : {};
  let via = 'alias';
  if (!r || !r.ok || !j.id || (Array.isArray(j.errors) && j.errors.length)) {
    via = 'tous';
    r = await fetch('https://onesignal.com/api/v1/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: auth }, body: JSON.stringify({ ...base, included_segments: ['All'] }) });
    j = await r.json().catch(() => ({}));
  }
  return r.ok ? 'ok:' + via : 'erreur ' + JSON.stringify(j).slice(0, 160);
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const jourDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / D);

// Decision pure (testee a part) : renvoie le message a envoyer, ou null
export function decider(p: { dow: number; auj: string; dernier: string | null; dernierEnvoi: string | null }) {
  const jours = p.dernier ? jourDiff(p.dernier, p.auj) : null;
  if (jours === 0) return null;
  if (p.dow === 0) return { type: 'dimanche', titre: 'Bilan du dimanche', texte: '1 minute : tape le vrai solde de chaque compte, et ton app reste juste pour la semaine.' };
  if (jours === null || jours >= 8) {
    if (p.dernierEnvoi && jourDiff(p.dernierEnvoi, p.auj) < 3) return null;
    return { type: 'retard', titre: 'Tes comptes sont-ils justes ?', texte: jours === null ? "Tu n'as jamais pointé tes comptes. 1 minute pour que l'app soit juste aujourd'hui." : `Dernier pointage il y a ${jours} jours. 1 minute pour remettre l'app à jour.` };
  }
  return null;
}

Deno.serve(async (req) => {
  const body = await req.json().catch(() => ({}));
  const dry = !!body.dry;
  const db = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const now = body.now ? Date.parse(body.now) : Date.now();
  const auj = iso(now), dow = new Date(now).getUTCDay();
  const cle = `pointage_matin@${auj}`;
  const out: unknown[] = [];
  const { data: us, error } = await db.from('user_settings').select('user_id,user_preferences');
  if (error) return new Response(JSON.stringify({ ok: false, err: error.message }), { headers: { 'content-type': 'application/json' } });

  for (const u of (us || []) as { user_id: string; user_preferences: Record<string, unknown> | null }[]) {
    const pr = u.user_preferences || {};
    TH = pr.theme === 'graphite' ? 'graphite' : 'henzo';
    if (pr.rappel_argent === false) continue;
    if (!dry) {
      const { data: deja } = await db.from('notif_etat').select('valeur').eq('user_id', u.user_id).eq('cle', cle).maybeSingle();
      if (deja) continue;
    }
    const { data: premiere } = await db.from('transactions').select('date').eq('user_id', u.user_id).limit(1);
    if (!premiere || !premiere.length) { out.push({ saute: 'rien encore note' }); continue; }
    let dernier: string | null = ((pr.argent_pointage as { dernier?: string } | undefined)?.dernier) || null;
    const { data: aj } = await db.from('transactions').select('date').eq('user_id', u.user_id).eq('category', 'Ajustement').ilike('note', 'Remise à niveau%').order('date', { ascending: false }).limit(1);
    if (aj && aj.length) { const d = String(aj[0].date).slice(0, 10); if (!dernier || d > dernier) dernier = d; }
    const { data: env } = await db.from('notif_etat').select('valeur').eq('user_id', u.user_id).eq('cle', 'pointage_matin_dernier').maybeSingle();
    const m = decider({ dow, auj, dernier, dernierEnvoi: (env && env.valeur) ? String(env.valeur).slice(0, 10) : null });
    if (!m) { out.push({ saute: 'pas necessaire', dernier }); continue; }
    if (dry) { out.push(m); continue; }
    await db.from('notif_etat').upsert({ user_id: u.user_id, cle, valeur: new Date(now).toISOString() }, { onConflict: 'user_id,cle' });
    await db.from('notif_etat').upsert({ user_id: u.user_id, cle: 'pointage_matin_dernier', valeur: new Date(now).toISOString() }, { onConflict: 'user_id,cle' });
    let email: string | null = null;
    try { const { data } = await db.auth.admin.getUserById(u.user_id); email = data?.user?.email || null; } catch { /* sans e-mail */ }
    out.push({ type: m.type, res: await push(email, m.titre, m.texte, `${APP_URL}/`, 'Pointer mes comptes') });
  }
  return new Response(JSON.stringify({ ok: true, dry, envoyes: out }), { headers: { 'content-type': 'application/json' } });
});
