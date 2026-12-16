import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readKey, fingerprint, conflict } from '../../src/idempotency.js';

test('Відсутній ключ дозволений', () => {
  assert.equal(readKey(undefined), undefined);
});

test('Правильний ключ повертається без змін', () => {
  assert.equal(readKey('patient-001'), 'patient-001');
});

test('Допустима довжина ключа від 1 до 128 символів', () => {
  assert.equal(readKey('a'), 'a');
  assert.equal(readKey('a'.repeat(128)), 'a'.repeat(128));
});

test('Неправильні ключі відхиляються', () => {
  for (const key of ['', 'wrong key', 123, null, 'a'.repeat(129), 'ключ']) {
    assert.throws(() => readKey(key), {
      status: 400,
      message: 'Неправильний Idempotency-Key.',
    });
  }
});

test('Однакові дані мають однаковий хеш', () => {
  assert.equal(fingerprint({ id: 1 }), fingerprint({ id: 1 }));
});

test('Різні дані мають різні хеші', () => {
  assert.notEqual(fingerprint({ id: 1 }), fingerprint({ id: 2 }));
});

test('Хеш SHA-256 складається з 64 символів', () => {
  assert.match(fingerprint({ id: 1 }), /^[a-f0-9]{64}$/);
});

test('Конфлікт ключів повертає 409', () => {
  const error = conflict();

  assert.equal(error.status, 409);
  assert.equal(error.message, 'Цей Idempotency-Key вже використано з іншими даними.');
});
