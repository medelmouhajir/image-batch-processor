# Security policy

## Reporting a vulnerability

If you believe you have found a security vulnerability in this repository, please report it **privately** to the maintainers (for example via GitHub **Security Advisories** for this repository, if enabled, or the contact channel listed on the maintainer’s profile). Please do not open a public issue for undisclosed vulnerabilities.

Include enough detail to reproduce or understand the issue (affected endpoint, request shape, and environment where relevant).

## Operational hardening

When deploying this service, consider the following (see also [docs/project.md](docs/project.md#security-considerations)):

- **Upload limits** — Configure `MAX_FILE_SIZE_MB` and `MAX_FILES_PER_REQUEST` to reduce risk of memory exhaustion or abuse.
- **CORS** — Set `ALLOWED_ORIGINS` in production instead of leaving CORS unrestricted.
- **Watermarks** — `WATERMARK_PATH` must resolve under the project `assets/` directory; never accept a watermark path from untrusted input.
- **Metadata** — The pipeline can strip EXIF and related metadata by default; keep that behavior for user-uploaded photos when privacy matters.

## Scope

This document covers the **image-batch-processor** HTTP service in this repository. Dependency advisories (for example `sharp`, `express`) should be tracked via `npm audit` and upstream security bulletins.
