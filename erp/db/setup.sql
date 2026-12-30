-- ============================================================================
-- البحيرة ERP: قاعدة البيانات (Supabase / PostgreSQL 15+)
-- يُلصق الملف كاملاً في SQL Editor ثم Run. تشغيله مرة أخرى آمن ولا يحذف بيانات.
--
-- المبدأ: لا يصل المتصفح إلى أي جدول مباشرة. كل قراءة وكتابة عبر دالة تتحقق من المستخدم
-- وصلاحيته، وقواعد المحاسبة (التوازن، الإقفال، منع تعديل المرحّل) مفروضة هنا.
-- ============================================================================
create schema if not exists app;

-- ---------------------------------------------------------------- الجداول
create table if not exists public.companies(
  id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0),
  vat_no text check(vat_no is null or vat_no ~ '^3[0-9]{13}3$'), cr_no text, phone text,
  address jsonb not null default '{}', settings jsonb not null default '{}',
  locked_until date, created_at timestamptz not null default now());

create table if not exists public.memberships(
  company_id uuid not null references public.companies on delete cascade, user_id uuid not null references auth.users on delete cascade,
  role text not null check(role in('owner','accountant','entry','viewer')), active boolean not null default true, name text,
  created_at timestamptz not null default now(), primary key(company_id,user_id));
create index if not exists memberships_user on public.memberships(user_id);

create table if not exists public.invites(
  company_id uuid not null references public.companies on delete cascade, email text not null check(email=lower(email)),
  role text not null check(role in('owner','accountant','entry','viewer')), name text, created_by uuid, created_at timestamptz not null default now(), primary key(company_id,email));

create table if not exists public.accounts(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  code text not null, name text not null check(length(trim(name))>0),
  type text not null check(type in('asset','liability','equity','revenue','cogs','expense')),
  role text check(role in('cash','bank','receivable','payable','inventory','vat_in','vat_out','vat_due','retained','opening','sales','cogs','purchases','stock_diff','fixed_asset','acc_dep','depreciation')),
  is_group boolean not null default false, parent_id uuid references public.accounts, active boolean not null default true,
  created_at timestamptz not null default now(), unique(company_id,code));
create unique index if not exists accounts_role on public.accounts(company_id,role) where role is not null and role not in('cash','bank','fixed_asset');

create table if not exists public.partners(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  kind text not null check(kind in('customer','supplier','both')), name text not null check(length(trim(name))>0),
  vat_no text check(vat_no is null or vat_no ~ '^3[0-9]{13}3$'), cr_no text, phone text, email text, address jsonb not null default '{}',
  credit_limit numeric(18,2) check(credit_limit>=0), terms_days int not null default 30 check(terms_days between 0 and 3650),
  active boolean not null default true, created_at timestamptz not null default now());
create unique index if not exists partners_name on public.partners(company_id,lower(trim(name)));

create table if not exists public.cost_centers(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  code text not null, name text not null, active boolean not null default true, unique(company_id,code));

create table if not exists public.tax_codes(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  code text not null, name text not null, category text not null check(category in('S','Z','E','O')), rate numeric(5,2) not null check(rate between 0 and 100),
  reason_code text, reason text, active boolean not null default true, unique(company_id,code), check(category='S' or rate=0));

create table if not exists public.products(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  code text not null, name text not null, unit text not null default 'وحدة', track boolean not null default false,
  sale_price numeric(18,6), buy_price numeric(18,6), tax_code_id uuid references public.tax_codes,
  income_account uuid references public.accounts, expense_account uuid references public.accounts,
  qty numeric(18,4) not null default 0, value numeric(18,2) not null default 0,
  active boolean not null default true, created_at timestamptz not null default now(), unique(company_id,code));
create table if not exists public.product_prices(
  product_id uuid not null references public.products on delete cascade, partner_id uuid not null references public.partners on delete cascade,
  company_id uuid not null, price numeric(18,6) not null check(price>=0), primary key(product_id,partner_id));

create table if not exists public.sequences(
  company_id uuid not null references public.companies on delete cascade, kind text not null, year int not null, next bigint not null default 1, primary key(company_id,kind,year));

create table if not exists public.journal_entries(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  no text, date date not null, kind text not null default 'manual' check(kind in('manual','opening','closing','reversal','invoice','payment','stock','recurring','depreciation','bank','import')),
  status text not null default 'draft' check(status in('draft','posted')), memo text not null default '',
  source_id uuid, reversal_of uuid references public.journal_entries, reversed_by uuid references public.journal_entries, auto_reverse date,
  client_key uuid, version int not null default 1,
  created_by uuid, created_at timestamptz not null default now(), posted_by uuid, posted_at timestamptz,
  unique(company_id,no), unique(company_id,client_key), check(status='draft' or no is not null));
create index if not exists je_list on public.journal_entries(company_id,date desc,id);
create unique index if not exists je_one_reversal on public.journal_entries(reversal_of) where reversal_of is not null;

create table if not exists public.journal_lines(
  id bigint generated always as identity primary key, entry_id uuid not null references public.journal_entries on delete cascade,
  company_id uuid not null, line_no int not null, date date not null, posted boolean not null default false,
  account_id uuid not null references public.accounts, partner_id uuid references public.partners, cost_center_id uuid references public.cost_centers,
  debit numeric(18,2) not null default 0 check(debit>=0), credit numeric(18,2) not null default 0 check(credit>=0),
  memo text not null default '', bank_line_id bigint, check(debit=0 or credit=0), check(debit+credit>0));
create index if not exists jl_entry on public.journal_lines(entry_id);
create index if not exists jl_acc on public.journal_lines(company_id,account_id,date) include(debit,credit) where posted;
create index if not exists jl_partner on public.journal_lines(company_id,partner_id,date) include(account_id,debit,credit) where posted and partner_id is not null;

create table if not exists public.invoices(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  kind text not null check(kind in('sale','sale_credit','sale_debit','purchase','purchase_credit','purchase_debit')),
  no text, ext_no text, date date not null, due_date date, supply_date date, partner_id uuid not null references public.partners,
  status text not null default 'draft' check(status in('draft','posted')), net numeric(18,2) not null default 0, vat numeric(18,2) not null default 0, total numeric(18,2) not null default 0,
  orig_id uuid references public.invoices, orig_ref text, reason text, notes text, meta jsonb not null default '{}', cash_account_id uuid references public.accounts,
  entry_id uuid references public.journal_entries, uuid uuid not null default gen_random_uuid(), icv bigint, issued_at timestamptz, prev_hash text, hash text,
  zatca_status text not null default 'none' check(zatca_status in('none','pending','reported','cleared','rejected')), zatca jsonb,
  client_key uuid, version int not null default 1, created_by uuid, created_at timestamptz not null default now(), posted_by uuid, posted_at timestamptz,
  unique(company_id,no), unique(company_id,client_key), unique(company_id,icv));
create index if not exists inv_list on public.invoices(company_id,kind,date desc);
create index if not exists inv_partner on public.invoices(company_id,partner_id) where status='posted';
create index if not exists inv_orig on public.invoices(orig_id) where orig_id is not null;
create unique index if not exists inv_ext on public.invoices(company_id,partner_id,ext_no) where kind='purchase' and status='posted' and ext_no is not null;

create table if not exists public.invoice_lines(
  id bigint generated always as identity primary key, invoice_id uuid not null references public.invoices on delete cascade, line_no int not null,
  product_id uuid references public.products, name text not null check(length(trim(name))>0), unit text, qty numeric(18,4) not null check(qty>0), price numeric(18,6) not null check(price>=0), discount numeric(18,2) not null default 0 check(discount>=0),
  tax_code_id uuid not null references public.tax_codes, rate numeric(5,2) not null, net numeric(18,2) not null check(net>=0), vat numeric(18,2) not null,
  account_id uuid references public.accounts, cost_center_id uuid references public.cost_centers, cost numeric(18,2));
create index if not exists il_inv on public.invoice_lines(invoice_id);

create table if not exists public.payments(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade,
  kind text not null check(kind in('receipt','payment')), no text not null, date date not null, partner_id uuid not null references public.partners, cash_account_id uuid not null references public.accounts,
  amount numeric(18,2) not null check(amount>0), method text not null default 'cash', memo text not null default '', entry_id uuid references public.journal_entries,
  void_date date, void_reason text, client_key uuid, created_by uuid, created_at timestamptz not null default now(), unique(company_id,no), unique(company_id,client_key));
create index if not exists pay_partner on public.payments(company_id,partner_id,date);

create table if not exists public.allocations(
  id bigint generated always as identity primary key, company_id uuid not null, date date not null, void_date date,
  payment_id uuid references public.payments, credit_id uuid references public.invoices, invoice_id uuid not null references public.invoices,
  amount numeric(18,2) not null check(amount>0), check((payment_id is null)<>(credit_id is null)));
create index if not exists al_inv on public.allocations(invoice_id); create index if not exists al_pay on public.allocations(payment_id); create index if not exists al_cr on public.allocations(credit_id);

create table if not exists public.stock_moves(
  id bigint generated always as identity primary key, company_id uuid not null, product_id uuid not null references public.products, date date not null,
  qty numeric(18,4) not null, value numeric(18,2) not null, entry_id uuid references public.journal_entries, source_id uuid, memo text not null default '', created_at timestamptz not null default now());
create index if not exists sm_prod on public.stock_moves(company_id,product_id,date);

create table if not exists public.bank_lines(
  id bigint generated always as identity primary key, company_id uuid not null references public.companies on delete cascade, account_id uuid not null references public.accounts,
  date date not null, amount numeric(18,2) not null check(amount<>0), memo text not null default '', ref text not null default '', seq int not null default 1,
  journal_line_id bigint references public.journal_lines, created_at timestamptz not null default now(), unique(company_id,account_id,date,amount,memo,ref,seq));
create unique index if not exists bl_line on public.bank_lines(journal_line_id) where journal_line_id is not null;

create table if not exists public.recurring(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade, name text not null, every text not null default 'month' check(every in('week','month','quarter','year')),
  start_date date not null, next_date date not null, end_date date, lines jsonb not null, active boolean not null default true, created_by uuid, created_at timestamptz not null default now());

create table if not exists public.assets(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies on delete cascade, name text not null, date date not null, cost numeric(18,2) not null check(cost>0),
  salvage numeric(18,2) not null default 0 check(salvage>=0), months int not null check(months between 1 and 1200), opening_dep numeric(18,2) not null default 0 check(opening_dep>=0),
  depreciated numeric(18,2) not null default 0, dep_until date, cost_center_id uuid references public.cost_centers, active boolean not null default true, created_at timestamptz not null default now(), check(salvage+opening_dep<=cost));

create table if not exists public.audit_log(
  id bigint generated always as identity primary key, company_id uuid not null, at timestamptz not null default clock_timestamp(), user_id uuid, ip text,
  tbl text not null, row_id text not null, action text not null, old jsonb, new jsonb);
create index if not exists audit_list_ix on public.audit_log(company_id,id desc);
create index if not exists audit_row_ix on public.audit_log(company_id,row_id);

-- ---------------------------------------------------------------- أدوات داخلية
create or replace function app.fail(m text) returns void language plpgsql as $$ begin raise exception '%',m using errcode='P0001'; end $$;

create or replace function app.need(c uuid, r text) returns text language plpgsql stable security definer set search_path=public,app as $$
declare x text; lv jsonb='{"viewer":1,"entry":2,"accountant":3,"owner":4}'; begin
  select role into x from memberships where company_id=c and user_id=auth.uid() and active;
  if x is null then perform app.fail('لا تملك صلاحية الدخول إلى هذه المنشأة'); end if;
  if (lv->>x)::int<(lv->>r)::int then perform app.fail('صلاحيتك لا تسمح بهذه العملية'); end if; return x; end $$;

create or replace function app.co(p jsonb) returns uuid language sql immutable as $$ select nullif(p->>'company','')::uuid $$;
create or replace function app.u(p jsonb,k text) returns uuid language sql immutable as $$ select nullif(p->>k,'')::uuid $$;
create or replace function app.d(p jsonb,k text) returns date language sql immutable as $$ select nullif(p->>k,'')::date $$;
create or replace function app.n(p jsonb,k text) returns numeric language plpgsql immutable as $$ declare v text=nullif(trim(p->>k),''); begin if v is null then return null; end if; if v !~ '^-?([0-9]+\.?[0-9]*|\.[0-9]+)$' or length(v)>30 then raise exception 'رقم غير صحيح: %',left(v,40) using errcode='P0001'; end if; return v::numeric; end $$;
create or replace function app.t(p jsonb,k text) returns text language sql immutable as $$ select nullif(trim(p->>k),'') $$;
create or replace function app.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Riyadh')::date $$;

create or replace function app.acc(c uuid, r text) returns uuid language plpgsql stable as $$
declare x uuid; begin select id into x from public.accounts where company_id=c and role=r and active order by code limit 1; if x is null then perform app.fail('حدّد في دليل الحسابات حساباً بوظيفة: '||r); end if; return x; end $$;

create or replace function app.next_no(c uuid, k text, y int) returns text language plpgsql as $$
declare n bigint; pre text; begin
  insert into public.sequences as s(company_id,kind,year,next) values(c,k,y,2) on conflict(company_id,kind,year) do update set next=s.next+1 returning s.next-1 into n;
  pre:=coalesce((select settings->'prefix'->>k from public.companies where id=c),
    case k when 'journal' then 'JV' when 'sale' then 'INV' when 'sale_credit' then 'CN' when 'sale_debit' then 'DN' when 'purchase' then 'PUR' when 'purchase_credit' then 'PCN' when 'purchase_debit' then 'PDN' when 'receipt' then 'RV' when 'payment' then 'PV' else upper(k) end);
  return pre||'-'||y||'-'||lpad(n::text,5,'0'); end $$;

-- التاريخ داخل فترة مفتوحة؟ يُمسك صف المنشأة حتى لا يُقفل بين التحقق والترحيل
create or replace function app.open_date(c uuid, d date) returns void language plpgsql as $$
declare l date; begin if d is null then perform app.fail('اختر التاريخ'); end if; if d<'2000-01-01' or d>app.today()+366 then perform app.fail('تاريخ غير منطقي: '||d); end if;
  select locked_until into l from public.companies where id=c for share; if l is not null and d<=l then perform app.fail('الفترة مقفلة حتى '||l||'، ولا يمكن الترحيل بتاريخ '||d); end if; end $$;

