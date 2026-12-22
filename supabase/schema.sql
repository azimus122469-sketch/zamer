-- Сервер «Замера»: короткие ссылки заказчику и ключи подписки.
-- Таблицы закрыты (RLS без политик), снаружи доступны только три функции.
-- Имена с префиксом zamer_, чтобы жить в одном проекте Supabase с другими приложениями.

create table if not exists public.zamer_links (
  k          text primary key,
  d          text not null check (length(d) between 1 and 300000),
  created_at timestamptz not null default now()
);
alter table public.zamer_links enable row level security;

create table if not exists public.zamer_licenses (
  key        text primary key check (key ~ '^[A-Z0-9-]{4,40}$'),
  until      date not null,
  max_dev    int  not null default 2 check (max_dev between 1 and 20),
  devs       text[] not null default '{}',
  note       text not null default '',
  created_at timestamptz not null default now()
);
alter table public.zamer_licenses enable row level security;

-- сохранить ссылку → короткий номер (8 знаков). Повторная та же ссылка — тот же номер.
create or replace function public.zamer_put_link(d text)
returns text language plpgsql volatile security definer set search_path to 'public' as $$
declare k text; abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; i int;
begin
  if d is null or length(d) < 1 or length(d) > 300000 or d !~ '^[A-Za-z0-9_-]+$' then raise exception 'bad link'; end if;
  select l.k into k from zamer_links l where l.d = zamer_put_link.d limit 1;
  if k is not null then return k; end if;
  loop
    k := '';
    for i in 1..8 loop k := k || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    begin insert into zamer_links(k, d) values (k, zamer_put_link.d); return k;
    exception when unique_violation then end;
  end loop;
end $$;

create or replace function public.zamer_get_link(k text)
returns text language sql stable security definer set search_path to 'public' as $$
  select l.d from zamer_links l where l.k = zamer_get_link.k
$$;

-- проверить ключ на устройстве: привязывает устройство (не больше max_dev) и отдаёт «оплачено до».
-- Ответ: {"until":"2027-01-31"} или {"err":"nokey"|"devices"|"expired", "until":...}
create or replace function public.zamer_check_license(k text, dev text)
returns jsonb language plpgsql volatile security definer set search_path to 'public' as $$
declare r zamer_licenses; kk text := upper(trim(coalesce(k, '')));
begin
  if dev is null or length(dev) not between 4 and 64 then return jsonb_build_object('err', 'nokey'); end if;
  select * into r from zamer_licenses where key = kk for update;
  if not found then return jsonb_build_object('err', 'nokey'); end if;
  if not (dev = any(r.devs)) then
    if cardinality(r.devs) >= r.max_dev then return jsonb_build_object('err', 'devices', 'until', r.until); end if;
    update zamer_licenses set devs = devs || dev where key = kk;
  end if;
  if r.until < current_date then return jsonb_build_object('err', 'expired', 'until', r.until); end if;
  return jsonb_build_object('until', r.until);
end $$;

revoke all on table public.zamer_links, public.zamer_licenses from anon, authenticated;
revoke execute on function public.zamer_put_link(text), public.zamer_get_link(text), public.zamer_check_license(text, text) from public;
grant execute on function public.zamer_put_link(text), public.zamer_get_link(text), public.zamer_check_license(text, text) to anon, authenticated;

-- Выдать ключ (владелец, в SQL-редакторе Supabase):
--   insert into zamer_licenses(key, until, note) values ('ZMR-AB12-CD34', '2027-01-31', 'Иван, Ташкент');
-- Продлить: update zamer_licenses set until = '2027-02-28' where key = 'ZMR-AB12-CD34';
-- Сбросить устройства: update zamer_licenses set devs = '{}' where key = 'ZMR-AB12-CD34';
