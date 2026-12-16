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