-- ---------------------------------------------------------------- الحماية: سجل التدقيق ومنع تعديل المرحّل
create or replace function app.audit() returns trigger language plpgsql security definer set search_path=public,app as $$
declare o jsonb; n jsonb; c uuid; rid text; h jsonb; begin
  if tg_op<>'INSERT' then o:=to_jsonb(old); end if; if tg_op<>'DELETE' then n:=to_jsonb(new); end if;
  if tg_op='UPDATE' then select jsonb_object_agg(k,o->k),jsonb_object_agg(k,n->k) into o,n from (select k from jsonb_object_keys(n) k where n->k is distinct from o->k and k<>'version' and not (tg_table_name='products' and k in('qty','value'))) q; if n is null then return null; end if; end if;
  c:=case when tg_table_name='companies' then coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id') else coalesce(to_jsonb(new)->>'company_id',to_jsonb(old)->>'company_id') end::uuid;
  rid:=coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id',to_jsonb(new)->>'user_id',to_jsonb(old)->>'user_id',to_jsonb(new)->>'email',to_jsonb(old)->>'email','');
  begin h:=nullif(current_setting('request.headers',true),'')::jsonb; exception when others then h:=null; end;
  insert into audit_log(company_id,user_id,ip,tbl,row_id,action,old,new) values(c,auth.uid(),split_part(h->>'x-forwarded-for',',',1),tg_table_name,rid,lower(tg_op),o,n); return null; end $$;
do $$ declare t text; begin foreach t in array array['companies','memberships','invites','accounts','partners','cost_centers','tax_codes','products','journal_entries','invoices','payments','recurring','assets'] loop
  execute format('drop trigger if exists zz_audit on public.%I',t); execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function app.audit()',t); end loop; end $$;

create or replace function app.frozen() returns trigger language plpgsql as $$ begin raise exception 'سجل التدقيق لا يُعدَّل ولا يُحذف' using errcode='P0001'; end $$;
drop trigger if exists frozen on public.audit_log; create trigger frozen before update or delete on public.audit_log for each row execute function app.frozen();
drop trigger if exists frozen_t on public.audit_log; create trigger frozen_t before truncate on public.audit_log for each statement execute function app.frozen();

create or replace function app.guard_entry() returns trigger language plpgsql as $$ begin
  if old.status='posted' and (tg_op='DELETE' or (to_jsonb(new)-'reversed_by') is distinct from (to_jsonb(old)-'reversed_by') or old.reversed_by is not null) then raise exception 'القيد % مرحّل، ولا يُعدَّل ولا يُحذف. اعكسه بقيد جديد',old.no using errcode='P0001'; end if;
  return case when tg_op='DELETE' then old else new end; end $$;
drop trigger if exists guard on public.journal_entries; create trigger guard before update or delete on public.journal_entries for each row execute function app.guard_entry();

create or replace function app.guard_line() returns trigger language plpgsql as $$ begin
  if tg_op='INSERT' then if exists(select 1 from public.journal_entries where id=new.entry_id and status='posted') then raise exception 'لا تُضاف أسطر إلى قيد مرحّل' using errcode='P0001'; end if; return new; end if;
  if old.posted and (tg_op='DELETE' or (to_jsonb(new)-'bank_line_id') is distinct from (to_jsonb(old)-'bank_line_id')) then raise exception 'سطر مرحّل لا يُعدَّل ولا يُحذف' using errcode='P0001'; end if;
  return case when tg_op='DELETE' then old else new end; end $$;
drop trigger if exists guard on public.journal_lines; create trigger guard before insert or update or delete on public.journal_lines for each row execute function app.guard_line();

create or replace function app.guard_invoice() returns trigger language plpgsql as $$ begin
  if old.status='posted' and (tg_op='DELETE' or (to_jsonb(new)-'zatca_status'-'zatca'-'hash'-'prev_hash') is distinct from (to_jsonb(old)-'zatca_status'-'zatca'-'hash'-'prev_hash')) then raise exception 'الفاتورة % صادرة، ولا تُعدَّل ولا تُحذف. أصدر إشعاراً',old.no using errcode='P0001'; end if;
  return case when tg_op='DELETE' then old else new end; end $$;
drop trigger if exists guard on public.invoices; create trigger guard before update or delete on public.invoices for each row execute function app.guard_invoice();
create or replace function app.guard_iline() returns trigger language plpgsql as $$ begin
  if exists(select 1 from public.invoices where id=coalesce(new.invoice_id,old.invoice_id) and status='posted') then raise exception 'بنود الفاتورة الصادرة لا تُعدَّل' using errcode='P0001'; end if; return case when tg_op='DELETE' then old else new end; end $$;
drop trigger if exists guard on public.invoice_lines; create trigger guard before insert or update or delete on public.invoice_lines for each row execute function app.guard_iline();

-- خط الدفاع الأخير: أي قيد مرحّل يجب أن يتوازن لحظة إتمام المعاملة مهما كان مصدره
create or replace function app.check_balance() returns trigger language plpgsql security definer set search_path=public,app as $$ declare a numeric; b numeric; n int; begin
  if new.status='posted' then select coalesce(sum(debit),0),coalesce(sum(credit),0),count(*) into a,b,n from public.journal_lines where entry_id=new.id and posted; if a<>b or n<2 then raise exception 'القيد % غير متوازن: مدين % ودائن %',new.no,a,b using errcode='P0001'; end if; end if; return null; end $$;
drop trigger if exists balanced on public.journal_entries; create constraint trigger balanced after insert or update on public.journal_entries deferrable initially deferred for each row execute function app.check_balance();

-- ---------------------------------------------------------------- محرك الترحيل
create or replace function app.put_lines(c uuid, e uuid, dt date, ls jsonb, manual boolean) returns void language plpgsql as $$
declare x jsonb; i int=0; a record; pid uuid; cc uuid; dr numeric; cr numeric; begin
  if jsonb_typeof(ls) is distinct from 'array' then perform app.fail('لا توجد أسطر'); end if; if jsonb_array_length(ls)>2000 then perform app.fail('عدد الأسطر أكبر من 2000'); end if;
  for x in select * from jsonb_array_elements(ls) loop
    dr:=round(coalesce(app.n(x,'debit'),0),2); cr:=round(coalesce(app.n(x,'credit'),0),2); if dr=0 and cr=0 then continue; end if; i:=i+1;
    if dr<0 or cr<0 or (dr>0 and cr>0) then perform app.fail('السطر '||i||': اكتب المبلغ موجباً في المدين أو الدائن فقط'); end if;
    select * into a from public.accounts where id=app.u(x,'account') and company_id=c; if not found then perform app.fail('السطر '||i||': اختر الحساب'); end if;
    if a.is_group or not a.active then perform app.fail('السطر '||i||': الحساب «'||a.name||'» رئيسي أو موقوف'); end if;
    pid:=app.u(x,'partner'); cc:=app.u(x,'cost_center');
    if a.role in('receivable','payable') and pid is null then perform app.fail('السطر '||i||': حدّد العميل أو المورد مع حساب «'||a.name||'»'); end if;
    if pid is not null and not exists(select 1 from public.partners where id=pid and company_id=c) then perform app.fail('السطر '||i||': الطرف غير موجود'); end if;
    if cc is not null and not exists(select 1 from public.cost_centers where id=cc and company_id=c) then perform app.fail('السطر '||i||': مركز التكلفة غير موجود'); end if;
    if manual and a.role='inventory' then perform app.fail('حساب المخزون يتحرك بالفواتير وتسويات الجرد فقط'); end if;
    insert into public.journal_lines(entry_id,company_id,line_no,date,account_id,partner_id,cost_center_id,debit,credit,memo) values(e,c,i,dt,a.id,pid,cc,dr,cr,coalesce(x->>'memo',''));
  end loop; end $$;

create or replace function app.post_entry(e uuid) returns text language plpgsql as $$
declare r record; a numeric; b numeric; n int; no_ text; begin
  select * into r from public.journal_entries where id=e for no key update; if r.status='posted' then return r.no; end if; perform app.open_date(r.company_id,r.date);
  select coalesce(sum(debit),0),coalesce(sum(credit),0),count(*) into a,b,n from public.journal_lines where entry_id=e;
  if n<2 then perform app.fail('القيد يحتاج سطرين على الأقل'); end if; if a<>b then perform app.fail('القيد غير متوازن: مدين '||a||' ودائن '||b||' والفرق '||abs(a-b)); end if;
  no_:=app.next_no(r.company_id,'journal',extract(year from r.date)::int);
  update public.journal_lines set posted=true,date=r.date where entry_id=e;
  update public.journal_entries set status='posted',no=no_,posted_by=auth.uid(),posted_at=now(),version=version+1 where id=e; return no_; end $$;

create or replace function app.make_entry(c uuid, dt date, k text, m text, src uuid, ls jsonb) returns uuid language plpgsql as $$
declare e uuid; begin insert into public.journal_entries(company_id,date,kind,memo,source_id,created_by) values(c,dt,k,coalesce(m,''),src,auth.uid()) returning id into e; perform app.put_lines(c,e,dt,ls,false); perform app.post_entry(e); return e; end $$;

create or replace function app.reverse(e uuid, dt date, m text) returns uuid language plpgsql as $$
declare r record; x uuid; begin select * into r from public.journal_entries where id=e for no key update; if not found or r.status<>'posted' then perform app.fail('القيد غير مرحّل'); end if; if r.reversed_by is not null then perform app.fail('القيد معكوس من قبل'); end if;
  if dt<r.date then perform app.fail('تاريخ العكس قبل تاريخ القيد'); end if;
  insert into public.journal_entries(company_id,date,kind,memo,source_id,reversal_of,created_by) values(r.company_id,dt,'reversal',coalesce(m,'عكس القيد '||r.no),r.source_id,e,auth.uid()) returning id into x;
  insert into public.journal_lines(entry_id,company_id,line_no,date,account_id,partner_id,cost_center_id,debit,credit,memo) select x,company_id,line_no,dt,account_id,partner_id,cost_center_id,credit,debit,memo from public.journal_lines where entry_id=e;
  perform app.post_entry(x); update public.journal_entries set reversed_by=x where id=e; return x; end $$;

-- فصل المهام: عند تفعيله لا يرحّل المستخدم ما أنشأه بنفسه (المالك الوحيد مستثنى)
create or replace function app.may_post(c uuid, maker uuid) returns void language plpgsql as $$ begin perform app.need(c,'accountant');
  if coalesce((select (settings->>'approval')::boolean from public.companies where id=c),false) and maker=auth.uid() and (select count(*) from public.memberships where company_id=c and active and role in('owner','accountant'))>1 then perform app.fail('فصل المهام مفعّل: يرحّل هذا المستند مستخدم آخر'); end if; end $$;

create or replace function app.stock_move(c uuid, prod uuid, dt date, q numeric, v numeric, src uuid, m text) returns numeric language plpgsql as $$
/* q موجب وارد بقيمة v، وسالب صادر بمتوسط التكلفة. يرجع قيمة الحركة الموجبة */
declare r record; x numeric; begin select * into r from public.products where id=prod and company_id=c for no key update;
  if q<0 then if r.qty+q<0 and not coalesce((select (settings->>'negative_stock')::boolean from public.companies where id=c),false) then perform app.fail('الكمية غير كافية من «'||r.name||'»: المتاح '||trim_scale(r.qty)); end if;
    x:=case when r.qty+q=0 then r.value when r.qty>0 then round(r.value/r.qty*(-q),2) else round(coalesce(r.buy_price,0)*(-q),2) end; v:=-x; else x:=round(v,2); v:=x; end if;
  update public.products set qty=qty+q,value=value+v where id=prod; insert into public.stock_moves(company_id,product_id,date,qty,value,source_id,memo) values(c,prod,dt,q,v,src,m); return x; end $$;

-- ============================================================================ الواجهة: دوال يستدعيها البرنامج، كلها f(p jsonb) returns jsonb
-- ---------------------------------------------------------------- المنشأة والمستخدمون
create or replace function public.my_companies(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare em text; begin if auth.uid() is null then perform app.fail('سجّل الدخول أولاً'); end if;
  select lower(email) into em from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if em is not null then insert into memberships(company_id,user_id,role,name) select company_id,auth.uid(),role,name from invites where email=em on conflict do nothing; delete from invites where email=em; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'role',m.role,'vat_no',c.vat_no,'cr_no',c.cr_no,'phone',c.phone,'address',c.address,'settings',c.settings,'locked_until',c.locked_until,'me',m.name) order by c.created_at) from memberships m join companies c on c.id=m.company_id where m.user_id=auth.uid() and m.active),'[]'); end $$;

