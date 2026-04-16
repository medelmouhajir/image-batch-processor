const path = require('path');
const sharp = require('sharp');

const INPUT_FORMATS = new Set(['jpeg', 'png', 'gif', 'webp', 'avif']);

const LIMIT_INPUT_PIXELS = 268_402_689; // ~16384^2, libvips-style cap

/**
 * @param {string} [pos]
 */
function normalizePosition(pos) {
  if (!pos) return 'centre';
  return pos === 'center' ? 'centre' : pos;
}

/**
 * @param {string} [g]
 */
function normalizeGravity(g) {
  if (!g) return 'southeast';
  return g === 'center' ? 'centre' : g;
}

/**
 * @param {Buffer} inputBuffer
 * @returns {Promise<import('sharp').Metadata>}
 */
async function readMetadata(inputBuffer) {
  return sharp(inputBuffer, { animated: true, limitInputPixels: LIMIT_INPUT_PIXELS }).metadata();
}

/**
 * @param {import('sharp').Metadata} meta
 * @param {string} originalName
 */
function assertSupportedInput(meta, originalName) {
  const fmt = meta.format;
  if (!fmt || !INPUT_FORMATS.has(fmt)) {
    const err = new Error(`File '${originalName}' uses an unsupported format.`);
    /** @type {any} */ (err).code = 'UNSUPPORTED_FORMAT';
    /** @type {any} */ (err).file = originalName;
    throw err;
  }
}

/**
 * @param {string} originalName
 * @param {object} output
 * @param {import('sharp').Metadata} inputMeta
 */
function resolveOutputExt(originalName, output, inputMeta) {
  const fmt = output.format ?? 'webp';
  if (fmt === 'original') {
    const f = inputMeta.format;
    if (f === 'jpeg') return 'jpg';
    if (f === 'jpg') return 'jpg';
    if (f === 'png' || f === 'webp' || f === 'avif' || f === 'gif') return f;
    return 'webp';
  }
  if (fmt === 'jpeg') return 'jpg';
  return fmt;
}

/**
 * @param {Buffer} watermarkFileBuffer
 * @param {number} opacity 0–1
 */
async function prepareWatermarkPng(watermarkFileBuffer, opacity) {
  const { data, info } = await sharp(watermarkFileBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const o = Math.max(0, Math.min(1, opacity));
  const buf = Buffer.from(data);
  for (let i = 0; i < buf.length; i += ch) {
    buf[i + ch - 1] = Math.round(buf[i + ch - 1] * o);
  }
  return sharp(buf, {
    raw: { width: info.width, height: info.height, channels: ch },
  })
    .png()
    .toBuffer();
}

/**
 * @param {Buffer} inputBuffer
 * @param {string} originalName
 * @param {object} options validated process options
 * @param {object} ctx
 * @param {Buffer | null} ctx.watermarkFileBuffer raw watermark file from disk (when enabled)
 * @param {{ suffix: string; width: number } | null} ctx.variant
 */
async function processImage(inputBuffer, originalName, options, ctx = {}) {
  const { resize, output = {}, stripMetadata = true, watermark } = options;
  const { watermarkFileBuffer = null, variant = null } = ctx;

  const inputMeta = await readMetadata(inputBuffer);
  assertSupportedInput(inputMeta, originalName);

  const ext = resolveOutputExt(originalName, output, inputMeta);
  const baseName = path.basename(originalName, path.extname(originalName));
  const suffix = variant ? variant.suffix : '';
  const filename = `${baseName}${suffix}.${ext}`;

  let pipeline = sharp(inputBuffer, {
    animated: true,
    limitInputPixels: LIMIT_INPUT_PIXELS,
  });

  if (stripMetadata) {
    pipeline = pipeline.rotate();
  }

  let resizeOpts = variant
    ? {
        ...resize,
        width: variant.width,
      }
    : resize
    ? { ...resize }
    : null;

  if (resizeOpts?.scale != null && resizeOpts.width == null && resizeOpts.height == null) {
    const iw = inputMeta.width || 1;
    const ih = inputMeta.height || 1;
    const s = resizeOpts.scale;
    const { scale: _s, ...rest } = resizeOpts;
    resizeOpts = {
      ...rest,
      width: Math.max(1, Math.round(iw * s)),
      height: Math.max(1, Math.round(ih * s)),
    };
  }

  if (resizeOpts && (resizeOpts.width != null || resizeOpts.height != null)) {
    pipeline = pipeline.resize({
      width: resizeOpts.width,
      height: resizeOpts.height,
      fit: resizeOpts.fit ?? 'cover',
      position: normalizePosition(resizeOpts.position),
      withoutEnlargement: resizeOpts.withoutEnlargement ?? true,
    });
  }

  if (watermark?.enabled && watermarkFileBuffer) {
    const mainMeta = await pipeline.metadata();
    const mw = mainMeta.width || 1;
    const mh = mainMeta.height || 1;
    const opacity = watermark.opacity ?? 0.3;
    const wmPng = await prepareWatermarkPng(watermarkFileBuffer, opacity);
    const wmMeta = await sharp(wmPng).metadata();
    const ww = wmMeta.width || 1;
    const wh = wmMeta.height || 1;
    const targetW = Math.max(1, Math.floor(mw * 0.25));
    const scale = targetW / ww;
    const targetH = Math.max(1, Math.round(wh * scale));
    const wmScaled = await sharp(wmPng)
      .resize({ width: targetW, height: targetH, fit: 'inside' })
      .png()
      .toBuffer();

    pipeline = pipeline.composite([
      {
        input: wmScaled,
        blend: 'over',
        gravity: normalizeGravity(watermark.gravity),
      },
    ]);
  }

  if (!stripMetadata) {
    pipeline = pipeline.withMetadata();
  }

  const q = output.quality ?? 80;
  const lossless = output.lossless ?? false;
  const progressive = output.progressive ?? true;
  const compressionLevel = output.compressionLevel ?? 6;

  switch (ext) {
    case 'jpg':
    case 'jpeg':
      pipeline = pipeline.jpeg({
        quality: q,
        progressive: progressive ?? true,
        mozjpeg: true,
      });
      break;
    case 'png':
      pipeline = pipeline.png({
        compressionLevel,
        progressive: output.progressive ?? false,
      });
      break;
    case 'webp':
      pipeline = pipeline.webp({
        quality: q,
        lossless,
        effort: 4,
      });
      break;
    case 'avif':
      pipeline = pipeline.avif({
        quality: output.quality ?? 65,
        lossless,
        effort: 4,
      });
      break;
    case 'gif':
      pipeline = pipeline.gif();
      break;
    default:
      pipeline = pipeline.webp({ quality: q, lossless, effort: 4 });
  }

  const { data: buffer, info } = await pipeline.toBuffer({ resolveWithObject: true });
  const outSize = buffer.length;
  const originalSize = inputBuffer.length;
  const savingPercent =
    originalSize > 0 ? Math.round((1 - outSize / originalSize) * 100) : 0;

  return {
    buffer,
    filename,
    stats: {
      width: info.width,
      height: info.height,
      format: info.format,
      size: outSize,
      originalSize,
      savingPercent,
    },
  };
}

module.exports = {
  processImage,
  readMetadata,
  assertSupportedInput,
  INPUT_FORMATS,
};
