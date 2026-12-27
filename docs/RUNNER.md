# Code runner (`services/runner`)

Executes untrusted student code. The only caller is the `turnin-code` edge function; clients never talk to it.
Contract: `docs/ARCHITECTURE.md` section 5.

## How a run works
1. `POST /run` arrives with `x-turnin-ts` (unix seconds) and `x-turnin-sig` = hex `HMAC-SHA256(RUNNER_SECRET, ts + body)`. The signature is compared in constant time, the timestamp must be within 60 s of now (both directions), an identical signature is rejected a second time (replay cache), the body is capped (`RUNNER_MAX_BODY_BYTES`, default 1 MB).
2. The request waits in a bounded queue (`RUNNER_CONCURRENCY` running, `RUNNER_MAX_QUEUE` waiting; beyond that: `503 busy`, which `turnin-code` retries).
3. File names are sanitised (max 20 files, 256 KB each, 512 KB total, max depth 3, segments `[A-Za-z0-9_][A-Za-z0-9._-]*`, no `..`, no absolute paths, no case-insensitive duplicates). Sources are written to a fresh per-run directory on the host and mounted **read-only** at `/src`.
4. One container per run: `docker run -d --init --network none --read-only --tmpfs /work:rw,exec,size=64m --tmpfs /tmp:rw,exec,size=32m --memory M --memory-swap M --cpus 1 --pids-limit 128 --ulimit nofile=512 --ulimit core=0 --cap-drop ALL --security-opt no-new-privileges --user 65534:65534`, started with `sleep` as the payload.
5. Three `docker exec` steps, each with its own wall-clock limit: copy `/src` to `/work` (+ **compile**, `compile_timeout_ms` per language), then **run** (`time_limit_ms` from the request, clamped to `RUNNER_MAX_TIME_MS`). On timeout or output overflow the container is force-removed.
6. After the run the cgroup is read for peak memory and the OOM-kill counter. Result status: `ok | compile_error | runtime_error | timeout | memory`. `memory` is reported when the cgroup OOM killer fired, or the program died with a language-level out-of-memory error (`MemoryError`, `OutOfMemoryError`, `std::bad_alloc`, ...).
7. Output is capped at 64 KB per stream (`truncated: true`; the run is stopped and reported as `runtime_error`). Compiler output is capped at 32 KB.
8. The container and the temp directory are always removed. On start the service also removes leftover containers that carry its own label `turnin-runner=1` (nothing else is touched).

Response: `{status, stdout, stderr, exit_code, time_ms, memory_kb, compile_output, truncated}`. Errors: `400` invalid input (code in `{error}`), `401` bad/old/replayed signature, `413` body too large, `503 busy | image_unavailable | runner_unavailable`.
`GET /health` (200 when Docker answers) and `GET /languages` are unauthenticated and reveal nothing sensitive. Logs are JSON lines and never contain code, stdin or program output.

## Languages
`languages.json` (id -> image, ext, entry file, compile and run command, env, min memory). Placeholders: `{entry}`, `{main}` (entry without extension), `{sources}`. Entry file: the language default (`main.py`, `Main.java`, ...) when present, otherwise the only/first source file. Java and Kotlin run `{main}`, so the class must match the entry file name (`Main`).

