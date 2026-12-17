-- ============================================================
-- AUTORISATION DE PUBLICATION DANS LA DEMANDE DE RÉSERVATION
-- Additif seulement : une colonne en plus + une nouvelle fonction (creer_reservation4).
-- Les anciennes fonctions ne sont pas modifiées. Relançable sans risque.
-- ============================================================
alter table public.reservations add column if not exists pub_niveau text;
alter table public.reservations drop constraint if exists reservations_pub_niveau_check;
alter table public.reservations add constraint reservations_pub_niveau_check check (pub_niveau is null or pub_niveau in ('tout', 'sans_visages', 'aucune'));

create or replace function public.creer_reservation4(
  p_slug text, p_nom text, p_tel text, p_formule_id bigint, p_options jsonb, p_date text, p_message text,
  p_code text, p_parrain text, p_source text, p_prenom text default null, p_genre text default null, p_pub text default null)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare r json; v_id bigint;
begin
  r := creer_reservation3(p_slug, p_nom, p_tel, p_formule_id, p_options, p_date, p_message, p_code, p_parrain, p_source, p_prenom, p_genre);
  v_id := (r->>'id')::bigint;
  update reservations set pub_niveau = case when p_pub in ('tout', 'sans_visages', 'aucune') then p_pub else null end where id = v_id;
  return r;
end $function$;

grant execute on function public.creer_reservation4(text, text, text, bigint, jsonb, text, text, text, text, text, text, text, text) to anon, authenticated;
