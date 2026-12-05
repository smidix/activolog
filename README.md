# Activolog

A mobile-first PWA (Swedish UI) for logging food, gym workouts with reusable routines, and body measurements, with an optional "AI coach" summary layer.

**Stack:** Vite, React 19, TypeScript, Tailwind CSS v4, React Router, Supabase (Postgres, Auth, Storage, Row Level Security), `@zxing` for the barcode scanner, installable as a PWA.

## Features

- Day log per meal slot with calories and macros, photos of meals, a food search over the full Livsmedelsverket food list, barcode scanning via Open Food Facts, and your own foods.
- Gym: reusable routines, a live workout session, workout history and personal records.
- Body: weight and measurements, progress photos (front, side, back), stats and charts.
- Everything is protected by Row Level Security, so each user only sees their own rows.
- `coach_daily_summary` / `coach_range_summary` SQL functions return a compact JSON summary of a day or a date range, meant to be handed to an AI coach (see `docs/coach-functions.md`).

## How it was built with AI

Activolog was first generated in [Lovable](https://lovable.dev) from a written product description, then moved to its own Supabase project and Vercel deployment and extended with AI coding agents (an AI agent working directly in the repo): UI polish, camera barcode scanner, routines, personal records, the progress-photo gallery, sanity filters for body data and the coach summary functions. The agents wrote the code and the SQL migrations; the author specified the behaviour, reviewed the results and tested the app on a phone.

## Run it with your own keys

You need a free [Supabase](https://supabase.com) project of your own.

1. Apply the SQL files in `supabase/migrations/` in timestamp order (SQL editor or `supabase db push`). They create the tables, RLS policies and storage buckets (`avatars` and `meal-photos` public, `progress-photos` private).
2. Copy the env file and fill in your project's values (Project settings, API). The anon key is meant to be public, but never put a service-role key in a `VITE_` variable.

```bash
cp .env.example .env   # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / VITE_SUPABASE_PROJECT_ID
npm install
npm run dev            # http://localhost:5173
npm run build          # type-check + production build to dist/
npm run slv:sync       # optional: refresh public/data/slv-foods.json from Livsmedelsverket
```

## Routes

| Route | |
|---|---|
| `/login` | Sign in / create account / reset password |
| `/` | Idag: kcal + protein vs goal, weight trend, suggested routine, today's meals |
| `/mat`, `/mat/ny` | Day log per meal slot (meal photo thumbnail, tap for fullscreen); add food (Sök / Senaste / Favoriter / Egen + barcode, optional photo) |
| `/gym`, `/gym/start`, `/gym/pass`, `/gym/:id`, `/gym/rutin/ny`, `/gym/rutin/:id` | Routines, live session, workout detail, personal records (heaviest set per exercise) |
| `/kropp` | Log weight + optional waist/chest/arm/thigh/calf and front/side/back progress photos; stats, chart, Mått (current vs previous), Progressbilder gallery (fullscreen viewer), per-day history |
| `/installningar` | Goals, password, coach JSON export, data credits, logout |
| `/install` | How to add to home screen |

Bottom nav: Idag · Mat · (+) · Gym · Kropp. The `+` opens Mat / Pass / Vikt.

## Nutrition model (important)

* Every food is stored as **per 100 g** (or per 100 ml): kcal, protein, carbs, fat, sugar.
* You log **grams eaten**. Logged values = `per100 × grams / 100`. A per‑100 g value is never treated as "a serving".
* Each `meal_ingredients` row stores the **absolute** values for the amount eaten plus `grams`, so a day total is a plain sum.
  Recent foods / "Återanvänd måltid" back‑compute per‑100 g from `value / grams × 100`.
* Carbs = SLV *Kolhydrater, tillgängliga* (not including fibre), energy = SLV `ENERC` in kcal.
* Custom foods (`ingredient_catalog`) are entered per 100 g from the package label ("Näringsvärde per 100 g"). The form warns
  if kcal is far from `4·P + 4·K + 9·F`.

### Food sources

1. **Livsmedelsverket** (primary). `public/data/slv-foods.json` holds all ~2,600 food names/numbers (≈137 KB, cached offline).
   Search is fully client‑side: tokens must match words (exact > prefix > substring); compound words like "nötfärs" also match
   "Nöt färs"; raw/common items get a small boost and offal a penalty. Nutrients for a selected food are fetched from
   `https://dataportal.livsmedelsverket.se/livsmedel/api/v1/livsmedel/{nr}/naringsvarden` and cached in localStorage.
2. **Open Food Facts** for barcodes (`*_100g` fields). Shows a clear Swedish error if the API is down or the product is missing.
3. **Egna livsmedel** in `ingredient_catalog`.

See *Data credits* below.

## Database

Existing tables are untouched (`meal_entries`, `meal_ingredients`, `ingredient_catalog`, `workout_entries`,
`workout_exercises`, `workout_sets`, `measurement_entries`, …). Migrations (apply them to your own Supabase project, in timestamp order):

* `supabase/migrations/20261101090000_baseline.sql` — full baseline: enums, the 10 base tables,
  FKs, indexes, `updated_at` triggers, `handle_new_user` trigger on `auth.users`, RLS policies, grants, storage buckets
  (`avatars`, `meal-photos` public; `progress-photos` private) and their policies.

* `supabase/migrations/20261101000000_workout_routines.sql` — `workout_routines`, `workout_routine_exercises`, RLS owner policies.
* `supabase/migrations/20261101010000_coach_summary.sql` — `coach_daily_summary(day)`, `coach_range_summary(from,to)`,
  view `coach_daily_totals`. See `docs/coach-functions.md`.

Favourites, goals and the in‑progress workout live in localStorage (per device).

## Body data rules (`src/lib/body.ts`)

* **Sanity filter:** weights outside **45–250 kg** are ignored everywhere (Idag, Kropp stats, chart, history). Other fields have
  similar plausible ranges (`FIELDS` in `body.ts`). Ignored values stay in the DB; Kropp shows "N orimligt värde ignoreras".
  New input outside the range is rejected.
* **One value per day:** the old app inserted a new `measurement_entries` row per save (photo-only rows, quick corrections),
  so a day can have several rows. Days are merged per field: the most recently created plausible non-null value wins; photos
  keep the newest per slot (front/side/back).
* Stats: Nu = latest day; 7 dagar = latest − most recent weigh-in ≥ 6 days earlier; Totalt = latest − first; Lägsta = min of daily weights.
* Saving updates the newest row for today (or inserts one). Photos are downscaled to 1600 px JPEG and uploaded to
  `progress-photos/<uid>/<entryId>/<slot>-<ts>.jpg` (private, shown via 1 h signed URLs); a new photo replaces that day's photo in the same slot.
  Meal photos go to the public `meal-photos/<uid>/<mealId>-<ts>.jpg` and set `meal_entries.photo_url`.
* Missing files render a "Bild saknas" placeholder.

## Deploy (for example on Vercel)

1. Import the repo in Vercel (framework: Vite, output `dist`). `vercel.json` contains the SPA rewrite.
2. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_SUPABASE_PROJECT_ID` for Production and Preview.
3. In Supabase, Authentication, URL configuration: set the Site URL to your domain and add your domain and `http://localhost:5173/**` as redirect URLs.
4. The service worker (`public/sw.js`) is network-first for pages. Bump its cache name on breaking asset changes.

## Data credits

- **Livsmedelsverket.** Food names, numbers and nutrient values come from Livsmedelsverkets livsmedelsdatabas (the Swedish Food Agency's food composition database), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bundled `public/data/slv-foods.json` is the food list fetched from their open API (`https://dataportal.livsmedelsverket.se`). Source: Livsmedelsverket, https://www.livsmedelsverket.se. Credit is also shown in the app under Inställningar.
- **Open Food Facts.** Barcode data © Open Food Facts contributors, [ODbL](https://opendatacommons.org/licenses/odbl/).

## License

Code: [MIT](LICENSE). The food data keeps its own license (CC BY 4.0, see above).
