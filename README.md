# API Gateway

The gateway forwards these routes, including their subpaths and query strings:

| Gateway route | Backend origin (default) | Environment variable |
| --- | --- | --- |
| `/pengguna` | `http://localhost:3001` | `URL_SERVICE_USER` |
| `/products` | `http://localhost:3002` | `URL_SERVICE_PRODUCT` |

Set `JWT_SECRET` to the same secret used to sign tokens in the pengguna service.
Keep this value private and provide it through the environment or a local `.env`
file. The gateway refuses to start without it.

`POST /pengguna/login` is public. All other requests under `/pengguna` and
`/products` require `Authorization: Bearer <token>`. Tokens must use HS256 and
contain issuer `pengguna` and audience `gateway`. The pengguna service issues
tokens with these claims and a 60-second lifetime; log in again when a token
expires or if it was issued before these claims were added. Expiration
and not-before claims are checked when present. Missing or invalid tokens
receive 401; valid authorization headers are forwarded to the backend. Services
remain responsible for their own authentication and authorization.

Set the environment variables to backend origins without a path. For example,
`GET /pengguna/1` is forwarded to `http://localhost:3001/pengguna/1` by default.
GET, POST, PUT, PATCH and DELETE requests are supported. Backend response
statuses, headers and bodies are forwarded. Connection failures return 502 and
timeouts return 504. Set `TIME_OUT` to a positive number of milliseconds
(default: 10000). The gateway listens on `PORT` (default: 3000).

Install dependencies with `npm install` and start the gateway with `npm start`.
Run the gateway tests with `node --test`.
