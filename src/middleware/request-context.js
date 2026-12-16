import { createRequestContext, runWithContext } from '../context/request-context.js';
import { log } from '../logging/logger.js';

export function requestContext(request, response, next) {
  const context = createRequestContext();
  const started = Date.now();

  request.context = context;

  response.set('X-Business-Process-Id', context.businessProcessId);

  runWithContext(context, () => {
    log('http', 'request.started', {
      method: request.method,
    });

    response.on('finish', () => {
      runWithContext(context, () => {
        log('http', 'request.completed', {
          method: request.method,
          status: response.statusCode,
          durationMs: Date.now() - started,
        });
      });
    });

    next();
  });
}

export function restoreContext(request, _response, next) {
  runWithContext(request.context, next);
}
