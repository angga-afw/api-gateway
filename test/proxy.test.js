const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');

const secret = 'proxy-test-secret';
const token = jwt.sign({}, secret, {
  algorithm: 'HS256', issuer: 'pengguna-service', audience: 'product-service'
});

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

function request(origin, path, method, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(origin + path, {
      method,
      headers: {
        authorization: 'Bearer ' + token,
        ...(body ? {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body)
        } : {})
      }
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString()
      }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('gateway forwards requests and handles backend failures', async (t) => {
  const received = [];
  function backend(service) {
    return http.createServer((req, res) => {
      if (req.url === '/products/slow') return;
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        received.push({
          service,
          method: req.method,
          url: req.url,
          body: Buffer.concat(chunks).toString(),
          contentType: req.headers['content-type']
        });
        res.writeHead(418, { 'content-type': 'text/plain', 'x-backend': service });
        res.end('backend response');
      });
    });
  }

  const users = backend('users');
  const products = backend('products');
  process.env.URL_SERVICE_USER = await listen(users);
  process.env.URL_SERVICE_PRODUCT = await listen(products);
  process.env.TIME_OUT = '100';
  process.env.JWT_SECRET = secret;
  const gateway = http.createServer(require('../app'));
  const origin = await listen(gateway);
  t.after(() => {
    gateway.closeAllConnections();
    users.closeAllConnections();
    products.closeAllConnections();
    gateway.close();
    users.close();
    products.close();
  });

  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    const body = method === 'GET' ? undefined : '{"name":"example"}';
    const response = await request(origin, '/pengguna/42?active=true', method, body);
    assert.equal(response.status, 418);
    assert.equal(response.headers['x-backend'], 'users');
    assert.equal(response.body, 'backend response');
    assert.deepEqual(received.pop(), {
      service: 'users', method, url: '/pengguna/42?active=true', body: body || '',
      contentType: body ? 'application/json' : undefined
    });
  }

  const product = await request(origin, '/products/1', 'GET');
  assert.equal(product.headers['x-backend'], 'products');
  assert.equal(received.pop().url, '/products/1');
  const unsupported = await request(origin, '/pengguna', 'OPTIONS');
  assert.equal(unsupported.status, 405);
  assert.equal(unsupported.headers.allow, 'GET, POST, PUT, PATCH, DELETE');
  assert.equal((await request(origin, '/products/slow', 'GET')).status, 504);

  await new Promise((resolve) => users.close(resolve));
  assert.equal((await request(origin, '/pengguna', 'GET')).status, 502);
});
