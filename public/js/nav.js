document.addEventListener('DOMContentLoaded', async () => {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  document.querySelectorAll('.nav-link').forEach((link) => {
    const href = (link.getAttribute('href') || '').replace(/\/$/, '') || '/';
    const match =
      href === path ||
      (href === '/index.html' && path === '/') ||
      (href === '/' && path === '/index.html') ||
      (href.replace('.html', '') === path);
    if (match) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });

  const toggle = document.getElementById('nav-toggle');
  const navLinks = document.getElementById('nav-links');
  if (toggle && navLinks) {
    toggle.addEventListener('click', () => {
      const open = navLinks.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  // Non-blocking setup reminder if Supabase env vars aren't configured yet
  try {
    const health = await window.PantryAPI.get('/api/health');
    if (health && health.supabaseConfigured === false) {
      const banner = document.createElement('div');
      banner.className = 'setup-banner';
      banner.innerHTML =
        '<div class="container"><strong>Database setup needed:</strong> Add <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> (or <code>SUPABASE_ANON_KEY</code>) to <code>.env</code> and run <code>docs/schema.sql</code> in Supabase to enable Pantry &amp; Meal Planner storage. External recipe browsing still works!</div>';
      const header = document.querySelector('.site-header');
      if (header && header.parentNode) {
        header.parentNode.insertBefore(banner, header.nextSibling);
      }
    }
  } catch {
    // Ignore transient health errors here; individual pages show specific messages
  }
});