create or replace function public.create_company(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid; begin if auth.uid() is null then perform app.fail('سجّل الدخول أولاً'); end if; if app.t(p,'name') is null then perform app.fail('اكتب اسم المنشأة'); end if;
  if app.t(p,'vat_no') is not null and app.t(p,'vat_no') !~ '^3[0-9]{13}3$' then perform app.fail('الرقم الضريبي 15 رقماً يبدأ وينتهي بـ 3'); end if;
  if (select count(*) from memberships where user_id=auth.uid() and role='owner')>=50 then perform app.fail('بلغت الحد الأقصى للمنشآت'); end if;
  insert into companies(name,vat_no,cr_no,phone,address) values(app.t(p,'name'),app.t(p,'vat_no'),app.t(p,'cr_no'),app.t(p,'phone'),coalesce(p->'address','{}')) returning id into c;
  insert into memberships(company_id,user_id,role,name) values(c,auth.uid(),'owner',app.t(p,'me'));
  insert into accounts(company_id,code,name,type,role,is_group) values
   (c,'1','الأصول','asset',null,true),(c,'11','الأصول المتداولة','asset',null,true),(c,'1101','الصندوق','asset','cash',false),(c,'1102','البنك','asset','bank',false),(c,'1103','شبكة ومدى تحت التسوية','asset','bank',false),(c,'1201','العملاء','asset','receivable',false),(c,'1301','المخزون','asset','inventory',false),(c,'1401','ضريبة المدخلات','asset','vat_in',false),(c,'1402','مصروفات مدفوعة مقدماً','asset',null,false),(c,'1403','عهد وسلف','asset',null,false),
   (c,'15','الأصول الثابتة','asset',null,true),(c,'1501','أصول ثابتة بالتكلفة','asset','fixed_asset',false),(c,'1502','مجمع الإهلاك','asset','acc_dep',false),
   (c,'2','الخصوم','liability',null,true),(c,'2101','الموردون','liability','payable',false),(c,'2201','ضريبة المخرجات','liability','vat_out',false),(c,'2202','ضريبة مستحقة للهيئة','liability','vat_due',false),(c,'2301','مصروفات مستحقة','liability',null,false),(c,'2401','قروض','liability',null,false),
   (c,'3','حقوق الملكية','equity',null,true),(c,'3101','رأس المال','equity',null,false),(c,'3201','الأرباح المبقاة','equity','retained',false),(c,'3301','أرصدة افتتاحية','equity','opening',false),(c,'3401','جاري المالك','equity',null,false),
   (c,'4','الإيرادات','revenue',null,true),(c,'4101','المبيعات','revenue','sales',false),(c,'4201','إيرادات أخرى','revenue',null,false),
   (c,'5','تكلفة المبيعات','cogs',null,true),(c,'5101','تكلفة البضاعة المباعة','cogs','cogs',false),(c,'5102','المشتريات','cogs','purchases',false),
   (c,'6','المصروفات','expense',null,true),(c,'6101','الرواتب والأجور','expense',null,false),(c,'6102','الإيجار','expense',null,false),(c,'6103','الكهرباء والماء','expense',null,false),(c,'6104','الصيانة','expense',null,false),(c,'6105','النقل','expense',null,false),(c,'6106','رسوم بنكية','expense',null,false),(c,'6107','الإهلاك','expense','depreciation',false),(c,'6108','فروق الجرد','expense','stock_diff',false),(c,'6199','مصروفات أخرى','expense',null,false);
  update accounts a set parent_id=(select b.id from accounts b where b.company_id=c and b.is_group and b.code<>a.code and a.code like b.code||'%' order by length(b.code) desc limit 1) where a.company_id=c;
  insert into tax_codes(company_id,code,name,category,rate,reason_code,reason) values(c,'S15','أساسية 15%','S',15,null,null),(c,'Z','نسبة صفر','Z',0,'VATEX-SA-32','تصدير بضائع'),(c,'E','معفاة','E',0,'VATEX-SA-29','خدمات مالية'),(c,'O','خارج النطاق','O',0,'VATEX-SA-OOS','خارج نطاق الضريبة');
  return jsonb_build_object('id',c); end $$;

create or replace function public.save_company(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); begin perform app.need(c,'owner'); if app.t(p,'name') is null then perform app.fail('اكتب اسم المنشأة'); end if; if app.t(p,'vat_no') is not null and app.t(p,'vat_no') !~ '^3[0-9]{13}3$' then perform app.fail('الرقم الضريبي 15 رقماً يبدأ وينتهي بـ 3'); end if;
  update companies set name=app.t(p,'name'),vat_no=app.t(p,'vat_no'),cr_no=app.t(p,'cr_no'),phone=app.t(p,'phone'),address=coalesce(p->'address',address),settings=settings||coalesce(p->'settings','{}') where id=c; return '{"ok":true}'; end $$;

create or replace function public.list_members(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); begin perform app.need(c,'owner'); return jsonb_build_object('members',(select jsonb_agg(jsonb_build_object('user',m.user_id,'email',u.email,'name',m.name,'role',m.role,'active',m.active,'me',m.user_id=auth.uid()) order by m.created_at) from memberships m join auth.users u on u.id=m.user_id where m.company_id=c),'invites',coalesce((select jsonb_agg(jsonb_build_object('email',email,'name',name,'role',role) order by created_at) from invites where company_id=c),'[]')); end $$;
create or replace function public.invite_member(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); em text=lower(app.t(p,'email')); begin perform app.need(c,'owner'); if em is null or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform app.fail('اكتب بريداً صحيحاً'); end if; if exists(select 1 from memberships m join auth.users u on u.id=m.user_id where m.company_id=c and lower(u.email)=em) then perform app.fail('هذا البريد عضو في المنشأة'); end if;
  insert into invites(company_id,email,role,name,created_by) values(c,em,p->>'role',app.t(p,'name'),auth.uid()) on conflict(company_id,email) do update set role=excluded.role,name=excluded.name; return '{"ok":true}'; end $$;
create or replace function public.set_member(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); begin perform app.need(c,'owner'); perform 1 from companies where id=c for no key update;
  if app.t(p,'email') is not null then delete from invites where company_id=c and email=lower(app.t(p,'email')); return '{"ok":true}'; end if;
  update memberships set role=coalesce(app.t(p,'role'),role),active=coalesce((p->>'active')::boolean,active),name=coalesce(app.t(p,'name'),name) where company_id=c and user_id=app.u(p,'user');
  if not exists(select 1 from memberships where company_id=c and role='owner' and active) then perform app.fail('يجب أن يبقى مالك واحد على الأقل'); end if; return '{"ok":true}'; end $$;

-- ---------------------------------------------------------------- الأدلة
create or replace function public.master(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); r text; begin r:=app.need(c,'viewer'); return jsonb_build_object('role',r,'today',app.today(),
  'company',(select to_jsonb(x) from companies x where id=c),
  'accounts',(select coalesce(jsonb_agg(to_jsonb(a)-'company_id'-'created_at' order by code),'[]') from accounts a where company_id=c),
  'partners',(select coalesce(jsonb_agg(to_jsonb(a)-'company_id'-'created_at' order by name),'[]') from partners a where company_id=c),
  'cost_centers',(select coalesce(jsonb_agg(to_jsonb(a)-'company_id' order by code),'[]') from cost_centers a where company_id=c),
  'tax_codes',(select coalesce(jsonb_agg(to_jsonb(a)-'company_id' order by rate desc,code),'[]') from tax_codes a where company_id=c),
  'products',(select coalesce(jsonb_agg((to_jsonb(a)-'company_id'-'created_at')||jsonb_build_object('prices',(select coalesce(jsonb_object_agg(partner_id,price),'{}') from product_prices where product_id=a.id)) order by code),'[]') from products a where company_id=c)); end $$;

create or replace function public.save_account(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid=app.u(p,'id'); o record; par record; used boolean; begin perform app.need(c,'accountant'); if app.t(p,'code') is null or app.t(p,'name') is null then perform app.fail('الرقم والاسم مطلوبان'); end if; if app.t(p,'code') !~ '^[0-9]{1,12}$' then perform app.fail('رقم الحساب أرقام فقط'); end if;
  if exists(select 1 from accounts where company_id=c and code=app.t(p,'code') and id is distinct from i) then perform app.fail('رقم الحساب مستخدم'); end if;
  if app.u(p,'parent_id') is not null then select * into par from accounts where id=app.u(p,'parent_id') and company_id=c; if not found or not par.is_group or par.id=i then perform app.fail('الحساب الأب غير صالح'); end if; if par.type<>p->>'type' then perform app.fail('نوع الحساب يجب أن يطابق نوع الحساب الأب'); end if; end if;
  if i is null then insert into accounts(company_id,code,name,type,role,is_group,parent_id) values(c,app.t(p,'code'),app.t(p,'name'),p->>'type',case when p->>'role' in('cash','bank') then p->>'role' end,coalesce((p->>'is_group')::boolean,false),app.u(p,'parent_id')) returning id into i;
  else select * into o from accounts where id=i and company_id=c for no key update; if not found then perform app.fail('الحساب غير موجود'); end if; used:=exists(select 1 from journal_lines where company_id=c and account_id=i);
    if o.type<>p->>'type' and (used or o.role is not null) then perform app.fail('لا يتغير نوع حساب له حركة، فهذا يغيّر قوائم فترات سابقة'); end if;
    if used and coalesce((p->>'is_group')::boolean,false) then perform app.fail('حساب له حركة لا يصبح رئيسياً'); end if;
    if o.role is not null and o.role not in('cash','bank','fixed_asset') and not coalesce((p->>'active')::boolean,true) then perform app.fail('هذا حساب أساسي يستخدمه النظام ولا يوقف'); end if;
    update accounts set code=app.t(p,'code'),name=app.t(p,'name'),type=p->>'type',is_group=coalesce((p->>'is_group')::boolean,is_group),parent_id=app.u(p,'parent_id'),active=coalesce((p->>'active')::boolean,active),role=case when o.role is null or o.role in('cash','bank') then case when p->>'role' in('cash','bank') and p->>'type'='asset' then p->>'role' end else o.role end where id=i; end if;
  return jsonb_build_object('id',i); end $$;

create or replace function public.save_partner(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid=app.u(p,'id'); r text; begin r:=app.need(c,'entry'); if app.t(p,'name') is null then perform app.fail('اكتب الاسم'); end if; if app.t(p,'vat_no') is not null and app.t(p,'vat_no') !~ '^3[0-9]{13}3$' then perform app.fail('الرقم الضريبي 15 رقماً يبدأ وينتهي بـ 3'); end if;
  if exists(select 1 from partners where company_id=c and lower(trim(name))=lower(app.t(p,'name')) and id is distinct from i) then perform app.fail('يوجد طرف بهذا الاسم'); end if;
  if i is null then insert into partners(company_id,kind,name,vat_no,cr_no,phone,email,address,credit_limit,terms_days) values(c,p->>'kind',app.t(p,'name'),app.t(p,'vat_no'),app.t(p,'cr_no'),app.t(p,'phone'),app.t(p,'email'),coalesce(p->'address','{}'),case when r in('owner','accountant') then app.n(p,'credit_limit') end,coalesce(app.n(p,'terms_days')::int,30)) returning id into i;
  else update partners set kind=p->>'kind',name=app.t(p,'name'),vat_no=app.t(p,'vat_no'),cr_no=app.t(p,'cr_no'),phone=app.t(p,'phone'),email=app.t(p,'email'),address=coalesce(p->'address',address),credit_limit=case when r in('owner','accountant') then app.n(p,'credit_limit') else credit_limit end,terms_days=coalesce(app.n(p,'terms_days')::int,terms_days),active=coalesce((p->>'active')::boolean,active) where id=i and company_id=c; if not found then perform app.fail('الطرف غير موجود'); end if; end if;
  return jsonb_build_object('id',i); end $$;

create or replace function public.save_cost_center(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid=app.u(p,'id'); begin perform app.need(c,'accountant'); if app.t(p,'code') is null or app.t(p,'name') is null then perform app.fail('الرمز والاسم مطلوبان'); end if; if exists(select 1 from cost_centers where company_id=c and code=app.t(p,'code') and id is distinct from i) then perform app.fail('الرمز مستخدم'); end if;
  if i is null then insert into cost_centers(company_id,code,name) values(c,app.t(p,'code'),app.t(p,'name')) returning id into i; else update cost_centers set code=app.t(p,'code'),name=app.t(p,'name'),active=coalesce((p->>'active')::boolean,active) where id=i and company_id=c; end if; return jsonb_build_object('id',i); end $$;

create or replace function public.save_product(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid=app.u(p,'id'); o record; tr boolean=coalesce((p->>'track')::boolean,false); begin perform app.need(c,'accountant'); if app.t(p,'code') is null or app.t(p,'name') is null then perform app.fail('الرمز والاسم مطلوبان'); end if; if exists(select 1 from products where company_id=c and code=app.t(p,'code') and id is distinct from i) then perform app.fail('رمز المنتج مستخدم'); end if;
  if app.u(p,'tax_code_id') is not null and not exists(select 1 from tax_codes where id=app.u(p,'tax_code_id') and company_id=c) then perform app.fail('رمز الضريبة غير موجود'); end if;
  if exists(select 1 from (values(app.u(p,'income_account')),(app.u(p,'expense_account'))) v(x) where x is not null and not exists(select 1 from accounts where id=x and company_id=c and not is_group)) then perform app.fail('الحساب المختار غير صالح'); end if;
  if i is null then insert into products(company_id,code,name) values(c,app.t(p,'code'),app.t(p,'name')) returning id into i; else select * into o from products where id=i and company_id=c for no key update; if not found then perform app.fail('المنتج غير موجود'); end if; if o.track<>tr and exists(select 1 from stock_moves where product_id=i) then perform app.fail('لا يتغير تتبع المخزون بعد وجود حركات'); end if; end if;
  update products set code=app.t(p,'code'),name=app.t(p,'name'),unit=coalesce(app.t(p,'unit'),unit),track=tr,sale_price=app.n(p,'sale_price'),buy_price=app.n(p,'buy_price'),tax_code_id=app.u(p,'tax_code_id'),income_account=app.u(p,'income_account'),expense_account=app.u(p,'expense_account'),active=coalesce((p->>'active')::boolean,active) where id=i;
  if p ? 'prices' then delete from product_prices where product_id=i; insert into product_prices(product_id,partner_id,company_id,price) select i,k::uuid,c,v::numeric from jsonb_each_text(p->'prices') e(k,v) where v<>'' and exists(select 1 from partners where id=k::uuid and company_id=c); end if; return jsonb_build_object('id',i); end $$;

-- ---------------------------------------------------------------- القيود
create or replace function public.save_journal(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid=app.u(p,'id'); r record; no_ text; k text=coalesce(p->>'kind','manual'); begin perform app.need(c,'entry'); if k not in('manual','opening') then perform app.fail('نوع قيد غير مسموح'); end if; if app.d(p,'date') is null then perform app.fail('اختر التاريخ'); end if;
  if app.d(p,'auto_reverse')<=app.d(p,'date') then perform app.fail('تاريخ العكس التلقائي يجب أن يكون بعد تاريخ القيد'); end if;
  if i is null then
    if app.u(p,'client_key') is not null then select id,no,status into r from journal_entries where company_id=c and client_key=app.u(p,'client_key'); if found then return jsonb_build_object('id',r.id,'no',r.no,'status',r.status,'repeat',true); end if; end if;
    insert into journal_entries(company_id,date,kind,memo,auto_reverse,client_key,created_by) values(c,app.d(p,'date'),k,coalesce(p->>'memo',''),app.d(p,'auto_reverse'),app.u(p,'client_key'),auth.uid()) returning id into i;
  else select * into r from journal_entries where id=i and company_id=c for no key update; if not found then perform app.fail('القيد غير موجود'); end if; if r.status='posted' then perform app.fail('القيد '||r.no||' مرحّل ولا يُعدَّل. اعكسه بقيد جديد'); end if; if r.version<>coalesce(app.n(p,'version'),r.version) then perform app.fail('عدّل مستخدم آخر هذه المسودة. افتحها من جديد'); end if;
    delete from journal_lines where entry_id=i; update journal_entries set date=app.d(p,'date'),memo=coalesce(p->>'memo',''),kind=k,auto_reverse=app.d(p,'auto_reverse'),version=version+1 where id=i; end if;
  perform app.put_lines(c,i,app.d(p,'date'),p->'lines',true);
  if coalesce((p->>'post')::boolean,false) then perform app.may_post(c,(select created_by from journal_entries where id=i)); no_:=app.post_entry(i); end if;
  return (select jsonb_build_object('id',id,'no',no,'status',status,'version',version) from journal_entries where id=i); end $$;
create or replace function public.post_journal(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); r record; begin perform app.need(c,'accountant'); select * into r from journal_entries where id=app.u(p,'id') and company_id=c; if not found then perform app.fail('القيد غير موجود'); end if; perform app.may_post(c,r.created_by); return jsonb_build_object('id',r.id,'no',app.post_entry(r.id)); end $$;
create or replace function public.delete_draft(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); begin perform app.need(c,'entry'); delete from journal_entries where id=app.u(p,'id') and company_id=c and status='draft'; if found then return '{"ok":true}'; end if; delete from invoices where id=app.u(p,'id') and company_id=c and status='draft'; if not found then perform app.fail('المسودة غير موجودة أو رُحّلت'); end if; return '{"ok":true}'; end $$;
create or replace function public.reverse_journal(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); r record; x uuid; begin perform app.need(c,'accountant'); select * into r from journal_entries where id=app.u(p,'id') and company_id=c; if not found then perform app.fail('القيد غير موجود'); end if; if r.kind not in('manual','opening','recurring','bank','import') then perform app.fail('هذا القيد ناتج عن مستند. صحّحه من المستند نفسه'); end if;
  if app.t(p,'memo') is null then perform app.fail('اكتب سبب العكس'); end if; if exists(select 1 from journal_lines where entry_id=r.id and bank_line_id is not null) then perform app.fail('القيد مطابق مع كشف البنك. ألغِ المطابقة أولاً'); end if; x:=app.reverse(r.id,app.d(p,'date'),app.t(p,'memo')); return (select jsonb_build_object('id',id,'no',no) from journal_entries where id=x); end $$;

create or replace function public.list_journal(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); q text=app.t(p,'q'); lim int=least(coalesce(app.n(p,'limit')::int,50),200); res jsonb; begin perform app.need(c,'viewer');
  with f as (select e.* from journal_entries e where company_id=c and (app.d(p,'from') is null or date>=app.d(p,'from')) and (app.d(p,'to') is null or date<=app.d(p,'to')) and (app.t(p,'status') is null or status=p->>'status') and (app.t(p,'kind') is null or kind=p->>'kind')
    and (q is null or no ilike '%'||q||'%' or memo ilike '%'||q||'%' or exists(select 1 from journal_lines l left join partners pr on pr.id=l.partner_id join accounts a on a.id=l.account_id where l.entry_id=e.id and (l.memo ilike '%'||q||'%' or pr.name ilike '%'||q||'%' or a.name ilike '%'||q||'%' or (q ~ '^[0-9.]+$' and (l.debit::text like q||'%' or l.credit::text like q||'%'))))))
  select jsonb_build_object('total',(select count(*) from f),'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'no',no,'date',date,'kind',kind,'status',status,'memo',memo,'source_id',source_id,'reversed',reversed_by is not null,'total',(select coalesce(sum(debit),0) from journal_lines where entry_id=g.id),'by',(select name from memberships where company_id=c and user_id=g.created_by)) order by date desc,created_at desc) from (select * from f order by date desc,created_at desc limit lim offset coalesce(app.n(p,'offset')::int,0)) g),'[]')) into res; return res; end $$;
create or replace function public.get_journal(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); r jsonb; begin perform app.need(c,'viewer'); select to_jsonb(e)||jsonb_build_object('lines',(select coalesce(jsonb_agg(to_jsonb(l) order by line_no),'[]') from journal_lines l where entry_id=e.id),'created_name',(select name from memberships where company_id=c and user_id=e.created_by),'posted_name',(select name from memberships where company_id=c and user_id=e.posted_by),'reversal_no',(select no from journal_entries where id=e.reversed_by),'reverses_no',(select no from journal_entries where id=e.reversal_of)) into r from journal_entries e where id=app.u(p,'id') and company_id=c; if r is null then perform app.fail('القيد غير موجود'); end if; return r; end $$;

-- ---------------------------------------------------------------- الفواتير والإشعارات
create or replace function app.side(k text) returns text language sql immutable as $$ select split_part(k,'_',1) $$;
create or replace function app.open_inv(i uuid, asof date default null) returns numeric language sql stable as $$ select v.total-coalesce((select sum(amount) from public.allocations a where a.invoice_id=v.id and (asof is null or a.date<=asof) and (a.void_date is null or (asof is not null and a.void_date>asof))),0) from public.invoices v where v.id=i $$;
create or replace function app.free_credit(i uuid, asof date default null) returns numeric language sql stable as $$ select v.total-coalesce((select sum(amount) from public.allocations a where a.credit_id=v.id and (asof is null or a.date<=asof) and (a.void_date is null or (asof is not null and a.void_date>asof))),0) from public.invoices v where v.id=i $$;
create or replace function app.free_pay(i uuid, asof date default null) returns numeric language sql stable as $$ select case when v.void_date is not null and (asof is null or v.void_date<=asof) then 0 else v.amount-coalesce((select sum(amount) from public.allocations a where a.payment_id=v.id and (asof is null or a.date<=asof) and (a.void_date is null or (asof is not null and a.void_date>asof))),0) end from public.payments v where v.id=i $$;
create or replace function app.balance(c uuid, pr uuid, r text) returns numeric language sql stable as $$ select coalesce(sum(debit-credit),0) from public.journal_lines where company_id=c and partner_id=pr and posted and account_id=(select id from public.accounts where company_id=c and role=r) $$;

create or replace function public.save_invoice(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid=app.u(p,'id'); k text=p->>'kind'; r record; o record; pr record; x jsonb; n int=0; t record; pd products%rowtype; net_ numeric; sd text; begin perform app.need(c,'entry');
  if k is null or k not in('sale','sale_credit','sale_debit','purchase','purchase_credit','purchase_debit') then perform app.fail('نوع مستند غير معروف'); end if; sd:=app.side(k); if app.d(p,'date') is null then perform app.fail('اختر التاريخ'); end if;
  select * into pr from partners where id=app.u(p,'partner_id') and company_id=c; if not found then perform app.fail(case sd when 'sale' then 'اختر العميل' else 'اختر المورد' end); end if; if not pr.active then perform app.fail('«'||pr.name||'» موقوف'); end if;
  if k in('sale','purchase') then null; else
    if app.t(p,'reason') is null then perform app.fail('اكتب سبب الإشعار'); end if;
    if app.u(p,'orig_id') is null and app.t(p,'orig_ref') is null then perform app.fail('اختر الفاتورة الأصلية'); end if;
    if app.u(p,'orig_id') is not null then select * into o from invoices where id=app.u(p,'orig_id') and company_id=c; if not found or o.status<>'posted' or o.kind<>sd then perform app.fail('الفاتورة الأصلية غير صالحة'); end if; if o.partner_id<>pr.id then perform app.fail('الفاتورة الأصلية تخص طرفاً آخر'); end if; if app.d(p,'date')<o.date then perform app.fail('تاريخ الإشعار قبل تاريخ الفاتورة'); end if; end if; end if;
  if app.u(p,'cash_account_id') is not null and (k not in('sale','purchase') or not exists(select 1 from accounts where id=app.u(p,'cash_account_id') and company_id=c and role in('cash','bank'))) then perform app.fail('حساب الدفع يجب أن يكون صندوقاً أو بنكاً'); end if;
  if i is null then
    if app.u(p,'client_key') is not null then select id,no,status into r from invoices where company_id=c and client_key=app.u(p,'client_key'); if found then return jsonb_build_object('id',r.id,'no',r.no,'status',r.status,'repeat',true); end if; end if;
    insert into invoices(company_id,kind,date,partner_id,client_key,created_by) values(c,k,app.d(p,'date'),pr.id,app.u(p,'client_key'),auth.uid()) returning id into i;
  else select * into r from invoices where id=i and company_id=c for no key update; if not found then perform app.fail('المستند غير موجود'); end if; if r.status='posted' then perform app.fail('الفاتورة '||r.no||' صادرة ولا تُعدَّل. أصدر إشعاراً'); end if; if r.kind<>k then perform app.fail('لا يتغير نوع المستند'); end if; if r.version<>coalesce(app.n(p,'version'),r.version) then perform app.fail('عدّل مستخدم آخر هذه المسودة. افتحها من جديد'); end if; delete from invoice_lines where invoice_id=i; end if;
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines')=0 then perform app.fail('أضف بنداً واحداً على الأقل'); end if;
  for x in select * from jsonb_array_elements(p->'lines') loop n:=n+1; pd:=null;
    if app.u(x,'product_id') is not null then select * into pd from products where id=app.u(x,'product_id') and company_id=c; if not found then perform app.fail('البند '||n||': المنتج غير موجود'); end if; end if;
    if coalesce(app.t(x,'name'),pd.name) is null then perform app.fail('البند '||n||': اكتب الوصف'); end if; if coalesce(app.n(x,'qty'),0)<=0 then perform app.fail('البند '||n||': الكمية أكبر من صفر'); end if; if coalesce(app.n(x,'price'),-1)<0 then perform app.fail('البند '||n||': أدخل السعر'); end if;
    select * into t from tax_codes where company_id=c and id=coalesce(app.u(x,'tax_code_id'),pd.tax_code_id,(select id from tax_codes where company_id=c and category='S' and active order by rate desc limit 1)); if not found then perform app.fail('البند '||n||': اختر رمز الضريبة'); end if;
    if app.u(x,'account_id') is not null and not exists(select 1 from accounts where id=app.u(x,'account_id') and company_id=c and not is_group and active and coalesce(role,'') not in('receivable','payable','inventory','vat_in','vat_out')) then perform app.fail('البند '||n||': الحساب غير صالح'); end if;
    if app.u(x,'cost_center_id') is not null and not exists(select 1 from cost_centers where id=app.u(x,'cost_center_id') and company_id=c) then perform app.fail('البند '||n||': مركز التكلفة غير موجود'); end if;
    net_:=round(round(app.n(x,'qty'),4)*round(app.n(x,'price'),6),2)-round(coalesce(app.n(x,'discount'),0),2); if net_<0 then perform app.fail('البند '||n||': الخصم أكبر من القيمة'); end if;
    insert into invoice_lines(invoice_id,line_no,product_id,name,unit,qty,price,discount,tax_code_id,rate,net,vat,account_id,cost_center_id) values(i,n,pd.id,coalesce(app.t(x,'name'),pd.name),coalesce(app.t(x,'unit'),pd.unit),app.n(x,'qty'),app.n(x,'price'),coalesce(app.n(x,'discount'),0),t.id,t.rate,net_,round(net_*t.rate/100,2),app.u(x,'account_id'),app.u(x,'cost_center_id')); end loop;
  -- ضريبة كل فئة تُحسب من مجموع صافيها (قاعدة BR-CO-17)
  update invoices set date=app.d(p,'date'),partner_id=pr.id,due_date=coalesce(app.d(p,'due_date'),app.d(p,'date')+case when k in('sale','purchase') then pr.terms_days else 0 end),supply_date=coalesce(app.d(p,'supply_date'),app.d(p,'date')),ext_no=app.t(p,'ext_no'),orig_id=app.u(p,'orig_id'),orig_ref=app.t(p,'orig_ref'),reason=app.t(p,'reason'),notes=app.t(p,'notes'),meta=coalesce(p->'meta','{}'),cash_account_id=app.u(p,'cash_account_id'),
    net=s.n,vat=s.v,total=s.n+s.v,version=version+1 from (select sum(a) n,sum(b) v from (select sum(net) a,round(sum(net)*rate/100,2) b from invoice_lines where invoice_id=i group by tax_code_id,rate) z) s where id=i;
  if (select due_date<date from invoices where id=i) then perform app.fail('تاريخ الاستحقاق قبل تاريخ المستند'); end if;
  if coalesce((p->>'post')::boolean,false) then perform app.may_post(c,(select created_by from invoices where id=i)); perform app.post_invoice(i,coalesce((p->>'override')::boolean,false)); end if;
  return (select jsonb_build_object('id',id,'no',no,'status',status,'version',version,'total',total) from invoices where id=i); end $$;

create or replace function app.post_invoice(i uuid, over boolean) returns void language plpgsql as $$
declare v record; c uuid; l record; ls jsonb='[]'; sd text; neg boolean; pr record; no_ text; e uuid; o record; lim numeric; x numeric; nm text; pay uuid; b numeric; mx bigint; ph text; h text; begin
  select * into v from public.invoices where id=i for no key update; if v.status='posted' then return; end if; c:=v.company_id; perform app.open_date(c,v.date); sd:=app.side(v.kind); neg:=v.kind like '%\_credit'; if v.total<=0 then perform app.fail('إجمالي المستند صفر'); end if;
  select * into pr from public.partners where id=v.partner_id for no key update;
  if v.orig_id is not null then select * into o from public.invoices where id=v.orig_id for no key update; if neg then
    lim:=o.total+coalesce((select sum(case when kind like '%\_debit' then total else -total end) from public.invoices where orig_id=o.id and status='posted'),0); if v.total>lim then perform app.fail('الإشعار '||v.total||' أكبر من المتبقي في الفاتورة '||o.no||' وهو '||lim); end if; end if; end if;
  if sd='sale' and not neg and v.cash_account_id is null and pr.credit_limit is not null then b:=app.balance(c,pr.id,'receivable'); if b+v.total>pr.credit_limit and not (over and app.need(c,'owner')='owner') then perform app.fail('حد ائتمان «'||pr.name||'» '||pr.credit_limit||'، ورصيده بعد الفاتورة '||(b+v.total)); end if; end if;
  no_:=app.next_no(c,v.kind,extract(year from v.date)::int);
  nm:=case v.kind when 'sale' then 'فاتورة مبيعات ' when 'sale_credit' then 'إشعار دائن ' when 'sale_debit' then 'إشعار مدين ' when 'purchase' then 'فاتورة مشتريات ' when 'purchase_credit' then 'إشعار دائن مشتريات ' else 'إشعار مدين مشتريات ' end||no_||coalesce(' ('||v.ext_no||')','');
  -- مبالغ موجبة = مدين. تُقلب للإشعارات الدائنة
  if sd='sale' then ls:=ls||jsonb_build_object('account',app.acc(c,'receivable'),'partner',pr.id,'amt',v.total,'memo',nm); if v.vat>0 then ls:=ls||jsonb_build_object('account',app.acc(c,'vat_out'),'amt',-v.vat,'memo',nm); end if;
  else ls:=ls||jsonb_build_object('account',app.acc(c,'payable'),'partner',pr.id,'amt',-v.total,'memo',nm); if v.vat>0 then ls:=ls||jsonb_build_object('account',app.acc(c,'vat_in'),'amt',v.vat,'memo',nm); end if; end if;
  for l in select il.*,q.track,q.income_account,q.expense_account from public.invoice_lines il left join public.products q on q.id=il.product_id where il.invoice_id=i order by il.product_id nulls first,il.line_no loop
    if sd='sale' then ls:=ls||jsonb_build_object('account',coalesce(l.account_id,l.income_account,app.acc(c,'sales')),'cost_center',l.cost_center_id,'amt',-l.net,'memo',l.name);
      -- الإشعار المدين زيادة في القيمة فقط، فلا يحرك المخزون
      if l.track and v.kind<>'sale_debit' then
        if neg and not coalesce((v.meta->>'restock')::boolean,true) then x:=0; else
        x:=case when neg then app.stock_move(c,l.product_id,v.date,l.qty,coalesce((select round(ol.cost/ol.qty*l.qty,2) from public.invoice_lines ol where ol.invoice_id=v.orig_id and ol.product_id=l.product_id and ol.cost is not null order by ol.line_no limit 1),(select round(case when qty>0 then value/qty else coalesce(buy_price,0) end*l.qty,2) from public.products where id=l.product_id)),i,nm) else app.stock_move(c,l.product_id,v.date,-l.qty,null,i,nm) end; end if;
        update public.invoice_lines set cost=x where id=l.id; if x>0 then ls:=ls||jsonb_build_object('account',app.acc(c,'cogs'),'cost_center',l.cost_center_id,'amt',x,'memo',l.name)||jsonb_build_object('account',app.acc(c,'inventory'),'amt',-x,'memo',l.name); end if; end if;
    else
      if not l.track or l.track is null or v.kind='purchase_debit' then ls:=ls||jsonb_build_object('account',coalesce(l.account_id,case when l.track then app.acc(c,'cogs') end,l.expense_account,app.acc(c,'purchases')),'cost_center',l.cost_center_id,'amt',l.net,'memo',l.name);
      elsif not neg then x:=app.stock_move(c,l.product_id,v.date,l.qty,l.net,i,nm); update public.invoice_lines set cost=x where id=l.id; ls:=ls||jsonb_build_object('account',app.acc(c,'inventory'),'amt',x,'memo',l.name);
      elsif not coalesce((v.meta->>'restock')::boolean,true) then ls:=ls||jsonb_build_object('account',app.acc(c,'cogs'),'cost_center',l.cost_center_id,'amt',l.net,'memo',l.name);
      else x:=app.stock_move(c,l.product_id,v.date,-l.qty,null,i,nm); update public.invoice_lines set cost=x where id=l.id; ls:=ls||jsonb_build_object('account',app.acc(c,'inventory'),'amt',x,'memo',l.name); if l.net<>x then ls:=ls||jsonb_build_object('account',app.acc(c,'cogs'),'cost_center',l.cost_center_id,'amt',l.net-x,'memo','فرق تكلفة مرتجع '||l.name); end if; end if; end if; end loop;
  select jsonb_agg(g-'amt'||jsonb_build_object('debit',greatest(a,0),'credit',greatest(-a,0)) order by ord) into ls from (select q.g,case when neg then -(q.g->>'amt')::numeric else (q.g->>'amt')::numeric end a,ord from jsonb_array_elements(ls) with ordinality q(g,ord)) z where a<>0;
  e:=app.make_entry(c,v.date,'invoice',nm||' — '||pr.name,i,ls);
  -- عدّاد وسلسلة تجزئة لفواتير المبيعات: أي حذف أو تبديل يكسر السلسلة
  if sd='sale' then perform pg_advisory_xact_lock(hashtextextended(c::text,7)); select max(icv) into mx from public.invoices where company_id=c; select hash into ph from public.invoices where company_id=c and icv=mx; ph:=coalesce(ph,encode(sha256('0'::bytea),'hex')); mx:=coalesce(mx,0)+1;
    h:=encode(sha256(convert_to(concat_ws('|',ph,mx,v.uuid,no_,v.kind,v.date,pr.id,v.net,v.vat,v.total),'UTF8')),'hex'); end if;
  update public.invoices set status='posted',no=no_,entry_id=e,icv=mx,prev_hash=ph,hash=h,issued_at=now(),posted_by=auth.uid(),posted_at=now(),version=version+1,zatca_status=case when sd='sale' then 'pending' else 'none' end where id=i;
  if neg and v.orig_id is not null then x:=least(v.total,app.open_inv(v.orig_id)); if x>0 then insert into public.allocations(company_id,date,credit_id,invoice_id,amount) values(c,v.date,i,v.orig_id,x); end if; end if;
  if v.cash_account_id is not null then pay:=app.make_payment(c,case sd when 'sale' then 'receipt' else 'payment' end,v.date,pr.id,v.cash_account_id,v.total,'cash','سداد '||nm,null); insert into public.allocations(company_id,date,payment_id,invoice_id,amount) values(c,v.date,pay,i,v.total); end if; end $$;

create or replace function public.post_invoice(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); r record; begin perform app.need(c,'accountant'); select * into r from invoices where id=app.u(p,'id') and company_id=c; if not found then perform app.fail('المستند غير موجود'); end if; perform app.may_post(c,r.created_by); perform app.post_invoice(r.id,coalesce((p->>'override')::boolean,false)); return (select jsonb_build_object('id',id,'no',no,'status',status) from invoices where id=r.id); end $$;

create or replace function public.list_invoices(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); q text=app.t(p,'q'); lim int=least(coalesce(app.n(p,'limit')::int,50),200); res jsonb; begin perform app.need(c,'viewer');
  with f as (select v.*,pr.name partner from invoices v join partners pr on pr.id=v.partner_id where v.company_id=c and (app.t(p,'kind') is null or v.kind=p->>'kind') and (app.t(p,'side') is null or app.side(v.kind)=p->>'side') and (app.t(p,'status') is null or status=p->>'status') and (app.u(p,'partner_id') is null or partner_id=app.u(p,'partner_id')) and (app.d(p,'from') is null or date>=app.d(p,'from')) and (app.d(p,'to') is null or date<=app.d(p,'to')) and (q is null or v.no ilike '%'||q||'%' or v.ext_no ilike '%'||q||'%' or pr.name ilike '%'||q||'%' or v.total::text like q||'%')),
  o as (select f.*,case when status='posted' then case when kind like '%\_credit' then app.free_credit(id) else app.open_inv(id) end end open from f where not coalesce((p->>'open')::boolean,false) or status='posted'), g as (select * from o where not coalesce((p->>'open')::boolean,false) or open>0)
  select jsonb_build_object('total',(select count(*) from g),'sum',(select coalesce(sum(case when kind like '%\_credit' then -total else total end),0) from g where status='posted'),'open',(select coalesce(sum(case when kind like '%\_credit' then -open else open end),0) from g),'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'no',no,'ext_no',ext_no,'date',date,'due_date',due_date,'partner_id',partner_id,'partner',partner,'status',status,'net',net,'vat',vat,'total',total,'open',open,'zatca',zatca_status) order by date desc,created_at desc) from (select * from g order by date desc,created_at desc limit lim offset coalesce(app.n(p,'offset')::int,0)) z),'[]')) into res; return res; end $$;
create or replace function public.get_invoice(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); r jsonb; begin perform app.need(c,'viewer'); select to_jsonb(v)||jsonb_build_object('lines',(select jsonb_agg(to_jsonb(l) order by line_no) from invoice_lines l where invoice_id=v.id),'partner',(select to_jsonb(x) from partners x where id=v.partner_id),'orig_no',(select no from invoices where id=v.orig_id),'entry_no',(select no from journal_entries where id=v.entry_id),'open',case when status='posted' then case when kind like '%\_credit' then app.free_credit(id) else app.open_inv(id) end end,
   'taxes',(select jsonb_agg(jsonb_build_object('name',t.name,'category',t.category,'rate',z.rate,'net',z.a,'vat',z.b,'reason',t.reason)) from (select tax_code_id,rate,sum(net) a,round(sum(net)*rate/100,2) b from invoice_lines where invoice_id=v.id group by 1,2) z join tax_codes t on t.id=z.tax_code_id),
   'notes_list',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'no',no,'kind',kind,'date',date,'total',total)),'[]') from invoices where orig_id=v.id and status='posted'),
   'allocs',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'date',a.date,'amount',a.amount,'no',coalesce(y.no,z.no)) order by a.id),'[]') from allocations a left join payments y on y.id=a.payment_id left join invoices z on z.id=a.credit_id where a.invoice_id=v.id and a.void_date is null)) into r from invoices v where id=app.u(p,'id') and company_id=c; if r is null then perform app.fail('المستند غير موجود'); end if; return r; end $$;

-- ---------------------------------------------------------------- السندات والتسويات
create or replace function app.make_payment(c uuid, k text, dt date, pr uuid, cash uuid, amt numeric, m text, memo_ text, ck uuid) returns uuid language plpgsql as $$
declare i uuid=gen_random_uuid(); no_ text; e uuid; nm text; r text; begin perform app.open_date(c,dt);
  if not exists(select 1 from public.accounts where id=cash and company_id=c and role in('cash','bank') and active) then perform app.fail('اختر الصندوق أو البنك'); end if; select name into nm from public.partners where id=pr and company_id=c; if nm is null then perform app.fail('اختر الطرف'); end if; if coalesce(amt,0)<=0 then perform app.fail('أدخل مبلغاً أكبر من صفر'); end if; amt:=round(amt,2);
  no_:=app.next_no(c,k,extract(year from dt)::int); r:=case k when 'receipt' then 'receivable' else 'payable' end;
  e:=app.make_entry(c,dt,'payment',case k when 'receipt' then 'سند قبض ' else 'سند صرف ' end||no_||' — '||nm,i,jsonb_build_array(jsonb_build_object('account',cash,'debit',case when k='receipt' then amt else 0 end,'credit',case when k='payment' then amt else 0 end,'memo',coalesce(memo_,'')),jsonb_build_object('account',app.acc(c,r),'partner',pr,'credit',case when k='receipt' then amt else 0 end,'debit',case when k='payment' then amt else 0 end,'memo',coalesce(memo_,''))));
  insert into public.payments(id,company_id,kind,no,date,partner_id,cash_account_id,amount,method,memo,entry_id,client_key,created_by) values(i,c,k,no_,dt,pr,cash,amt,coalesce(m,'cash'),coalesce(memo_,''),e,ck,auth.uid()); return i; end $$;

create or replace function app.alloc(c uuid, dt date, pay uuid, cr uuid, inv uuid, amt numeric) returns void language plpgsql as $$
declare v record; free numeric; op numeric; pr uuid; sd text; d0 date; begin amt:=round(amt,2); if amt<=0 then return; end if; select * into v from public.invoices where id=inv and company_id=c for no key update; if not found or v.status<>'posted' or v.kind like '%\_credit' then perform app.fail('الفاتورة غير صالحة للتسوية'); end if;
  if pay is not null then select partner_id,case kind when 'receipt' then 'sale' else 'purchase' end,date into pr,sd,d0 from public.payments where id=pay and company_id=c for no key update; free:=app.free_pay(pay); else select partner_id,app.side(kind),date into pr,sd,d0 from public.invoices where id=cr and company_id=c and kind like '%\_credit' and status='posted' for no key update; free:=app.free_credit(cr); end if;
  if pr is distinct from v.partner_id or sd is distinct from app.side(v.kind) then perform app.fail('السند والفاتورة لطرفين مختلفين'); end if; op:=app.open_inv(inv); if amt>op then perform app.fail('المتبقي في الفاتورة '||v.no||' هو '||op); end if; if amt>free then perform app.fail('المتاح للتسوية '||free); end if;
  insert into public.allocations(company_id,date,payment_id,credit_id,invoice_id,amount) values(c,greatest(dt,v.date,d0),pay,cr,inv,amt); end $$;

create or replace function public.save_payment(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid; r record; x jsonb; begin perform app.need(c,'accountant'); if p->>'kind' not in('receipt','payment') then perform app.fail('نوع السند غير معروف'); end if;
  if app.u(p,'client_key') is not null then select id,no into r from payments where company_id=c and client_key=app.u(p,'client_key'); if found then return jsonb_build_object('id',r.id,'no',r.no,'repeat',true); end if; end if;
  i:=app.make_payment(c,p->>'kind',app.d(p,'date'),app.u(p,'partner_id'),app.u(p,'cash_account_id'),app.n(p,'amount'),p->>'method',p->>'memo',app.u(p,'client_key'));
  if coalesce((p->>'auto')::boolean,false) then perform app.auto_alloc(c,i); else for x in select * from jsonb_array_elements(coalesce(p->'allocs','[]')) loop perform app.alloc(c,app.d(p,'date'),i,null,app.u(x,'invoice'),coalesce(app.n(x,'amount'),0)); end loop; end if;
  return (select jsonb_build_object('id',id,'no',no) from payments where id=i); end $$;
create or replace function app.auto_alloc(c uuid, pay uuid) returns void language plpgsql as $$ declare y record; v record; f numeric; begin select * into y from public.payments where id=pay; f:=app.free_pay(pay);
  for v in select id,app.open_inv(id) o from public.invoices where company_id=c and partner_id=y.partner_id and status='posted' and kind not like '%\_credit' and app.side(kind)=case y.kind when 'receipt' then 'sale' else 'purchase' end order by due_date,date,no loop exit when f<=0; if v.o>0 then perform app.alloc(c,y.date,pay,null,v.id,least(v.o,f)); f:=f-least(v.o,f); end if; end loop; end $$;
create or replace function public.allocate(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); x jsonb; begin perform app.need(c,'accountant'); if app.n(p,'remove') is not null then update allocations set void_date=greatest(date,app.today()) where id=app.n(p,'remove')::bigint and company_id=c and void_date is null; return '{"ok":true}'; end if;
  for x in select * from jsonb_array_elements(p->'allocs') loop perform app.alloc(c,coalesce(app.d(p,'date'),app.today()),app.u(p,'payment'),app.u(p,'credit'),app.u(x,'invoice'),coalesce(app.n(x,'amount'),0)); end loop; return '{"ok":true}'; end $$;
create or replace function public.void_payment(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); y record; d date=coalesce(app.d(p,'date'),app.today()); begin perform app.need(c,'accountant'); select * into y from payments where id=app.u(p,'id') and company_id=c for no key update; if not found or y.void_date is not null then perform app.fail('السند غير موجود أو أُلغي'); end if; if app.t(p,'reason') is null then perform app.fail('اكتب سبب الإلغاء'); end if;
  if exists(select 1 from journal_lines where entry_id=y.entry_id and bank_line_id is not null) then perform app.fail('السند مطابق مع كشف البنك. ألغِ المطابقة أولاً'); end if;
  perform app.reverse(y.entry_id,d,'إلغاء '||y.no||': '||app.t(p,'reason')); update allocations set void_date=greatest(d,date) where payment_id=y.id and void_date is null; update payments set void_date=d,void_reason=app.t(p,'reason') where id=y.id; return '{"ok":true}'; end $$;
create or replace function public.list_payments(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); q text=app.t(p,'q'); res jsonb; begin perform app.need(c,'viewer'); with f as (select y.*,pr.name partner,a.name cash from payments y join partners pr on pr.id=y.partner_id join accounts a on a.id=y.cash_account_id where y.company_id=c and (app.t(p,'kind') is null or y.kind=p->>'kind') and (app.u(p,'partner_id') is null or partner_id=app.u(p,'partner_id')) and (app.d(p,'from') is null or date>=app.d(p,'from')) and (app.d(p,'to') is null or date<=app.d(p,'to')) and (q is null or y.no ilike '%'||q||'%' or pr.name ilike '%'||q||'%' or y.memo ilike '%'||q||'%' or y.amount::text like q||'%'))
  select jsonb_build_object('total',(select count(*) from f),'sum',(select coalesce(sum(amount),0) from f where void_date is null),'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'no',no,'date',date,'partner',partner,'partner_id',partner_id,'cash',cash,'amount',amount,'method',method,'memo',memo,'void_date',void_date,'void_reason',void_reason,'entry_id',entry_id,'free',app.free_pay(id)) order by date desc,created_at desc) from (select * from f order by date desc,created_at desc limit least(coalesce(app.n(p,'limit')::int,50),200) offset coalesce(app.n(p,'offset')::int,0)) z),'[]')) into res; return res; end $$;

-- ---------------------------------------------------------------- المخزون
create or replace function public.stock_adjust(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); x jsonb; pd record; q numeric; v numeric; ls jsonb='[]'; e uuid; src uuid=gen_random_uuid(); op boolean=coalesce((p->>'opening')::boolean,false); m text=coalesce(app.t(p,'memo'),case when op then 'رصيد مخزون افتتاحي' end); cnt uuid; begin perform app.need(c,'accountant'); perform app.open_date(c,app.d(p,'date')); if m is null then perform app.fail('اكتب سبب التسوية'); end if; cnt:=app.acc(c,case when op then 'opening' else 'stock_diff' end);
  for x in select value from jsonb_array_elements(p->'lines') order by value->>'product_id' loop select * into pd from products where id=app.u(x,'product_id') and company_id=c for no key update; if not found or not pd.track then perform app.fail('فعّل تتبع المخزون للمنتج أولاً'); end if;
    q:=case when x ? 'counted' then app.n(x,'counted')-pd.qty else app.n(x,'qty') end; if coalesce(q,0)=0 then continue; end if;
    if q>0 then v:=round(q*coalesce(app.n(x,'cost'),case when pd.qty>0 then pd.value/pd.qty end,pd.buy_price,0),2); if v<=0 then perform app.fail('أدخل تكلفة الوحدة للمنتج «'||pd.name||'»'); end if; v:=app.stock_move(c,pd.id,app.d(p,'date'),q,v,src,m); else v:=-app.stock_move(c,pd.id,app.d(p,'date'),q,null,src,m); end if;
    if v<>0 then ls:=ls||jsonb_build_object('account',app.acc(c,'inventory'),'debit',greatest(v,0),'credit',greatest(-v,0),'memo',pd.name)||jsonb_build_object('account',cnt,'debit',greatest(-v,0),'credit',greatest(v,0),'memo',pd.name); end if; end loop;
  if jsonb_array_length(ls)=0 then perform app.fail('لا فروق للتسوية'); end if; e:=app.make_entry(c,app.d(p,'date'),'stock',m,src,ls); return (select jsonb_build_object('id',id,'no',no) from journal_entries where id=e); end $$;
create or replace function public.stock_card(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); begin perform app.need(c,'viewer'); return coalesce((select jsonb_agg(z order by id desc) from (select id,date,qty,value,memo,sum(qty) over(order by id) bal_qty,sum(value) over(order by id) bal_value from stock_moves where company_id=c and product_id=app.u(p,'product_id') order by id desc limit 500) z),'[]'); end $$;

-- ---------------------------------------------------------------- الأتمتة: المتكررة والعكسية والإهلاك
create or replace function public.save_recurring(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid=app.u(p,'id'); a numeric; b numeric; begin perform app.need(c,'accountant'); if app.t(p,'name') is null then perform app.fail('اكتب اسم القيد المتكرر'); end if;
  if i is not null and p ? 'active' and not p ? 'lines' then update recurring set active=(p->>'active')::boolean where id=i and company_id=c; return '{"ok":true}'; end if;
  select coalesce(sum(app.n(x,'debit')),0),coalesce(sum(app.n(x,'credit')),0) into a,b from jsonb_array_elements(p->'lines') x; if a<>b or a=0 then perform app.fail('القيد غير متوازن: مدين '||a||' ودائن '||b); end if; if app.d(p,'start_date') is null then perform app.fail('اختر تاريخ البداية'); end if;
  if i is null then insert into recurring(company_id,name,every,start_date,next_date,end_date,lines,created_by) values(c,app.t(p,'name'),coalesce(p->>'every','month'),app.d(p,'start_date'),app.d(p,'start_date'),app.d(p,'end_date'),p->'lines',auth.uid()) returning id into i; else update recurring set name=app.t(p,'name'),end_date=app.d(p,'end_date'),lines=p->'lines' where id=i and company_id=c; end if; return jsonb_build_object('id',i); end $$;
create or replace function public.list_recurring(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$ declare c uuid=app.co(p); begin perform app.need(c,'viewer'); return coalesce((select jsonb_agg(to_jsonb(r) order by active desc,next_date) from recurring r where company_id=c),'[]'); end $$;

create or replace function public.save_asset(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); i uuid; begin perform app.need(c,'accountant'); if app.t(p,'name') is null or app.d(p,'date') is null or coalesce(app.n(p,'cost'),0)<=0 or coalesce(app.n(p,'months'),0)<1 then perform app.fail('أكمل الاسم والتاريخ والتكلفة والعمر'); end if; if coalesce(app.n(p,'salvage'),0)+coalesce(app.n(p,'opening_dep'),0)>app.n(p,'cost') then perform app.fail('القيمة المتبقية والإهلاك السابق أكبر من التكلفة'); end if;
  insert into assets(company_id,name,date,cost,salvage,months,opening_dep,dep_until,cost_center_id) values(c,app.t(p,'name'),app.d(p,'date'),app.n(p,'cost'),coalesce(app.n(p,'salvage'),0),app.n(p,'months')::int,coalesce(app.n(p,'opening_dep'),0),app.d(p,'dep_until'),app.u(p,'cost_center_id')) returning id into i; return jsonb_build_object('id',i); end $$;
create or replace function public.list_assets(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$ declare c uuid=app.co(p); begin perform app.need(c,'viewer'); return coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('book',cost-opening_dep-depreciated) order by date) from assets r where company_id=c),'[]'); end $$;
create or replace function public.depreciate(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
/* قسط ثابت شهري، قيد واحد لكل شهر حتى الشهر المطلوب */
declare c uuid=app.co(p); m date=(date_trunc('month',app.d(p,'month'))+interval '1 month -1 day')::date; cur date; a record; ls jsonb; v numeric; n int=0; first date; begin perform app.need(c,'accountant'); if m>(date_trunc('month',app.today())+interval '1 month -1 day')::date then perform app.fail('الشهر في المستقبل'); end if; perform 1 from companies where id=c for no key update;
  select min(coalesce(dep_until+1,date)) into first from assets where company_id=c and active and cost-salvage-opening_dep-depreciated>0; if first is null then return '{"entries":0}'; end if; cur:=(date_trunc('month',first)+interval '1 month -1 day')::date;
  while cur<=m loop ls:='[]'; for a in select * from assets where company_id=c and active and cost-salvage-opening_dep-depreciated>0 and date<=cur and (dep_until is null or dep_until<cur) for no key update loop v:=least(round((a.cost-a.salvage)/a.months,2),a.cost-a.salvage-a.opening_dep-a.depreciated); ls:=ls||jsonb_build_object('account',app.acc(c,'depreciation'),'cost_center',a.cost_center_id,'debit',v,'memo','إهلاك '||a.name)||jsonb_build_object('account',app.acc(c,'acc_dep'),'credit',v,'memo','إهلاك '||a.name); update assets set depreciated=depreciated+v,dep_until=cur where id=a.id; end loop;
    if jsonb_array_length(ls)>0 then perform app.make_entry(c,cur,'depreciation','إهلاك شهر '||to_char(cur,'YYYY-MM'),null,ls); n:=n+1; end if; cur:=(date_trunc('month',cur+1)+interval '1 month -1 day')::date; end loop; return jsonb_build_object('entries',n); end $$;

create or replace function public.run_due(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
/* يُستدعى عند الدخول: يرحّل القيود المتكررة والعكسية المستحقة. ما وقع في فترة مقفلة يُذكر ولا يُرحَّل */
declare c uuid=app.co(p); r record; e record; n int=0; k int=0; bad jsonb='[]'; i uuid; nx date; g int; begin perform app.need(c,'accountant');
  for r in select * from recurring where company_id=c and active and next_date<=app.today() for no key update skip locked loop nx:=r.next_date; g:=0;
    begin while nx<=app.today() and (r.end_date is null or nx<=r.end_date) and g<60 loop insert into journal_entries(company_id,date,kind,memo,source_id,created_by) values(c,nx,'recurring',r.name,r.id,auth.uid()) returning id into i; perform app.put_lines(c,i,nx,r.lines,true); perform app.post_entry(i); n:=n+1; g:=g+1;
        nx:=case r.every when 'week' then nx+7 else (r.start_date+(((extract(year from nx)-extract(year from r.start_date))*12+extract(month from nx)-extract(month from r.start_date)+case r.every when 'month' then 1 when 'quarter' then 3 else 12 end)||' months')::interval)::date end; end loop;
      update recurring set next_date=nx,active=(r.end_date is null or nx<=r.end_date) where id=r.id; exception when sqlstate 'P0001' then n:=n-g; bad:=bad||jsonb_build_object('name',r.name,'error',sqlerrm); end; end loop;
  for e in select * from journal_entries where company_id=c and status='posted' and auto_reverse<=app.today() and reversed_by is null for no key update skip locked loop begin perform app.reverse(e.id,e.auto_reverse,'عكس تلقائي للقيد '||e.no); k:=k+1; exception when sqlstate 'P0001' then bad:=bad||jsonb_build_object('name',e.no,'error',sqlerrm); end; end loop;
  return jsonb_build_object('recurring',n,'reversed',k,'errors',bad); end $$;

-- ---------------------------------------------------------------- مطابقة البنك
create or replace function public.bank_import(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
/* إعادة استيراد الكشف نفسه لا تكرر حركاته، والحركات المتطابقة داخل الملف تُرقَّم */
declare c uuid=app.co(p); a uuid=app.u(p,'account_id'); n int; begin perform app.need(c,'accountant'); if not exists(select 1 from accounts where id=a and company_id=c and role in('bank','cash')) then perform app.fail('اختر حساب البنك'); end if; if jsonb_array_length(p->'lines')>5000 then perform app.fail('الحد 5000 حركة في المرة الواحدة'); end if;
  insert into bank_lines(company_id,account_id,date,amount,memo,ref,seq) select c,a,d,m,t,r,row_number() over(partition by d,m,t,r) from (select (x->>'date')::date d,round(app.n(x,'amount'),2) m,left(coalesce(trim(x->>'memo'),''),300) t,left(coalesce(trim(x->>'ref'),''),100) r from jsonb_array_elements(p->'lines') x) z where m<>0 on conflict do nothing; get diagnostics n=row_count; return jsonb_build_object('added',n,'matched',app.bank_auto(c,a)); end $$;
create or replace function app.bank_auto(c uuid, a uuid) returns int language plpgsql as $$ declare b record; j bigint; n int=0; cnt int; begin
  for b in select * from public.bank_lines where company_id=c and account_id=a and journal_line_id is null order by date,id loop
    select count(*),min(id) into cnt,j from (select l.id from public.journal_lines l where l.company_id=c and l.account_id=a and l.posted and l.bank_line_id is null and l.debit-l.credit=b.amount and l.date between b.date-3 and b.date+3 and not exists(select 1 from public.journal_entries e where e.id=l.entry_id and (e.reversed_by is not null or e.reversal_of is not null)) limit 2) z;
    if cnt=1 and (select count(*) from public.bank_lines x where company_id=c and account_id=a and journal_line_id is null and amount=b.amount and date between b.date-3 and b.date+3)=1 then update public.bank_lines set journal_line_id=j where id=b.id; update public.journal_lines set bank_line_id=b.id where id=j; n:=n+1; end if; end loop; return n; end $$;
create or replace function public.bank_match(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); b record; l record; e uuid; j bigint; begin perform app.need(c,'accountant'); if p->>'action'='auto' then return jsonb_build_object('matched',app.bank_auto(c,app.u(p,'account_id'))); end if; select * into b from bank_lines where id=app.n(p,'id')::bigint and company_id=c for no key update; if not found then perform app.fail('حركة البنك غير موجودة'); end if;
  if p->>'action'='unmatch' then update journal_lines set bank_line_id=null where id=b.journal_line_id; update bank_lines set journal_line_id=null where id=b.id; return '{"ok":true}'; end if; if b.journal_line_id is not null then perform app.fail('الحركة مطابقة من قبل'); end if;
  if p->>'action'='delete' then delete from bank_lines where id=b.id; return '{"ok":true}'; end if;
  if p->>'action'='entry' then e:=app.make_entry(c,b.date,'bank',coalesce(app.t(p,'memo'),nullif(b.memo,''),'حركة بنكية'),null,jsonb_build_array(jsonb_build_object('account',b.account_id,'debit',greatest(b.amount,0),'credit',greatest(-b.amount,0),'memo',b.memo),jsonb_build_object('account',p->>'account','partner',p->>'partner','cost_center',p->>'cost_center','debit',greatest(-b.amount,0),'credit',greatest(b.amount,0),'memo',b.memo))); select id into j from journal_lines where entry_id=e and account_id=b.account_id order by line_no limit 1; else j:=app.n(p,'line')::bigint; end if;
  select * into l from journal_lines where id=j and company_id=c for no key update; if not found or not l.posted or l.account_id<>b.account_id or l.bank_line_id is not null or l.debit-l.credit<>b.amount then perform app.fail('سطر الدفتر لا يطابق مبلغ حركة البنك'); end if; update bank_lines set journal_line_id=j where id=b.id; update journal_lines set bank_line_id=b.id where id=j; return '{"ok":true}'; end $$;
create or replace function public.bank_view(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); a uuid=app.u(p,'account_id'); d date=coalesce(app.d(p,'to'),app.today()); begin perform app.need(c,'viewer'); return jsonb_build_object('book',(select coalesce(sum(debit-credit),0) from journal_lines where company_id=c and account_id=a and posted and date<=d),'bank',(select coalesce(sum(amount),0) from bank_lines where company_id=c and account_id=a and date<=d),'matched',(select count(*) from bank_lines where company_id=c and account_id=a and journal_line_id is not null),
  'bank_open',coalesce((select jsonb_agg(z) from (select id,date,amount,memo,ref from bank_lines where company_id=c and account_id=a and journal_line_id is null and date<=d order by date,id limit 300) z),'[]'),'book_open',coalesce((select jsonb_agg(z) from (select l.id,l.date,l.debit-l.credit amount,coalesce(nullif(l.memo,''),e.memo) memo,e.no,l.entry_id from journal_lines l join journal_entries e on e.id=l.entry_id where l.company_id=c and l.account_id=a and l.posted and l.bank_line_id is null and l.date<=d order by l.date,l.id limit 300) z),'[]'),
  'done',coalesce((select jsonb_agg(z) from (select b.id,b.date,b.amount,b.memo,e.no from bank_lines b join journal_lines l on l.id=b.journal_line_id join journal_entries e on e.id=l.entry_id where b.company_id=c and b.account_id=a order by b.date desc,b.id desc limit 50) z),'[]')); end $$;

-- ---------------------------------------------------------------- الإقفال
create or replace function public.set_lock(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); d date=app.d(p,'date'); o date; n int; begin perform app.need(c,'accountant'); select locked_until into o from companies where id=c for no key update; if o is not null and (d is null or d<o) then perform app.need(c,'owner'); if exists(select 1 from journal_entries where company_id=c and kind='closing' and status='posted' and reversed_by is null and date>coalesce(d,'1900-01-01')) then perform app.fail('سنة مقفلة داخل هذه الفترة. ألغِ إقفال السنة أولاً'); end if; end if; if d>app.today() then perform app.fail('لا يُقفل تاريخ في المستقبل'); end if;
  if d is not null then select (select count(*) from journal_entries where company_id=c and status='draft' and date<=d)+(select count(*) from invoices where company_id=c and status='draft' and date<=d) into n; if n>0 then perform app.fail('توجد '||n||' مسودة بتاريخ داخل الفترة. رحّلها أو احذفها أولاً'); end if; end if; update companies set locked_until=d where id=c; return '{"ok":true}'; end $$;
create or replace function public.close_year(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); y int=app.n(p,'year')::int; f date=make_date(y,1,1); t date=make_date(y,12,31); ls jsonb; net numeric; e uuid; x text; lk date; begin perform app.need(c,'owner'); select locked_until into lk from companies where id=c for no key update; if t>=app.today() then perform app.fail('سنة '||y||' لم تنتهِ بعد'); end if;
  if exists(select 1 from journal_entries where company_id=c and kind='closing' and status='posted' and reversed_by is null and date=t) then perform app.fail('سنة '||y||' مقفلة من قبل'); end if;
  if exists(select 1 from journal_entries where company_id=c and status='draft' and date<=t) or exists(select 1 from invoices where company_id=c and status='draft' and date<=t) then perform app.fail('توجد مسودات لم تُرحَّل حتى نهاية '||y); end if;
  select string_agg(distinct extract(year from l.date)::text,'، ') into x from journal_lines l join accounts a on a.id=l.account_id where l.company_id=c and l.posted and l.date<f and a.type in('revenue','cogs','expense') and not exists(select 1 from journal_entries k where k.company_id=c and k.kind='closing' and k.status='posted' and k.reversed_by is null and k.date=make_date(extract(year from l.date)::int,12,31)); if x is not null then perform app.fail('أقفل السنوات السابقة أولاً: '||x); end if;
  select jsonb_agg(jsonb_build_object('account',account_id,'cost_center',cost_center_id,'debit',greatest(-b,0),'credit',greatest(b,0),'memo','إقفال '||y)),coalesce(sum(b),0) into ls,net from (select l.account_id,l.cost_center_id,sum(l.debit-l.credit) b from journal_lines l join accounts a on a.id=l.account_id where l.company_id=c and l.posted and l.date between f and t and a.type in('revenue','cogs','expense') group by 1,2 having sum(l.debit-l.credit)<>0) z; if ls is null then perform app.fail('لا حركات لإقفالها في '||y); end if;
  if net<>0 then ls:=ls||jsonb_build_object('account',app.acc(c,'retained'),'debit',greatest(net,0),'credit',greatest(-net,0),'memo','صافي نتيجة '||y); end if;
  if lk>=t then update companies set locked_until=t-1 where id=c; end if; e:=app.make_entry(c,t,'closing','إقفال السنة المالية '||y,null,ls); update companies set locked_until=greatest(coalesce(lk,t),t) where id=c; return (select jsonb_build_object('id',id,'no',no,'net',-net) from journal_entries where id=e); end $$;
create or replace function public.reopen_year(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); y int=app.n(p,'year')::int; t date=make_date(y,12,31); e uuid; begin perform app.need(c,'owner'); perform 1 from companies where id=c for no key update; if app.t(p,'reason') is null then perform app.fail('اكتب سبب إعادة الفتح'); end if; if exists(select 1 from journal_entries where company_id=c and kind='closing' and reversed_by is null and status='posted' and date>t) then perform app.fail('أعد فتح السنوات اللاحقة أولاً'); end if; select id into e from journal_entries where company_id=c and kind='closing' and status='posted' and reversed_by is null and date=t; if e is null then perform app.fail('السنة غير مقفلة'); end if;
  update companies set locked_until=t-1 where id=c; perform app.reverse(e,t,'إعادة فتح '||y||': '||app.t(p,'reason')); return '{"ok":true}'; end $$;

-- ---------------------------------------------------------------- التقارير
-- قيود الإقفال وعكسها لا تدخل قائمة الدخل
create or replace view app.pl_lines as select l.* from public.journal_lines l join public.journal_entries e on e.id=l.entry_id left join public.journal_entries o on o.id=e.reversal_of where l.posted and e.kind<>'closing' and coalesce(o.kind,'')<>'closing';

create or replace function public.report(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
#variable_conflict use_column
declare c uuid=app.co(p); k text=p->>'type'; f date=app.d(p,'from'); t date=coalesce(app.d(p,'to'),app.today()); cc uuid=app.u(p,'cost_center_id'); r jsonb; pr uuid=app.u(p,'partner_id'); ac uuid=app.u(p,'account_id'); o numeric; begin perform app.need(c,'viewer'); f:=coalesce(f,make_date(extract(year from t)::int,1,1));
  if k='trial' then return coalesce((select jsonb_agg(z order by code) from (select a.id,a.code,a.name,a.type,coalesce(sum(l.debit-l.credit) filter(where l.date<f),0) open,coalesce(sum(l.debit) filter(where l.date>=f),0) dr,coalesce(sum(l.credit) filter(where l.date>=f),0) cr,coalesce(sum(l.debit-l.credit),0) bal from accounts a join journal_lines l on l.account_id=a.id and l.company_id=c and l.posted and l.date<=t and (cc is null or l.cost_center_id=cc) where a.company_id=c group by a.id) z),'[]');
  elsif k='income' then return jsonb_build_object('rows',coalesce((select jsonb_agg(z order by code) from (select a.id,a.code,a.name,a.type,sum(l.credit-l.debit) amt from app.pl_lines l join accounts a on a.id=l.account_id where l.company_id=c and l.date between f and t and a.type in('revenue','cogs','expense') and (cc is null or l.cost_center_id=cc) group by a.id having sum(l.credit-l.debit)<>0) z),'[]'),'from',f,'to',t);
  elsif k='balance' then return jsonb_build_object('rows',coalesce((select jsonb_agg(z order by code) from (select a.id,a.code,a.name,a.type,a.role,sum(l.debit-l.credit) amt from journal_lines l join accounts a on a.id=l.account_id where l.company_id=c and l.posted and l.date<=t and a.type in('asset','liability','equity') group by a.id having sum(l.debit-l.credit)<>0) z),'[]'),'profit',(select coalesce(sum(l.credit-l.debit),0) from journal_lines l join accounts a on a.id=l.account_id where l.company_id=c and l.posted and l.date<=t and a.type in('revenue','cogs','expense')),'to',t);
  elsif k='cash' then return (with m as (select l.entry_id,l.date,sum(l.debit-l.credit) v from journal_lines l join accounts a on a.id=l.account_id where l.company_id=c and l.posted and a.role in('cash','bank') and l.date<=t group by 1,2) select jsonb_build_object('open',coalesce(sum(v) filter(where date<f),0),'close',coalesce(sum(v),0),'rows',(select coalesce(jsonb_agg(z),'[]') from (select case when e.kind='payment' and y.kind='receipt' then 'customers' when e.kind='payment' then 'suppliers' when e.kind='opening' then 'opening' when v>0 then 'other_in' else 'other_out' end k,sum(v) v from m join journal_entries e on e.id=m.entry_id left join payments y on y.id=e.source_id where m.date>=f and v<>0 group by 1) z)) from m);
  elsif k='ledger' then if ac is null and pr is null then perform app.fail('اختر الحساب أو الطرف'); end if; if pr is not null and ac is null then ac:=null; end if;
    select coalesce(sum(debit-credit),0) into o from journal_lines l where company_id=c and posted and date<f and (ac is null or account_id=ac) and (pr is null or partner_id=pr) and (cc is null or cost_center_id=cc);
    return (with q as (select l.id,l.date,e.no,e.id entry_id,e.kind,e.source_id,coalesce(nullif(l.memo,''),e.memo) memo,e.memo head,a.name account,x.name partner,l.debit,l.credit,o+sum(l.debit-l.credit) over(order by l.date,e.no,l.id) bal,row_number() over(order by l.date,e.no,l.id) rn from journal_lines l join journal_entries e on e.id=l.entry_id join accounts a on a.id=l.account_id left join partners x on x.id=l.partner_id where l.company_id=c and l.posted and l.date between f and t and (ac is null or l.account_id=ac) and (pr is null or l.partner_id=pr) and (cc is null or l.cost_center_id=cc)) select jsonb_build_object('open',o,'dr',coalesce(sum(debit),0),'cr',coalesce(sum(credit),0),'count',count(*),'close',o+coalesce(sum(debit-credit),0),'rows',(select coalesce(jsonb_agg(z order by rn),'[]') from (select * from q order by rn limit least(coalesce(app.n(p,'limit')::int,500),5000) offset coalesce(app.n(p,'offset')::int,0)) z)) from q);
  elsif k='aging' then -- المفتوح في تاريخ التقرير، مع ما ليس له مستند حتى يساوي المجموع رصيد الدفتر
    return (with s as (select case p->>'side' when 'purchase' then 'purchase' else 'sale' end sd),
      d as (select v.partner_id,v.due_date,app.open_inv(v.id,t) o from invoices v,s where v.company_id=c and v.status='posted' and v.kind not like '%\_credit' and app.side(v.kind)=sd and v.date<=t),
      u as (select partner_id,app.free_pay(id,t) o from payments,s where company_id=c and date<=t and kind=case sd when 'sale' then 'receipt' else 'payment' end union all select partner_id,app.free_credit(id,t) from invoices,s where company_id=c and status='posted' and kind like '%\_credit' and app.side(kind)=sd and date<=t),
      l as (select partner_id,case when sd='sale' then sum(debit-credit) else sum(credit-debit) end b from journal_lines,s where company_id=c and posted and date<=t and account_id=(select id from accounts where company_id=c and role=case sd when 'sale' then 'receivable' else 'payable' end) group by partner_id,sd)
      select coalesce(jsonb_agg(z order by bal desc),'[]') from (select x.id,x.name,x.phone,x.credit_limit,b0,b30,b60,b90,b91,free,coalesce(l.b,0) bal,coalesce(l.b,0)-(b0+b30+b60+b90+b91-free) other from partners x left join l on l.partner_id=x.id cross join lateral (select coalesce(sum(o) filter(where due_date>=t),0) b0,coalesce(sum(o) filter(where t-due_date between 1 and 30),0) b30,coalesce(sum(o) filter(where t-due_date between 31 and 60),0) b60,coalesce(sum(o) filter(where t-due_date between 61 and 90),0) b90,coalesce(sum(o) filter(where t-due_date>90),0) b91 from d where partner_id=x.id) dd cross join lateral (select coalesce(sum(o),0) free from u where partner_id=x.id) uu where x.company_id=c and (coalesce(l.b,0)<>0 or b0+b30+b60+b90+b91+free<>0)) z);
  elsif k='vat' then return (with il as (select app.side(v.kind) sd,t2.category,l.tax_code_id,l.rate,case when v.kind like '%\_credit' then -1 else 1 end sg,v.id,sum(l.net) n from invoices v join invoice_lines l on l.invoice_id=v.id join tax_codes t2 on t2.id=l.tax_code_id where v.company_id=c and v.status='posted' and v.date between f and t group by 1,2,3,4,5,6), g as (select sd,category,rate,sum(n) filter(where sg=1) net,coalesce(sum(n) filter(where sg=-1),0) adj,sum(sg*round(n*rate/100,2)) vat from il group by 1,2,3),
      b as (select a.role,sum(l.credit-l.debit) v,sum(l.credit-l.debit) filter(where e.kind<>'invoice') other from journal_lines l join accounts a on a.id=l.account_id join journal_entries e on e.id=l.entry_id where l.company_id=c and l.posted and l.date between f and t and a.role in('vat_in','vat_out') group by 1)
      select jsonb_build_object('rows',(select coalesce(jsonb_agg(g order by sd desc,rate desc,category),'[]') from g),'out',(select coalesce(sum(vat),0) from g where sd='sale'),'in',(select coalesce(sum(vat),0) from g where sd='purchase'),'book_out',(select coalesce(sum(v),0) from b where role='vat_out'),'book_in',(select -coalesce(sum(v),0) from b where role='vat_in'),
       'others',(select coalesce(jsonb_agg(z),'[]') from (select l.date,e.no,e.id entry_id,a.name account,coalesce(nullif(l.memo,''),e.memo) memo,l.debit,l.credit from journal_lines l join accounts a on a.id=l.account_id join journal_entries e on e.id=l.entry_id where l.company_id=c and l.posted and l.date between f and t and a.role in('vat_in','vat_out') and e.kind<>'invoice' order by l.date limit 200) z)));
  elsif k='centers' then return coalesce((select jsonb_agg(z order by code) from (select x.code,x.name,sum(l.credit-l.debit) filter(where a.type='revenue') rev,sum(l.debit-l.credit) filter(where a.type='cogs') cogs,sum(l.debit-l.credit) filter(where a.type='expense') exp,sum(l.credit-l.debit) net from app.pl_lines l join accounts a on a.id=l.account_id and a.type in('revenue','cogs','expense') left join cost_centers x on x.id=l.cost_center_id where l.company_id=c and l.date between f and t group by 1,2) z),'[]');
  elsif k='partners' then return coalesce((select jsonb_object_agg(partner_id,b) from (select partner_id,sum(debit-credit) b from journal_lines where company_id=c and posted and partner_id is not null and date<=t and account_id in(select id from accounts where company_id=c and role in('receivable','payable')) group by 1) z),'{}');
  elsif k='accounts' then return coalesce((select jsonb_object_agg(account_id,b) from (select account_id,sum(debit-credit) b from journal_lines where company_id=c and posted and date<=t group by 1) z),'{}'); end if; perform app.fail('تقرير غير معروف'); return null; end $$;

create or replace function public.dashboard(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); t date=app.today(); m date=date_trunc('month',app.today())::date; begin perform app.need(c,'viewer'); return jsonb_build_object('today',t,
  'cash',(select coalesce(jsonb_agg(z),'[]') from (select a.id,a.name,a.role,coalesce(sum(l.debit-l.credit),0) bal from accounts a left join journal_lines l on l.account_id=a.id and l.company_id=c and l.posted and l.date<=t where a.company_id=c and a.role in('cash','bank') and a.active group by a.id order by a.code) z),
  'receivable',(select coalesce(sum(debit-credit),0) from journal_lines where company_id=c and posted and account_id=(select id from accounts where company_id=c and role='receivable')),'payable',(select coalesce(sum(credit-debit),0) from journal_lines where company_id=c and posted and account_id=(select id from accounts where company_id=c and role='payable')),
  'overdue',(select jsonb_build_object('n',count(*),'sum',coalesce(sum(o),0)) from (select app.open_inv(id) o from invoices where company_id=c and status='posted' and kind in('sale','sale_debit') and due_date<t) z where o>0),'due_bills',(select jsonb_build_object('n',count(*),'sum',coalesce(sum(o),0)) from (select app.open_inv(id) o from invoices where company_id=c and status='posted' and kind in('purchase','purchase_debit') and due_date<=t+7) z where o>0),
  'drafts',(select count(*) from journal_entries where company_id=c and status='draft')+(select count(*) from invoices where company_id=c and status='draft'),'zatca',(select count(*) from invoices where company_id=c and zatca_status in('pending','rejected')),'bank_open',(select count(*) from bank_lines where company_id=c and journal_line_id is null),
  'month',(select jsonb_build_object('rev',coalesce(sum(l.credit-l.debit) filter(where a.type='revenue'),0),'cost',coalesce(sum(l.debit-l.credit) filter(where a.type<>'revenue'),0)) from app.pl_lines l join accounts a on a.id=l.account_id and a.type in('revenue','cogs','expense') where l.company_id=c and l.date between m and t),
  'trend',(select jsonb_agg(z order by m0) from (select to_char(g,'YYYY-MM') m0,coalesce(q.rev,0) rev,coalesce(q.cost,0) cost from generate_series(m-interval '5 months',m,'1 month') g left join (select to_char(l.date,'YYYY-MM') k,sum(l.credit-l.debit) filter(where a.type='revenue') rev,sum(l.debit-l.credit) filter(where a.type<>'revenue') cost from app.pl_lines l join accounts a on a.id=l.account_id and a.type in('revenue','cogs','expense') where l.company_id=c and l.date>=(m-interval '5 months')::date and l.date<(m+interval '1 month')::date group by 1) q on q.k=to_char(g,'YYYY-MM')) z)); end $$;

create or replace function public.audit_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); begin perform app.need(c,'accountant'); return coalesce((select jsonb_agg(z order by id desc) from (select a.*,coalesce(m.name,u.email) who from audit_log a left join memberships m on m.company_id=c and m.user_id=a.user_id left join auth.users u on u.id=a.user_id where a.company_id=c and (app.t(p,'row') is null or a.row_id=p->>'row') and (app.t(p,'tbl') is null or a.tbl=p->>'tbl') and (app.n(p,'before') is null or a.id<app.n(p,'before')) and (app.d(p,'from') is null or a.at>=app.d(p,'from')) and (app.d(p,'to') is null or a.at<app.d(p,'to')+1) order by a.id desc limit least(coalesce(app.n(p,'limit')::int,100),500)) z),'[]'); end $$;

create or replace function public.export_company(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
declare c uuid=app.co(p); t text; r jsonb='{}'; x jsonb; begin perform app.need(c,'owner'); foreach t in array array['accounts','partners','cost_centers','tax_codes','products','product_prices','journal_entries','journal_lines','invoices','payments','allocations','stock_moves','bank_lines','recurring','assets','sequences','audit_log'] loop execute format('select coalesce(jsonb_agg(to_jsonb(z)),''[]'') from public.%I z where company_id=$1',t) into x using c; r:=r||jsonb_build_object(t,x); end loop;
  return jsonb_build_object('format','buhaira-erp','v',1,'at',now(),'company',(select to_jsonb(z) from companies z where id=c),'tables',r||jsonb_build_object('invoice_lines',(select coalesce(jsonb_agg(to_jsonb(l)),'[]') from invoice_lines l join invoices v on v.id=l.invoice_id where v.company_id=c))); end $$;

create or replace function public.check_integrity(p jsonb) returns jsonb language plpgsql stable security definer set search_path=public,app as $$
/* فحص ذاتي: يكشف أي تلاعب جرى خارج البرنامج */
declare c uuid=app.co(p); r jsonb='[]'; n bigint; b numeric; ph text=encode(sha256('0'::bytea),'hex'); v record; bad bigint=0; mx bigint=0; begin perform app.need(c,'accountant');
  select count(*) into n from (select entry_id from journal_lines where company_id=c and posted group by 1 having sum(debit)<>sum(credit)) z; r:=r||jsonb_build_object('t','توازن كل القيود المرحّلة','ok',n=0,'n',n);
  select coalesce(sum(debit-credit),0) into b from journal_lines where company_id=c and posted; r:=r||jsonb_build_object('t','مجموع المدين يساوي مجموع الدائن','ok',b=0,'n',b);
  select coalesce((select sum(value) from products where company_id=c),0)-coalesce((select sum(debit-credit) from journal_lines where company_id=c and posted and account_id=(select id from accounts where company_id=c and role='inventory')),0) into b; r:=r||jsonb_build_object('t','قيمة المخزون تطابق حساب المخزون','ok',b=0,'n',b);
  for v in select * from invoices where company_id=c and icv is not null order by icv loop mx:=mx+1; if v.icv<>mx or v.prev_hash<>ph or v.hash<>encode(sha256(convert_to(concat_ws('|',ph,v.icv,v.uuid,v.no,v.kind,v.date,v.partner_id,v.net,v.vat,v.total),'UTF8')),'hex') then bad:=bad+1; end if; ph:=v.hash; mx:=v.icv; end loop; r:=r||jsonb_build_object('t','سلسلة فواتير المبيعات متصلة وغير معدّلة','ok',bad=0,'n',bad);
  select count(*) into n from invoices v2 join journal_entries e on e.id=v2.entry_id where v2.company_id=c and v2.status='posted' and v2.total<>(select coalesce(sum(jl.debit+jl.credit),0) from journal_lines jl join accounts ja on ja.id=jl.account_id where jl.entry_id=e.id and ja.role in('receivable','payable')); r:=r||jsonb_build_object('t','كل فاتورة تطابق قيدها','ok',n=0,'n',n); return r; end $$;

-- ---------------------------------------------------------------- النقل من البرنامج السابق (إعادة التشغيل لا تكرر شيئاً)
create or replace function public.import_setup(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); x jsonb; r jsonb='{}'; i uuid; g record; n bigint; ar uuid; ap uuid; begin perform app.need(c,'owner'); perform 1 from companies where id=c for no key update; if exists(select 1 from journal_entries e where company_id=c and kind<>'import' and not(kind='closing' and exists(select 1 from journal_entries k where k.company_id=c and k.kind='import'))) then perform app.fail('النقل يكون إلى منشأة جديدة فارغة. أنشئ منشأة ثم انقل إليها'); end if;
  ar:=app.acc(c,'receivable'); ap:=app.acc(c,'payable');
  for x in select * from jsonb_array_elements(p->'partners') loop select id into i from partners where company_id=c and lower(trim(name))=lower(app.t(x,'name')); if i is null then insert into partners(company_id,kind,name,vat_no,cr_no,phone) values(c,x->>'kind',app.t(x,'name'),case when app.t(x,'vat_no') ~ '^3[0-9]{13}3$' then app.t(x,'vat_no') end,app.t(x,'cr_no'),app.t(x,'phone')) returning id into i; end if;
    for g in select value v from jsonb_array_elements(x->'keys') loop r:=r||jsonb_build_object(g.v->>'k',jsonb_build_object('partner',i,'account',case g.v->>'side' when 'customer' then ar else ap end)); end loop; end loop;
  for x in select * from jsonb_array_elements(p->'accounts') loop
    if app.t(x,'sys') is not null then i:=app.acc(c,x->>'sys'); else select id into i from accounts where company_id=c and name=app.t(x,'name') and type=x->>'type' and not is_group and coalesce(role,'') in('','cash','bank');
      if i is null then select * into g from accounts where company_id=c and is_group and type=x->>'type' order by length(code) desc,code limit 1; select greatest(max(code::numeric),(g.code||'500')::numeric)+1 into n from accounts where company_id=c and code like g.code||'%' and length(code)=length(g.code)+3; insert into accounts(company_id,code,name,type,role,parent_id) values(c,n::text,app.t(x,'name'),x->>'type',case when x->>'role' in('cash','bank') then x->>'role' end,g.id) returning id into i; end if; end if;
    r:=r||jsonb_build_object(x->>'key',jsonb_build_object('account',i)); end loop; return r; end $$;
create or replace function public.import_entries(p jsonb) returns jsonb language plpgsql security definer set search_path=public,app as $$
declare c uuid=app.co(p); x jsonb; e uuid; n int=0; begin perform app.need(c,'owner'); perform 1 from companies where id=c for no key update;
  for x in select * from jsonb_array_elements(p->'entries') loop if exists(select 1 from journal_entries where company_id=c and client_key=app.u(x,'key')) then continue; end if; if x->>'kind' not in('import','closing') then perform app.fail('نوع قيد غير مسموح'); end if;
    insert into journal_entries(company_id,date,kind,memo,client_key,created_by) values(c,app.d(x,'date'),x->>'kind',coalesce(x->>'memo',''),app.u(x,'key'),auth.uid()) returning id into e; perform app.put_lines(c,e,app.d(x,'date'),x->'lines',true); perform app.post_entry(e); n:=n+1; end loop; return jsonb_build_object('added',n); end $$;

-- ---------------------------------------------------------------- الصلاحيات: لا وصول لأي جدول، والدوال للمسجَّلين فقط
do $$ declare r record; begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname in('companies','memberships','invites','accounts','partners','cost_centers','tax_codes','products','product_prices','sequences','journal_entries','journal_lines','invoices','invoice_lines','payments','allocations','stock_moves','bank_lines','recurring','assets','audit_log') loop execute format('alter table public.%I enable row level security',r.relname); execute format('revoke all on public.%I from anon, authenticated, public',r.relname); end loop;
  for r in select p.oid::regprocedure f,n.nspname s from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='app' or (n.nspname='public' and p.proname in('my_companies','create_company','save_company','list_members','invite_member','set_member','master','save_account','save_partner','save_cost_center','save_product','save_journal','post_journal','delete_draft','reverse_journal','list_journal','get_journal','save_invoice','post_invoice','list_invoices','get_invoice','save_payment','allocate','void_payment','list_payments','stock_adjust','stock_card','save_recurring','list_recurring','save_asset','list_assets','depreciate','run_due','bank_import','bank_match','bank_view','set_lock','close_year','reopen_year','report','dashboard','audit_list','export_company','check_integrity','import_setup','import_entries')) loop
    execute format('revoke all on function %s from public, anon, authenticated',r.f); if r.s='public' then execute format('grant execute on function %s to authenticated',r.f); end if; end loop; end $$;
revoke all on schema app from public, anon, authenticated;
notify pgrst, 'reload schema';
