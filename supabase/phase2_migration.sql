-- =============================================================================
-- PHASE 2 MIGRATION: run once in the Supabase SQL Editor, after the Phase 1 script.
-- =============================================================================

-- 1) Deposit the applicant says they paid.
--    Phase 1 deliberately blocks anonymous users from writing `amount_paid`
--    (that field is what staff confirm against the bank receipt). So the form
--    stores the applicant's claim in its own column; admins copy the verified
--    figure into amount_paid.
alter table public.pilgrims
  add column if not exists declared_deposit numeric(12,2) not null default 0;

do $$
begin
  alter table public.pilgrims
    add constraint pilgrims_declared_deposit_valid
    check (declared_deposit >= 0 and declared_deposit <= total_price);
exception when duplicate_object then null;
end $$;

grant insert (declared_deposit) on public.pilgrims to anon;

-- 2) Live seat counts: publish batches to Supabase Realtime.
--    (Anon can already SELECT batches, so Realtime delivers changes to the site.)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'batches'
  ) then
    alter publication supabase_realtime add table public.batches;
  end if;
end $$;
