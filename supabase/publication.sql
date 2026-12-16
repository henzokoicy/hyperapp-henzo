-- ============================================================
-- publication.sql : « autorisation de publication » choisie par le client
-- Additif seulement : rien n'est supprimé, rien n'est obligatoire.
-- Les séances et factures existantes restent à NULL = « non défini » (traité comme « aucune »).
-- Le choix du contrat est gardé dans contrats.donnees (JSON, déjà existant) : pas de colonne à ajouter là.
-- ============================================================
alter table public.shoots add column if not exists pub_niveau text;                              -- tout | sans_visages | aucune | NULL (non défini)
alter table public.shoots add column if not exists pub_date timestamptz;                         -- date du dernier choix
alter table public.shoots add column if not exists pub_ajust numeric not null default 0;         -- ajustement de prix (F) déjà appliqué au prix de la séance
alter table public.shoots add column if not exists pub_historique jsonb not null default '[]'::jsonb;  -- [{at, de, vers, source, note, ajust}]
alter table public.shoots drop constraint if exists shoots_pub_niveau_check;
alter table public.shoots add constraint shoots_pub_niveau_check check (pub_niveau is null or pub_niveau in ('tout', 'sans_visages', 'aucune'));

alter table public.proformas add column if not exists pub_niveau text;                           -- niveau au moment de l'émission (mention sur le document)
alter table public.proformas drop constraint if exists proformas_pub_niveau_check;
alter table public.proformas add constraint proformas_pub_niveau_check check (pub_niveau is null or pub_niveau in ('tout', 'sans_visages', 'aucune', 'indefini'));

-- ============================================================
-- Partie 2 : le client coche lui-même son choix sur le lien à distance (contrat.html)
-- Le Studio enregistre dans contrats.donnees.pub_options, pour chaque niveau, le prix et le texte de l'article « Prix » (grille en vigueur à l'envoi).
-- contrat_choisir_pub applique UN de ces trois choix (le client ne peut rien écrire d'autre) ; contrat_signer refuse sans choix.
-- ============================================================
create or replace function public.contrat_choisir_pub(p_token uuid, p_niveau text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c public.contrats%rowtype; o jsonb; lettre text; arts jsonb;
begin
  if p_niveau is null or p_niveau not in ('tout', 'sans_visages', 'aucune') then return jsonb_build_object('ok', false, 'erreur', 'niveau'); end if;
  select * into c from public.contrats where token = p_token and statut = 'envoye';
  if not found then return jsonb_build_object('ok', false, 'erreur', 'introuvable'); end if;
  o := c.donnees -> 'pub_options' -> p_niveau;
  if o is null or coalesce(c.donnees ->> 'modele', '') = 'collab' then return jsonb_build_object('ok', false, 'erreur', 'options'); end if;
  lettre := case p_niveau when 'tout' then 'A' when 'sans_visages' then 'B' else 'C' end;
  if jsonb_typeof(c.articles) = 'array' then
    select coalesce(jsonb_agg(
      case
        when a ->> 'k' = 'pub' or a ->> 't' = 'Droit d''auteur, droit à l''image et publication' then
          jsonb_set(a, '{x}', to_jsonb(regexp_replace(regexp_replace(a ->> 'x', '^\[[ xX]\] ([ABC])\.', '[ ] \1.', 'gn'), '^\[ \] ' || lettre || '\.', '[x] ' || lettre || '.', 'n')))
        when a ->> 't' = 'Prix et paiement' and o ->> 'prix_article' is not null then jsonb_set(a, '{x}', to_jsonb(o ->> 'prix_article'))
        else a end order by ord), '[]'::jsonb)
    into arts from jsonb_array_elements(c.articles) with ordinality as t(a, ord);
  else arts := c.articles; end if;
  update public.contrats set articles = arts, updated_at = now(),
    donnees = c.donnees || jsonb_build_object('pub_niveau', p_niveau, 'pub_date', now(), 'pub_ajust', (o ->> 'ajust')::numeric, 'prix', (o ->> 'prix')::numeric, 'pub_par', 'client')
  where id = c.id;
  return jsonb_build_object('ok', true);
end; $$;
grant execute on function public.contrat_choisir_pub(uuid, text) to anon, authenticated;

create or replace function public.contrat_signer(p_token uuid, p_nom text, p_image text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if coalesce(trim(p_nom), '') = '' or p_image is null or length(p_image) < 200 or length(p_image) > 400000 then
    return jsonb_build_object('ok', false, 'erreur', 'signature');
  end if;
  -- choix de publication obligatoire (sauf collaboration)
  if exists (select 1 from public.contrats where token = p_token and statut = 'envoye'
             and coalesce(donnees ->> 'modele', '') <> 'collab' and coalesce(donnees ->> 'pub_niveau', '') = '') then
    return jsonb_build_object('ok', false, 'erreur', 'pub');
  end if;
  update public.contrats set statut = 'signe', signe_le = now(), updated_at = now(),
    signature_client = jsonb_build_object('nom', left(trim(p_nom), 120), 'image', p_image, 'date', now())
  where token = p_token and statut = 'envoye';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n = 1);
end; $$;
