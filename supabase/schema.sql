-- Growy Cloud Sync Schema (Single-Vault JSONB Local-First Architecture)
-- Run this idempotent script in your Supabase Dashboard -> SQL Editor.

create table if not exists public.user_vaults (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_vaults enable row level security;

-- Strict per-user Row Level Security policies
drop policy if exists "Users can view their own vault" on public.user_vaults;
create policy "Users can view their own vault"
  on public.user_vaults
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own vault" on public.user_vaults;
create policy "Users can insert their own vault"
  on public.user_vaults
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own vault" on public.user_vaults;
create policy "Users can update their own vault"
  on public.user_vaults
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own vault" on public.user_vaults;
create policy "Users can delete their own vault"
  on public.user_vaults
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Automatic updated_at trigger
create or replace function public.handle_user_vault_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_user_vault_updated on public.user_vaults;
create trigger on_user_vault_updated
  before update on public.user_vaults
  for each row
  execute function public.handle_user_vault_updated_at();

-- Secure self-service account deletion (wipes user_vaults + auth.users record)
create or replace function public.delete_own_user()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.user_vaults where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_user() from public;
grant execute on function public.delete_own_user() to authenticated;

-- Active Devices & Session Management (Max 5 devices per user)
create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  device_name text not null,
  device_type text not null default 'desktop',
  browser text not null,
  os text not null,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, device_id)
);

alter table public.user_sessions enable row level security;

drop policy if exists "Users can view their own sessions" on public.user_sessions;
create policy "Users can view their own sessions"
  on public.user_sessions
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own sessions" on public.user_sessions;
create policy "Users can insert their own sessions"
  on public.user_sessions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own sessions" on public.user_sessions;
create policy "Users can update their own sessions"
  on public.user_sessions
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own sessions" on public.user_sessions;
create policy "Users can delete their own sessions"
  on public.user_sessions
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Freemium Subscriptions & AI Quota Tracking (Paddle Billing + Supabase)
create table if not exists public.user_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'plus', 'pro')),
  billing_cycle text check (billing_cycle in ('monthly', 'yearly')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled', 'paused')),
  paddle_customer_id text,
  paddle_subscription_id text unique,
  paddle_price_id text,
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  ai_questions_used integer not null default 0,
  ai_questions_reset_at timestamptz not null default date_trunc('month', now()) + interval '1 month',
  updated_at timestamptz not null default now()
);

alter table public.user_subscriptions enable row level security;

-- Read-only for authenticated users; mutations happen strictly via service_role webhook or SECURITY DEFINER RPC
drop policy if exists "Users can view their own subscription" on public.user_subscriptions;
create policy "Users can view their own subscription"
  on public.user_subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Automatic updated_at trigger for user_subscriptions
drop trigger if exists on_user_subscription_updated on public.user_subscriptions;
create trigger on_user_subscription_updated
  before update on public.user_subscriptions
  for each row
  execute function public.handle_user_vault_updated_at();

