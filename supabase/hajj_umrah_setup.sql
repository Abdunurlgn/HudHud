-- =============================================================================
-- HAJJ & UMRAH AGENCY MANAGEMENT SYSTEM: SUPABASE / POSTGRESQL SETUP
-- =============================================================================
-- Run once in the Supabase SQL Editor (as the `postgres` role).
-- The script is re-runnable: tables use IF NOT EXISTS, policies/triggers are
-- dropped and recreated, functions use CREATE OR REPLACE.
--
-- Design principles
--   1. Deny by default: table privileges are revoked, then granted narrowly
--      (column-level for anonymous inserts), THEN RLS is layered on top.
--   2. "Admin" is NOT "any authenticated user". Admins live in public.admins,
--      so a self-signed-up account can never read pilgrim PII.
--   3. Anonymous inserts cannot set price, payment or status fields. Price and
--      seat counts are computed server-side by triggers.
--   4. Anonymous users have zero read access to tables or storage. The only
--      public read path is the SECURITY DEFINER RPC check_pilgrim_status().
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. ADMIN REGISTRY + HELPERS
-- -----------------------------------------------------------------------------

create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
-- No policies on purpose: the API roles can never read or write this table.
-- It is only read through the SECURITY DEFINER function below.
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Normalises Ethiopian local formats (09.., 07.., 9.., 2519..) to E.164.
-- Other international numbers must already be in +<country><number> form.
create or replace function public.normalize_phone(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text;
begin
  if p is null then
    return null;
  end if;
  v := regexp_replace(p, '[\s\-().]', '', 'g');
  if    v ~ '^0[79][0-9]{8}$'    then return '+251' || substr(v, 2);
  elsif v ~ '^[79][0-9]{8}$'     then return '+251' || v;
  elsif v ~ '^251[79][0-9]{8}$'  then return '+' || v;
  elsif v ~ '^00[1-9]'           then return '+' || substr(v, 3);
  end if;
  return v;
end;
$$;

create or replace function public.normalize_passport(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(p, '[\s\-]', '', 'g'));
$$;

-- Only allows storage object paths of the form  <folder>/<uuid>.<jpg|jpeg|png|pdf>
-- Used by BOTH the storage upload policy and the pilgrims insert policy, so a
-- visitor cannot stuff arbitrary URLs/text into passport_url, photo_url or
-- receipt_url (which an admin might later click).
create or replace function public.is_valid_doc_path(path text, folder text default null)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select path ~* (
    '^' || coalesce(folder, '(passports|photos|receipts)') ||
    '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpe?g|png|pdf)$'
  );
$$;


-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

create table if not exists public.batches (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  departure_date date not null,
  total_seats    integer not null,
  booked_seats   integer not null default 0,
  created_at     timestamptz not null default now(),
  constraint batches_name_not_blank   check (char_length(btrim(name)) > 0),
  constraint batches_total_seats_pos  check (total_seats > 0),
  constraint batches_seats_in_range   check (booked_seats >= 0 and booked_seats <= total_seats)
);

create table if not exists public.packages (
  id                        uuid primary key default gen_random_uuid(),
  batch_id                  uuid not null references public.batches (id) on delete cascade,
  tier_name                 text not null,
  price_etb                 numeric(12,2) not null,
  distance_to_haram_meters  integer not null,
  features                  text[] not null default '{}',
  created_at                timestamptz not null default now(),
  constraint packages_tier_valid     check (tier_name in ('VIP', 'Standard', 'Economy')),
  constraint packages_price_nonneg   check (price_etb >= 0),
  constraint packages_distance_nonneg check (distance_to_haram_meters >= 0),
  constraint packages_one_tier_per_batch unique (batch_id, tier_name),
  -- Needed so pilgrims can prove "this package belongs to this batch" via FK.
  constraint packages_id_batch_uniq  unique (id, batch_id)
);

create table if not exists public.pilgrims (
  id                 uuid primary key default gen_random_uuid(),
  batch_id           uuid not null,
  package_id         uuid not null,
  full_name          text not null,
  phone              text not null,
  passport_number    text not null,
  passport_expiry    date not null,
  payment_method     text not null,
  total_price        numeric(12,2) not null,   -- set by trigger from packages.price_etb
  amount_paid        numeric(12,2) not null default 0,
  payment_status     text not null default 'Pending',
  application_status text not null default 'Docs Pending',
  rejection_reason   text,
  passport_url       text,   -- storage object path inside bucket pilgrim_docs
  photo_url          text,   -- (bucket is private; admins use signed URLs)
  receipt_url        text,
  created_at         timestamptz not null default now(),

  constraint pilgrims_batch_fk   foreign key (batch_id)
    references public.batches (id) on delete restrict,
  -- Composite FK: the package MUST belong to the chosen batch.
  constraint pilgrims_package_fk foreign key (package_id, batch_id)
    references public.packages (id, batch_id) on delete restrict,

  constraint pilgrims_name_len     check (char_length(full_name) between 2 and 120),
  constraint pilgrims_phone_fmt    check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  constraint pilgrims_passport_fmt check (passport_number ~ '^[A-Z0-9]{6,15}$'),
  constraint pilgrims_method_valid check (payment_method in ('Telebirr', 'CBE', 'Awash', 'Abyssinia')),
  constraint pilgrims_pay_status_valid check (payment_status in ('Pending', 'Partial', 'Verified', 'Rejected')),
  constraint pilgrims_app_status_valid check (application_status in
    ('Docs Pending', 'Docs Verified', 'Visa Issued', 'Ticket Booked', 'Rejected')),
  constraint pilgrims_amounts_valid check (total_price >= 0 and amount_paid >= 0 and amount_paid <= total_price),
  constraint pilgrims_reason_len   check (rejection_reason is null or char_length(rejection_reason) <= 500),
  -- A rejection must always carry a reason (this is what the applicant sees).
  constraint pilgrims_reason_required check (
    not (application_status = 'Rejected' or payment_status = 'Rejected')
    or rejection_reason is not null
  ),
  -- Same passport cannot be registered twice for the same batch.
  constraint pilgrims_unique_passport_per_batch unique (batch_id, passport_number)
);

create index if not exists pilgrims_phone_idx     on public.pilgrims (phone);
create index if not exists pilgrims_passport_idx  on public.pilgrims (passport_number);
create index if not exists pilgrims_batch_idx     on public.pilgrims (batch_id);
create index if not exists pilgrims_package_idx   on public.pilgrims (package_id);

-- Best-effort throttle log for the public status lookup RPC (section 4).
create table if not exists public.status_lookup_log (
  id         bigint generated always as identity primary key,
  client_ip  text not null,
  created_at timestamptz not null default now()
);
create index if not exists status_lookup_log_ip_time_idx
  on public.status_lookup_log (client_ip, created_at);


-- -----------------------------------------------------------------------------
-- 1b. TRIGGERS: normalisation, authoritative pricing, seat accounting
-- -----------------------------------------------------------------------------

-- BEFORE INSERT/UPDATE: normalise identifiers; on INSERT enforce business rules
-- and take the price from the packages table (never trust the client).
create or replace function public.pilgrims_prepare()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_price     numeric;
  v_departure date;
begin
  new.full_name       := btrim(regexp_replace(new.full_name, '\s+', ' ', 'g'));
  new.phone           := public.normalize_phone(new.phone);
  new.passport_number := public.normalize_passport(new.passport_number);

  if tg_op = 'INSERT' then
    select pk.price_etb, b.departure_date
      into v_price, v_departure
      from public.packages pk
      join public.batches  b on b.id = pk.batch_id
     where pk.id = new.package_id
       and pk.batch_id = new.batch_id;

    if not found then
      raise exception 'Selected package does not belong to the selected batch'
        using errcode = '23503';
    end if;

    if v_departure <= current_date then
      raise exception 'Registration for this batch is closed'
        using errcode = 'P0001';
    end if;

    -- Saudi entry rule of thumb: passport valid 6+ months beyond travel. Adjust if needed.
    if new.passport_expiry < (v_departure + interval '6 months')::date then
      raise exception 'Passport must be valid for at least 6 months after the departure date'
        using errcode = '23514';
    end if;

    new.total_price := v_price;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_pilgrims_prepare on public.pilgrims;
create trigger trg_pilgrims_prepare
  before insert or update on public.pilgrims
  for each row execute function public.pilgrims_prepare();

-- AFTER INSERT/UPDATE/DELETE: keep batches.booked_seats correct and race-free.
-- A pilgrim holds a seat unless application_status = 'Rejected'.
-- SECURITY DEFINER because anonymous users have no UPDATE right on batches.
create or replace function public.pilgrims_sync_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_holds boolean := false;
  new_holds boolean := false;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    old_holds := old.application_status <> 'Rejected';
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    new_holds := new.application_status <> 'Rejected';
  end if;

  -- Nothing changed as far as seats are concerned.
  if tg_op = 'UPDATE' and old_holds and new_holds and old.batch_id = new.batch_id then
    return null;
  end if;

  if old_holds then
    update public.batches
       set booked_seats = greatest(booked_seats - 1, 0)
     where id = old.batch_id;
  end if;

  if new_holds then
    -- Atomic check-and-increment: two simultaneous sign-ups cannot oversell.
    update public.batches
       set booked_seats = booked_seats + 1
     where id = new.batch_id
       and booked_seats < total_seats;
    if not found then
      raise exception 'This batch is fully booked' using errcode = 'P0001';
    end if;
  end if;

  return null;
end;
$$;

revoke all on function public.pilgrims_sync_seats() from public, anon, authenticated;

drop trigger if exists trg_pilgrims_sync_seats on public.pilgrims;
create trigger trg_pilgrims_sync_seats
  after insert or update or delete on public.pilgrims
  for each row execute function public.pilgrims_sync_seats();


-- -----------------------------------------------------------------------------
-- 2. TABLE PRIVILEGES + ROW-LEVEL SECURITY
-- -----------------------------------------------------------------------------

alter table public.batches           enable row level security;
alter table public.packages          enable row level security;
alter table public.pilgrims          enable row level security;
alter table public.status_lookup_log enable row level security;  -- no policies = no API access

-- Reset Supabase's permissive default grants, then grant only what is needed.
revoke all on public.batches, public.packages, public.pilgrims, public.status_lookup_log
  from anon, authenticated;

grant select on public.batches  to anon;
grant select on public.packages to anon;
grant select, insert, update, delete on public.batches  to authenticated;
grant select, insert, update, delete on public.packages to authenticated;

-- Anonymous visitors may INSERT only these columns. Everything else
-- (prices, payment/application status, amounts, reason) is locked at the
-- privilege level, and again in the RLS policy below.
grant insert (
  batch_id, package_id, full_name, phone, passport_number, passport_expiry,
  payment_method, passport_url, photo_url, receipt_url
) on public.pilgrims to anon;
grant select, insert, update, delete on public.pilgrims to authenticated;

-- ---- batches ----------------------------------------------------------------
drop policy if exists batches_public_select on public.batches;
drop policy if exists batches_admin_insert  on public.batches;
drop policy if exists batches_admin_update  on public.batches;
drop policy if exists batches_admin_delete  on public.batches;

create policy batches_public_select on public.batches
  for select to anon, authenticated
  using (true);

create policy batches_admin_insert on public.batches
  for insert to authenticated
  with check ((select public.is_admin()));

create policy batches_admin_update on public.batches
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy batches_admin_delete on public.batches
  for delete to authenticated
  using ((select public.is_admin()));

-- ---- packages ---------------------------------------------------------------
drop policy if exists packages_public_select on public.packages;
drop policy if exists packages_admin_insert  on public.packages;
drop policy if exists packages_admin_update  on public.packages;
drop policy if exists packages_admin_delete  on public.packages;

create policy packages_public_select on public.packages
  for select to anon, authenticated
  using (true);

create policy packages_admin_insert on public.packages
  for insert to authenticated
  with check ((select public.is_admin()));

create policy packages_admin_update on public.packages
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy packages_admin_delete on public.packages
  for delete to authenticated
  using ((select public.is_admin()));

-- ---- pilgrims ---------------------------------------------------------------
drop policy if exists pilgrims_public_insert on public.pilgrims;
drop policy if exists pilgrims_admin_select  on public.pilgrims;
drop policy if exists pilgrims_admin_update  on public.pilgrims;
drop policy if exists pilgrims_admin_delete  on public.pilgrims;

-- Public (anon, and logged-in users who happen to open the public form) can
-- INSERT only. WITH CHECK runs AFTER the BEFORE trigger, so it validates the
-- normalised values. There is deliberately NO select/update/delete policy for
-- public roles.
create policy pilgrims_public_insert on public.pilgrims
  for insert to anon, authenticated
  with check (
        payment_status     = 'Pending'
    and application_status = 'Docs Pending'
    and amount_paid        = 0
    and rejection_reason is null
    and char_length(btrim(full_name)) >= 2
    and passport_expiry > current_date
    and (passport_url is null or public.is_valid_doc_path(passport_url, 'passports'))
    and (photo_url    is null or public.is_valid_doc_path(photo_url,    'photos'))
    and (receipt_url  is null or public.is_valid_doc_path(receipt_url,  'receipts'))
  );

create policy pilgrims_admin_select on public.pilgrims
  for select to authenticated
  using ((select public.is_admin()));

create policy pilgrims_admin_update on public.pilgrims
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy pilgrims_admin_delete on public.pilgrims
  for delete to authenticated
  using ((select public.is_admin()));


-- -----------------------------------------------------------------------------
-- 3. PRIVATE STORAGE BUCKET: pilgrim_docs
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pilgrim_docs',
  'pilgrim_docs',
  false,                                                  -- PRIVATE
  5 * 1024 * 1024,                                        -- 5 MB
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update
  set public             = false,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- storage.objects already has RLS enabled by Supabase.
drop policy if exists pilgrim_docs_public_upload on storage.objects;
drop policy if exists pilgrim_docs_admin_select  on storage.objects;
drop policy if exists pilgrim_docs_admin_delete  on storage.objects;

-- Upload-only for the public. Paths must look like
--   passports/<uuid>.pdf | photos/<uuid>.jpg | receipts/<uuid>.png
-- No SELECT/UPDATE policy for public => they cannot list, read, or overwrite
-- (upsert needs SELECT+UPDATE), so an uploaded file can never be replaced.
create policy pilgrim_docs_public_upload on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'pilgrim_docs'
    and public.is_valid_doc_path(name)
  );

