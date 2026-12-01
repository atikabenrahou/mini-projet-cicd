const http = require('node:http');

function createServer({ version = process.env.APP_VERSION || 'dev' } = {}) {
  return http.createServer((request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;

    if (request.method === 'GET' && path === '/api/health') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ status: 'ok' }));
      return;
    }

    if (request.method === 'GET' && path === '/api/version') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ version }));
      return;
    }

    response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: 'Not found' }));
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, '0.0.0.0', () => {
    console.log(`API listening on port ${port}`);
  });
}

module.exports = { createServer };
