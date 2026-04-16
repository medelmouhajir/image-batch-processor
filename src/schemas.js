const { z } = require('zod');

const fitEnum = z.enum(['cover', 'contain', 'fill', 'inside', 'outside']);
const positionEnum = z.enum([
  'centre',
  'center',
  'top',
  'bottom',
  'left',
  'right',
  'entropy',
]);
const gravityEnum = z.enum([
  'northwest',
  'north',
  'northeast',
  'west',
  'centre',
  'center',
  'east',
  'southwest',
  'south',
  'southeast',
]);
const outputFormatEnum = z.enum(['jpeg', 'png', 'webp', 'avif', 'gif', 'original']);

const resizeSchema = z
  .object({
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    /** Uniform scale vs original dimensions (1 = 100%, 0.5 = 50%). Max 10 = 1000%. */
    scale: z.number().positive().max(10).optional(),
    fit: fitEnum.optional(),
    position: positionEnum.optional(),
    withoutEnlargement: z.boolean().optional(),
  })
  .refine((d) => d.width != null || d.height != null || d.scale != null, {
    message: 'resize requires width and/or height, or scale',
  })
  .refine((d) => !(d.scale != null && (d.width != null || d.height != null)), {
    message: 'resize.scale cannot be combined with width or height',
  });

const outputSchema = z.object({
  format: outputFormatEnum.optional(),
  quality: z.number().min(1).max(100).optional(),
  lossless: z.boolean().optional(),
  progressive: z.boolean().optional(),
  compressionLevel: z.number().min(0).max(9).optional(),
});

const watermarkSchema = z.object({
  enabled: z.boolean().optional(),
  opacity: z.number().min(0).max(1).optional(),
  gravity: gravityEnum.optional(),
});

const variantSchema = z.object({
  width: z.number().positive(),
  suffix: z.string().min(1),
});

const processOptionsSchema = z
  .object({
    resize: resizeSchema.optional(),
    output: outputSchema.optional(),
    stripMetadata: z.boolean().optional(),
    watermark: watermarkSchema.optional(),
    variants: z.array(variantSchema).optional(),
  })
  .strict();

const legacyResizeSchema = z
  .object({
    width: z.coerce.number().positive().optional(),
    height: z.coerce.number().positive().optional(),
    fit: fitEnum.optional(),
  })
  .refine((d) => d.width != null || d.height != null, {
    message: 'width or height is required',
  });

const legacyCompressSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    const format =
      raw.format === '' || raw.format === undefined ? undefined : raw.format;
    return { ...raw, format };
  },
  z.object({
    quality: z.coerce.number().min(1).max(100).default(80),
    format: outputFormatEnum.default('original'),
  })
);

/**
 * @param {string} jsonString
 */
function parseProcessOptions(jsonString) {
  let raw;
  try {
    raw = JSON.parse(jsonString);
  } catch {
    throw new Error('INVALID_JSON');
  }
  return processOptionsSchema.parse(raw);
}

module.exports = {
  processOptionsSchema,
  parseProcessOptions,
  legacyResizeSchema,
  legacyCompressSchema,
  fitEnum,
};
