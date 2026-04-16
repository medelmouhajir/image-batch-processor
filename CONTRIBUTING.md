# Contributing

Thanks for helping improve this project.

## Before you open a pull request

1. Install dependencies with **`npm ci`** (prefer over `npm install` for a lockfile-consistent tree).
2. Run **`npm test`**. Integration tests live in [test/integration.test.js](test/integration.test.js).
3. Keep changes focused on a single concern when possible.

## Branches and CI

Pull requests against **`main`** or **`master`** run GitHub Actions (see [.github/workflows/ci.yml](.github/workflows/ci.yml)): Node 20, `npm ci`, `npm test`.

## Documentation

- User-facing API and behavior should stay aligned with [docs/project.md](docs/project.md) and the implementation in [src/](src/).
- OpenClaw-oriented notes belong in [SKILL.md](SKILL.md); the root [README.md](README.md) is the short GitHub landing page.

## Code style

Match existing patterns in the repository (CommonJS, naming, and structure in [src/server.js](src/server.js), [src/processor.js](src/processor.js), and related modules).
