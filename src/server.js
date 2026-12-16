import app from './app.js';
import db from './config/database.js';
import { log } from './logging/logger.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';

const server = app.listen(port, host, () => {
  log('server', 'started', {
    mode: 'sqlite',
    port: server.address().port,
  });
});

server.on('error', (error) => {
  log('server', 'failed', {
    code: error.code ?? 'SERVER_ERROR',
  });

  process.exitCode = 1;
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });

  setTimeout(() => process.exit(1), 10000).unref();
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
