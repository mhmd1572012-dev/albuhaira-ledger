-- ===== محطاتي — تحديث 2: منع ضياع البيانات + سجل تدقيق على الخادم + تصدير كامل =====
alter table public.mh_docs add column if not exists ver int not null default 1;

create table if not exists public.mh_audit(
  id bigint generated always as identity primary key,
  org_id uuid not null references public.mh_orgs(id) on delete cascade,
  user_id uuid, username text, at timestamptz not null default now(),
  action text not null, path text not null,
  old_ver int, new_ver int, old_bytes int, new_bytes int);
create index if not exists mh_audit_org on public.mh_audit(org_id, at desc);
alter table public.mh_audit enable row level security;
revoke all on public.mh_audit from anon, authenticated;

-- قراءة مع رقم الإصدار
create or replace function public.mh_get2(tok uuid, pth text) returns jsonb language plpgsql security definer set search_path=public as $$
declare oid uuid; r record; begin oid:=mh_org_read(tok);
  select data, ver into r from mh_docs where org_id=oid and path=pth;
  if not found then return jsonb_build_object('data',null,'ver',null); end if;
  return jsonb_build_object('data',r.data,'ver',r.ver); end $$;

create or replace function public.mh_list2(tok uuid, c text) returns jsonb language plpgsql security definer set search_path=public as $$
declare oid uuid; begin oid:=mh_org_read(tok);
  return coalesce((select jsonb_agg(jsonb_build_object('id',doc_id,'data',data,'ver',ver) order by doc_id) from mh_docs where org_id=oid and coll=c),'[]'::jsonb); end $$;

-- حفظ مشروط: يُرفض إذا عدّل جهاز آخر المستند بعد آخر قراءة (expect = آخر إصدار رآه هذا الجهاز)
create or replace function public.mh_put2(tok uuid, pth text, c text, i text, d jsonb, expect int) returns int language plpgsql security definer set search_path=public as $$
declare u mh_users; oid uuid; mx int; n int; cur int; ob int; nv int; nb int;
begin
  u:=mh_ctx(tok); oid:=mh_org_write(tok);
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
  u:=mh_ctx(tok); oid:=mh_org_write(tok);
  select ver, octet_length(data::text) into cur, ob from mh_docs where org_id=oid and path=pth for update;
  if cur is null then return; end if;
  if expect is not null and cur<>expect then raise exception 'conflict:%',cur; end if;
  delete from mh_docs where org_id=oid and path=pth;
  insert into mh_audit(org_id,user_id,username,action,path,old_ver,old_bytes) values(oid,u.id,u.username,'delete',pth,cur,ob);
end $$;

-- الدوال القديمة تمر عبر الجديدة حتى تُسجَّل في سجل التدقيق
create or replace function public.mh_put(tok uuid, pth text, c text, i text, d jsonb) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_put2(tok,pth,c,i,d,null); end $$;
create or replace function public.mh_del(tok uuid, pth text) returns void language plpgsql security definer set search_path=public as $$
begin perform mh_del2(tok,pth,null); end $$;

-- سجل العمليات للمنشأة (للقراءة فقط — لا توجد أي دالة لتعديله أو حذفه)
create or replace function public.mh_audit_list(tok uuid, lim int) returns jsonb language plpgsql security definer set search_path=public as $$
declare oid uuid; begin oid:=mh_org_read(tok);
  return coalesce((select jsonb_agg(to_jsonb(x)) from (select at,username,action,path,old_ver,new_ver,old_bytes,new_bytes from mh_audit where org_id=oid order by at desc limit least(greatest(coalesce(lim,100),1),500)) x),'[]'::jsonb); end $$;

-- تصدير كامل لبيانات المنشأة (متاح حتى بعد انتهاء الاشتراك)
create or replace function public.mh_export(tok uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare oid uuid; o mh_orgs; begin oid:=mh_org_read(tok); select * into o from mh_orgs where id=oid;
  return jsonb_build_object('format','mahatati-export-v1','exported_at',now(),'org',jsonb_build_object('id',o.id,'name',o.name),
    'docs',coalesce((select jsonb_agg(jsonb_build_object('path',path,'coll',coll,'id',doc_id,'ver',ver,'updated_at',updated_at,'data',data) order by path) from mh_docs where org_id=oid),'[]'::jsonb)); end $$;

-- سجل التدقيق في لوحة المطوّر (عدد العمليات وآخر نشاط لكل منشأة)
create or replace function public.adm_audit(tok uuid, oid uuid, lim int) returns jsonb language plpgsql security definer set search_path=public as $$
begin perform mh_adm(tok);
  return coalesce((select jsonb_agg(to_jsonb(x)) from (select at,username,action,path,old_ver,new_ver,old_bytes,new_bytes from mh_audit where org_id=oid order by at desc limit least(greatest(coalesce(lim,100),1),500)) x),'[]'::jsonb); end $$;

do $$ declare f text; begin
  foreach f in array array['mh_get2(uuid,text)','mh_list2(uuid,text)','mh_put2(uuid,text,text,text,jsonb,int)','mh_del2(uuid,text,int)','mh_audit_list(uuid,int)','mh_export(uuid)','adm_audit(uuid,uuid,int)'] loop
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop; end $$;

select (select count(*) from public.mh_docs) as docs, (select count(*) from public.mh_audit) as audit_rows,
  (select count(*) from pg_proc where proname in ('mh_get2','mh_list2','mh_put2','mh_del2','mh_audit_list','mh_export','adm_audit')) as new_funcs;
