-- ===== محطاتي: نظام الاشتراكات متعدد المنشآت (المرحلة الأولى) =====
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.mh_plans(
  id text primary key, name text not null, max_stations int not null default 1,
  price_month numeric not null default 0, price_year numeric not null default 0,
  active boolean not null default true, sort int not null default 0, note text not null default '');
create table if not exists public.mh_orgs(
  id uuid primary key default gen_random_uuid(), name text not null,
  activity text not null default 'single', stations_req int not null default 1,
  phone text not null default '', email text not null default '', city text not null default '',
  plan_id text references public.mh_plans(id),
  status text not null default 'trial' check (status in ('trial','active','suspended')),
  trial_ends timestamptz not null default now()+interval '14 days', paid_until timestamptz,
  custom_month numeric, custom_year numeric, admin_note text not null default '',
  created_at timestamptz not null default now(), last_seen timestamptz);
create table if not exists public.mh_users(
  id uuid primary key default gen_random_uuid(), org_id uuid not null references public.mh_orgs(id) on delete cascade,
  username text not null unique, pass_hash text not null, role text not null default 'owner',
  created_at timestamptz not null default now());
create table if not exists public.mh_sessions(
  token uuid primary key default gen_random_uuid(), user_id uuid not null references public.mh_users(id) on delete cascade,
  created_at timestamptz not null default now());
create table if not exists public.mh_docs(
  org_id uuid not null references public.mh_orgs(id) on delete cascade, path text not null, coll text not null,
  doc_id text not null, data jsonb not null, updated_at timestamptz not null default now(), primary key(org_id,path));
create index if not exists mh_docs_coll on public.mh_docs(org_id,coll);
create table if not exists public.mh_coupons(
  code text primary key, kind text not null check (kind in ('percent','amount')), value numeric not null,
  valid_until date, max_uses int, used int not null default 0, active boolean not null default true, note text not null default '');
create table if not exists public.mh_payments(
  id uuid primary key default gen_random_uuid(), org_id uuid references public.mh_orgs(id) on delete cascade,
  amount numeric not null, months int not null, method text not null default 'تحويل بنكي', coupon text,
  note text not null default '', created_at timestamptz not null default now());
create table if not exists public.mh_admins(username text primary key, pass_hash text not null);
create table if not exists public.mh_admin_sessions(
  token uuid primary key default gen_random_uuid(), username text not null references public.mh_admins(username) on delete cascade,
  created_at timestamptz not null default now());
create table if not exists public.mh_fails(k text not null, t timestamptz not null default now());

