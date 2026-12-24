# Load testing and live performance checks

## Run the load test

The load test starts the whole backend against a temporary PostgreSQL. It never touches your real
database. It seeds users, friendships and messages, then measures real HTTP and real WebSocket
traffic. Run it from `Chat-Backend/`:

```bash
# Full run: REST burst, then a WebSocket burst (each user sends 20 messages a second)
mvn -o clean test -Dtest=LoadTest -Dload=true -Dsurefire.failIfNoSpecifiedTests=false

# Realistic chat load: 500 users online, each sending one message a second
mvn -o clean test -Dtest=LoadTest -Dload=true -Dload.skipRest=true \
    -Dload.wsIntervalMs=1000 -Dload.wsMessages=15 -Dsurefire.failIfNoSpecifiedTests=false
```

Always use `clean`. Incremental builds in the OneDrive folder go stale and fail with
`NoClassDefFound`.

Options (all `-D...`):

| Option | Default | Meaning |
|---|---|---|
| `load.users` | 2000 | registered users seeded |
| `load.concurrency` | 200 | REST requests in flight at once |
| `load.requests` | 20000 | REST requests sent |
| `load.wsPairs` | 250 | chatting pairs online over WebSocket (2 sockets each) |
| `load.wsMessages` | 20 | messages each online user sends |
| `load.wsIntervalMs` | 50 | pause between one user's messages |
| `load.skipRest` | false | run only the WebSocket part |

If the log shows `Thread starvation or clock leap detected`, the machine itself froze during the
run (sleep, CPU contention, OneDrive sync). Discard that run and repeat it.

## Results, 24 Dec 2026 (one Windows laptop running the server, the database and all clients)

PostgreSQL 14, all 21 performance indexes present.

**REST:** 20,000 requests, 200 concurrent users. Throughput was 1,072 requests/s with 0 errors.

| Endpoint | p50 ms | p95 ms | p99 ms |
|---|---|---|---|
| conversation list | 132 | 303 | 605 |
| open chat (history) | 134 | 316 | 670 |
| send message | 151 | 391 | 895 |
| all endpoints | 137 | 332 | 686 |

With 200 requests always in flight, ~137 ms is queueing on one machine. Single requests are far
faster.

**Real time, realistic load:** 500 users online, each sending 1 message a second. All 7,500
messages were delivered.

| | p50 ms | p95 ms | p99 ms |
|---|---|---|---|
| send → other user's screen | 6.5 | 289 | 316 |

The p95 is caused by all 500 test users sending their first message at the same instant.

**Real time, burst:** 500 users each sending 20 messages a second (10,000 messages/s offered). All
10,000 messages were delivered, at 1,262 messages/s. The p50 was 1.5 s and the p95 3.0 s while the
backlog drained.

## Live checks in production

- **Server:** any HTTP request, or WebSocket message send, slower than `SLOW_REQUEST_MS`
  (default 1000; `0` turns it off) is logged as a WARN line, for example:
  `Slow request: GET /messages/* -> 200 in 1840 ms`. Phone numbers are masked. Search the server
  log for `Slow request` while testing on real phones.
- **App (debug builds only):** every API call logs `[API 182 ms] 200 GET /messages/...` in the
  Metro console. Calls over 2 s, timeouts and network errors are logged as warnings. Release
  builds log nothing.
