# PantryPlate

<<<<<<< HEAD
PantryPlate is a pantry tracker, recipe finder, and weekly meal planner built for INST 377. It lets you save the food you have at home, see what expires soon, search recipes from TheMealDB, and plan meals for the week with a shopping list of missing items.

Live site: `https://pantryplate-woad.vercel.app/`
=======
PantryPlate is a pantry tracker, recipe finder, and weekly meal planner built for the average joe who wants their pantry organized into recipes which they can cook easily. It lets you log food you already have at home, see what's expiring soon, search recipes from TheMealDB, and build a weekly meal plan with a shopping list for whatever ingredients you're missing.

## VERCEL LINK:
https://pantryplate-woad.vercel.app/
>>>>>>> cf0b289122d325b28d4e0e00cea51af52baccf6a

## Pages

- **Home (`/index.html`):** Pantry counts, a row of 4 random recipe ideas, and a category breakdown bar list.
- **Pantry (`/pantry.html`):** Add, edit, filter, and delete pantry items, then search recipes by ingredient and see what percentage of ingredients you already have.
- **Planner (`/planner.html`):** Plan breakfast, lunch, and dinner across the week, check off cooked meals, and print a shopping list of missing ingredients.
- **About (`/about.html`):** Short summary of the project and tech stack.

## Target Browsers

- Desktop: Chrome, Edge, Firefox, Safari (latest 2 versions)
- Mobile: iOS Safari (iOS 16+) and Android Chrome (latest 2 versions)

## Developer Manual