do $$ declare t text; begin
  foreach t in array array['mh_plans','mh_orgs','mh_users','mh_sessions','mh_docs','mh_coupons','mh_payments','mh_admins','mh_admin_sessions','mh_fails'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;

-- الباقات الافتراضية (الأسعار قابلة للتعديل من لوحة المطوّر)
insert into public.mh_plans(id,name,max_stations,price_month,price_year,sort,note) values
 ('single','محطة واحدة',1,149,1490,1,'لمنشأة بمحطة وقود واحدة'),
 ('multi','عدة محطات',5,349,3490,2,'حتى 5 محطات'),
 ('enterprise','المؤسسات',1000,699,6990,3,'محطات بلا حد')
on conflict (id) do nothing;

-- ---------- أدوات داخلية ----------
create or replace function public.mh_throttle(key text, lim int, win interval) returns void language plpgsql security definer set search_path=public as $$
begin
  delete from mh_fails where mh_fails.t < now()-interval '1 day';
  if (select count(*) from mh_fails where k=key and mh_fails.t>now()-win)>=lim then raise exception 'locked'; end if;
end $$;

create or replace function public.mh_state(o public.mh_orgs) returns text language sql stable as $$
  select case when o.status='suspended' then 'suspended'
              when o.paid_until is not null and o.paid_until>now() then 'active'
              when o.trial_ends>now() then 'trial' else 'expired' end $$;

create or replace function public.mh_ctx(tok uuid) returns public.mh_users language plpgsql security definer set search_path=public as $$
declare u mh_users;
begin
  select mh_users.* into u from mh_sessions s join mh_users on mh_users.id=s.user_id
   where s.token=tok and s.created_at>now()-interval '60 days';
  if u.id is null then raise exception 'auth' using errcode='28000'; end if;
  return u;
end $$;

create or replace function public.mh_org_write(tok uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare u mh_users; o mh_orgs; st text;
begin
  u:=mh_ctx(tok); select * into o from mh_orgs where id=u.org_id; st:=mh_state(o);
  if st='suspended' then raise exception 'suspended'; end if;
  if st='expired' then raise exception 'expired'; end if;
  return o.id;
end $$;

create or replace function public.mh_org_read(tok uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare u mh_users; o mh_orgs;
begin
  u:=mh_ctx(tok); select * into o from mh_orgs where id=u.org_id;
  if mh_state(o)='suspended' then raise exception 'suspended'; end if;
  update mh_orgs set last_seen=now() where id=o.id and (last_seen is null or last_seen<now()-interval '10 minutes');
  return o.id;
end $$;

-- ---------- التسجيل والدخول ----------
create or replace function public.mh_signup(org_name text, activity text, stations int, phone text, u text, p text) returns uuid
language plpgsql security definer set search_path=public, extensions as $$
declare oid uuid; uid uuid; tk uuid; pl text; un text:=lower(trim(coalesce(u,'')));
begin
  perform mh_throttle('signup',30,interval '1 hour');
  if length(trim(coalesce(org_name,'')))<2 then raise exception 'org_name'; end if;
  if un !~ '^[a-z0-9_.؀-ۿ-]{3,30}$' then raise exception 'username'; end if;
  if length(coalesce(p,''))<8 then raise exception 'weak'; end if;
  if exists(select 1 from mh_users where username=un) then raise exception 'taken'; end if;
  pl:=case activity when 'multi' then 'multi' when 'enterprise' then 'enterprise' else 'single' end;
  insert into mh_orgs(name,activity,stations_req,phone,plan_id) values(trim(org_name),pl,greatest(1,coalesce(stations,1)),trim(coalesce(phone,'')),pl) returning id into oid;
  insert into mh_users(org_id,username,pass_hash) values(oid,un,crypt(p,gen_salt('bf'))) returning id into uid;
  insert into mh_fails(k) values('signup');
  insert into mh_sessions(user_id) values(uid) returning token into tk;
  return tk;
end $$;

create or replace function public.mh_login(u text, p text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare r mh_users; tk uuid; un text:=lower(trim(coalesce(u,'')));
begin
  perform mh_throttle('u:'||un,8,interval '15 minutes');
  select * into r from mh_users where username=un;
  if r.id is null or r.pass_hash<>crypt(coalesce(p,''),r.pass_hash) then insert into mh_fails(k) values('u:'||un); return null; end if;
  insert into mh_sessions(user_id) values(r.id) returning token into tk;
  update mh_orgs set last_seen=now() where id=r.org_id;
  return tk;
end $$;

create or replace function public.mh_logout(tok uuid) returns void language sql security definer set search_path=public as $$ delete from mh_sessions where token=tok $$;

create or replace function public.mh_passwd(tok uuid, oldp text, newp text) returns boolean language plpgsql security definer set search_path=public, extensions as $$
declare u mh_users;
begin
  u:=mh_ctx(tok);
  if length(coalesce(newp,''))<8 then raise exception 'weak'; end if;
  if u.pass_hash<>crypt(coalesce(oldp,''),u.pass_hash) then return false; end if;
  update mh_users set pass_hash=crypt(newp,gen_salt('bf')) where id=u.id;
  delete from mh_sessions where user_id=u.id and token<>tok; return true;
end $$;

create or replace function public.mh_plans_pub() returns jsonb language sql security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'max_stations',max_stations,'price_month',price_month,'price_year',price_year,'note',note) order by sort),'[]'::jsonb)
  from mh_plans where active $$;

create or replace function public.mh_me(tok uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare u mh_users; o mh_orgs; pl mh_plans; st text;
begin
  u:=mh_ctx(tok); select * into o from mh_orgs where id=u.org_id; select * into pl from mh_plans where id=o.plan_id; st:=mh_state(o);
  return jsonb_build_object('org',jsonb_build_object('id',o.id,'name',o.name,'activity',o.activity,'phone',o.phone,'created_at',o.created_at),
    'user',jsonb_build_object('username',u.username,'role',u.role),'state',st,'trial_ends',o.trial_ends,'paid_until',o.paid_until,
    'days_left',greatest(0,ceil(extract(epoch from (case when st='active' then o.paid_until else o.trial_ends end)-now())/86400))::int,
    'plan',case when pl.id is null then null else jsonb_build_object('id',pl.id,'name',pl.name,'max_stations',pl.max_stations,
      'price_month',coalesce(o.custom_month,pl.price_month),'price_year',coalesce(o.custom_year,pl.price_year)) end);
end $$;

create or replace function public.mh_quote(tok uuid, plan text, period text, coupon text) returns jsonb language plpgsql security definer set search_path=public as $$
declare u mh_users; o mh_orgs; pl mh_plans; c mh_coupons; base numeric; disc numeric:=0; msg text:='';
begin
  u:=mh_ctx(tok); select * into o from mh_orgs where id=u.org_id; select * into pl from mh_plans where id=plan and active;
  if pl.id is null then raise exception 'plan'; end if;
  base:=case when period='year' then coalesce(case when o.plan_id=pl.id then o.custom_year end,pl.price_year)
             else coalesce(case when o.plan_id=pl.id then o.custom_month end,pl.price_month) end;
  if coalesce(trim(coupon),'')<>'' then
    select * into c from mh_coupons where upper(code)=upper(trim(coupon));
    if c.code is null or not c.active then msg:='كود الخصم غير صحيح';
    elsif c.valid_until is not null and c.valid_until<current_date then msg:='انتهت صلاحية كود الخصم';
    elsif c.max_uses is not null and c.used>=c.max_uses then msg:='استُنفد كود الخصم';
    else disc:=least(base,case when c.kind='percent' then round(base*c.value/100,2) else c.value end); msg:='تم تطبيق الخصم'; end if;
  end if;
  return jsonb_build_object('plan',pl.name,'period',period,'base',base,'discount',disc,'total',base-disc,'msg',msg,'coupon_ok',disc>0);
end $$;

-- ---------- بيانات المنشأة (كل منشأة لا ترى إلا بياناتها) ----------
create or replace function public.mh_get(tok uuid, pth text) returns jsonb language plpgsql security definer set search_path=public as $$
declare oid uuid; begin oid:=mh_org_read(tok); return (select data from mh_docs where org_id=oid and path=pth); end $$;

create or replace function public.mh_list(tok uuid, c text) returns jsonb language plpgsql security definer set search_path=public as $$
declare oid uuid; begin oid:=mh_org_read(tok);
  return coalesce((select jsonb_agg(jsonb_build_object('id',doc_id,'data',data) order by doc_id) from mh_docs where org_id=oid and coll=c),'[]'::jsonb); end $$;

create or replace function public.mh_put(tok uuid, pth text, c text, i text, d jsonb) returns void language plpgsql security definer set search_path=public as $$
declare oid uuid; mx int; n int;
begin
  oid:=mh_org_write(tok);
  if pth='app/config' then
    select coalesce(p.max_stations,1) into mx from mh_orgs o left join mh_plans p on p.id=o.plan_id where o.id=oid;
    select count(*) into n from jsonb_array_elements(coalesce(d->'stations','[]'::jsonb)) s where coalesce(s->>'active','1')<>'0';
    if n>mx then raise exception 'limit:%',mx; end if;
  end if;
  if octet_length(d::text)>5000000 then raise exception 'too large'; end if;
  insert into mh_docs(org_id,path,coll,doc_id,data,updated_at) values(oid,pth,c,i,d,now())
  on conflict(org_id,path) do update set data=excluded.data, coll=excluded.coll, doc_id=excluded.doc_id, updated_at=now();
end $$;

create or replace function public.mh_del(tok uuid, pth text) returns void language plpgsql security definer set search_path=public as $$
declare oid uuid; begin oid:=mh_org_write(tok); delete from mh_docs where org_id=oid and path=pth; end $$;

-- ---------- لوحة المطوّر ----------
create or replace function public.mh_admin_status() returns boolean language sql security definer set search_path=public as $$ select exists(select 1 from mh_admins) $$;

create or replace function public.mh_admin_setup(u text, p text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare tk uuid; begin
  if exists(select 1 from mh_admins) then raise exception 'exists'; end if;
  if length(trim(coalesce(u,'')))<3 or length(coalesce(p,''))<10 then raise exception 'weak'; end if;
  insert into mh_admins values(lower(trim(u)),crypt(p,gen_salt('bf')));
  insert into mh_admin_sessions(username) values(lower(trim(u))) returning token into tk; return tk;
end $$;

create or replace function public.mh_admin_login(u text, p text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare a mh_admins; tk uuid; begin
  perform mh_throttle('admin',6,interval '30 minutes');
  select * into a from mh_admins where username=lower(trim(coalesce(u,'')));
  if a.username is null or a.pass_hash<>crypt(coalesce(p,''),a.pass_hash) then insert into mh_fails(k) values('admin'); return null; end if;
  insert into mh_admin_sessions(username) values(a.username) returning token into tk; return tk;
end $$;

create or replace function public.mh_adm(tok uuid) returns text language plpgsql security definer set search_path=public as $$
declare un text; begin
  select username into un from mh_admin_sessions where token=tok and created_at>now()-interval '12 hours';
  if un is null then raise exception 'auth' using errcode='28000'; end if; return un;
end $$;

create or replace function public.adm_logout(tok uuid) returns void language sql security definer set search_path=public as $$ delete from mh_admin_sessions where token=tok $$;

create or replace function public.adm_passwd(tok uuid, oldp text, newp text) returns boolean language plpgsql security definer set search_path=public, extensions as $$
declare un text; begin un:=mh_adm(tok);
  if length(coalesce(newp,''))<10 then raise exception 'weak'; end if;
  update mh_admins set pass_hash=crypt(newp,gen_salt('bf')) where username=un and pass_hash=crypt(coalesce(oldp,''),pass_hash);
  if not found then return false; end if; delete from mh_admin_sessions where username=un and token<>tok; return true; end $$;

create or replace function public.adm_dashboard(tok uuid) returns jsonb language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok);
  return jsonb_build_object(
   'orgs',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'activity',o.activity,'phone',o.phone,'plan_id',o.plan_id,'status',o.status,'state',mh_state(o),
      'trial_ends',o.trial_ends,'paid_until',o.paid_until,'custom_month',o.custom_month,'custom_year',o.custom_year,'admin_note',o.admin_note,'created_at',o.created_at,'last_seen',o.last_seen,
      'users',(select jsonb_agg(jsonb_build_object('id',u.id,'username',u.username,'role',u.role)) from mh_users u where u.org_id=o.id),
      'docs',(select count(*) from mh_docs d where d.org_id=o.id),
      'paid_total',(select coalesce(sum(amount),0) from mh_payments p where p.org_id=o.id)) order by o.created_at desc) from mh_orgs o),'[]'::jsonb),
   'plans',coalesce((select jsonb_agg(to_jsonb(p) order by p.sort) from mh_plans p),'[]'::jsonb),
   'coupons',coalesce((select jsonb_agg(to_jsonb(c) order by c.code) from mh_coupons c),'[]'::jsonb),
   'payments',coalesce((select jsonb_agg(to_jsonb(x)) from (select p.*,o.name org_name from mh_payments p left join mh_orgs o on o.id=p.org_id order by p.created_at desc limit 300) x),'[]'::jsonb),
   'stats',(select jsonb_build_object('total',count(*),'trial',count(*) filter (where mh_state(o)='trial'),'active',count(*) filter (where mh_state(o)='active'),
      'expired',count(*) filter (where mh_state(o)='expired'),'suspended',count(*) filter (where mh_state(o)='suspended'),
      'revenue_month',(select coalesce(sum(amount),0) from mh_payments where created_at>=date_trunc('month',now())),
      'revenue_total',(select coalesce(sum(amount),0) from mh_payments)) from mh_orgs o));