| id | image | note |
|---|---|---|
| python, javascript, ruby, php, perl, bash, go, rust, dart, r, haskell, c, cpp, java, csharp | official images, pinned tags | `c`/`cpp` use `gcc:13-bookworm`, `csharp` uses `mono:6.12` (C# 7 via `mcs`) |
| typescript, sql, lua, kotlin, scala | `turnin-runner/<lang>:<tag>` built from `images/<lang>/Dockerfile` | the official images lack `tsc`, `sqlite3`, Lua, Kotlin, Scala |

`scripts/pull-images.sh [lang...]` pulls the official images and builds the custom ones. Run it on the runner host before the first deploy and whenever tags change; the runner never pulls at run time (a missing image gives `503 image_unavailable`). To add a language: add an entry to `languages.json`, insert the same `id` into `turnin.languages`, pull/build the image.

## Deploy
```bash
cd services/runner
cp .env.example .env            # set RUNNER_SECRET (openssl rand -hex 32), RUNNER_WORK_DIR
sudo mkdir -p /var/lib/turnin-runner
scripts/pull-images.sh
echo "DOCKER_GID=$(stat -c %g /var/run/docker.sock)" >> .env
docker compose up -d --build
curl -s localhost:8080/health
```
Put a TLS reverse proxy (Caddy/nginx) in front and expose only `https://runner.example.com`. Then set the edge function secrets (see `docs/FUNCTIONS.md`): `TURNIN_RUNNER_URL=https://runner.example.com`, `TURNIN_RUNNER_SECRET=<same as RUNNER_SECRET>`. Without Docker: `npm ci && npm run build && RUNNER_SECRET=... node dist/index.js` (needs the `docker` CLI and daemon access).

`RUNNER_WORK_DIR` must be the **same absolute path on the host and inside the runner container** because the sandbox containers are started by the host daemon and bind-mount it. `docker-compose.yml` does this.

## Security model and its trade-offs
- Student code only ever runs inside a container with no network, a read-only root filesystem, no capabilities, no new privileges, an unprivileged uid, and memory/CPU/PID/time/output limits. Each run has its own filesystem; nothing is shared between runs.
- **The runner service needs the Docker socket, which is equivalent to root on that host.** A bug in the runner (not in student code) or a container escape would hand over the machine. Mitigations, in order of importance:
  1. Run the runner on a **dedicated VM** that holds no secrets and has no route to your databases or internal network (egress firewall: only what image pulls need). Treat the VM as disposable.
  2. Use **rootless Docker** (or Podman with the Docker API) so a container escape lands in an unprivileged user.
  3. Use **gVisor**: install `runsc`, register it as a Docker runtime and set `RUNNER_DOCKER_RUNTIME=runsc`. Syscalls then hit a user-space kernel instead of the host kernel. Kata Containers (`kata`) works the same way. Some runtimes need adjustments (gVisor: cgroup memory accounting is approximate, so `memory_kb` may be missing).
  4. Keep the runner container itself locked down (read-only, no caps, memory/PID limits: already set in `docker-compose.yml`) and only reachable through the TLS proxy.
  5. Keep the signing secret out of the repo, rotate it with `supabase secrets set` + `.env` and restart.
- Resource exhaustion is bounded per run (CPU 1, memory, PIDs, 64 MB + 32 MB tmpfs, wall clock) and globally (concurrency cap + bounded queue). Size `RUNNER_CONCURRENCY` to the VM (each slot may use `memory_mb` RAM and one CPU).
- Disk: the sandbox has no writable host path; the per-run source dir is removed after each run.
- Not protected against: side channels, a kernel/runc 0-day (use gVisor), CPU-bound abuse across many accounts (rate limits live in `turnin-code`).

## Operations
- Logs: `docker compose logs -f runner` (JSON, fields `msg`, `language`, `status`, `time_ms`, `memory_kb`).
- Stuck containers: `docker ps --filter label=turnin-runner=1`; `docker rm -f $(docker ps -aq --filter label=turnin-runner=1)` is safe (only sandbox containers carry the label); also done automatically on restart.
- Metrics to watch: `/health` queue depth, `503 busy` rate in `turnin-code` logs, disk space of `/var/lib/docker`, `docker system prune -f` weekly (images stay).
- Upgrade: pull, `docker compose up -d --build`; in-flight runs are drained on SIGTERM (20 s).

## Tests
```bash
cd services/runner && npm ci
npm test                    # unit: signature, replay window, sanitisation, status mapping, cgroup parsing, queue
npm run test:integration    # real containers: needs docker plus python:3.12-alpine, node:20-alpine, gcc:13-bookworm
npm run typecheck
```
Integration tests cover: hello world, stdin, multi-file, runtime error, compile error (C/C++), infinite loop -> `timeout`, memory bomb -> `memory`, fork bomb contained, network unreachable, writes outside `/work` and `/tmp` fail, uid 65534 without capabilities, output flood capped, concurrent isolation, signed-request rejection (bad signature, stale timestamp, replay, oversized body) and that no sandbox container is left behind.