create policy pilgrim_docs_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'pilgrim_docs' and (select public.is_admin()));

create policy pilgrim_docs_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'pilgrim_docs' and (select public.is_admin()));


-- -----------------------------------------------------------------------------
-- 4. SECURE STATUS LOOKUP RPC
-- -----------------------------------------------------------------------------
-- Exact match on phone OR passport number. Returns only the five permitted
-- columns. Returns an empty set (never an error) for "not found", so the
-- response does not distinguish between non-matches.
-- A phone number can be shared by family members, so up to 5 rows may return.

create or replace function public.check_pilgrim_status(search_query text)
returns table (
  full_name          text,
  batch_name         text,
  application_status text,
  payment_status     text,
  rejection_reason   text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q        text := btrim(coalesce(search_query, ''));
  v_phone    text;
  v_passport text;
  v_headers  json;
  v_ip       text;
  v_hits     integer;
begin
  -- Reject obviously invalid input without touching any table.
  if char_length(v_q) < 6 or char_length(v_q) > 32 then
    return;
  end if;

  -- Best-effort per-IP throttle (10 lookups / minute) to slow down enumeration.
  -- Verify which client-IP header your deployment trusts; real rate limiting
  -- and CAPTCHA belong at the edge (Cloudflare / Edge Function).
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
    v_ip := nullif(btrim(coalesce(
      v_headers ->> 'cf-connecting-ip',
      v_headers ->> 'x-real-ip',
      split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)
    )), '');
  exception when others then
    v_ip := null;
  end;

  if v_ip is not null then
    select count(*) into v_hits
      from public.status_lookup_log l
     where l.client_ip = v_ip
       and l.created_at > now() - interval '1 minute';

    if v_hits >= 10 then
      raise exception 'Too many lookups. Please wait a minute and try again.'
        using errcode = 'P0001';
    end if;

    insert into public.status_lookup_log (client_ip) values (v_ip);

    -- Opportunistic cleanup, roughly 1 call in 50.
    if random() < 0.02 then
      delete from public.status_lookup_log where created_at < now() - interval '1 day';
    end if;
  end if;

  v_phone    := public.normalize_phone(v_q);
  v_passport := public.normalize_passport(v_q);

  return query
    select p.full_name,
           b.name,
           p.application_status,
           p.payment_status,
           p.rejection_reason
      from public.pilgrims p
      join public.batches  b on b.id = p.batch_id
     where p.phone = v_phone
        or p.passport_number = v_passport
     order by p.created_at desc
     limit 5;
end;
$$;

revoke all on function public.check_pilgrim_status(text) from public;
grant execute on function public.check_pilgrim_status(text) to anon, authenticated;


-- =============================================================================
-- 5. BOOTSTRAP YOUR FIRST ADMIN (run manually after creating the user in
--    Authentication > Users). Not executed automatically.
-- =============================================================================
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'owner@youragency.com';
--
-- Revoke later:  delete from public.admins where user_id = '<uuid>';  (immediate effect)


-- =============================================================================
-- 6. SMOKE TESTS (optional; run block by block in the SQL editor)
-- =============================================================================
-- begin;
--   set local role anon;
--   select * from public.pilgrims;               -- expect: permission denied
--   select * from public.batches;                -- expect: rows
--   select * from public.check_pilgrim_status('0911223344');  -- expect: 0..n rows, 5 columns only
-- rollback;
