-- ============================================================
-- FORMULAIRE EN LIGNE DE LA COUVERTURE (page couverture.html?t=...)
-- Le client voit seulement les infos choisies par Henzo et répond avec les noms, les groupes et ses idées.
-- La table est fermée au public : la page passe par deux fonctions qui exigent le bon lien (token).
-- On peut relancer ce script sans risque.
-- ============================================================
create table if not exists public.couverture_partage (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  shoot_id text not null,
  token text not null unique,
  actif boolean not null default true,
  infos jsonb not null default '{}'::jsonb,
  reponse jsonb,
  lu boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, shoot_id)
);
alter table public.couverture_partage enable row level security;
drop policy if exists couverture_partage_proprio on public.couverture_partage;
create policy couverture_partage_proprio on public.couverture_partage
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.couverture_partage from anon;

-- Lecture par la page client : seulement avec le bon lien, et seulement si le lien est actif
create or replace function public.couv_public(p_token text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('infos', infos, 'reponse', reponse)
  from public.couverture_partage
  where token = p_token and actif and length(coalesce(p_token, '')) >= 16
$$;
revoke all on function public.couv_public(text) from public;
grant execute on function public.couv_public(text) to anon, authenticated;

-- Réponse du client : tailles limitées, texte nettoyé
create or replace function public.couv_repondre(p_token text, p_nom text, p_personnes jsonb, p_groupes text, p_idees text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare liste jsonb;
begin
  if length(coalesce(p_token, '')) < 16 then return false; end if;
  if p_personnes is null or jsonb_typeof(p_personnes) <> 'array' then p_personnes := '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('n', n, 'lien', lien)), '[]'::jsonb) into liste from (
    select left(btrim(coalesce(e->>'n', '')), 80) as n, left(btrim(coalesce(e->>'lien', '')), 80) as lien
    from jsonb_array_elements(p_personnes) with ordinality as t(e, o) where o <= 80
  ) x where n <> '';
  update public.couverture_partage
     set reponse = jsonb_build_object('nom', left(btrim(coalesce(p_nom, '')), 80), 'personnes', liste,
                     'groupes', left(coalesce(p_groupes, ''), 2000), 'idees', left(coalesce(p_idees, ''), 2000), 'le', now()),
         lu = false, updated_at = now()
   where token = p_token and actif;
  return found;
end $$;
revoke all on function public.couv_repondre(text, text, jsonb, text, text) from public;
grant execute on function public.couv_repondre(text, text, jsonb, text, text) to anon, authenticated;

-- ============================================================
-- PHOTOS À REPRODUIRE (le client envoie des images d'inspiration)
-- Elles vont dans le dossier couv/<jeton>/ du bucket moodboard, seulement si le lien est actif.
-- ============================================================
create or replace function public.couv_token_ok(p_token text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.couverture_partage where token = p_token and actif and length(coalesce(p_token, '')) >= 16)
$$;
revoke all on function public.couv_token_ok(text) from public;
grant execute on function public.couv_token_ok(text) to anon, authenticated;

drop policy if exists couverture_client_insert on storage.objects;
create policy couverture_client_insert on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'moodboard' and (storage.foldername(name))[1] = 'couv' and public.couv_token_ok((storage.foldername(name))[2]));

drop function if exists public.couv_repondre(text, text, jsonb, text, text);
create or replace function public.couv_repondre(p_token text, p_nom text, p_personnes jsonb, p_groupes text, p_idees text, p_images jsonb default '[]'::jsonb)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare liste jsonb; imgs jsonb;
begin
  if length(coalesce(p_token, '')) < 16 then return false; end if;
  if p_personnes is null or jsonb_typeof(p_personnes) <> 'array' then p_personnes := '[]'::jsonb; end if;
  if p_images is null or jsonb_typeof(p_images) <> 'array' then p_images := '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('n', n, 'lien', lien)), '[]'::jsonb) into liste from (
    select left(btrim(coalesce(e->>'n', '')), 80) as n, left(btrim(coalesce(e->>'lien', '')), 80) as lien
    from jsonb_array_elements(p_personnes) with ordinality as t(e, o) where o <= 80
  ) x where n <> '';
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'note', note)), '[]'::jsonb) into imgs from (
    select left(coalesce(e->>'path', ''), 160) as path, left(btrim(coalesce(e->>'note', '')), 300) as note
    from jsonb_array_elements(p_images) with ordinality as t(e, o) where o <= 12
  ) y where path like 'couv/' || p_token || '/%' and position('..' in path) = 0;
  update public.couverture_partage
     set reponse = jsonb_build_object('nom', left(btrim(coalesce(p_nom, '')), 80), 'personnes', liste,
                     'groupes', left(coalesce(p_groupes, ''), 2000), 'idees', left(coalesce(p_idees, ''), 2000), 'images', imgs, 'le', now()),
         lu = false, updated_at = now()
   where token = p_token and actif;
  return found;
end $$;
revoke all on function public.couv_repondre(text, text, jsonb, text, text, jsonb) from public;
grant execute on function public.couv_repondre(text, text, jsonb, text, text, jsonb) to anon, authenticated;
