# HTTP batch image resizer & compressor

> **Package / skill ID:** `image-batch-processor`  
> **Version:** 2.0.0  
> **Runtime:** Node.js ≥ 18  
> **Category:** Media / Asset Pipeline  
> **OpenClaw:** Same ID when used as an OpenClaw-style HTTP skill (see [SKILL.md](../SKILL.md)).

---

## Overview

Batch-processes uploaded images over HTTP: resize, compress, convert format, strip metadata, and generate WebP/AVIF variants — in one pipeline step. Use it from **OpenClaw**, other agents, or any client that can `POST` `multipart/form-data`. Fits CI/CD asset pipelines, CMS upload hooks, or standalone microservices.

---

## Features

| Capability | Details |
|---|---|
| **Batch Processing** | Handle multiple files per request; returns a ZIP archive |
| **Resize** | Exact dimensions, uniform `resize.scale` (e.g. `0.5` = 50% of width and height), or fit/cover/contain modes |
| **Smart Compression** | Per-format quality tuning (JPEG, PNG, WebP, AVIF) |
| **Format Conversion** | Convert between JPEG, PNG, WebP, AVIF, GIF |
| **Metadata Stripping** | Removes EXIF/IPTC/XMP for privacy and smaller file size |
| **Responsive Variants** | Auto-generate multiple breakpoint sizes in one call |
| **Watermarking** | Composite a watermark image at configurable opacity/position |
| **Progressive Encoding** | JPEG progressive mode for perceived faster web loading |
| **Animation Support** | GIF and animated WebP passthrough/resize |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 18+ |
| Image Engine | `sharp` (libvips-backed, very fast) |
| Web Framework | `express` 4.x |
| Archive Output | `archiver` (ZIP streaming) |
| File Upload | `multer` (multipart/form-data) |
| Validation | `zod` |
| Rate Limiting | `express-rate-limit` |

---

## Installation

```bash
npm install sharp express multer archiver zod express-rate-limit
```

> **Note on `sharp`:** It ships prebuilt binaries for Linux/macOS/Windows x64. On ARM or Alpine Linux, it compiles from source — ensure `python3` and `build-essential` (or equivalent) are available.

---

## Configuration

All options can be set via environment variables or a `config.json` file at the skill root.

```env
PORT=3000
MAX_FILE_SIZE_MB=20
MAX_FILES_PER_REQUEST=50
ALLOWED_ORIGINS=https://your-app.com
WATERMARK_PATH=./assets/watermark.png
# Reserved for future disk-buffered pipelines; processing is in-memory today.
OUTPUT_TEMP_DIR=/tmp/image-processor
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=200
```

### Docker

Build and run locally:

```bash
docker build -t image-batch-processor .
docker run --rm -p 3000:3000 -e ALLOWED_ORIGINS= image-batch-processor
```

Or with Compose (maps host `${PORT:-3000}` to container port `3000`; set `PORT` on the host to change the published port):

```bash
docker compose up --build
```

Compose forwards the same environment variables as in the `env` block above (`ALLOWED_ORIGINS`, `MAX_FILE_SIZE_MB`, `RATE_LIMIT_*`, etc.). Mount an `assets/` directory if you enable watermarking.

---

## API Reference

### `POST /process`

Unified endpoint. Replaces the original `/resize` and `/compress` endpoints — both operations can be combined or used independently.

**Content-Type:** `multipart/form-data`

#### Form Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `images` | `File[]` | ✅ | One or more image files (JPEG, PNG, GIF, WebP, AVIF) |
| `options` | `JSON string` | ✅ | Processing options object (see schema below) |

#### Options Schema

