# Developer Manual

Notes for anyone taking over PantryPlate. This assumes you know basic Node.js, Express, SQL, REST APIs, and Git, and covers how to run, test, deploy, and update this project.

## How it's set up

The front end is plain HTML, CSS, and JavaScript (plus Chart.js `4.6.3` and Swiper `14.5.0` from CDNs). All browser data requests go through `/api/*` via `fetch()`. Nothing in `public/` talks to Supabase or TheMealDB directly, so API keys stay on the server.

Main files:
- `server.js` - Express 5 entry point. Serves `public/` locally and exports `app` for Vercel.
- `src/lib/supabase.js` - Creates the Supabase client when env vars are set. Returns `503` if they aren't.
- `src/lib/themealdb.js` - Calls TheMealDB V1 API (8s timeout) and cleans up the response shape.
- `src/lib/helpers.js` - Input validation, expiry status math, ingredient matching, and shopping list logic.
- `src/routes/pantry.js` - `/api/pantry` CRUD routes and `/api/dashboard`.
- `src/routes/mealPlans.js` - `/api/meal-plans` CRUD routes and `/api/shopping-list`.
- `src/routes/recipes.js` - `/api/recipes/*` routes and pantry match lookup.
- `docs/schema.sql` - SQL script to create the Supabase tables and sample data.
- `tests/api.test.js` - Unit and HTTP smoke tests using Node's built-in test runner.

## Local install

You need **Node.js 22+**, **Git**, and a free **Supabase** project.

1. Clone the repo and install packages:

```bash
git clone <your-repo-url>
cd pantryplate
npm install
```

2. Set up the database in Supabase:
   - Create a project and leave **Enable Data API** turned on.
   - Open **SQL Editor > New Query**, paste `docs/schema.sql`, and run it.
   - This creates `pantry_items` (10 starter rows) and `meal_plans` (2 starter rows), adds indexes and `updated_at` triggers, and turns on RLS on both tables.
   - Check **Table Editor** to make sure both tables showed up.

3. Add your environment variables:

```bash
cp .env.example .env
```

Fill in `.env` (don't commit it; it's in `.gitignore`):
- `PORT` (optional) - Defaults to `3000`.
- `SUPABASE_URL` - Your project URL, like `https://<project-ref>.supabase.co`. Leave off `/rest/v1/` and any trailing slash.
- `SUPABASE_SERVICE_ROLE_KEY` - Your Supabase secret key (`sb_secret_...`) or legacy `service_role` key. Keep this private and only on the server.
- `SUPABASE_ANON_KEY` (optional) - Publishable (`sb_publishable_...`) or legacy `anon` key. Only used if `SUPABASE_SERVICE_ROLE_KEY` is blank. If you use this instead, uncomment the demo RLS policies in `docs/schema.sql`.
- `THEMEALDB_BASE_URL` (optional) - Defaults to `https://www.themealdb.com/api/json/v1/1`.

If neither Supabase key is set, database routes return `503` with `DB_NOT_CONFIGURED`. Recipe browsing still works.

## Running the server

Local:
```bash
npm start
```
Open `http://localhost:3000`. You can also use `npm run dev` to auto-restart on edits, or `npx vercel dev` to test the Vercel setup locally. Route aliases `/pantry`, `/planner`, and `/about` serve the matching HTML files in `public/`.

Check `http://localhost:3000/api/health` to verify the server sees your keys (`"supabaseConfigured": true`).

Deploying to Vercel:
1. Push your code to a public GitHub repo (make sure `.env` isn't included).
2. Import the repo in Vercel (**Add New > Project**).
3. Leave Build Command and Output Directory blank. Vercel picks up Express from `server.js` automatically and serves `public/`.
4. Under **Settings > Environment Variables**, add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_ANON_KEY`), and `THEMEALDB_BASE_URL`.
5. Deploy, then check `https://<your-app>.vercel.app/api/health`. If you change env vars later, trigger a redeploy.

## Running tests

```bash
npm test
```

Runs 8 tests in `tests/api.test.js` using `node:test` and `node:assert/strict` (no extra test packages needed):
- 6 unit tests for `src/lib/helpers.js` (`computeExpiryStatus`, `normalizeRecipeDetail`, `matchIngredientsWithPantry`, `validatePantryPayload`, `validateMealPlanPayload`, `buildShoppingList`).
- 2 HTTP smoke tests checking `GET /api/health` returns `200` and `POST /api/pantry` rejects bad input with `400`.

Tests don't need Supabase credentials or internet access.

## API endpoints

All routes live under `/api` and return JSON. Common error codes: `400` invalid input or UUID, `404` missing record/route, `502` TheMealDB error, `503` Supabase not configured, `500` server error.

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/health` | Returns server status, timestamp, and `supabaseConfigured`. |
| `GET` | `/api/dashboard` | Returns totals, expiring/expired counts, `categoryBreakdown`, and Mon-Sun `weeklyPlan` counts. |
| `GET` | `/api/pantry` | Lists pantry items. Supports `category`, `search`, `expiring=true`, and `sort` (`expiry`, `name`, `category`, `created_at`). |
| `GET` | `/api/pantry/:id` | Gets one pantry item by UUID. |
| `POST` | `/api/pantry` | Creates a pantry item (`201`). |
| `PATCH` | `/api/pantry/:id` | Updates one or more fields on a pantry item. |
| `DELETE` | `/api/pantry/:id` | Deletes a pantry item by UUID. |
| `GET` | `/api/meal-plans` | Lists meals between `start` and `end` (`YYYY-MM-DD`, defaults to current Mon-Sun UTC week). |
| `POST` | `/api/meal-plans` | Adds a planned meal (`201`). |
| `PATCH` | `/api/meal-plans/:id` | Updates a planned meal (like toggling `is_cooked`). |
| `DELETE` | `/api/meal-plans/:id` | Deletes a planned meal by UUID. |
| `GET` | `/api/shopping-list` | Compares ingredients from uncooked meals in `start`..`end` against `pantry_items`. Returns `mealCount`, `missing`, and `inPantry`. |
| `GET` | `/api/recipes/featured` | Returns deduplicated random meals from TheMeal