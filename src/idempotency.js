import { createHash } from 'node:crypto';
import { httpError, invalid } from './errors.js';

export function readKey(value) {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'string' || !/^[!-~]{1,128}$/.test(value)) {
    throw invalid('Неправильний Idempotency-Key.');
  }

  return value;
}

export function fingerprint(data) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

export function conflict() {
  return httpError(409, 'Цей Idempotency-Key вже використано з іншими даними.');
}
