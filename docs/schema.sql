-- PantryPlate Database Schema for Supabase (PostgreSQL)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Pantry inventory items
CREATE TABLE IF NOT EXISTS public.pantry_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'pcs',
  category TEXT NOT NULL DEFAULT 'Pantry Staples' CHECK (
    category IN (
      'Produce',
      'Protein',
      'Dairy',
      'Grains',
      'Pantry Staples',
      'Spices & Oils',
      'Frozen',
      'Beverages',
      'Other'
    )
  ),
  expiry_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pantry_items_category ON public.pantry_items (category);
CREATE INDEX IF NOT EXISTS idx_pantry_items_expiry ON public.pantry_items (expiry_date);

-- 2. Weekly meal plans
CREATE TABLE IF NOT EXISTS public.meal_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_date DATE NOT NULL,
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id TEXT,
  recipe_title TEXT NOT NULL CHECK (char_length(trim(recipe_title)) > 0),
  recipe_thumb TEXT NOT NULL DEFAULT '',
  servings INTEGER NOT NULL DEFAULT 2 CHECK (servings BETWEEN 1 AND 20),
  ingredients_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  is_cooked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meal_plans_date ON public.meal_plans (plan_date);

-- 3. Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pantry_items_updated_at ON public.pantry_items;
CREATE TRIGGER trg_pantry_items_updated_at
  BEFORE UPDATE ON public.pantry_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_meal_plans_updated_at ON public.meal_plans;
CREATE TRIGGER trg_meal_plans_updated_at
  BEFORE UPDATE ON public.meal_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Row Level Security (RLS)
-- Recommended: Keep RLS enabled and set SUPABASE_SERVICE_ROLE_KEY in your server .env / Vercel env vars.
ALTER TABLE public.pantry_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_plans ENABLE ROW LEVEL SECURITY;

-- Optional demo policies: Uncomment ONLY if your team uses SUPABASE_ANON_KEY instead of service role key.
-- (Because this course app has no user login, these policies allow full read/write for the anon key.)
-- CREATE POLICY "Demo read/write pantry" ON public.pantry_items FOR ALL USING (true) WITH CHECK (true);
-- CREATE POLICY "Demo read/write meal plans" ON public.meal_plans FOR ALL USING (true) WITH CHECK (true);

-- 5. Starter seed data (safe to run once)
INSERT INTO public.pantry_items (name, quantity, unit, category, expiry_date, notes) VALUES
  ('Chicken Breast', 2.00, 'lbs', 'Protein', CURRENT_DATE + 3, 'Freezer pack thawed'),
  ('Garlic', 1.00, 'pcs', 'Produce', CURRENT_DATE + 12, 'Whole bulb'),
  ('Jasmine Rice', 4.00, 'cups', 'Grains', CURRENT_DATE + 180, 'Airtight jar'),
  ('Soy Sauce', 1.00, 'bottles', 'Pantry Staples', CURRENT_DATE + 240, 'Low sodium'),
  ('Baby Spinach', 1.00, 'bag', 'Produce', CURRENT_DATE + 2, 'Use soon for omelets or stir-fry'),
  ('Eggs', 10.00, 'pcs', 'Dairy', CURRENT_DATE + 10, 'Large brown'),
  ('Olive Oil', 1.00, 'bottles', 'Spices & Oils', CURRENT_DATE + 300, 'Extra virgin'),
  ('Canned Chickpeas', 2.00, 'cans', 'Pantry Staples', CURRENT_DATE + 365, '15 oz cans'),
  ('Salmon Fillet', 1.00, 'lbs', 'Protein', CURRENT_DATE + 1, 'Cook tonight or tomorrow'),
  ('Pasta', 1.00, 'lbs', 'Grains', CURRENT_DATE + 200, 'Penne');

INSERT INTO public.meal_plans (plan_date, meal_slot, recipe_id, recipe_title, recipe_thumb, servings, ingredients_json, notes) VALUES
  (
    CURRENT_DATE,
    'dinner',
    '52772',
    'Teriyaki Chicken Casserole',
    'https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg',
    4,
    '[{"name":"soy sauce","measure":"3/4 cup"},{"name":"water","measure":"1/2 cup"},{"name":"brown sugar","measure":"1/4 cup"},{"name":"ground ginger","measure":"1/2 teaspoon"},{"name":"garlic","measure":"1/2 teaspoon"},{"name":"chicken breasts","measure":"2"},{"name":"rice","measure":"3 cups"}]'::jsonb,
    'Prep extra rice for lunch'
  ),
  (
    CURRENT_DATE + 1,
    'lunch',
    NULL,
    'Spinach & Egg Scramble',
    '',
    2,
    '[{"name":"eggs","measure":"4"},{"name":"baby spinach","measure":"2 cups"},{"name":"olive oil","measure":"1 tbsp"}]'::jsonb,
    'Quick weekday lunch'
  );