- Read it [below](#developer-manual)
- Standalone copy: [`docs/DEVELOPER_MANUAL.md`](docs/DEVELOPER_MANUAL.md)
- Database SQL: [`docs/schema.sql`](docs/schema.sql)

---

# Developer Manual

Notes for anyone taking over PantryPlate. This assumes basic familiarity with HTML, CSS, JavaScript, Node.js, Express, SQL, and Git.

## Files

- `server.js` - Express 5 backend. Serves `public/` and handles all `/api/*` routes, Supabase queries, and TheMealDB calls. Exports `app` for Vercel.
- `public/index.html` + `public/js/home.js` - Home counts, 4 random recipe cards, recipe popup modal, and CSS category bars.
- `public/pantry.html` + `public/js/pantry.js` - Pantry add/edit/delete form, pantry search filter, ingredient recipe search, and modal to add a recipe straight to the planner.
- `public/planner.html` + `public/js/planner.js` - Weekly meal grid, Add Meal modal (recipe search or custom meal name), cooked checkboxes, and printable shopping list.
- `public/about.html` - Short project overview.
- `public/css/styles.css` - Shared styles for layout, mobile stacking, and print view.
- `docs/schema.sql` - SQL script to create `pantry_items` and `meal_plans` in Supabase.
- `tests/api.test.js` - Basic route checks using Node's built-in test runner.

## Install

You need Node.js 22+, Git, and a free Supabase project.

1. Clone the repo and install dependencies:

```bash
git clone <your-repo-url>
cd pantryplate
npm install
```

2. Open Supabase **SQL Editor > New Query**, paste `docs/schema.sql`, and run it to create `pantry_items` and `meal_plans`.

3. Copy `.env.example` to `.env` and fill in your values (keep `.env` out of Git):
   - `SUPABASE_URL` - Project URL ending in `.supabase.co` (no trailing slash or `/rest/v1/`)
   - `SUPABASE_SERVICE_ROLE_KEY` - Secret key from Supabase (keep private and server-side only). If you use `SUPABASE_ANON_KEY` instead, uncomment the demo RLS policies in `docs/schema.sql`.
   - `THEMEALDB_BASE_URL` - `https://www.themealdb.com/api/json/v1/1`
   - `PORT` - Optional, defaults to `3000`

## Run locally and deploy

Run locally:

```bash
npm start
```
<<<<<<< HEAD

Open `http://localhost:3000` and check `/api/health` to confirm `"supabaseConfigured": true`. Use `npm run dev` to auto-restart while editing.

To deploy on Vercel:
1. Push to a public GitHub repo (make sure `.env` and `node_modules/` aren't committed).
2. Import the repo in Vercel and leave Build Command and Output Directory blank.
3. Under **Settings > Environment Variables**, add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (turn Secret on), and `THEMEALDB_BASE_URL`.
4. Deploy (or redeploy from **Deployments** after changing variables) and test `https://<your-project>.vercel.app/api/health`.

## Tests

```bash
npm test
```

Runs 3 tests in `tests/api.test.js` using `node:test`:
- `GET /api/health` returns `200` with `status: "ok"` and boolean `supabaseConfigured`
- `GET /api/recipes/abc` returns `400`
- `GET /api/does-not-exist` returns `404`

Tests don't need Supabase keys or internet access.

## API endpoints

All routes live under `/api` and return JSON. Common errors: `400` invalid input or ID, `404` missing record/route, `502` TheMealDB error, `503` missing Supabase keys, `500` server error.

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/health` | Returns `{ status, supabaseConfigured }`. |
| `GET` | `/api/dashboard` | Returns `{ pantryCount, expiringSoonCount, plannedMealsThisWeek, categoryBreakdown }`. |
| `GET` | `/api/pantry` | Returns `{ items }` sorted soonest expiry first. Optional `?search=` filters by name or category. |
| `POST` | `/api/pantry` | Creates an item (`201`). Body: `name`, `quantity`, optional `unit` (default `pcs`), `category` (default `Pantry Staples`), `expiry_date` (`YYYY-MM-DD` or `null`). |
| `PATCH` | `/api/pantry/:id` | Updates `name`, `quantity`, `unit`, `category`, or `expiry_date` on one item. Returns `{ item }`. |
| `DELETE` | `/api/pantry/:id` | Deletes one item. Returns `{ deleted: true }`. |
| `GET` | `/api/meal-plans` | Lists meals between `?start=` and `?end=` (`YYYY-MM-DD`, defaults to current Mon–Sun UTC week). Returns `{ start, end, plans }`. |
| `POST` | `/api/meal-plans` | Adds a meal (`201`). Body: `plan_date`, `meal_slot` (`breakfast`, `lunch`, `dinner`, `snack`), `recipe_title`, optional `recipe_id`, `recipe_thumb`, `ingredients_json`. |
| `PATCH` | `/api/meal-plans/:id` | Updates `is_cooked` on one meal. Returns `{ plan }`. |
| `DELETE` | `/api/meal-plans/:id` | Deletes one meal. Returns `{ deleted: true }`. |
| `GET` | `/api/shopping-list` | Compares ingredients from uncooked meals (`start`..`end`) against `pantry_items`. Returns `{ missing, haveCount }`. |
| `GET` | `/api/recipes/featured` | Returns up to 4 random deduplicated meals from TheMealDB (`{ recipes }`). |
| `GET` | `/api/recipes/search` | Searches TheMealDB by `?ingredient=` or `?name=` (max 12 results). Returns `{ recipes }`. |
| `GET` | `/api/recipes/:id` | Looks up a numeric TheMealDB ID and returns `{ recipe, pantryMatch }`. |

Valid pantry categories: `Produce`, `Protein`, `Dairy`, `Grains`, `Pantry Staples`, `Spices & Oils`, `Frozen`, `Beverages`, `Other`.

Pantry responses include a computed `expiry_status`: `expired`, `expiring_soon` (0–5 days), `fresh` (> 5 days), or `none`.

## Known bugs and limitations

- TheMealDB's free API only filters by one ingredient per request, so matching against your full pantry happens when you open a recipe popup.
- Ingredient matching only checks if names overlap (no unit conversion or quantity math), so short words can occasionally false-match.
- No user accounts or login; everyone on a live deployment shares the same database tables.
- Shopping list checkboxes are saved in browser `localStorage` (`checkedShopping`) instead of Supabase, so they don't sync across devices.
- Dates and expiry checks use UTC on the server (`toISOString().slice(0, 10)`), which can be off by a day late at night in US time zones.
- Custom meals typed directly into the planner don't save an ingredient list, so they won't add items to the shopping list.

## Roadmap

- Add Supabase Auth and `user_id` columns with RLS policies so each user has their own pantry and meal plan.
- Allow adding ingredients when creating a custom meal in the planner.
- Subtract matching quantities from `pantry_items` when marking a meal cooked.
- Save shopping list checkmarks in Supabase instead of `localStorage`.
- Match recipe search results against multiple pantry items at once.
=======
Open `http://localhost:3000`. You can also use `npm run dev` to auto-restart on edits, or `npx vercel dev` to test the Vercel setup locally. Route
>>>>>>> cf0b289122d325b28d4e0e00cea51af52baccf6a
