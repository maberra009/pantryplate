# PantryPlate

PantryPlate is a pantry tracker, recipe finder, and weekly meal planner built for the average joe who wants their pantry organized into recipes which they can cook easily. It lets you log food you already have at home, see what's expiring soon, search recipes from TheMealDB, and build a weekly meal plan with a shopping list for whatever ingredients you're missing.

## VERCEL APP LINK:
https://pantryplate-lh6kks1wy-maberra009.vercel.app/

## Pages

- **Home (`/`):** Counts for your pantry and planned meals, a carousel of random recipes, and two charts (pantry categories and weekly meals).
- **Pantry & Recipes (`/pantry.html`):** Add, edit, filter, and delete pantry items. Search recipes by ingredient, name, or category and check how many ingredients you already have.
- **Meal Planner (`/planner.html`):** Plan breakfast, lunch, and dinner across the week, mark meals as cooked, and copy or print a grocery list of missing items.
- **About (`/about.html`):** Short summary of the app and the stack it uses.

## Target Browsers

Tested on modern desktop and mobile browsers:
- Desktop: Chrome, Edge, Firefox, and Safari (latest 2 versions)
- Mobile: iOS Safari (iOS 16+) and Android Chrome (latest 2 versions)

## Developer Manual

- Read it [below](#developer-manual)
- Standalone copy: [`docs/DEVELOPER_MANUAL.md`](docs/DEVELOPER_MANUAL.md)
- Database setup SQL: [`docs/schema.sql`](docs/schema.sql)

---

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
Open `http://localhost:3000`. You can also use `npm run dev` to auto-restart on edits, or `npx vercel dev` to test the Vercel setup locally. Route
