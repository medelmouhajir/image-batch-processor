const fs = require('fs');
const archiver = require('archiver');
const { z } = require('zod');
const { sendError } = require('../errors');
const {
  parseProcessOptions,
  legacyResizeSchema,
  legacyCompressSchema,
} = require('../schemas');
const { processImage } = require('../processor');

/**
 * @param {import('express').Request} req
 */
function getFiles(req) {
  const files = req.files;
  if (!files) return [];
  return Array.isArray(files) ? files : [];
}

/**
 * @param {unknown} err
 * @param {import('express').Response} res
 * @param {string} [defaultFile]
 */
function handleProcessingError(err, res, defaultFile) {
  const code = /** @type {any} */ (err).code;
  if (code === 'UNSUPPORTED_FORMAT') {
    return sendError(res, 415, 'UNSUPPORTED_FORMAT', err.message, {
      file: /** @type {any} */ (err).file ?? defaultFile,
    });
  }
  return sendError(res, 500, 'PROCESSING_FAILED', err.message || 'Processing failed.', {
    file: defaultFile,
  });
}

/**
 * @param {import('express').Application} app
 * @param {ReturnType<typeof import('../config').loadConfig>} config
 * @param {import('multer').Multer} upload
 */
function registerProcessRoutes(app, config, upload) {
  const images = upload.array('images');
  /**
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {Record<string, unknown>} options
   */
  async function runZipResponse(req, res, options) {
    const files = getFiles(req);
    if (files.length === 0) {
      return sendError(res, 400, 'INVALID_OPTIONS', 'At least one image file is required.', {
        field: 'images',
      });
    }
    if (files.length > config.maxFilesPerRequest) {
      return sendError(res, 400, 'TOO_MANY_FILES', `At most ${config.maxFilesPerRequest} files are allowed per request.`);
    }

    let watermarkFileBuffer = null;
    if (options.watermark?.enabled) {
      if (!config.watermarkPath || !fs.existsSync(config.watermarkPath)) {
        return sendError(
          res,
          500,
          'PROCESSING_FAILED',
          'Watermark is enabled but WATERMARK_PATH is missing, invalid, or not under assets/.'
        );
      }
      watermarkFileBuffer = fs.readFileSync(config.watermarkPath);
    }

    const variants =
      Array.isArray(options.variants) && options.variants.length > 0
        ? options.variants
        : [null];

    /** @type {Promise<{ buffer: Buffer; filename: string }>[]} */
    const tasks = [];
    for (const file of files) {
      const buf = file.buffer;
      const originalName = file.originalname || 'image';
      for (const v of variants) {
        const variantCtx = v
          ? { suffix: v.suffix, width: v.width }
          : null;
        tasks.push(
          processImage(buf, originalName, options, {
            watermarkFileBuffer,
            variant: variantCtx,
          }).catch((err) => {
            /** @type {any} */ (err).file = originalName;
            throw err;
          })
        );
      }
    }

    let results;
    try {
      results = await Promise.all(tasks);
    } catch (err) {
      return handleProcessingError(err, res);
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="processed.zip"');

    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.on('error', (e) => {
      if (!res.headersSent) {
        sendError(res, 500, 'PROCESSING_FAILED', e.message || 'Archive failed.');
      }
    });
    archive.pipe(res);

    for (const r of results) {
      archive.append(r.buffer, { name: r.filename });
    }

    await archive.finalize();
  }

  app.post('/process', images, async (req, res) => {
    if (typeof req.body?.options !== 'string') {
      return sendError(res, 400, 'INVALID_OPTIONS', 'Field `options` (JSON string) is required.');
    }
    let options;
    try {
      options = parseProcessOptions(req.body.options);
    } catch (e) {
      if (e instanceof z.ZodError) {
        const msg = e.errors.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ');
        return sendError(res, 400, 'INVALID_OPTIONS', msg || 'Invalid options.', {
          details: e.flatten(),
        });
      }
      if (/** @type {Error} */ (e).message === 'INVALID_JSON') {
        return sendError(res, 400, 'INVALID_OPTIONS', 'Field `options` must be valid JSON.');
      }
      throw e;
    }

    return runZipResponse(req, res, {
      ...options,
      stripMetadata: options.stripMetadata ?? true,
      output: options.output ?? {},
    });
  });

  app.post('/resize', images, async (req, res) => {
    let parsed;
    try {
      parsed = legacyResizeSchema.parse(req.body || {});
    } catch (e) {
      if (e instanceof z.ZodError) {
        const msg = e.errors.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ');
        return sendError(res, 400, 'INVALID_OPTIONS', msg || 'Invalid resize parameters.');
      }
      throw e;
    }

    const options = {
      resize: {
        width: parsed.width,
        height: parsed.height,
        fit: parsed.fit ?? 'cover',
      },
      output: { format: 'original' },
      stripMetadata: true,
    };

    return runZipResponse(req, res, options);
  });

  app.post('/compress', images, async (req, res) => {
    let parsed;
    try {
      parsed = legacyCompressSchema.parse(req.body || {});
    } catch (e) {
      if (e instanceof z.ZodError) {
        const msg = e.errors.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ');
        return sendError(res, 400, 'INVALID_OPTIONS', msg || 'Invalid compress parameters.');
      }
      throw e;
    }

    const options = {
      output: {
        format: parsed.format,
        quality: parsed.quality,
      },
      stripMetadata: true,
    };

    return runZipResponse(req, res, options);
  });
}

module.exports = { registerProcessRoutes };
