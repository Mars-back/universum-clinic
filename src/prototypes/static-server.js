import { createContainer } from '../container.js';
import { createMemoryRepository } from './in-memory-clinic.repository.js';
import { log } from '../logging/logger.js';

const repository = createMemoryRepository();
const app = createContainer(repository);

const port = Number(process.env.PORT ?? 3001);

const server = app.listen(port, '127.0.0.1', () => {
  log('server', 'started', {
    mode: 'prototype',
    port: server.address().port,
  });
});

server.on('error', (error) => {
  log('server', 'failed', {
    code: error.code ?? 'SERVER_ERROR',
  });

  process.exitCode = 1;
});
