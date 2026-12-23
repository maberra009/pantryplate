const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

test('health endpoint returns ok', async () => {
  const server = await startServer();
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.status, 'ok');
    assert.equal(typeof data.supabaseConfigured, 'boolean');
  } finally {
    server.close();
  }
});

test('non-numeric recipe id returns 400', async () => {
  const server = await startServer();
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/recipes/abc`);
    assert.equal(res.status, 400);
  } finally {
    server.close();
  }
});

test('unknown api route returns 404', async () => {
  const server = await startServer();
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/does-not-exist`);
    assert.equal(res.status, 404);
  } finally {
    server.close();
  }
});