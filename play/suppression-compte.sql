-- A coller une fois dans Supabase : SQL Editor > New query > Run.
-- Suppression du compte par son proprietaire (exigee par Google Play). Le journal part avec le compte (on delete cascade).
create or replace function public.supprimer_mon_compte() returns void
  language sql security definer set search_path = '' as
$$ delete from auth.users where id = auth.uid(); $$;
revoke all on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;
