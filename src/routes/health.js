const sharp = require('sharp');

/**
 * @param {import('express').Application} app
 */
function registerHealth(app) {
  app.get('/health', (_req, res) => {
    const versions = sharp.versions || {};
    res.json({
      status: 'ok',
      sharp: versions.sharp ?? 'unknown',
      vips: versions.vips ?? 'unknown',
      formats: ['jpeg', 'png', 'webp', 'avif', 'gif'],
    });
  });
}

module.exports = { registerHealth };
