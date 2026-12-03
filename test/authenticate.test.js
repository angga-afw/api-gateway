const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { spawnSync } = require('node:child_process');
const jwt = require('jsonwebtoken');

const secret = 'authentication-test-secret';
const options = {
  algorithm: 'HS256',
  issuer: 'pengguna',
  audience: 'gateway',
  expiresIn: '1h'
};

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

function request(origin, path, method, authorization) {
  return new Promise((resolve, reject) => {
    const req = http.request(origin + path, {
      method,
      headers: authorization ? { authorization } : {}
    }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

test('gateway validates JWTs and forwards only authorized requests', async (t) => {
  const received = [];
  const backend = http.createServer((req, res) => {
    received.push({ url: req.url, authorization: req.headers.authorization });
    res.end('ok');
  });
  const backendOrigin = await listen(backend);
  process.env.URL_SERVICE_USER = backendOrigin;
  process.env.URL_SERVICE_PRODUCT = backendOrigin;
  process.env.JWT_SECRET = secret;
  const gateway = http.createServer(require('../app'));
  const origin = await listen(gateway);
  t.after(() => {
    gateway.closeAllConnections();
    backend.closeAllConnections();
    gateway.close();
    backend.close();
  });

  assert.equal(await request(origin, '/pengguna/login', 'POST'), 200);
  assert.equal(received.pop().url, '/pengguna/login');
  assert.equal(await request(origin, '/pengguna/login', 'GET'), 401);
  assert.equal(await request(origin, '/pengguna/profile', 'GET'), 401);
  assert.equal(await request(origin, '/products', 'GET'), 401);
  assert.equal(await request(origin, '/products', 'GET', 'Basic token'), 401);
  assert.equal(await request(origin, '/products', 'GET', 'Bearer malformed'), 401);

  const invalidTokens = [
    jwt.sign({}, 'wrong-secret', options),
    jwt.sign({}, secret, { ...options, algorithm: 'HS384' }),
    jwt.sign({}, secret, { ...options, issuer: 'other-service' }),
    jwt.sign({}, secret, { ...options, audience: 'other-service' }),
    jwt.sign({}, secret, { algorithm: 'HS256', expiresIn: '1h' }),
    jwt.sign({}, secret, { ...options, expiresIn: -1 }),
    jwt.sign({}, secret, { ...options, notBefore: '1h' })
  ];
  for (const token of invalidTokens) {
    assert.equal(await request(origin, '/products', 'GET', 'Bearer ' + token), 401);
  }
  assert.equal(received.length, 0);

  const authorization = 'Bearer ' + jwt.sign({}, secret, options);
  for (const path of ['/pengguna', '/pengguna/profile', '/products/1']) {
    assert.equal(await request(origin, path, 'GET', authorization), 200);
    assert.deepEqual(received.pop(), { url: path, authorization });
  }
});

test('gateway refuses to start without JWT_SECRET', () => {
  const result = spawnSync(process.execPath, ['-e', "require('./app')"], {
    cwd: require('node:path').join(__dirname, '..'),
    env: { ...process.env, JWT_SECRET: ' ' },
    encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_SECRET must be configured/);
});
