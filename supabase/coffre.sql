-- ============================================================
-- COFFRE-FORT DE MOTS DE PASSE (chiffré sur ton appareil)
-- À coller UNE FOIS dans Supabase > SQL Editor > Run (relançable sans risque).
--
-- Ce que ça fait :
--  - crée la table « coffre » : UNE ligne par utilisateur, qui ne contient que du texte chiffré
--    (clé du coffre emballée par ton mot de passe maître + liste des éléments chiffrée) ;
--  - Supabase ne voit JAMAIS un mot de passe en clair : le chiffrement (AES-256) se fait dans ton
--    navigateur, avec une clé tirée de ton mot de passe maître (PBKDF2, 600 000 tours) ;
--  - chaque utilisateur ne peut lire / écrire que SA ligne (sécurité par ligne activée).
-- Si tu perds ton mot de passe maître, personne ne peut récupérer le coffre : c'est voulu.
-- ============================================================

create table if not exists public.coffre (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  kdf_salt   text        not null,                 -- sel aléatoire du mot de passe maître
  kdf_iter   integer     not null check (kdf_iter >= 100000),
  wrapped_vk text        not null,                 -- clé du coffre, chiffrée par le mot de passe maître
  blob       text        not null,                 -- tous les éléments, chiffrés
  version    integer     not null default 1,       -- évite d'écraser une modif faite sur un autre appareil
  updated_at timestamptz not null default now()
);

alter table public.coffre enable row level security;

drop policy if exists coffre_lecture   on public.coffre;
drop policy if exists coffre_ajout     on public.coffre;
drop policy if exists coffre_modif     on public.coffre;
drop policy if exists coffre_suppr     on public.coffre;

create policy coffre_lecture on public.coffre for select to authenticated using (user_id = auth.uid());
create policy coffre_ajout   on public.coffre for insert to authenticated with check (user_id = auth.uid());
create policy coffre_modif   on public.coffre for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy coffre_suppr   on public.coffre for delete to authenticated using (user_id = auth.uid());

revoke all on public.coffre from anon;
grant select, insert, update, delete on public.coffre to authenticated;
