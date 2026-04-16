# image-batch-processor

Batch **resize**, **compress**, and **convert** images over HTTP: clients upload `multipart/form-data`, the service runs a **sharp** (libvips) pipeline, and responds with **`application/zip`** of processed files. Built with **Node.js** and **Express**.

**Version:** 2.0.0 (see [package.json](package.json))  
**Author:** Mohamed Amin ELMOUHAJIR  
**Repository:** [github.com/medelmouhajir/image-batch-processor](https://github.com/medelmouhajir/image-batch-processor)

## Requirements

- **Node.js ≥ 18** (`engines` in [package.json](package.json))
- **[sharp](https://github.com/lovell/sharp)** ships prebuilt binaries for common platforms; on Alpine or unusual architectures you may need build tooling. See [docs/project.md](docs/project.md#installation).

## Install from GitHub (one line)

Prerequisites: **Git**, **Node.js ≥ 18**, and a committed **`package-lock.json`** on the default branch (this repo uses **`main`** in CI).

**Bash / zsh / Git Bash** — clone, install dependencies, and start the server:

```bash
git clone https://github.com/medelmouhajir/image-batch-processor.git && cd image-batch-processor && npm ci && npm start
```

**Windows PowerShell** (use `;` for compatibility with Windows PowerShell 5.x):

```powershell
git clone https://github.com/medelmouhajir/image-batch-processor.git; cd image-batch-processor; npm ci; npm start
```

## Quick start

```bash
npm ci
npm start
```

The server listens on **`PORT`** (default `3000`). Check readiness:

```http
GET /health
```

## Docker

Build from a local checkout:

```bash
docker build -t image-batch-processor .
docker run --rm -p 3000:3000 image-batch-processor
```

**Build from Git URL** (no local clone; requires Docker and network access to GitHub):

```bash
docker build -t image-batch-processor https://github.com/medelmouhajir/image-batch-processor.git && docker run --rm -p 3000:3000 image-batch-processor
```

With Compose (published host port follows `PORT`, default `3000`):

```bash
docker compose up --build
```

For watermarking, mount an **`assets/`** directory and set **`WATERMARK_PATH`**; paths must resolve under `assets/` (see [src/config.js](src/config.js)).

## API at a glance

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/process` | Main endpoint: field **`images`** (one or more files) + **`options`** (JSON string). Returns a ZIP. |
| `POST` | `/resize`, `/compress` | Legacy wrappers; same pipeline. |
| `GET` | `/health` | Status and `sharp` / format info. |

Full **options schema**, **error codes**, **curl examples**, and **security** guidance: **[docs/project.md](docs/project.md)**.

## Configuration

Environment variables and optional **`config.json`** in the process working directory are merged in [src/config.js](src/config.js). A compact reference also appears in [SKILL.md](SKILL.md#environment-variables).

## Development

```bash
npm ci
npm test
```

Integration tests live in [test/integration.test.js](test/integration.test.js). CI runs **`npm ci`** and **`npm test`** on Node 20 for pushes and PRs to `main` / `master` (see [.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Documentation

| Document | Contents |
|----------|----------|
| [docs/project.md](docs/project.md) | Full API reference, features, Docker/env, performance, security, changelog |
| [SKILL.md](SKILL.md) | OpenClaw-style HTTP skill notes, env table, ClawHub publishing notes |

## Community

- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE).
