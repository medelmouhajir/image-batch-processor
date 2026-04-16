---
name: image-batch-processor
description: Batch resize, compress, and convert images via HTTP (ZIP out). Express + sharp; not an OpenClaw SDK module.
version: 2.0.0
metadata:
  openclaw:
    skillKey: image-batch-processor
    requires:
      bins:
        - node
---

# Image batch processor (HTTP skill)

This folder is an **OpenClaw-style HTTP skill**: a long-running **Node.js + Express** service that accepts `multipart/form-data` uploads and returns a **ZIP** of processed images. It is **not** a `@openclaw/sdk` TypeScript `Skill` class and **not** invoked by dropping a single script into the agent sandbox alone—you run the server, then OpenClaw (or any client) calls it over HTTP.

**Full API, options schema, curl examples, and security notes:** [docs/project.md](docs/project.md).

## How OpenClaw / agents should use it

1. Deploy or run the service (see below) so a base URL is reachable (e.g. `https://processor.example.com`).
2. Send **`POST /process`** with field **`images`** (one or more files) and **`options`** (JSON string per Zod schema in [src/schemas.js](src/schemas.js)).
3. Read **`application/zip`** from the response. Use **`GET /health`** for readiness checks.

Legacy wrappers **`POST /resize`** and **`POST /compress`** are supported; they delegate to the same pipeline.

## Run from source

Requires **Node.js ≥ 18** (see [package.json](package.json) `engines`).

```bash
npm ci
npm start
```

Optional **`config.json`** at the process working directory merges with environment (same keys as below). See [src/config.js](src/config.js).

## Run with Docker

```bash
docker build -t image-batch-processor .
docker run --rm -p 3000:3000 image-batch-processor
```

Or Compose (host port from `PORT`, defaults to 3000):

```bash
docker compose up --build
```

Mount an **`assets/`** directory on the host and set `WATERMARK_PATH` if you use watermarking; the server only accepts watermark paths under `assets/`.

## Environment variables

All are optional; defaults match [src/config.js](src/config.js).

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `3000` | Listen port |
| `MAX_FILE_SIZE_MB` | `20` | Per-file upload limit |
| `MAX_FILES_PER_REQUEST` | `50` | Max files per request |
| `ALLOWED_ORIGINS` | _(empty = no CORS restriction)_ | Comma-separated allowed `Origin` values |
| `WATERMARK_PATH` | `./assets/watermark.png` | Must resolve under `assets/` |
| `OUTPUT_TEMP_DIR` | `./temp-output` | Reserved for future disk buffering |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate-limit window |
| `RATE_LIMIT_MAX` | `200` | Max requests per window per client |

## ClawHub / registry note

[ClawHub skill format](https://github.com/openclaw/clawhub/blob/main/docs/skill-format.md) expects a text-first bundle with **`SKILL.md`** at the root. This repository is a **full Node application** (`npm ci`, native `sharp` binaries). Publishing only markdown companions to ClawHub is fine for **documentation and discovery**; consumers still clone this repo or use the **Dockerfile** to obtain the runnable service.

## Publishing on ClawHub

If you publish this skill’s documentation to ClawHub, follow their [license guidance](https://github.com/openclaw/clawhub/blob/main/docs/skill-format.md#license) for the published bundle. This does not replace any `LICENSE` file shipped with this repository.
