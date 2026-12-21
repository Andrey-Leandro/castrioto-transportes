-- Castrioto 3.0. Executar após 009, antes do deploy e sem viagem em andamento.
begin;
alter table public.rides
 add column if not exists pix_required boolean not null default false,
 add column if not exists pix_reported_at timestamptz,
 add column if not exists pix_confirmed_at timestamptz;
grant select(pix_required,pix_reported_at,pix_confirmed_at) on public.rides to authenticated,service_role;

-- Reservas anteriores conservam a regra de pagamento original.
create or replace function public.pix_gate() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   new.pix_required:=coalesce(new.payment_method='pix',false);
   new.pix_confirmed_at:=null; new.pix_reported_at:=null;
   return new;
 end if;
 if new.pix_required is distinct from old.pix_required or new.payment_method is distinct from old.payment_method then
   raise exception 'Forma de pagamento fixa para este pedido';
 end if;
 if not old.pix_required then return new; end if;
 if (new.pix_confirmed_at is distinct from old.pix_confirmed_at or new.pix_reported_at is distinct from old.pix_reported_at)
    and current_user in ('anon','authenticated','service_role','authenticator') then
    raise exception 'Use a confirmação de Pix';
 end if;
 if old.pix_confirmed_at is not null and (new.final_price is distinct from old.final_price or new.pix_confirmed_at is null) then
   raise exception 'Valor já recebido. Confira o Pix';
 end if;
 if new.status in ('in_progress','completed') and new.pix_confirmed_at is null then
   raise exception 'Confirme o Pix no banco antes de iniciar';
 end if;
 if new.status='completed' and old.status<>'completed' then
   new.payment_status:='paid'; new.paid_at:=new.pix_confirmed_at;
 end if;
 return new;
end $$;
revoke all on function public.pix_gate() from public,anon,authenticated;
drop trigger if exists a_pix_gate on public.rides;
create trigger a_pix_gate before insert or update on public.rides for each row execute function public.pix_gate();

create or replace function public.driver_pix(p_id uuid,p_amount numeric,p_confirm boolean)
returns void language plpgsql security definer set search_path='' as $$
declare r public.rides%rowtype;
begin
 select * into strict r from public.rides where id=p_id and driver_id in
 (select id from public.drivers where user_id=auth.uid()) for update;
 if not r.pix_required or r.status not in ('accepted','on_the_way','arrived') or r.pix_confirmed_at is not null
   or p_amount is null or p_amount not between 0.01 and 99999999 or round(p_amount,2)<>p_amount
 then raise exception 'Confira o pedido e o valor do Pix'; end if;
 if p_confirm then
   if r.final_price is distinct from p_amount then raise exception 'O valor mudou. Confira o extrato'; end if;
   update public.rides set pix_confirmed_at=now() where id=p_id;
 else
   if r.final_price>0 then raise exception 'Valor já definido'; end if;
   update public.rides set final_price=p_amount where id=p_id;
 end if;
end $$;
revoke all on function public.driver_pix(uuid,numeric,boolean) from public,anon;
grant execute on function public.driver_pix(uuid,numeric,boolean) to authenticated;

create or replace function public.report_pix(p_hash text,p_amount numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
 update public.rides set pix_reported_at=now() where ticket_hash=p_hash and pix_required
 and status in ('accepted','on_the_way','arrived') and final_price=p_amount and final_price>0
 and pix_confirmed_at is null and pix_reported_at is null returning driver_id into d;
 return d;
end $$;
revoke all on function public.report_pix(text,numeric) from public,anon,authenticated;
grant execute on function public.report_pix(text,numeric) to service_role;
commit;
select '010 OK' as resultado;