end $$;

create or replace function public.adm_org_save(tok uuid, oid uuid, p jsonb) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok);
  update mh_orgs set
    name=case when p ? 'name' then coalesce(nullif(trim(p->>'name'),''),name) else name end,
    phone=case when p ? 'phone' then coalesce(p->>'phone','') else phone end,
    status=case when p ? 'status' then p->>'status' else status end,
    plan_id=case when p ? 'plan_id' then p->>'plan_id' else plan_id end,
    trial_ends=case when p ? 'trial_ends' then (p->>'trial_ends')::timestamptz else trial_ends end,
    paid_until=case when p ? 'paid_until' then nullif(p->>'paid_until','')::timestamptz else paid_until end,
    custom_month=case when p ? 'custom_month' then nullif(p->>'custom_month','')::numeric else custom_month end,
    custom_year=case when p ? 'custom_year' then nullif(p->>'custom_year','')::numeric else custom_year end,
    admin_note=case when p ? 'admin_note' then coalesce(p->>'admin_note','') else admin_note end
  where id=oid;
end $$;

create or replace function public.adm_org_delete(tok uuid, oid uuid, confirm_name text) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok);
  delete from mh_orgs where id=oid and name=confirm_name; if not found then raise exception 'confirm'; end if; end $$;

create or replace function public.adm_user_setpass(tok uuid, uid uuid, newp text) returns void language plpgsql security definer set search_path=public, extensions as $$
begin perform mh_adm(tok);
  if length(coalesce(newp,''))<8 then raise exception 'weak'; end if;
  update mh_users set pass_hash=crypt(newp,gen_salt('bf')) where id=uid; delete from mh_sessions where user_id=uid; end $$;

