-- Baseline schema: enums, base tables, FKs, indexes, triggers, RLS policies, grants and storage buckets.
create type public.friendship_status as enum ('pending','accepted');
create type public.photo_slot as enum ('front','side','back');

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path to 'public' as $$
begin
  new.updated_at = now();
  return new;
end; $$;

create table public.profiles (
  id uuid not null primary key references auth.users(id) on delete cascade,
  name text, username text, bio text, avatar_url text, email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_key unique (username),
  constraint profiles_username_format check ((username is null) or (username ~ '^[a-z0-9_]{3,20}$'))
);
create unique index profiles_username_unique on public.profiles (username) where (username is not null);

create table public.friendships (
  id uuid not null default gen_random_uuid() primary key,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id),
  constraint friendships_unique_pair unique (requester_id, addressee_id)
);
create index friendships_addressee_idx on public.friendships (addressee_id);
create index friendships_requester_idx on public.friendships (requester_id);

create table public.ingredient_catalog (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null,
  name text not null,
  kcal_per_100g numeric not null default 0,
  protein_per_100g numeric not null default 0,
  carbs_per_100g numeric not null default 0,
  fat_per_100g numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sugar_per_100g numeric not null default 0
);
create unique index ingredient_catalog_user_name_uniq on public.ingredient_catalog (user_id, lower(name));

create table public.meal_entries (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null,
  entry_date date not null default current_date,
  meal_time time without time zone not null default current_time,
  name text, note text, photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_meal_entries_user_date on public.meal_entries (user_id, entry_date desc);

create table public.meal_ingredients (
  id uuid not null default gen_random_uuid() primary key,
  meal_id uuid not null references public.meal_entries(id) on delete cascade,
  user_id uuid not null,
  name text not null,
  grams numeric,
  kcal numeric not null default 0,
  protein_g numeric not null default 0,
  carbs_g numeric not null default 0,
  fat_g numeric not null default 0,
  "position" integer not null default 0,
  created_at timestamptz not null default now(),
  sugar_g numeric not null default 0
);
create index idx_meal_ingredients_meal on public.meal_ingredients (meal_id);

create table public.measurement_entries (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null default current_date,
  note text,
  weight_kg numeric(6,2), chest_cm numeric(5,2), waist_cm numeric(5,2), thigh_cm numeric(5,2), calf_cm numeric(5,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  arm_cm numeric(5,2)
);
create index measurement_entries_user_date_idx on public.measurement_entries (user_id, entry_date desc, created_at desc);

create table public.measurement_photos (
  id uuid not null default gen_random_uuid() primary key,
  entry_id uuid not null references public.measurement_entries(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  slot public.photo_slot not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);
create index measurement_photos_entry_idx on public.measurement_photos (entry_id);
create index measurement_photos_user_idx on public.measurement_photos (user_id, created_at desc);

create table public.workout_entries (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null,
  entry_date date not null default current_date,
  name text,
  type text not null default 'strength',
  duration_min integer, intensity integer, calories integer, note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_workout_entries_user_date on public.workout_entries (user_id, entry_date desc);

create table public.workout_exercises (
  id uuid not null default gen_random_uuid() primary key,
  workout_id uuid not null references public.workout_entries(id) on delete cascade,
  user_id uuid not null,
  name text not null,
  "position" integer not null default 0,
  created_at timestamptz not null default now()
);
create index idx_workout_exercises_user_name on public.workout_exercises (user_id, name);
create index idx_workout_exercises_workout on public.workout_exercises (workout_id);

create table public.workout_sets (
  id uuid not null default gen_random_uuid() primary key,
  exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  user_id uuid not null,
  set_number integer not null,
  reps integer,
  weight_kg numeric,
  created_at timestamptz not null default now()
);
create index idx_workout_sets_exercise on public.workout_sets (exercise_id);
create index idx_workout_sets_user on public.workout_sets (user_id);

-- triggers
create trigger friendships_touch_updated_at before update on public.friendships for each row execute function public.touch_updated_at();
create trigger ingredient_catalog_touch before update on public.ingredient_catalog for each row execute function public.touch_updated_at();
create trigger trg_meal_entries_updated_at before update on public.meal_entries for each row execute function public.touch_updated_at();
create trigger measurement_entries_touch_updated_at before update on public.measurement_entries for each row execute function public.touch_updated_at();
create trigger profiles_touch_updated_at before update on public.profiles for each row execute function public.touch_updated_at();
create trigger trg_workout_entries_updated before update on public.workout_entries for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.profiles (id, email, name, username)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data->>'username', '')
  );
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.ingredient_catalog enable row level security;
alter table public.meal_entries enable row level security;
alter table public.meal_ingredients enable row level security;
alter table public.measurement_entries enable row level security;
alter table public.measurement_photos enable row level security;
alter table public.workout_entries enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

create policy "Profiles are viewable by authenticated users" on public.profiles for select to authenticated using (true);
create policy "Users can insert own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update to authenticated using (auth.uid() = id);

create policy "Addressee can update status" on public.friendships for update to authenticated using (auth.uid() = addressee_id) with check (auth.uid() = addressee_id);
create policy "Either party can delete" on public.friendships for delete to authenticated using ((auth.uid() = requester_id) or (auth.uid() = addressee_id));
create policy "Users see own friendships" on public.friendships for select to authenticated using ((auth.uid() = requester_id) or (auth.uid() = addressee_id));
create policy "Users send own requests" on public.friendships for insert to authenticated with check ((auth.uid() = requester_id) and (status = 'pending'::public.friendship_status));

create policy "Users delete own ingredients catalog" on public.ingredient_catalog for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own ingredients catalog" on public.ingredient_catalog for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own ingredients catalog" on public.ingredient_catalog for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users view own ingredients catalog" on public.ingredient_catalog for select to authenticated using (auth.uid() = user_id);

create policy "Users delete own meals" on public.meal_entries for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own meals" on public.meal_entries for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own meals" on public.meal_entries for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users view own meals" on public.meal_entries for select to authenticated using (auth.uid() = user_id);

create policy "Users delete own ingredients" on public.meal_ingredients for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own ingredients" on public.meal_ingredients for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own ingredients" on public.meal_ingredients for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users view own ingredients" on public.meal_ingredients for select to authenticated using (auth.uid() = user_id);

create policy "Users delete own entries" on public.measurement_entries for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own entries" on public.measurement_entries for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own entries" on public.measurement_entries for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users view own entries" on public.measurement_entries for select to authenticated using (auth.uid() = user_id);

create policy "Users delete own photos" on public.measurement_photos for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own photos" on public.measurement_photos for insert to authenticated with check (auth.uid() = user_id);
create policy "Users view own photos" on public.measurement_photos for select to authenticated using (auth.uid() = user_id);

create policy "Users delete own workouts" on public.workout_entries for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own workouts" on public.workout_entries for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own workouts" on public.workout_entries for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users view own workouts" on public.workout_entries for select to authenticated using (auth.uid() = user_id);

create policy "Users delete own exercises" on public.workout_exercises for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own exercises" on public.workout_exercises for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own exercises" on public.workout_exercises for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users view own exercises" on public.workout_exercises for select to authenticated using (auth.uid() = user_id);

create policy "Users delete own sets" on public.workout_sets for delete to authenticated using (auth.uid() = user_id);
create policy "Users insert own sets" on public.workout_sets for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own sets" on public.workout_sets for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users view own sets" on public.workout_sets for select to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

-- Storage buckets + policies (same as source)
insert into storage.buckets (id, name, public) values ('avatars','avatars',true), ('meal-photos','meal-photos',true), ('progress-photos','progress-photos',false)
  on conflict (id) do nothing;

create policy "Avatar images are publicly accessible" on storage.objects for select using (bucket_id = 'avatars');
create policy "Users can upload their own avatar" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (auth.uid())::text = (storage.foldername(name))[1]);
create policy "Users can update their own avatar" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (auth.uid())::text = (storage.foldername(name))[1]);
create policy "Users can delete their own avatar" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (auth.uid())::text = (storage.foldername(name))[1]);

