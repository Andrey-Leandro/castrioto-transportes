-- Executar uma vez após o 008, sem viagens ativas.
begin;
alter table public.rides add column if not exists queued boolean not null default false,
 add column if not exists eta_at timestamptz, add column if not exists reminded_at timestamptz,
 add column if not exists offer_until timestamptz;
alter table public.drivers add column if not exists accept_next boolean not null default true;
grant update(accept_next) on public.drivers to authenticated;
grant update(reminded_at) on public.rides to service_role;
update public.drivers set display_name='Mateus Castrioto' where display_name='Matheus Castrioto';
update public.profiles set full_name='Mateus Castrioto' where full_name='Matheus Castrioto';
update public.settings set value=jsonb_set(value,'{driver_name}','"Mateus Castrioto"') where key='company' and value->>'driver_name'='Matheus Castrioto';
create table if not exists public.push_links(
 endpoint text primary key, payload jsonb not null, driver_id uuid references public.drivers on delete cascade,
 ride_id uuid references public.rides on delete cascade, check(num_nonnulls(driver_id,ride_id)=1));
alter table public.push_links enable row level security;
revoke all on public.push_links from public,anon,authenticated;
grant select,insert,update,delete on public.push_links to service_role;

drop index if exists public.rides_one_active_per_driver;
create unique index rides_one_active_per_driver on public.rides(driver_id)
where status in ('on_the_way','arrived','in_progress') or (status='accepted' and ride_type='immediate' and not queued);
create unique index if not exists one_next on public.rides(driver_id) where queued and status='accepted';

create or replace function public.can_offer(p uuid) returns boolean stable language sql security definer set search_path='' as $$
select exists(select from public.drivers d join public.driver_locations l on l.driver_id=d.id
 where d.id=p and l.updated_at>now()-interval '90 seconds' and l.accuracy_m between 0 and 100
 and (d.status='available' or (d.status='busy' and d.accept_next
 and exists(select from public.rides r where r.driver_id=p and r.status='in_progress' and r.destination_lat is not null and r.destination_lng is not null)
 and not exists(select from public.rides r where r.driver_id=p and r.queued and r.status='accepted'))))
$$;
revoke all on function public.can_offer(uuid) from public,anon,authenticated;
create or replace function public.get_driver_availability() returns jsonb stable language sql security definer set search_path='' as $$
select jsonb_build_object('available',exists(select from public.drivers where public.can_offer(id)),'scheduling_enabled',true)
$$;

create or replace function public.guard_trip() returns trigger language plpgsql security definer set search_path='' as $$
declare d public.drivers%rowtype; a timestamptz; b timestamptz; until_time timestamptz;
begin
 select * into strict d from public.drivers where id=new.driver_id for update;
 if new.payment_status='paid' and new.paid_at is null then new.paid_at:=now(); end if;
 if tg_op='INSERT' and new.ride_type='immediate' then new.offer_until:=clock_timestamp()+interval '60 seconds'; end if;
 if tg_op='UPDATE' and new.status=old.status then return new; end if;
 if new.status in ('cancelled','rejected','completed') then new.queued:=false;return new;end if;
 if new.status not in ('pending','accepted','on_the_way') then return new;end if;
 if new.ride_type='immediate' and new.status in ('pending','accepted') then
  if clock_timestamp()>=coalesce(new.offer_until,new.created_at+interval '60 seconds') then raise exception 'Pedido expirado';end if;
  if not public.can_offer(d.id) or new.gps_checked_at is null or new.gps_checked_at<clock_timestamp()-interval '90 seconds'
  or new.origin_lat is null or new.origin_lng is null then raise exception 'Localização ou disponibilidade mudou';end if;
  new.queued:=d.status='busy';
  if tg_op='UPDATE' and old.queued<>new.queued then raise exception 'A fila mudou. Solicite novamente.';end if;
 end if;
 if new.status='pending' then return new;end if;
 if new.status='on_the_way' and new.queued then raise exception 'Finalize a viagem anterior';end if;
 if new.status='on_the_way' and new.scheduled_at>now()+interval '2 hours' then raise exception 'Aguarde até duas horas antes da reserva';end if;
 select greatest(now()+interval '3 minutes',coalesce(r.eta_at,r.started_at+make_interval(mins=>coalesce(r.estimated_minutes,60)))) into until_time from public.rides r where r.driver_id=d.id and r.status='in_progress';
 a:=case when new.queued then coalesce(until_time,now()) when new.status='on_the_way' then now() else coalesce(new.scheduled_at,now()) end;
 b:=greatest(a,new.scheduled_at)+make_interval(mins=>greatest(coalesce(new.estimated_minutes,60),15)+new.pickup_minutes+30);
 if exists(select from public.rides r where r.driver_id=d.id and r.id<>new.id
 and r.status in ('accepted','on_the_way','arrived','in_progress')
 and not(new.queued and r.status='in_progress')
 and (case when r.status='accepted' and r.ride_type='scheduled' then r.scheduled_at else now() end)<b
 and greatest(case when r.queued then coalesce(until_time,now()) else coalesce(r.started_at,r.scheduled_at,r.accepted_at,r.created_at) end+
 make_interval(mins=>greatest(coalesce(r.estimated_minutes,60),15)+r.pickup_minutes+30),
 case when r.status='accepted' and r.ride_type='scheduled' then r.scheduled_at else now()+interval '30 minutes' end)>a)
 then raise exception 'Conflito de horários';end if;
 return new;
end $$;

-- Reaproveitar a função 006 para reservas e etapas normais
do $$ begin
if to_regprocedure('public.manage_base(uuid,text,numeric,text)') is null then
 alter function public.manage_ride(uuid,text,numeric,text) rename to manage_base;
end if;end $$;
revoke all on function public.manage_base(uuid,text,numeric,text) from public,anon,authenticated;
create or replace function public.manage_ride(p_ride_id uuid,p_action text,p_final_price numeric default null,p_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.drivers%rowtype; r public.rides%rowtype; answer jsonb; q uuid;
begin
 select * into strict d from public.drivers where user_id=auth.uid() for update;
 select * into strict r from public.rides where id=p_ride_id and driver_id=d.id for update;
 if p_action='accept' and r.ride_type='immediate' then
 if r.status<>'pending' or p_final_price is null or p_final_price not between 0 and 99999999 then raise exception 'Revise valor e pedido'; end if;
 update public.rides set status='accepted',accepted_at=now(),final_price=p_final_price where id=r.id;
 update public.drivers set status='busy' where id=d.id;
 return jsonb_build_object('success',true,'status','accepted');
 end if;
 answer:=public.manage_base(p_ride_id,p_action,p_final_price,p_reason);
 if p_action='complete' then
 update public.rides set queued=false,eta_at=null where driver_id=d.id and status='accepted' and queued returning id into q;
 if q is not null then update public.drivers set status='busy' where id=d.id;end if;
 end if;
 return answer;
end $$;
revoke all on function public.manage_ride(uuid,text,numeric,text) from public,anon;
grant execute on function public.manage_ride(uuid,text,numeric,text) to authenticated;

create or replace function public.set_eta(p_id uuid,p_seconds int) returns void language sql security definer set search_path='' as $$
update public.rides r set eta_at=now()+make_interval(secs=>least(86400,greatest(0,p_seconds)))
where r.id=p_id and r.status in ('on_the_way','in_progress') and exists(select from public.drivers d where d.id=r.driver_id and d.user_id=auth.uid())
$$;
revoke all on function public.set_eta(uuid,int) from public,anon;
grant execute on function public.set_eta(uuid,int) to authenticated;
commit;
select '009 OK' as resultado;
