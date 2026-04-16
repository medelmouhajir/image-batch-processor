const fs = require('fs');
const path = require('path');

function readJsonConfig(cwd) {
  const p = path.join(cwd, 'config.json');
  if (!fs.existsSync(p)) return {};
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return {};
  }
}

function num(v, fallback) {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v, fallback) {
  if (v === undefined || v === null || v === '') return fallback;
  return String(v);
}

/**
 * Watermark file must resolve under project `assets/` (never user-controlled path).
 */
function resolveWatermarkPath(cwd, configuredPath) {
  if (!configuredPath) return null;
  const resolved = path.resolve(cwd, configuredPath);
  const assetsRoot = path.resolve(cwd, 'assets');
  const sep = path.sep;
  if (resolved !== assetsRoot && !resolved.startsWith(assetsRoot + sep)) {
    return null;
  }
  return resolved;
}

function loadConfig() {
  const cwd = process.cwd();
  const fileCfg = readJsonConfig(cwd);

  const envPort = process.env.PORT;
  const envMaxMb = process.env.MAX_FILE_SIZE_MB;
  const envMaxFiles = process.env.MAX_FILES_PER_REQUEST;
  const envOrigins = process.env.ALLOWED_ORIGINS;
  const envWm = process.env.WATERMARK_PATH;
  const envTemp = process.env.OUTPUT_TEMP_DIR;
  const envRateWin = process.env.RATE_LIMIT_WINDOW_MS;
  const envRateMax = process.env.RATE_LIMIT_MAX;

  const port = num(envPort ?? fileCfg.PORT, 3000);
  const maxFileSizeMb = num(envMaxMb ?? fileCfg.MAX_FILE_SIZE_MB, 20);
  const maxFilesPerRequest = num(envMaxFiles ?? fileCfg.MAX_FILES_PER_REQUEST, 50);
  const rateLimitWindowMs = num(envRateWin ?? fileCfg.RATE_LIMIT_WINDOW_MS, 60_000);
  const rateLimitMax = num(envRateMax ?? fileCfg.RATE_LIMIT_MAX, 200);
  const allowedOriginsRaw = str(envOrigins ?? fileCfg.ALLOWED_ORIGINS, '').trim();
  const allowedOrigins = allowedOriginsRaw
    ? allowedOriginsRaw.split(',').map((s) => s.trim()).filter(Boolean)
    : null;

  const watermarkConfigured = str(envWm ?? fileCfg.WATERMARK_PATH, './assets/watermark.png');
  const watermarkPath = resolveWatermarkPath(cwd, watermarkConfigured);

  /** Not used by the pipeline yet; reserved for future disk-buffered processing. */
  const outputTempDir = str(envTemp ?? fileCfg.OUTPUT_TEMP_DIR, path.join(cwd, 'temp-output'));

  return {
    cwd,
    port,
    maxFileSizeMb,
    maxFilesPerRequest,
    allowedOrigins,
    watermarkPath,
    outputTempDir,
    maxFileSizeBytes: Math.floor(maxFileSizeMb * 1024 * 1024),
    rateLimitWindowMs: Math.max(1000, rateLimitWindowMs),
    rateLimitMax: Math.max(1, rateLimitMax),
  };
}

module.exports = { loadConfig, resolveWatermarkPath };
