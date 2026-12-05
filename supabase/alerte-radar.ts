// Alerte du matin (cron "alerte-radar-cron", tous les jours a 7 h, heure de Cote d'Ivoire = UTC).
// 1) Radar : une seule notification s'il y a des alertes URGENTES (meme regles que la Super App, sante.js) :
//    seance dans 3 jours ou moins sans contrat signe ou sans acompte ; photos d'une seance d'il y a 2 a 5 jours pas pointees
//    "double sauvegarde" (user_preferences.radar_ok) ; demande de reservation sans reponse depuis 4 jours ou plus.
// 2) Fin de mois : l'avant-dernier jour du mois, "demain c'est la fin du mois, dis merci".
// Reglages : user_preferences.notifs.radar.on === false  /  notifs.fin_mois.on === false  => pas de notification.
// Une seule notification de chaque sorte par jour / par mois (table notif_etat). Test sans rien envoyer : POST {"dry":true}
import { createClient } from 'npm:@supabase/supabase-js@2';
const APP_URL = Deno.env.get('SUPER_APP_URL') || 'https://hyperapp-henzo.vercel.app';
const APP_ID = Deno.env.get('ONESIGNAL_APP_ID') || 'ffeae1bd-248e-42b4-8b54-8d370f9ec4a0';
const KEY = Deno.env.get('ONESIGNAL_REST_KEY') || '';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const D = 86400000;
const BADGE = `${APP_URL}/notif-badge.png`;
let TH = 'henzo';

async function push(email: string | null, titre: string, texte: string, url: string, bouton: string, theme: string) {
  if (!KEY) return 'pas de cle';
  const auth = KEY.startsWith('os_v2_') ? `Key ${KEY}` : `Basic ${KEY}`;
  const base = { app_id: APP_ID, headings: { fr: titre, en: titre }, contents: { fr: texte, en: texte }, url, priority: 10, chrome_web_icon: `${APP_URL}/icon-${TH}-${theme}.png`, chrome_web_badge: BADGE, chrome_web_image: `${APP_URL}/notif-${TH}-${theme}.jpg`, web_buttons: [{ id: 'ouvrir', text: bouton, url }] };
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

const nomCourt = (n: string) => { const w = n.trim().split(/\s+/); return /^(mr|mme|mlle|m|dr|pr)\.?$/i.test(w[0]) && w[1] ? w[0] + ' ' + w[1] : w[0]; };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const jourDe = (d: string) => Math.round((Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') - Date.parse(iso(Date.now()) + 'T00:00:00Z')) / D);

Deno.serve(async (req) => {
  const body = await req.json().catch(() => ({}));
  const dry = !!body.dry;
  const db = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const now = Date.now(), auj = iso(now);
  const out: unknown[] = [];
  const { data: us, error } = await db.from('user_settings').select('user_id,user_preferences');
  if (error) return new Response(JSON.stringify({ ok: false, err: error.message }), { headers: { 'content-type': 'application/json' } });

  for (const u of (us || []) as { user_id: string; user_preferences: Record<string, unknown> | null }[]) {
    const pr = u.user_preferences || {};
    TH = pr.theme === 'graphite' ? 'graphite' : 'henzo';
    const notifs = (pr.notifs || {}) as Record<string, Record<string, unknown>>;
    let email: string | null = null; let emailLu = false;
    const emailDe = async () => { if (!emailLu) { emailLu = true; try { const { data } = await db.auth.admin.getUserById(u.user_id); email = data?.user?.email || null; } catch { /* sans e-mail */ } } return email; };
    const deja = async (cle: string) => { const { data } = await db.from('notif_etat').select('valeur').eq('user_id', u.user_id).eq('cle', cle).maybeSingle(); return !!data; };
    const marquer = (cle: string) => db.from('notif_etat').upsert({ user_id: u.user_id, cle, valeur: new Date(now).toISOString() }, { onConflict: 'user_id,cle' });

    // ---- 1) Radar : alertes urgentes ----
    if ((notifs.radar || {}).on !== false) {
      const cle = `radar@${auj}`;
      if (dry || !(await deja(cle))) {
        const ok = (pr.radar_ok && typeof pr.radar_ok === 'object' ? pr.radar_ok : {}) as Record<string, unknown>;
        const { data: sh } = await db.from('shoots').select('id,client_id,date,status,price,montant_recu').eq('user_id', u.user_id).gte('date', new Date(now - 6 * D).toISOString()).lte('date', new Date(now + 4 * D).toISOString());
        const { data: ct } = await db.from('contrats').select('shoot_id,statut').eq('user_id', u.user_id).eq('statut', 'signe');
        const { data: rs } = await db.from('reservations').select('id,status,created_at').eq('user_id', u.user_id).eq('status', 'nouvelle');
        const { data: cl } = await db.from('clients').select('id,name').eq('user_id', u.user_id);
        const noms = new Map((cl || []).map((c: { id: number; name: string }) => [c.id, c.name]));
        const signes = new Set((ct || []).map((c: { shoot_id: number }) => String(c.shoot_id)));
        const urg: string[] = [];
        for (const s of (sh || []) as { id: number; client_id: number; date: string; status: string | null; price: number | null; montant_recu: number | null }[]) {
          if (/annul/i.test(s.status || '')) continue;
          const j = jourDe(s.date), nom = nomCourt(String(noms.get(s.client_id) || 'Séance'));
          if (j >= 0 && j <= 3) {
            if (!signes.has(String(s.id))) urg.push(`${nom} : pas de contrat signé`);
            if ((Number(s.price) || 0) > 0 && (Number(s.montant_recu) || 0) <= 0) urg.push(`${nom} : aucun acompte`);
          }
          if (j <= -2 && j >= -5 && !ok[String(s.id)]) urg.push(`${nom} : photos en double sauvegarde ?`);
        }
        for (const r of (rs || []) as { created_at: string }[]) if (r.created_at && Math.floor((now - Date.parse(r.created_at)) / D) >= 4) urg.push('Demande de réservation sans réponse');
        if (urg.length) {
          const titre = urg.length === 1 ? 'Radar : 1 alerte urgente' : `Radar : ${urg.length} alertes urgentes`;
          const texte = urg.slice(0, 2).join(' · ') + (urg.length > 2 ? ` et ${urg.length - 2} autre${urg.length > 3 ? 's' : ''}` : '') + '.';
          if (dry) out.push({ radar: { titre, texte } });
          else { await marquer(cle); out.push({ radar: await push(await emailDe(), titre, texte, `${APP_URL}/?go=radar`, 'Voir le radar', 'journee') }); }
        } else out.push({ radar: 'rien' });
      }
    }

    // ---- 2) Fin de mois : l'avant-dernier jour ----
    if ((notifs.fin_mois || {}).on !== false) {
      const d = new Date(now), dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      if (d.getUTCDate() === dernier - 1) {
        const cle = `fin_mois@${auj.slice(0, 7)}`;
        if (dry || !(await deja(cle))) {
          const titre = 'Demain, c\'est la fin du mois', texte = 'Dis merci à ceux qui te soutiennent : ton visuel et ton message sont prêts dans Communication.';
          if (dry) out.push({ fin_mois: { titre, texte } });
          else { await marquer(cle); out.push({ fin_mois: await push(await emailDe(), titre, texte, `${APP_URL}/?go=fin-mois`, 'Faire mon visuel', 'marketing') }); }
        }
      }
    }
  }
  return new Response(JSON.stringify({ ok: true, dry, envoyes: out }), { headers: { 'content-type': 'application/json' } });
});
