-- Apply in Supabase before publishing app 3.4; non-destructive to prior rides.
begin;
alter table public.rides add column if not exists customer_cpf text;
alter table public.rides drop constraint if exists rides_cpf_format;
alter table public.rides add constraint rides_cpf_format
  check (customer_cpf is null or customer_cpf ~ '^[0-9]{11}$');
-- Existing rows may remain null; new requests through the API require a valid CPF.
-- Public access occurs through Netlify service-role API, never direct table access.
-- Restrictive policies also prevent unrelated authenticated users from using old permissive policies.
alter table public.rides enable row level security;
alter table public.settings enable row level security;
alter table public.fixed_fares enable row level security;
revoke all on public.rides, public.settings, public.fixed_fares from anon, public;
grant select(customer_cpf), insert(customer_cpf) on public.rides to service_role;
grant select(customer_cpf) on public.rides to authenticated;
drop policy if exists castrioto_no_anon_rides on public.rides;
create policy castrioto_no_anon_rides on public.rides as restrictive for all to anon using (false) with check (false);
drop policy if exists castrioto_no_anon_fares on public.fixed_fares;
create policy castrioto_no_anon_fares on public.fixed_fares as restrictive for all to anon using (false) with check (false);
drop policy if exists castrioto_no_anon_settings on public.settings;
create policy castrioto_no_anon_settings on public.settings as restrictive for all to anon using (false) with check (false);
drop policy if exists castrioto_private_rides on public.rides;
create policy castrioto_private_rides on public.rides as restrictive for all to authenticated
using (exists (select 1 from public.drivers d where d.user_id = auth.uid() and (rides.driver_id is null or d.id = rides.driver_id)))
with check (exists (select 1 from public.drivers d where d.user_id = auth.uid() and (rides.driver_id is null or d.id = rides.driver_id)));
drop policy if exists castrioto_private_fares on public.fixed_fares;
create policy castrioto_private_fares on public.fixed_fares as restrictive for all to authenticated
using (exists (select 1 from public.drivers d where d.user_id = auth.uid()))
with check (exists (select 1 from public.drivers d where d.user_id = auth.uid()));
drop policy if exists castrioto_private_settings on public.settings;
create policy castrioto_private_settings on public.settings as restrictive for all to authenticated
using (exists (select 1 from public.drivers d where d.user_id = auth.uid()))
with check (exists (select 1 from public.drivers d where d.user_id = auth.uid()));
commit;