```jsonc
{
  // --- Resize ---
  "resize": {
    "width": 1280,           // px (optional if height or scale set)
    "height": 720,           // px (optional if width or scale set)
    "scale": 0.5,            // optional: uniform multiplier vs original size (1 = 100%); cannot combine with width/height
    "fit": "cover",          // "cover" | "contain" | "fill" | "inside" | "outside"
    "position": "centre",    // "centre" | "top" | "bottom" | "left" | "right" | "entropy"
    "withoutEnlargement": true  // never upscale beyond original dimensions
  },

  // --- Format & Compression ---
  "output": {
    "format": "webp",        // "jpeg" | "png" | "webp" | "avif" | "gif" | "original"
    "quality": 80,           // 1–100 (ignored for PNG lossless)
    "lossless": false,       // WebP/AVIF lossless mode
    "progressive": true,     // JPEG progressive encoding
    "compressionLevel": 6    // PNG only: 0–9
  },

  // --- Post-processing ---
  "stripMetadata": true,     // Remove EXIF/IPTC/XMP (default: true)
  "watermark": {
    "enabled": false,
    "opacity": 0.3,
    "gravity": "southeast"   // "northwest" | "north" | "northeast" | "west" | "centre" | "east" | "southwest" | "south" | "southeast"
  },

  // --- Responsive Variants ---
  "variants": [
    { "width": 320, "suffix": "-sm" },
    { "width": 768, "suffix": "-md" },
    { "width": 1280, "suffix": "-lg" }
  ]
}
```

#### Response

Returns a `application/zip` stream. Each processed file is named:

```
{original-filename}{suffix}.{output-format}
```

Example for `photo.jpg` with variants:
```
photo-sm.webp
photo-md.webp
photo-lg.webp
```

---

### `POST /resize` *(legacy — still supported)*

Thin wrapper around `POST /process` with resize-only defaults.

| Field | Type | Description |
|---|---|---|
| `images` | `File[]` | Image files |
| `width` | `number` | Target width in px |
| `height` | `number` | Target height in px |
| `fit` | `string` | Resize fit mode (default: `"cover"`) |

---

### `POST /compress` *(legacy — still supported)*

Thin wrapper around `POST /process` with compression-only defaults.

| Field | Type | Description |
|---|---|---|
| `images` | `File[]` | Image files |
| `quality` | `number` | 1–100 (default: `80`) |
| `format` | `string` | Output format (default: `"original"`) |

---

### `GET /health`

Returns skill status and `sharp` version info.

```json
{
  "status": "ok",
  "sharp": "0.33.x",
  "vips": "8.15.x",
  "formats": ["jpeg", "png", "webp", "avif", "gif"]
}
```

---

## Core Implementation

The runnable service is under `src/` (notably [`processor.js`](../src/processor.js)): metadata checks, `resize.scale`, responsive `variants`, safe watermark loading, and `limitInputPixels`. The sketch below is illustrative.

```javascript
// processor.js — core pipeline logic (simplified)
const sharp = require('sharp');
const path = require('path');

/**
 * @param {Buffer} inputBuffer
 * @param {string} originalName
 * @param {object} options  Validated options object
 * @returns {Promise<{ buffer: Buffer, filename: string, stats: object }>}
 */
async function processImage(inputBuffer, originalName, options = {}) {
  const { resize, output = {}, stripMetadata = true, watermark } = options;

  const ext = output.format === 'original'
    ? path.extname(originalName).slice(1).toLowerCase()
    : (output.format ?? 'webp');

  let pipeline = sharp(inputBuffer, { animated: true });

  // Strip metadata first (reduces data passed through pipeline)
  if (stripMetadata) {
    pipeline = pipeline.rotate(); // auto-orient from EXIF, then strip
  }

  // Resize
  if (resize) {
    pipeline = pipeline.resize({
      width: resize.width,
      height: resize.height,
      fit: resize.fit ?? 'cover',
      position: resize.position ?? 'centre',
      withoutEnlargement: resize.withoutEnlargement ?? true,
    });
  }

  // Watermark composite
  if (watermark?.enabled) {
    const wm = await sharp(process.env.WATERMARK_PATH)
      .composite([{ input: Buffer.alloc(0), blend: 'dest-in' }]) // alpha mask trick
      .toBuffer();
    pipeline = pipeline.composite([{
      input: wm,
      blend: 'over',
      gravity: watermark.gravity ?? 'southeast',
    }]);
  }

  // Output format
  switch (ext) {
    case 'jpeg':
    case 'jpg':
      pipeline = pipeline.jpeg({
        quality: output.quality ?? 80,
        progressive: output.progressive ?? true,
        mozjpeg: true, // better compression ratios
      });
      break;
    case 'png':
      pipeline = pipeline.png({
        compressionLevel: output.compressionLevel ?? 6,
        progressive: output.progressive ?? false,
      });
      break;
    case 'webp':
      pipeline = pipeline.webp({
        quality: output.quality ?? 80,
        lossless: output.lossless ?? false,
        effort: 4,
      });
      break;
    case 'avif':
      pipeline = pipeline.avif({
        quality: output.quality ?? 65, // AVIF perceptual quality differs from JPEG
        lossless: output.lossless ?? false,
        effort: 4,
      });
      break;
    case 'gif':
      pipeline = pipeline.gif();
      break;
    default:
      pipeline = pipeline.webp({ quality: output.quality ?? 80 });
  }

  const { data: buffer, info } = await pipeline.toBuffer({ resolveWithObject: true });
  const baseName = path.basename(originalName, path.extname(originalName));
  const filename = `${baseName}.${ext === 'jpeg' ? 'jpg' : ext}`;

  return {
    buffer,
    filename,
    stats: {
      width: info.width,
      height: info.height,
      format: info.format,
      size: info.size,
      originalSize: inputBuffer.length,
      savingPercent: Math.round((1 - info.size / inputBuffer.length) * 100),
    }
  };
}

module.exports = { processImage };
```