create or replace function public.adm_payment_add(tok uuid, oid uuid, amount numeric, months int, method text, coupon text, note text) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok);
  if coalesce(months,0)<1 then raise exception 'months'; end if;
  insert into mh_payments(org_id,amount,months,method,coupon,note) values(oid,coalesce(amount,0),months,coalesce(nullif(method,''),'تحويل بنكي'),nullif(trim(coalesce(coupon,'')),''),coalesce(note,''));
  update mh_orgs set paid_until=greatest(coalesce(paid_until,now()),now())+make_interval(months=>months), status=case when status='suspended' then 'active' else 'active' end where id=oid;
  if nullif(trim(coalesce(coupon,'')),'') is not null then update mh_coupons set used=used+1 where upper(code)=upper(trim(coupon)); end if;
end $$;

create or replace function public.adm_payment_del(tok uuid, pid uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok); delete from mh_payments where id=pid; end $$;

create or replace function public.adm_plan_save(tok uuid, p jsonb) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok);
  insert into mh_plans(id,name,max_stations,price_month,price_year,active,sort,note)
  values(p->>'id',p->>'name',coalesce((p->>'max_stations')::int,1),coalesce((p->>'price_month')::numeric,0),coalesce((p->>'price_year')::numeric,0),coalesce((p->>'active')::boolean,true),coalesce((p->>'sort')::int,0),coalesce(p->>'note',''))
  on conflict(id) do update set name=excluded.name,max_stations=excluded.max_stations,price_month=excluded.price_month,price_year=excluded.price_year,active=excluded.active,sort=excluded.sort,note=excluded.note;
