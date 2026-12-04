-- ============================================================
-- STOCKAGE (Réglages > Stockage) : lecture de l'espace utilisé + suppression des photos reçues des clients
-- Déjà appliqué sur Supabase. On peut le relancer sans risque.
-- ============================================================
create or replace function public.stockage_resume()
returns json language plpgsql stable security definer set search_path = public, storage as $$
declare u uuid := auth.uid(); f json; acc jsonb := '[]'::jsonb; r record; n bigint; b bigint;
begin
  if u is null then return null; end if;
  select coalesce(json_agg(x), '[]'::json) into f from (
    select o.bucket_id as b, o.name as nom, coalesce((o.metadata->>'size')::bigint, 0) as octets, o.created_at as cree
    from storage.objects o
    where o.name like u::text || '/%'
       or (o.bucket_id = 'moodboard' and (storage.foldername(o.name))[1] in ('client', 'couv')
           and (storage.foldername(o.name))[2] in (select share_token from public.mood_boards where user_id = u and share_token is not null
                                                   union select token from public.couverture_partage where user_id = u))
       or (o.bucket_id = 'preuves-paiement' and (storage.foldername(o.name))[1] in (select id::text from public.payment_links where user_id = u))
    order by o.created_at desc limit 3000) x;
  for r in select distinct c.table_name from information_schema.columns c
           join pg_tables p on p.schemaname = 'public' and p.tablename = c.table_name
           where c.table_schema = 'public' and c.column_name = 'user_id' loop
    begin
      execute format('select count(*), coalesce(sum(pg_column_size(t.*)), 0) from public.%I t where t.user_id = $1', r.table_name) into n, b using u;
      if n > 0 then acc := acc || jsonb_build_array(jsonb_build_object('t', r.table_name, 'n', n, 'octets', b)); end if;
    exception when others then null;
    end;
  end loop;
  return json_build_object('fichiers', f, 'tables', acc);
end $$;
revoke all on function public.stockage_resume() from public, anon;
grant execute on function public.stockage_resume() to authenticated;

create or replace function public.couv_owner_token(p_token text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mood_boards where user_id = auth.uid() and share_token = p_token)
      or exists (select 1 from public.couverture_partage where user_id = auth.uid() and token = p_token)
$$;
revoke all on function public.couv_owner_token(text) from public, anon;
grant execute on function public.couv_owner_token(text) to authenticated;

drop policy if exists moodboard_delete_clientfiles on storage.objects;
create policy moodboard_delete_clientfiles on storage.objects
  for delete to authenticated
  using (bucket_id = 'moodboard' and (storage.foldername(name))[1] in ('client', 'couv') and public.couv_owner_token((storage.foldername(name))[2]));
