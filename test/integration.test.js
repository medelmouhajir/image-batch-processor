const { describe, test } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const sharp = require('sharp');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');

describe('HTTP API', () => {
  const app = createApp(loadConfig());

  test('GET /health returns status and formats', async () => {
    const res = await request(app).get('/health').expect(200);
    assert.strictEqual(res.body.status, 'ok');
    assert.ok(typeof res.body.sharp === 'string');
    assert.ok(typeof res.body.vips === 'string');
    assert.deepStrictEqual(res.body.formats, ['jpeg', 'png', 'webp', 'avif', 'gif']);
  });

  test('POST /process rejects missing options', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: { r: 200, g: 10, b: 10 } },
    })
      .png()
      .toBuffer();

    const res = await request(app).post('/process').attach('images', png, 'a.png').expect(400);

    assert.strictEqual(res.body.error, true);
    assert.strictEqual(res.body.code, 'INVALID_OPTIONS');
  });

  test('POST /process rejects invalid options JSON', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer();

    const res = await request(app)
      .post('/process')
      .field('options', 'not-json')
      .attach('images', png, 'a.png')
      .expect(400);

    assert.strictEqual(res.body.code, 'INVALID_OPTIONS');
  });

  test('POST /process returns ZIP for valid PNG', async () => {
    const png = await sharp({
      create: { width: 16, height: 16, channels: 3, background: 'blue' },
    })
      .png()
      .toBuffer();

    const res = await request(app)
      .post('/process')
      .field('options', JSON.stringify({ output: { format: 'webp', quality: 80 } }))
      .attach('images', png, 'tile.png')
      .buffer(true)
      .parse((res2, callback) => {
        const chunks = [];
        res2.on('data', (c) => chunks.push(c));
        res2.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);

    assert.match(res.headers['content-type'], /application\/zip/);
    assert.ok(Buffer.isBuffer(res.body));
    assert.ok(res.body.length > 50);
  });

  test('POST /process with resize.scale produces ZIP', async () => {
    const png = await sharp({
      create: { width: 100, height: 80, channels: 3, background: 'green' },
    })
      .png()
      .toBuffer();

    const res = await request(app)
      .post('/process')
      .field(
        'options',
        JSON.stringify({
          resize: { scale: 0.5, fit: 'inside' },
          output: { format: 'png' },
        })
      )
      .attach('images', png, 'scaled.png')
      .buffer(true)
      .parse((res2, callback) => {
        const chunks = [];
        res2.on('data', (c) => chunks.push(c));
        res2.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);

    assert.ok(Buffer.isBuffer(res.body));
    assert.ok(res.body.length > 20);
  });

  test('POST /process rejects unsupported input (SVG)', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="red"/></svg>'
    );

    const res = await request(app)
      .post('/process')
      .field('options', JSON.stringify({ output: { format: 'webp' } }))
      .attach('images', svg, 'vector.svg')
      .expect(415);

    assert.strictEqual(res.body.code, 'UNSUPPORTED_FORMAT');
    assert.strictEqual(res.body.file, 'vector.svg');
  });
});
