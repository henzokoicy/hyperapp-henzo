-- ============================================================
-- PARTAGE DE MOTS DE PASSE (2 façons) : lien à usage unique + envoi à un autre compte Henzo
-- À coller UNE FOIS dans Supabase > SQL Editor > Run (relançable sans risque).
-- À lancer APRÈS supabase/coffre.sql.
--
-- Dans les deux cas, le contenu partagé est chiffré DANS LE NAVIGATEUR avant d'arriver ici :
-- Supabase ne voit jamais un mot de passe en clair.
--  1) Lien à usage unique : la clé de déchiffrement reste dans la partie « # » de l'adresse
--     (elle n'est jamais envoyée au serveur). Le lien marche UNE fois, puis s'efface (ou expire).
--  2) Envoi à un compte : chiffrement à clé publique (ECDH P-256). Seul le destinataire,
--     avec la clé privée gardée dans SON coffre chiffré, peut lire.
-- ============================================================

-- ---------- 1) LIENS À USAGE UNIQUE ----------
create table if not exists public.coffre_liens (
  id         text primary key check (length(id) >= 20 and length(id) <= 64),   -- 128 bits au hasard : impossible à deviner
  user_id    uuid not null references auth.users(id) on delete cascade,
  blob       text check (blob is null or length(blob) < 60000),                -- contenu chiffré ; vidé après lecture ou expiration
  label_enc  text check (label_enc is null or length(label_enc) < 4000),       -- nom du partage, chiffré par le coffre de l'expéditeur
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  viewed_at  timestamptz
);
create index if not exists coffre_liens_exp on public.coffre_liens (expires_at);
create index if not exists coffre_liens_user on public.coffre_liens (user_id);

alter table public.coffre_liens enable row level security;
drop policy if exists liens_lecture on public.coffre_liens;
drop policy if exists liens_ajout   on public.coffre_liens;
drop policy if exists liens_suppr   on public.coffre_liens;
create policy liens_lecture on public.coffre_liens for select to authenticated using (user_id = auth.uid());
create policy liens_ajout   on public.coffre_liens for insert to authenticated
  with check (user_id = auth.uid() and expires_at > now() and expires_at <= now() + interval '8 days' and viewed_at is null);
create policy liens_suppr   on public.coffre_liens for delete to authenticated using (user_id = auth.uid());
revoke all on public.coffre_liens from anon;
grant select, insert, delete on public.coffre_liens to authenticated;

-- Lecture UNIQUE par le destinataire (sans compte) : rend le contenu chiffré puis le vide, d'un seul geste.
create or replace function public.coffre_lire_lien(p_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v text;
begin
  -- ménage : tout contenu expiré est vidé
  update public.coffre_liens set blob = null where expires_at <= now() and blob is not null;
  update public.coffre_liens l
     set blob = null, viewed_at = now()
    from (select id, blob from public.coffre_liens
           where id = p_id and blob is not null and viewed_at is null and expires_at > now()
             for update) o
   where l.id = o.id
  returning o.blob into v;
  return v;   -- null = lien inconnu, déjà utilisé ou expiré
end;
$$;
revoke all on function public.coffre_lire_lien(text) from public;
grant execute on function public.coffre_lire_lien(text) to anon, authenticated;

-- ---------- 2) ENVOI À UN AUTRE COMPTE HENZO ----------
create table if not exists public.coffre_cles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  pub        jsonb not null,                     -- clé PUBLIQUE (la privée reste dans le coffre chiffré de l'utilisateur)
  updated_at timestamptz not null default now()
);
create unique index if not exists coffre_cles_email on public.coffre_cles (lower(email));
alter table public.coffre_cles enable row level security;                 -- aucune règle : tout passe par les fonctions ci-dessous
revoke all on public.coffre_cles from anon, authenticated;

create or replace function public.coffre_publier_cle(p_pub jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'connexion requise'; end if;
  if p_pub is null or p_pub->>'kty' <> 'EC' or p_pub->>'crv' <> 'P-256' or (p_pub->'d') is not null then raise exception 'clé publique invalide'; end if;
  insert into public.coffre_cles (user_id, email, pub)
  values (auth.uid(), lower(coalesce(auth.jwt()->>'email', '')), p_pub)     -- l'e-mail vient du jeton signé, pas du client
  on conflict (user_id) do update set email = excluded.email, pub = excluded.pub, updated_at = now();
end;
$$;
revoke all on function public.coffre_publier_cle(jsonb) from public, anon;
grant execute on function public.coffre_publier_cle(jsonb) to authenticated;

-- Retrouver un destinataire par son e-mail : seulement parmi ceux qui ont activé le partage.
create or replace function public.coffre_trouver_cle(p_email text)
returns table (user_id uuid, email text, pub jsonb)
language sql
security definer
set search_path = public
as $$
  select c.user_id, c.email, c.pub
    from public.coffre_cles c
   where auth.uid() is not null and lower(c.email) = lower(trim(p_email)) and c.user_id <> auth.uid()
   limit 1;
$$;
revoke all on function public.coffre_trouver_cle(text) from public, anon;
grant execute on function public.coffre_trouver_cle(text) to authenticated;

create table if not exists public.coffre_partages (
  id         uuid primary key default gen_random_uuid(),
  from_user  uuid not null references auth.users(id) on delete cascade,
  from_email text not null,
  to_user    uuid not null references auth.users(id) on delete cascade,
  to_email   text not null,
  eph        jsonb not null,                     -- clé publique éphémère de l'envoi
  blob       text not null check (length(blob) < 60000),
  label_enc  text check (label_enc is null or length(label_enc) < 4000),
  created_at timestamptz not null default now()
);
create index if not exists coffre_partages_to   on public.coffre_partages (to_user);
create index if not exists coffre_partages_from on public.coffre_partages (from_user);
alter table public.coffre_partages enable row level security;
drop policy if exists partages_lecture on public.coffre_partages;
drop policy if exists partages_suppr   on public.coffre_partages;
create policy partages_lecture on public.coffre_partages for select to authenticated using (from_user = auth.uid() or to_user = auth.uid());
create policy partages_suppr   on public.coffre_partages for delete to authenticated using (from_user = auth.uid() or to_user = auth.uid());
revoke all on public.coffre_partages from anon;
grant select, delete on public.coffre_partages to authenticated;   -- l'ajout passe uniquement par coffre_envoyer

create or replace function public.coffre_envoyer(p_to uuid, p_eph jsonb, p_blob text, p_label text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare me_email text := lower(coalesce(auth.jwt()->>'email', '')); dest text; nb int; nid uuid;
begin
  if auth.uid() is null then raise exception 'connexion requise'; end if;
  if p_to = auth.uid() then raise exception 'impossible de t''envoyer un partage à toi-même'; end if;
  select email into dest from public.coffre_cles where user_id = p_to;
  if dest is null then raise exception 'ce destinataire n''a pas activé le partage'; end if;
  select count(*) into nb from public.coffre_partages where from_user = auth.uid() and to_user = p_to;
  if nb >= 20 then raise exception 'trop de partages en attente pour ce destinataire'; end if;
  insert into public.coffre_partages (from_user, from_email, to_user, to_email, eph, blob, label_enc)
  values (auth.uid(), me_email, p_to, dest, p_eph, p_blob, p_label) returning id into nid;
  return nid;
end;
$$;
revoke all on function public.coffre_envoyer(uuid, jsonb, text, text) from public, anon;
grant execute on function public.coffre_envoyer(uuid, jsonb, text, text) to authenticated;
