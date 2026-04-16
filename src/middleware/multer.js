const multer = require('multer');

/**
 * @param {{ maxFileSizeBytes: number; maxFilesPerRequest: number }} config
 */
function createUpload(config) {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.maxFileSizeBytes,
      files: config.maxFilesPerRequest,
    },
  });
}

module.exports = { createUpload };
