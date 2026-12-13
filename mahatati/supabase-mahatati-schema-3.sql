-- ===== محطاتي — تحديث 3: حسابات الموظفين والأدوار على الخادم =====
-- الأدوار: owner (مالك) · accountant (محاسب) · station (عامل محطة: اليوميات فقط) · viewer (عرض فقط)
alter table public.mh_users add column if not exists display_name text not null default '';
alter table public.mh_users add column if not exists active boolean not null default true;
do $$ begin
  alter table public.mh_users add constraint mh_users_role_chk check (role in ('owner','accountant','station','viewer'));
exception when duplicate_object then null; end $$;

-- الدخول: الحساب الموقوف لا يدخل
create or replace function public.mh_login(u text, p text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare r mh_users; tk uuid; un text:=lower(trim(coalesce(u,'')));
begin
  perform mh_throttle('u:'||un,8,interval '15 minutes');
  select * into r from mh_users where username=un;
  if r.id is null or r.pass_hash<>crypt(coalesce(p,''),r.pass_hash) then insert into mh_fails(k) values('u:'||un); return null; end if;
  if not r.active then raise exception 'inactive'; end if;
  insert into mh_sessions(user_id) values(r.id) returning token into tk;
  update mh_orgs set last_seen=now() where id=r.org_id;
  return tk;
end $$;

-- الجلسة: الحساب الموقوف تنتهي جلساته فوراً
create or replace function public.mh_ctx(tok uuid) returns public.mh_users language plpgsql security definer set search_path=public as $$
declare u mh_users;
begin
  select mh_users.* into u from mh_sessions s join mh_users on mh_users.id=s.user_id
   where s.token=tok and s.created_at>now()-interval '60 days' and mh_users.active;
  if u.id is null then raise exception 'auth' using errcode='28000'; end if;
  return u;
end $$;

create or replace function public.mh_owner(tok uuid) returns public.mh_users language plpgsql security definer set search_path=public as $$
declare u mh_users; begin u:=mh_ctx(tok); if u.role<>'owner' then raise exception 'forbidden'; end if; return u; end $$;

-- صلاحية الكتابة حسب الدور (تُفحص في كل حفظ وحذف)
create or replace function public.mh_can_write(u public.mh_users, c text) returns void language plpgsql immutable as $$
begin
  if u.role='viewer' then raise exception 'readonly'; end if;
  if u.role='station' and c<>'months' then raise exception 'forbidden'; end if;
end $$;

create or replace function public.mh_put2(tok uuid, pth text, c text, i text, d jsonb, expect int) returns int language plpgsql security definer set search_path=public as $$
declare u mh_users; oid uuid; mx int; n int; cur int; ob int; nv int; nb int;
begin
  u:=mh_ctx(tok); oid:=mh_org_write(tok); perform mh_can_write(u,c);
  if pth='app/config' then
    select coalesce(p.max_stations,1) into mx from mh_orgs o left join mh_plans p on p.id=o.plan_id where o.id=oid;
    select count(*) into n from jsonb_array_elements(coalesce(d->'stations','[]'::jsonb)) s where coalesce(s->>'active','1')<>'0';
    if n>mx then raise exception 'limit:%',mx; end if;
  end if;
  nb:=octet_length(d::text);
  if nb>5000000 then raise exception 'too large'; end if;
  select ver, octet_length(data::text) into cur, ob from mh_docs where org_id=oid and path=pth for update;
  if expect is not null and cur is not null and cur<>expect then raise exception 'conflict:%',cur; end if;
  insert into mh_docs(org_id,path,coll,doc_id,data,updated_at,ver) values(oid,pth,c,i,d,now(),1)
  on conflict(org_id,path) do update set data=excluded.data, coll=excluded.coll, doc_id=excluded.doc_id, updated_at=now(), ver=mh_docs.ver+1
  returning ver into nv;
  insert into mh_audit(org_id,user_id,username,action,path,old_ver,new_ver,old_bytes,new_bytes) values(oid,u.id,u.username,case when cur is null then 'create' else 'update' end,pth,cur,nv,ob,nb);
  return nv;
end $$;

create or replace function public.mh_del2(tok uuid, pth text, expect int) returns void language plpgsql security definer set search_path=public as $$
declare u mh_users; oid uuid; cur int; ob int;
begin
  u:=mh_ctx(tok); oid:=mh_org_write(tok); perform mh_can_write(u,split_part(pth,'/',1));
  select ver, octet_length(data::text) into cur, ob from mh_docs where org_id=oid and path=pth for update;
  if cur is null then return; end if;
  if expect is not null and cur<>expect then raise exception 'conflict:%',cur; end if;
  delete from mh_docs where org_id=oid and path=pth;
  insert into mh_audit(org_id,user_id,username,action,path,old_ver,old_bytes) values(oid,u.id,u.username,'delete',pth,cur,ob);
end $$;

-- بيانات الحساب: تشمل الدور والاسم
create or replace function public.mh_me(tok uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare u mh_users; o mh_orgs; pl mh_plans; st text;
begin
  u:=mh_ctx(tok); select * into o from mh_orgs where id=u.org_id; select * into pl from mh_plans where id=o.plan_id; st:=mh_state(o);
  return jsonb_build_object('org',jsonb_build_object('id',o.id,'name',o.name,'activity',o.activity,'phone',o.phone,'created_at',o.created_at),
    'user',jsonb_build_object('id',u.id,'username',u.username,'role',u.role,'display_name',u.display_name),'state',st,'trial_ends',o.trial_ends,'paid_until',o.paid_until,
    'days_left',greatest(0,ceil(extract(epoch from (case when st='active' then o.paid_until else o.trial_ends end)-now())/86400))::int,
    'plan',case when pl.id is null then null else jsonb_build_object('id',pl.id,'name',pl.name,'max_stations',pl.max_stations,
      'price_month',coalesce(o.custom_month,pl.price_month),'price_year',coalesce(o.custom_year,pl.price_year)) end);
end $$;

-- إدارة المستخدمين (للمالك فقط)
create or replace function public.mh_users_list(tok uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare u mh_users; begin u:=mh_owner(tok);
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'username',x.username,'display_name',x.display_name,'role',x.role,'active',x.active,'created_at',x.created_at,
    'last_login',(select max(s.created_at) from mh_sessions s where s.user_id=x.id),'me',x.id=u.id) order by x.created_at) from mh_users x where x.org_id=u.org_id),'[]'::jsonb); end $$;

