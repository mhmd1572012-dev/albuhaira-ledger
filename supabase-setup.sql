-- قاعدة بيانات دفتر قيود البحيرة (السحابي)
-- كل مستخدم يرى ويعدّل بياناته فقط (Row Level Security)

create table if not exists public.buhaira_kv (
  owner      uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  key        text        not null,
  value      text        not null,
  device     text,
  updated_at timestamptz not null default now(),
  primary key (owner, key)
);

create index if not exists buhaira_kv_owner_updated on public.buhaira_kv (owner, updated_at);

create or replace function public.buhaira_kv_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists buhaira_kv_touch on public.buhaira_kv;
create trigger buhaira_kv_touch before insert or update on public.buhaira_kv
for each row execute function public.buhaira_kv_touch();

alter table public.buhaira_kv enable row level security;

drop policy if exists "own rows select" on public.buhaira_kv;
drop policy if exists "own rows insert" on public.buhaira_kv;
drop policy if exists "own rows update" on public.buhaira_kv;
drop policy if exists "own rows delete" on public.buhaira_kv;
create policy "own rows select" on public.buhaira_kv for select to authenticated using (owner = (select auth.uid()));
create policy "own rows insert" on public.buhaira_kv for insert to authenticated with check (owner = (select auth.uid()));
create policy "own rows update" on public.buhaira_kv for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own rows delete" on public.buhaira_kv for delete to authenticated using (owner = (select auth.uid()));

revoke all on public.buhaira_kv from anon;
grant select, insert, update, delete on public.buhaira_kv to authenticated;
