const { loadConfig } = require('./config');
const { createApp } = require('./app');

const config = loadConfig();
const app = createApp(config);

const server = app.listen(config.port, () => {
  console.log(`image-batch-processor listening on port ${config.port}`);
});

const SHUTDOWN_MS = 10_000;

/**
 * @param {NodeJS.Signals | string} signal
 */
function shutdown(signal) {
  console.log(`Received ${signal}, closing server…`);
  server.close((err) => {
    if (err) console.error(err);
    process.exit(err ? 1 : 0);
  });
  setTimeout(() => {
    console.error('Forced exit after shutdown timeout');
    process.exit(1);
  }, SHUTDOWN_MS).unref();
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