create or replace function public.mh_user_add(tok uuid, uname text, p text, r text, dname text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare u mh_users; un text:=lower(trim(coalesce(uname,''))); nid uuid;
begin
  u:=mh_owner(tok);
  if un !~ '^[a-z0-9_.؀-ۿ-]{3,30}$' then raise exception 'username'; end if;
  if length(coalesce(p,''))<8 then raise exception 'weak'; end if;
  if r not in ('owner','accountant','station','viewer') then raise exception 'role'; end if;
  if exists(select 1 from mh_users where username=un) then raise exception 'taken'; end if;
  if (select count(*) from mh_users where org_id=u.org_id)>=50 then raise exception 'users_limit'; end if;
  insert into mh_users(org_id,username,pass_hash,role,display_name) values(u.org_id,un,crypt(p,gen_salt('bf')),r,trim(coalesce(dname,''))) returning id into nid;
  insert into mh_audit(org_id,user_id,username,action,path) values(u.org_id,u.id,u.username,'user_add','users/'||un||':'||r);
  return nid;
end $$;

create or replace function public.mh_user_update(tok uuid, uid uuid, r text, act boolean, dname text) returns void language plpgsql security definer set search_path=public as $$
declare u mh_users; t mh_users;
begin
  u:=mh_owner(tok); select * into t from mh_users where id=uid and org_id=u.org_id;
  if t.id is null then raise exception 'not_found'; end if;
  if r is not null and r not in ('owner','accountant','station','viewer') then raise exception 'role'; end if;
  if t.id=u.id and ((r is not null and r<>'owner') or act=false) then raise exception 'self'; end if;
  update mh_users set role=coalesce(r,role), active=coalesce(act,active), display_name=coalesce(trim(dname),display_name) where id=uid;
  if act=false then delete from mh_sessions where user_id=uid; end if;
  insert into mh_audit(org_id,user_id,username,action,path) values(u.org_id,u.id,u.username,'user_update','users/'||t.username||':'||coalesce(r,t.role)||case when act=false then ':off' when act then ':on' else '' end);
end $$;

create or replace function public.mh_user_setpass(tok uuid, uid uuid, newp text) returns void language plpgsql security definer set search_path=public, extensions as $$
declare u mh_users; t mh_users;
begin
  u:=mh_owner(tok); select * into t from mh_users where id=uid and org_id=u.org_id;
  if t.id is null then raise exception 'not_found'; end if;
  if length(coalesce(newp,''))<8 then raise exception 'weak'; end if;
  update mh_users set pass_hash=crypt(newp,gen_salt('bf')) where id=uid;
  delete from mh_sessions where user_id=uid and (uid<>u.id);
  insert into mh_audit(org_id,user_id,username,action,path) values(u.org_id,u.id,u.username,'user_pass','users/'||t.username);
end $$;

do $$ declare f text; begin
  foreach f in array array['mh_owner(uuid)','mh_can_write(public.mh_users,text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['mh_users_list(uuid)','mh_user_add(uuid,text,text,text,text)','mh_user_update(uuid,uuid,text,boolean,text)','mh_user_setpass(uuid,uuid,text)'] loop
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop; end $$;

select (select count(*) from public.mh_users) as users, (select count(*) from public.mh_users where role='owner') as owners,
  (select count(*) from pg_proc where proname in ('mh_users_list','mh_user_add','mh_user_update','mh_user_setpass','mh_owner','mh_can_write')) as funcs;