create policy "Meal photos are publicly accessible" on storage.objects for select using (bucket_id = 'meal-photos');
create policy "Users can upload their own meal photos" on storage.objects for insert to authenticated with check (bucket_id = 'meal-photos' and (auth.uid())::text = (storage.foldername(name))[1]);
create policy "Users can update their own meal photos" on storage.objects for update to authenticated using (bucket_id = 'meal-photos' and (auth.uid())::text = (storage.foldername(name))[1]);
create policy "Users can delete their own meal photos" on storage.objects for delete to authenticated using (bucket_id = 'meal-photos' and (auth.uid())::text = (storage.foldername(name))[1]);

create policy "Users read own progress photos" on storage.objects for select to authenticated using (bucket_id = 'progress-photos' and (auth.uid())::text = (storage.foldername(name))[1]);
create policy "Users upload own progress photos" on storage.objects for insert to authenticated with check (bucket_id = 'progress-photos' and (auth.uid())::text = (storage.foldername(name))[1]);
create policy "Users update own progress photos" on storage.objects for update to authenticated using (bucket_id = 'progress-photos' and (auth.uid())::text = (storage.foldername(name))[1]);
create policy "Users delete own progress photos" on storage.objects for delete to authenticated using (bucket_id = 'progress-photos' and (auth.uid())::text = (storage.foldername(name))[1]);
