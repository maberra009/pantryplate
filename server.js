require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const { isSupabaseConfigured } = require('./src/lib/supabase');
const { router: pantryRouter, getDashboardHandler } = require('./src/routes/pantry');
const { router: mealPlansRouter, getShoppingListHandler } = require('./src/routes/mealPlans');
const recipesRouter = require('./src/routes/recipes');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Local static file serving (on Vercel, public/ is served directly by the CDN)
app.use(express.static(path.join(__dirname, 'public')));

// Health check
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'PantryPlate API',
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
});

// Core API routes
app.get('/api/dashboard', getDashboardHandler);
app.get('/api/shopping-list', getShoppingListHandler);
app.use('/api/pantry', pantryRouter);
app.use('/api/meal-plans', mealPlansRouter);
app.use('/api/recipes', recipesRouter);

// Clean page aliases for local Express development
app.get('/pantry', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pantry.html'));
});
app.get('/planner', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'planner.html'));
});
app.get('/about', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'about.html'));
});

// Express 5 path-less 404 handler
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.path}` });
  }
  return res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Centralized error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = Number.isInteger(err.status) ? err.status : 500;
  console.error('[Server Error]', err.message || err);
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message,
  });
});

// Only bind a port when run directly (Vercel imports the exported Express app)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`PantryPlate server running at http://localhost:${PORT}`);
    if (!isSupabaseConfigured()) {
      console.warn(
        '[Notice] Supabase credentials are not configured. Copy .env.example to .env and add SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY).'
      );
    }
  });
}

module.exports = app;