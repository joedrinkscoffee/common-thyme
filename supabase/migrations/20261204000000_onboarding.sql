-- First-time setup with Chef.
--
-- A new household answers a few questions in Chef's chat the first time
-- they open the app: how many people, foods to skip, which meals and how
-- many a week, and how many of those the kids share. Two of those answers
-- are new settings. onboarded_at marks the household as set up.
--
-- Each person also gets welcomed_at: a partner who joins a household that
-- is already set up skips the questions and gets a short welcome instead.
--
-- Everyone already using the app is treated as set up and welcomed.

alter table public.household_settings
  add column if not exists meal_types text[] not null default '{dinner}',
  add column if not exists kids_meals_per_week smallint not null default 0,
  add column if not exists onboarded_at timestamptz,
  add column if not exists onboarded_by uuid references auth.users (id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'household_settings_meal_types_check') then
    alter table public.household_settings
      add constraint household_settings_meal_types_check
      check (cardinality(meal_types) between 1 and 3 and meal_types <@ array['breakfast', 'lunch', 'dinner']::text[]);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'household_settings_kids_meals_check') then
    alter table public.household_settings
      add constraint household_settings_kids_meals_check
      check (kids_meals_per_week between 0 and 7);
  end if;
end;
$$;

alter table public.profiles
  add column if not exists welcomed_at timestamptz;

-- Existing households and people skip onboarding.
update public.household_settings set onboarded_at = now() where onboarded_at is null;
update public.profiles set welcomed_at = now() where welcomed_at is null;

-- Check: both should return 0.
select
  (select count(*) from public.household_settings where onboarded_at is null) as households_not_set_up,
  (select count(*) from public.profiles where welcomed_at is null) as people_not_welcomed;
