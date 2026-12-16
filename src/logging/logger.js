import { getContext } from '../context/request-context.js';

export function log(layer, event, details = {}) {
  const context = getContext();

  console.log(
    JSON.stringify({
      time: new Date().toISOString(),
      layer,
      event,
      ...details,
      businessProcessId: context.businessProcessId,
      userId: context.userId,
    }),
  );
}