---

## Error Handling

All errors follow this envelope:

```json
{
  "error": true,
  "code": "UNSUPPORTED_FORMAT",
  "message": "File 'photo.tiff' uses an unsupported format.",
  "file": "photo.tiff"
}
```

| Code | HTTP Status | Cause |
|---|---|---|
| `UNSUPPORTED_FORMAT` | 415 | Input format not in allowed list |
| `FILE_TOO_LARGE` | 413 | Exceeds `MAX_FILE_SIZE_MB` |
| `TOO_MANY_FILES` | 400 | Exceeds `MAX_FILES_PER_REQUEST` |
| `INVALID_OPTIONS` | 400 | Options JSON failed Zod validation |
| `PROCESSING_FAILED` | 500 | `sharp` pipeline error (corrupt file, etc.) |

---

## Performance Notes

- `sharp` processes images in native libvips threads — **do not** `await` sequentially for batches. Use `Promise.all()` across the file array.
- For large batches (50+ files), consider streaming the ZIP output instead of buffering all results in memory.
- AVIF encoding at `effort: 4–6` is CPU-intensive. For high-throughput workloads, cap AVIF concurrency or offload to a queue.
- Recommended instance: **2 vCPU / 512 MB RAM** handles ~10 concurrent batch requests at typical web image sizes.

---

## Security Considerations

- Validate MIME type server-side using `sharp`'s `metadata()` — never trust the `Content-Type` header or file extension alone.
- Set `MAX_FILE_SIZE_MB` to prevent memory exhaustion from decompression bombs (malformed PNG/GIF can expand to gigabytes).
- Restrict `ALLOWED_ORIGINS` in production.
- Watermark path must be resolved from a fixed assets directory; never accept a watermark path from user input.
- Strip metadata by default to avoid leaking GPS coordinates or device info from user-uploaded photos.

---

## Usage Examples

### Resize to 1280×720 WebP

```bash
curl -X POST http://localhost:3000/process \
  -F "images=@photo1.jpg" \
  -F "images=@photo2.png" \
  -F 'options={"resize":{"width":1280,"height":720},"output":{"format":"webp","quality":82}}' \
  --output processed.zip
```

### Generate responsive variants

```bash
curl -X POST http://localhost:3000/process \
  -F "images=@hero.jpg" \
  -F 'options={
    "output":{"format":"webp","quality":85},
    "stripMetadata":true,
    "variants":[
      {"width":320,"suffix":"-sm"},
      {"width":768,"suffix":"-md"},
      {"width":1440,"suffix":"-lg"}
    ]
  }' \
  --output hero-variants.zip
```

### Compress in place (keep original format)

```bash
curl -X POST http://localhost:3000/compress \
  -F "images=@banner.png" \
  -F "quality=75" \
  -F "format=original" \
  --output compressed.zip
```

---

## Changelog

| Version | Notes |
|---|---|
| 2.0.0 | Unified `/process` endpoint, AVIF support, responsive variants, watermarking, Zod validation, security hardening |
| 1.0.0 | Initial release: `/resize` and `/compress` endpoints, JPEG/PNG/GIF support |