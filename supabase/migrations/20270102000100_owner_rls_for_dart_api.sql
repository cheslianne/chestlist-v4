-- ADR-093: the Dart API sends the signed-in person's own JWT to PostgREST, so
-- PostgreSQL decides which rows they reach. These five tables had row level
-- security with no policies and no grants: only the service role could read
-- them. Each person may now read and write their own rows, and nobody else's.
--
-- Still server-only on purpose: push_subscriptions, reminder_log, app_secrets,
-- usage_counters, calendar_feeds, health_integrations, health_sync_tokens.
-- Check-in words stay encrypted in private_ciphertext (ADR-030).
-- Safe to run more than once.

do $$
declare t text;
begin
  foreach t in array array['daily_checkins','fitness_activities','fitness_settings','daily_movement','reminder_settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || '_own', t
    );
  end loop;
end $$;
