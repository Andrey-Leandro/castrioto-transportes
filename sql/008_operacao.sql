-- Aplicar após 001 a 007, como postgres no SQL Editor.
begin;
alter table public.rides
 add column if not exists ticket_hash text,
 add column if not exists service text not null default 'Corrida',
 add column if not exists pickup_minutes integer not null default 0,
 add column if not exists gps_checked_at timestamptz,
 add column if not exists paid_at timestamptz;
create unique index if not exists ticket_idx on public.rides(ticket_hash);
create table if not exists public.expenses(
 id uuid primary key default gen_random_uuid(),
 driver_id uuid not null references public.drivers(id),
 spent_on date not null, description text not null check(length(trim(description)) between 1 and 100),
 amount numeric(10,2) not null check(amount>0 and amount<100000000));
alter table public.expenses enable row level security;
revoke all on public.expenses from public,anon,authenticated;
grant select,insert,delete on public.expenses to authenticated;
drop policy if exists own_expenses on public.expenses;
create policy own_expenses on public.expenses to authenticated
using(exists(select from public.drivers d where d.id=driver_id and d.user_id=auth.uid()))
with check(exists(select from public.drivers d where d.id=driver_id and d.user_id=auth.uid()));

create table if not exists public.request_counts(k text primary key, expires timestamptz not null,n int not null);
alter table public.request_counts enable row level security;
revoke all on public.request_counts from public,anon,authenticated;
create or replace function public.consume_request(p_key text,p_limit int,p_seconds int)
returns boolean language plpgsql security definer set search_path='' as $$
declare hits int;
begin
 delete from public.request_counts where expires<=now();
 insert into public.request_counts values(p_key,now()+make_interval(secs=>p_seconds),1)
 on conflict(k) do update set n=public.request_counts.n+1 returning n into hits;
 return hits<=p_limit;
end $$;
revoke all on function public.consume_request(text,int,int) from public,anon,authenticated;
grant execute on function public.consume_request(text,int,int) to service_role;

-- Validação no mesmo bloqueio do manage_ride do SQL 006
create or replace function public.guard_trip() returns trigger
language plpgsql security definer set search_path='' as $$
declare d public.drivers%rowtype; a timestamptz; b timestamptz;
begin
 if new.driver_id is null then raise exception 'Falta motorista'; end if;
 select * into strict d from public.drivers where id=new.driver_id for update;
 if new.payment_status='paid' and new.paid_at is null then new.paid_at:=now(); end if;
 if tg_op='UPDATE' and new.status=old.status then return new; end if;
 if new.status not in ('pending','accepted','on_the_way') then return new; end if;
 if new.ride_type='immediate' and new.status in ('pending','accepted') then
  if d.status<>'available' or new.gps_checked_at is null or new.gps_checked_at<now()-interval '90 seconds'
    or new.origin_lat is null or new.origin_lng is null or not exists(
      select from public.driver_locations l where l.driver_id=d.id
      and l.updated_at>now()-interval '90 seconds' and l.accuracy_m between 0 and 100
      and extensions.st_dwithin(extensions.st_setsrid(extensions.st_makepoint(l.longitude,l.latitude),4326)::extensions.geography,
      extensions.st_setsrid(extensions.st_makepoint(new.origin_lng,new.origin_lat),4326)::extensions.geography,d.max_pickup_km*1000)
    ) then raise exception 'Disponibilidade ou rota expirada. Solicite novamente.'; end if;
 end if;
 if new.status='pending' then return new; end if;
 if new.status='on_the_way' and new.ride_type='scheduled' and new.scheduled_at>now()+interval '2 hours' then
 raise exception 'Saída permitida até duas horas antes'; end if;
 a:=case when new.status='on_the_way' then now() else coalesce(new.scheduled_at,now()) end;
 b:=greatest(a,new.scheduled_at)+make_interval(mins=>greatest(coalesce(new.estimated_minutes,60),15)+new.pickup_minutes+30);
 if exists(
 select from public.rides r where r.driver_id=d.id and r.id<>new.id
 and r.status in ('accepted','on_the_way','arrived','in_progress')
 and (case when r.status='accepted' and r.ride_type='scheduled' then r.scheduled_at else now() end)<b
 and greatest(coalesce(r.started_at,r.scheduled_at,r.accepted_at,r.created_at)+make_interval(mins=>greatest(coalesce(r.estimated_minutes,60),15)+r.pickup_minutes+30),
 case when r.status='accepted' and r.ride_type='scheduled' then r.scheduled_at else now()+interval '30 minutes' end)>a
 ) then raise exception 'Conflito de horários'; end if;
 return new;
end $$;
revoke all on function public.guard_trip() from public,anon,authenticated;
drop trigger if exists check_trip on public.rides;
create trigger check_trip before insert or update on public.rides for each row execute function public.guard_trip();
-- O gerente da função 006 pode solicitar um novo cálculo antes de aceitar
grant update(gps_checked_at,pickup_minutes) on public.rides to service_role;
grant select on public.ride_events to service_role;
commit;
select '008 OK' as resultado;
