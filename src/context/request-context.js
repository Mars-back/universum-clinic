import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

const storage = new AsyncLocalStorage();

const systemContext = {
  businessProcessId: randomUUID(),
  userId: 'system',
};

export function runWithContext(context, work) {
  return storage.run(context, work);
}

export function getContext() {
  return storage.getStore() ?? systemContext;
}

export function createRequestContext() {
  return {
    businessProcessId: randomUUID(),
    userId: 'anonymous',
  };
}