-- Secure AI Usage Quota RPC (resets monthly, enforces tier limit, increments atomically)
create or replace function public.increment_ai_usage()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.user_subscriptions%rowtype;
  v_limit integer;
  v_used integer;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'used', 0, 'limit', 5);
  end if;

  insert into public.user_subscriptions (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_sub
  from public.user_subscriptions
  where user_id = v_uid
  for update;

  if now() >= v_sub.ai_questions_reset_at then
    update public.user_subscriptions
    set ai_questions_used = 0,
        ai_questions_reset_at = date_trunc('month', now()) + interval '1 month'
    where user_id = v_uid
    returning * into v_sub;
  end if;

  if v_sub.is_lifetime or (v_sub.plan_tier = 'pro' and v_sub.status in ('active', 'trialing')) then
    v_limit := null;
  elsif v_sub.plan_tier = 'plus' and v_sub.status in ('active', 'trialing') then
    v_limit := 50;
  else
    v_limit := 5;
  end if;

  v_used := coalesce(v_sub.ai_questions_used, 0);

  if v_limit is not null and v_used >= v_limit then
    return jsonb_build_object('allowed', false, 'used', v_used, 'limit', v_limit);
  end if;

  update public.user_subscriptions
  set ai_questions_used = v_used + 1
  where user_id = v_uid;

  return jsonb_build_object('allowed', true, 'used', v_used + 1, 'limit', v_limit);
end;
$$;

revoke all on function public.increment_ai_usage() from public;
grant execute on function public.increment_ai_usage() to authenticated;

-- Subscription Lifecycle, Grace Period & Retention Columns
alter table public.user_subscriptions
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists canceled_at timestamptz,
  add column if not exists grace_period_ends_at timestamptz,
  add column if not exists last_renewal_reminder_for timestamptz,
  add column if not exists last_active_at timestamptz not null default now(),
  add column if not exists inactivity_warning_sent_at timestamptz,
  add column if not exists inactivity_warned_at timestamptz,
  add column if not exists is_lifetime boolean not null default false;

-- Secure RPC to record user activity on login/sync and clear inactivity warnings
create or replace function public.touch_user_activity()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return;
  end if;

  insert into public.user_subscriptions (user_id, last_active_at, inactivity_warning_sent_at, inactivity_warned_at)
  values (v_uid, now(), null, null)
  on conflict (user_id) do update
  set last_active_at = now(),
      inactivity_warning_sent_at = null,
      inactivity_warned_at = null;
end;
$$;

revoke all on function public.touch_user_activity() from public;
grant execute on function public.touch_user_activity() to authenticated;

-- User Preferred Email Locale ('en' | 'es' | null when unset until Onboarding Tour)
alter table public.user_subscriptions
  add column if not exists locale text check (locale in ('en', 'es'));
alter table public.user_subscriptions
  alter column locale drop not null,
  alter column locale drop default;

-- Secure RPC to persist the authenticated user's preferred email locale
create or replace function public.set_user_locale(p_locale text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_locale text := case when p_locale in ('en', 'es') then p_locale else 'en' end;
begin
  if v_uid is null then
    return;
  end if;

  insert into public.user_subscriptions (user_id, locale)
  values (v_uid, v_locale)
  on conflict (user_id) do update
  set locale = v_locale;
end;
$$;

revoke all on function public.set_user_locale(text) from public;
grant execute on function public.set_user_locale(text) to authenticated;

-- Deferred Expenses & Income Plans (Relational Mirror + RLS)
create table if not exists public.deferred_plans (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  name text not null,
  total_amount numeric not null check (total_amount > 0),
  currency text not null default 'USD',
  account_id text not null,
  category_id text,
  installment_count integer not null check (installment_count >= 2),
  frequency text not null check (frequency in ('weekly', 'biweekly', 'monthly', 'quarterly', 'custom')),
  custom_days integer,
  start_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_deferred_plans_user_id on public.deferred_plans (user_id);

alter table public.deferred_plans enable row level security;

drop policy if exists "Users can view their own deferred plans" on public.deferred_plans;
create policy "Users can view their own deferred plans"
  on public.deferred_plans
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own deferred plans" on public.deferred_plans;
create policy "Users can insert their own deferred plans"
  on public.deferred_plans
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own deferred plans" on public.deferred_plans;
create policy "Users can update their own deferred plans"
  on public.deferred_plans
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own deferred plans" on public.deferred_plans;
create policy "Users can delete their own deferred plans"
  on public.deferred_plans
  for delete
  to authenticated
  using (auth.uid() = user_id);

drop trigger if exists on_deferred_plan_updated on public.deferred_plans;
create trigger on_deferred_plan_updated
  before update on public.deferred_plans
  for each row
  execute function public.handle_user_vault_updated_at();

-- Super-Admin Role Column & Service-Role Telemetry Helper
alter table public.user_subscriptions
  add column if not exists is_super_admin boolean not null default false;

create or replace function public.get_admin_db_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'vaults_bytes', coalesce((select pg_total_relation_size('public.user_vaults')), 0),
    'deferred_bytes', coalesce((select pg_total_relation_size('public.deferred_plans')), 0),
    'sessions_bytes', coalesce((select pg_total_relation_size('public.user_sessions')), 0),
    'subscriptions_bytes', coalesce((select pg_total_relation_size('public.user_subscriptions')), 0)
  );
$$;

revoke all on function public.get_admin_db_stats() from public, anon, authenticated;
grant execute on function public.get_admin_db_stats() to service_role;

-- Interactive Product Onboarding & Upgrade Tours
alter table public.user_subscriptions
  add column if not exists completed_tours text[] not null default '{}';

create or replace function public.complete_user_tour(p_tour text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tours text[];
begin
  if v_uid is null then
    return '{}'::text[];
  end if;

  if p_tour not in ('free', 'plus', 'pro') then
    raise exception 'Invalid tour key: %', p_tour;
  end if;

  insert into public.user_subscriptions (user_id, completed_tours)
  values (v_uid, array[p_tour])
  on conflict (user_id) do update
  set completed_tours = case
    when p_tour = any(public.user_subscriptions.completed_tours)
      then public.user_subscriptions.completed_tours
    else array_append(public.user_subscriptions.completed_tours, p_tour)
  end
  returning completed_tours into v_tours;

  return coalesce(v_tours, '{}'::text[]);
end;
$$;

revoke all on function public.complete_user_tour(text) from public;
grant execute on function public.complete_user_tour(text) to authenticated;

-- Unique Usernames as Primary Login Identifier (legacy emails allowed via backfill)
alter table public.user_subscriptions
  add column if not exists username text;

create unique index if not exists idx_user_subscriptions_username_unique
  on public.user_subscriptions (lower(btrim(username)))
  where username is not null;

-- Check username availability (safe for anon & authenticated, exposes zero emails)
create or replace function public.check_username_available(p_username text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text := lower(btrim(coalesce(p_username, '')));
  v_uid uuid := auth.uid();
  v_exists boolean;
begin
  if v_norm = '' then
    return false;
  end if;

  if left(v_norm, 1) = '@' and position('@' in substr(v_norm, 2)) = 0 then
    v_norm := substr(v_norm, 2);
  end if;

  if v_norm !~ '^[a-z0-9._-]{3,24}$' then
    return false;
  end if;

  select exists(
    select 1
    from public.user_subscriptions us
    where lower(btrim(us.username)) = v_norm
      and (v_uid is null or us.user_id <> v_uid)
  ) into v_exists;

  return not v_exists;
end;
$$;

revoke all on function public.check_username_available(text) from public;
grant execute on function public.check_username_available(text) to anon, authenticated;

-- Update authenticated user's own username (enforces format & uniqueness)
create or replace function public.update_own_username(p_username text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := lower(btrim(coalesce(p_username, '')));
  v_email text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED';
  end if;

  if left(v_norm, 1) = '@' and position('@' in substr(v_norm, 2)) = 0 then
    v_norm := substr(v_norm, 2);
  end if;

  select lower(btrim(email)) into v_email from auth.users where id = v_uid;

  if v_norm !~ '^[a-z0-9._-]{3,24}$' and (v_email is null or v_norm <> v_email) then
    raise exception 'INVALID_USERNAME';
  end if;

  if exists(
    select 1
    from public.user_subscriptions us
    where lower(btrim(us.username)) = v_norm
      and us.user_id <> v_uid
  ) then
    raise exception 'USERNAME_TAKEN';
  end if;

  insert into public.user_subscriptions (user_id, username)
  values (v_uid, v_norm)
  on conflict (user_id) do update
  set username = v_norm;

  return v_norm;
end;
$$;

revoke all on function public.update_own_username(text) from public;
grant execute on function public.update_own_username(text) to authenticated;

-- Atomic Reassign & Delete Category RPC (runs inside a single Postgres transaction)
create or replace function public.reassign_and_delete_category(
  p_from_id text,
  p_to_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_payload jsonb;
  v_budgets jsonb;
  v_to_name text;
  v_txs jsonb := '[]'::jsonb;
  v_loans jsonb := '[]'::jsonb;
  v_subs jsonb := '[]'::jsonb;
  v_deferred jsonb := '[]'::jsonb;
  v_new_budgets jsonb := '[]'::jsonb;
  v_tx_count integer := 0;
  v_loan_count integer := 0;
  v_sub_count integer := 0;
  v_deferred_count integer := 0;
  v_rel_deferred_count integer := 0;
  v_from_name text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED';
  end if;

  if p_from_id is null or btrim(p_from_id) = '' then
    raise exception 'INVALID_CATEGORY';
  end if;

  if p_to_id is null or btrim(p_to_id) = '' or p_from_id = p_to_id then
    raise exception 'INVALID_TARGET_CATEGORY';
  end if;

  select payload into v_payload
  from public.user_vaults
  where user_id = v_uid
  for update;

  if v_payload is null then
    raise exception 'VAULT_NOT_FOUND';
  end if;

  v_budgets := coalesce(v_payload->'budgets', '[]'::jsonb);

  select elem->>'name' into v_from_name
  from jsonb_array_elements(v_budgets) elem
  where elem->>'id' = p_from_id
  limit 1;

  select elem->>'name' into v_to_name
  from jsonb_array_elements(v_budgets) elem
  where elem->>'id' = p_to_id
  limit 1;

  if v_to_name is null then
    raise exception 'TARGET_CATEGORY_NOT_FOUND';
  end if;

  -- Reassign transactions
  select
    coalesce(jsonb_agg(
      case
        when (elem->>'categoryId' = p_from_id)
          or ((elem->>'categoryId' is null or elem->>'categoryId' = '') and v_from_name is not null and elem->>'category' = v_from_name)
        then jsonb_set(jsonb_set(elem, '{categoryId}', to_jsonb(p_to_id), true), '{category}', to_jsonb(v_to_name), true)
        else elem
      end
    ), '[]'::jsonb),
    count(*) filter (
      where (elem->>'categoryId' = p_from_id)
        or ((elem->>'categoryId' is null or elem->>'categoryId' = '') and v_from_name is not null and elem->>'category' = v_from_name)
    )
  into v_txs, v_tx_count
  from jsonb_array_elements(coalesce(v_payload->'transactions', '[]'::jsonb)) elem;

  -- Reassign loans
  select
    coalesce(jsonb_agg(
      case
        when elem->>'categoryId' = p_from_id
        then jsonb_set(elem, '{categoryId}', to_jsonb(p_to_id), true)
        else elem
      end
    ), '[]'::jsonb),
    count(*) filter (where elem->>'categoryId' = p_from_id)
  into v_loans, v_loan_count
  from jsonb_array_elements(coalesce(v_payload->'loans', '[]'::jsonb)) elem;

  -- Reassign recurring rules (subscriptions)
  select
    coalesce(jsonb_agg(
      (
        case
          when elem->>'categoryId' = p_from_id then jsonb_set(elem, '{categoryId}', to_jsonb(p_to_id), true)
          else elem
        end
      ) || (
        case
          when elem->>'interestCategoryId' = p_from_id then jsonb_build_object('interestCategoryId', p_to_id)
          else '{}'::jsonb
        end
      )
    ), '[]'::jsonb),
    count(*) filter (where elem->>'categoryId' = p_from_id or elem->>'interestCategoryId' = p_from_id)
  into v_subs, v_sub_count
  from jsonb_array_elements(coalesce(v_payload->'subscriptions', '[]'::jsonb)) elem;

  -- Reassign deferredPlans inside vault JSONB
  select
    coalesce(jsonb_agg(
      case
        when elem->>'categoryId' = p_from_id
        then jsonb_set(elem, '{categoryId}', to_jsonb(p_to_id), true)
        else elem
      end
    ), '[]'::jsonb),
    count(*) filter (where elem->>'categoryId' = p_from_id)
  into v_deferred, v_deferred_count
  from jsonb_array_elements(coalesce(v_payload->'deferredPlans', '[]'::jsonb)) elem;

  -- Remove deleted category from budgets
  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_new_budgets
  from jsonb_array_elements(v_budgets) elem
  where elem->>'id' <> p_from_id;

  -- Atomically update relational deferred_plans mirror
  update public.deferred_plans
  set category_id = p_to_id
  where user_id = v_uid
    and category_id = p_from_id;
  get diagnostics v_rel_deferred_count = row_count;

  -- Atomically save updated vault payload
  update public.user_vaults
  set payload = jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set(v_payload, '{budgets}', v_new_budgets, true),
          '{transactions}', v_txs, true
        ),
        '{loans}', v_loans, true
      ),
      '{subscriptions}', v_subs, true
    ),
    '{deferredPlans}', v_deferred, true
  )
  where user_id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'transactions', v_tx_count,
    'loans', v_loan_count,
    'subscriptions', v_sub_count,
    'deferredPlans', greatest(v_deferred_count, v_rel_deferred_count),
    'total', v_tx_count + v_loan_count + v_sub_count + greatest(v_deferred_count, v_rel_deferred_count)
  );
end;
$$;

revoke all on function public.reassign_and_delete_category(text, text) from public;
grant execute on function public.reassign_and_delete_category(text, text) to authenticated;