end $$;

create or replace function public.adm_coupon_save(tok uuid, p jsonb) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok);
  insert into mh_coupons(code,kind,value,valid_until,max_uses,active,note)
  values(upper(trim(p->>'code')),p->>'kind',(p->>'value')::numeric,nullif(p->>'valid_until','')::date,nullif(p->>'max_uses','')::int,coalesce((p->>'active')::boolean,true),coalesce(p->>'note',''))
  on conflict(code) do update set kind=excluded.kind,value=excluded.value,valid_until=excluded.valid_until,max_uses=excluded.max_uses,active=excluded.active,note=excluded.note;
end $$;

create or replace function public.adm_coupon_del(tok uuid, c text) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok); delete from mh_coupons where code=c; end $$;

-- ---------- الصلاحيات: لا يُسمح إلا بهذه الدوال ----------
do $$ declare f text; begin
  foreach f in array array['mh_throttle(text,int,interval)','mh_ctx(uuid)','mh_org_write(uuid)','mh_org_read(uuid)','mh_adm(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['mh_signup(text,text,int,text,text,text)','mh_login(text,text)','mh_logout(uuid)','mh_passwd(uuid,text,text)','mh_plans_pub()','mh_me(uuid)',
    'mh_quote(uuid,text,text,text)','mh_get(uuid,text)','mh_list(uuid,text)','mh_put(uuid,text,text,text,jsonb)','mh_del(uuid,text)',
    'mh_admin_status()','mh_admin_setup(text,text)','mh_admin_login(text,text)','adm_logout(uuid)','adm_passwd(uuid,text,text)','adm_dashboard(uuid)',
    'adm_org_save(uuid,uuid,jsonb)','adm_org_delete(uuid,uuid,text)','adm_user_setpass(uuid,uuid,text)','adm_payment_add(uuid,uuid,numeric,int,text,text,text)',
    'adm_payment_del(uuid,uuid)','adm_plan_save(uuid,jsonb)','adm_coupon_save(uuid,jsonb)','adm_coupon_del(uuid,text)'] loop
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop; end $$;

-- ---------- نقل حسابك الحالي وبياناتك كما هي ----------
do $$ declare a record; oid uuid; begin
  if to_regclass('public.stations_auth') is null then return; end if;
  select * into a from public.stations_auth limit 1;
  if a.username is null or exists(select 1 from public.mh_users where username=a.username) then return; end if;
  insert into public.mh_orgs(name,activity,plan_id,status,paid_until,admin_note)
    values('شركة البحيرة العربية','enterprise','enterprise','active',now()+interval '100 years','حساب المالك — منقول من النسخة السابقة') returning id into oid;
  insert into public.mh_users(org_id,username,pass_hash,role) values(oid,a.username,a.pass_hash,'owner');
  insert into public.mh_docs(org_id,path,coll,doc_id,data,updated_at) select oid,path,coll,doc_id,data,updated_at from public.stations_docs;
end $$;

select (select count(*) from public.mh_orgs) as orgs, (select count(*) from public.mh_users) as users, (select count(*) from public.mh_docs) as docs, (select count(*) from public.mh_plans) as plans;
