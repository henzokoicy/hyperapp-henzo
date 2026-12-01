-- ============================================================
-- CHECKLIST : où un kit est rangé, et kits temporaires
-- Déjà appliqué sur la base (ajouts seulement, rien n'est modifié).
-- Relançable sans risque.
-- ============================================================
alter table public.kits add column if not exists lieu text;                          -- ex. « Sac noir »
alter table public.kits add column if not exists temporaire boolean not null default false;  -- kit pour un événement seulement
alter table public.kits add column if not exists expire_le date;                     -- il disparaît après cette date
