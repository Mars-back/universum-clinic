import { execFileSync } from 'node:child_process';
import express from 'express';
import { createClinicRoutes } from './routes/clinic.routes.js';
import { httpError } from './errors.js';
import { runWithContext } from './context/request-context.js';
import { log } from './logging/logger.js';
import { requestContext, restoreContext } from './middleware/request-context.js';

export function createHttpApp(controller) {
  const app = express();
  let sha = process.env.RENDER_GIT_COMMIT || process.env.APP_SHA;

  if (!sha) {
    try {
      sha = execFileSync('git', ['rev-parse', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      sha = 'uncommitted';
    }
  }

  app.use(requestContext);
  app.use(express.json());
  app.use(restoreContext);
  app.use('/api', createClinicRoutes(controller));

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.get('/version', (_request, response) => {
    response.json({ sha });
  });

  app.use((_request, _response, next) => {
    next(httpError(404, 'Маршрут не знайдено.'));
  });

  app.use((error, request, response, _next) => {
    runWithContext(request.context, () => {
      const status = error.status ?? 500;

      log('error', 'request.failed', {
        status,
        code: error.code ?? 'REQUEST_ERROR',
      });

      if (status === 503) {
        response.set('Retry-After', '1');
      }

      let message = 'Помилка сервера.';

      if (status < 500) {
        message = error.message;
      }

      if (error.type === 'entity.parse.failed') {
        message = 'Неправильний JSON.';
      }

      if (status === 503) {
        message = 'База даних тимчасово недоступна.';
      }

      response.status(status).json({ error: message });
    });
  });

  return app;
}
