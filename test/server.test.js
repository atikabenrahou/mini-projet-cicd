const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createServer } = require('../server');

async function startServer(t) {
  const server = createServer({ version: 'test-sha-123' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

test('GET /api/health returns HTTP 200 and status ok', async (t) => {
  const baseUrl = await startServer(t);
  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('GET /api/version returns the version provided to the server', async (t) => {
  const baseUrl = await startServer(t);
  const response = await fetch(`${baseUrl}/api/version`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { version: 'test-sha-123' });
});
