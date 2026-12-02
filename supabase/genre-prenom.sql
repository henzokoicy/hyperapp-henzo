-- ============================================================
-- GENRE ET PRÉNOM DANS LES DEMANDES DE RÉSERVATION
-- Additif seulement : deux colonnes en plus + une nouvelle fonction. Aucune ancienne fonction n'est modifiée.
-- Relançable sans risque.
-- Pour les CLIENTS, le genre et le prénom ne changent pas la table : ils sont gardés dans la colonne souple
-- clients.crm (crm.genre = 'f' ou 'm', crm.appel = prénom utilisé dans les messages), qui existe déjà.
-- ============================================================
alter table public.reservations add column if not exists prenom text;
alter table public.reservations add column if not exists genre text;
alter table public.reservations drop constraint if exists reservations_genre_check;
alter table public.reservations add constraint reservations_genre_check check (genre is null or genre in ('f', 'm'));

-- Même chose que creer_reservation2 (qui reste utilisée par les anciennes pages), plus le prénom et le genre
create or replace function public.creer_reservation3(
  p_slug text, p_nom text, p_tel text, p_formule_id bigint, p_options jsonb, p_date text, p_message text,
  p_code text, p_parrain text, p_source text, p_prenom text default null, p_genre text default null)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare r json; v_id bigint;
begin
  r := creer_reservation2(p_slug, p_nom, p_tel, p_formule_id, p_options, p_date, p_message, p_code, p_parrain, p_source);
  v_id := (r->>'id')::bigint;
  update reservations
     set prenom = nullif(trim(left(coalesce(p_prenom, ''), 60)), ''),
         genre  = case when p_genre in ('f', 'm') then p_genre else null end
   where id = v_id;
  return r;
end $function$;

grant execute on function public.creer_reservation3(text, text, text, bigint, jsonb, text, text, text, text, text, text, text) to anon, authenticated;
