import app from './app.js';
import { log } from './logging/logger.js';

const port = Number(process.env.PORT ?? 3000);

const server = app.listen(port, '127.0.0.1', () => {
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
