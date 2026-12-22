-- Castrioto 3.1, após o 010. Mantém o bloqueio do Pix e a fila.
begin;
do $$ begin
 if to_regprocedure('public.pix_gate()') is null or to_regprocedure('public.guard_trip()') is null then
 raise exception 'Confira as migrações 009 e 010 antes de continuar';
 end if;
end $$;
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
  -- Em espera sem GPS, somente criação. O aceite continua sujeito às verificações do 009.
  if tg_op='INSERT' and new.status='pending' and d.status='available' and new.gps_checked_at is null then
    if new.origin_lat is null or new.origin_lng is null or new.destination_lat is null or new.destination_lng is null then
      raise exception 'Confirme os pontos da viagem';
    end if;
    new.queued:=false;
    return new;
  end if;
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

commit;
select '011 OK' as resultado;
