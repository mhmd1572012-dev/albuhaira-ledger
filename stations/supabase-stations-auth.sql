-- البحيرة / حسابات المحطات: دخول باسم مستخدم وكلمة مرور خاصة بالبرنامج (بدون إيميل)
create extension if not exists pgcrypto with schema extensions;

-- حذف طريقة الدخول السابقة (الإيميل + قائمة المخوّلين)
drop policy if exists stations_docs_rw on public.stations_docs;
drop policy if exists stations_members_read on public.stations_members;
drop table if exists public.stations_members;
drop function if exists public.stations_is_member();
do $$ begin alter publication supabase_realtime drop table public.stations_docs; exception when others then null; end $$;
alter table public.stations_docs enable row level security;
revoke all on public.stations_docs from anon, authenticated;

create table if not exists public.stations_auth(id int primary key default 1 check (id=1), username text not null, pass_hash text not null, created_at timestamptz not null default now());
create table if not exists public.stations_sessions(token uuid primary key default gen_random_uuid(), created_at timestamptz not null default now());
create table if not exists public.stations_fails(t timestamptz not null default now());
delete from public.stations_auth; delete from public.stations_sessions; delete from public.stations_fails;
alter table public.stations_auth enable row level security;
alter table public.stations_sessions enable row level security;
alter table public.stations_fails enable row level security;
revoke all on public.stations_auth, public.stations_sessions, public.stations_fails from anon, authenticated;

create or replace function public.st_chk(tok uuid) returns void language plpgsql security definer set search_path=public as $$
begin if tok is null or not exists(select 1 from stations_sessions where token=tok and created_at>now()-interval '90 days') then raise exception 'auth' using errcode='28000'; end if; end $$;

create or replace function public.st_status() returns boolean language sql security definer set search_path=public as $$ select exists(select 1 from stations_auth) $$;

create or replace function public.st_setup(u text, p text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare tk uuid;
begin
  if exists(select 1 from stations_auth) then raise exception 'exists'; end if;
  if length(trim(coalesce(u,'')))<3 or length(coalesce(p,''))<6 then raise exception 'weak'; end if;
  insert into stations_auth(username,pass_hash) values(lower(trim(u)), crypt(p, gen_salt('bf')));
  insert into stations_sessions default values returning token into tk; return tk;
end $$;

create or replace function public.st_login(u text, p text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare tk uuid;
begin
  delete from stations_fails where stations_fails.t < now()-interval '1 day';
  if (select count(*) from stations_fails where stations_fails.t>now()-interval '15 minutes')>=10 then raise exception 'locked'; end if;
  if exists(select 1 from stations_auth where username=lower(trim(u)) and pass_hash=crypt(p, pass_hash)) then
    insert into stations_sessions default values returning token into tk; return tk; end if;
  insert into stations_fails default values; return null;
end $$;

create or replace function public.st_logout(tok uuid) returns void language sql security definer set search_path=public as $$ delete from stations_sessions where token=tok $$;

create or replace function public.st_passwd(tok uuid, oldp text, newp text) returns boolean language plpgsql security definer set search_path=public, extensions as $$
begin
  perform st_chk(tok);
  if length(coalesce(newp,''))<6 then raise exception 'weak'; end if;
  update stations_auth set pass_hash=crypt(newp, gen_salt('bf')) where pass_hash=crypt(oldp, pass_hash);
  if not found then return false; end if;
  delete from stations_sessions where token<>tok; return true;
end $$;

create or replace function public.st_get(tok uuid, pth text) returns jsonb language plpgsql security definer set search_path=public as $$
begin perform st_chk(tok); return (select data from stations_docs where path=pth); end $$;

create or replace function public.st_list(tok uuid, c text) returns jsonb language plpgsql security definer set search_path=public as $$
begin perform st_chk(tok);
  return coalesce((select jsonb_agg(jsonb_build_object('id',doc_id,'data',data) order by doc_id) from stations_docs where coll=c),'[]'::jsonb); end $$;

create or replace function public.st_put(tok uuid, pth text, c text, i text, d jsonb) returns void language plpgsql security definer set search_path=public as $$
begin perform st_chk(tok);
  insert into stations_docs(path,coll,doc_id,data,updated_at) values(pth,c,i,d,now())
  on conflict(path) do update set data=excluded.data, coll=excluded.coll, doc_id=excluded.doc_id, updated_at=now(); end $$;

create or replace function public.st_del(tok uuid, pth text) returns void language plpgsql security definer set search_path=public as $$
begin perform st_chk(tok); delete from stations_docs where path=pth; end $$;

revoke execute on function public.st_chk(uuid) from public, anon, authenticated;
grant execute on function public.st_status(), public.st_setup(text,text), public.st_login(text,text), public.st_logout(uuid),
  public.st_passwd(uuid,text,text), public.st_get(uuid,text), public.st_list(uuid,text), public.st_put(uuid,text,text,text,jsonb), public.st_del(uuid,text) to anon, authenticated;
select 'تم' as status, (select count(*) from public.stations_auth) as accounts;
