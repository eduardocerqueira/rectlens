# Container

One image serves both the web UI and the API. Its Python 3.13 and Node 24 match the Nix dev shell.

```sh
./scripts/docker-build.sh     # builds rectlens:<VERSION> and rectlens:latest
./scripts/docker-run.sh       # serves http://127.0.0.1:8000 (UI), /docs (Swagger)
```

Without the scripts:

```sh
docker build -t rectlens .
docker run --rm -p 8000:8000 -v rectlens-data:/data -e RECTLENS_LOG_LEVEL=INFO rectlens
```

## Image

The build has three stages:

1. **ui** (`node:24`) runs `pnpm install --frozen-lockfile` and `pnpm build`.
2. **backend** (`uv` + Python 3.13) runs `uv sync --locked --no-dev` into a self-contained virtualenv.
3. **runtime** (`python:3.13-slim`) holds only the virtualenv and the built UI, with no compilers, no node and no uv.

In the runtime image:

- It runs as the **non-root** user `rectlens` (uid 10001).
- `HEALTHCHECK` polls `/api/v1/health`.
- `/data` is a volume for runtime data, such as the monitoring database.
- It is configured through `RECTLENS_*` variables (see [development.md](development.md#configuration)). `RECTLENS_HOST=0.0.0.0` and `RECTLENS_STATIC_DIR=/app/static` are preset.

## CI

The `container` job runs `scripts/docker-smoke.sh`. It builds the image, starts it and waits for it to report healthy. Then it calls the API, checks that the UI and Swagger are served and that the process is not root, and cleans up.
