const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const { after, before, test } = require('node:test');

let baseUrl;
let serverProcess;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error(`Next.js server exited with code ${serverProcess.exitCode}`);
    }

    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return;
    } catch {
      // Serveur pas encore prêt.
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error('Next.js server did not start in time');
}

// Démarre le serveur Next.js autonome après le build lancé par npm test.
before(async () => {
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  const standaloneServer = path.join(__dirname, '..', '.next', 'standalone', 'server.js');

  serverProcess = spawn(process.execPath, [standaloneServer], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      APP_VERSION: 'test-sha-123',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
    },
    stdio: 'inherit',
  });

  await waitForServer(baseUrl);
});

after(() => {
  if (serverProcess && serverProcess.exitCode === null) serverProcess.kill();
});

test('GET /api/health returns HTTP 200 and status ok', async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 500); // Démo CI : échec volontaire.
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('GET /api/version returns the version provided to the server', async () => {
  const response = await fetch(`${baseUrl}/api/version`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { version: 'test-sha-123' });
});

test('task API creates, updates, lists, and deletes tasks', async () => {
  const initialResponse = await fetch(`${baseUrl}/api/tasks`);
  assert.deepEqual(await initialResponse.json(), []);

  const createResponse = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '  Écrire les tests  ' }),
  });
  assert.equal(createResponse.status, 201);

  const task = await createResponse.json();
  assert.equal(task.title, 'Écrire les tests');
  assert.equal(task.completed, false);

  const updateResponse = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ completed: true }),
  });
  assert.equal((await updateResponse.json()).completed, true);

  const listResponse = await fetch(`${baseUrl}/api/tasks`);
  assert.deepEqual(await listResponse.json(), [{ ...task, completed: true }]);

  const deleteResponse = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
    method: 'DELETE',
  });
  assert.equal(deleteResponse.status, 204);
  assert.deepEqual(await (await fetch(`${baseUrl}/api/tasks`)).json(), []);
});

test('task API rejects invalid titles and update data', async () => {
  const createResponse = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '   ' }),
  });
  assert.equal(createResponse.status, 400);

  const invalidJsonResponse = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  });
  assert.equal(invalidJsonResponse.status, 400);

  const missingTaskResponse = await fetch(`${baseUrl}/api/tasks/missing`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ completed: true }),
  });
  assert.equal(missingTaskResponse.status, 404);
});

test('GET / serves the React page rendered by Next.js', async () => {
  const response = await fetch(baseUrl);

  assert.equal(response.status, 200);
  assert.match(await response.text(), /Mes tâches/);
});