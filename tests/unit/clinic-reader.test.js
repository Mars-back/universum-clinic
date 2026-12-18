import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClinicReader } from '../../packages/clinic-reader/index.ts';

test('Бібліотека передає параметри пагінації адаптеру', () => {
  const adapter = {
    findPatients(limit, offset) {
      return { limit, offset };
    },
    findDoctors(limit, offset) {
      return { limit, offset };
    },
    findAppointments(limit, offset) {
      return { limit, offset };
    },
  };

  const reader = createClinicReader(adapter, (message) => new Error(message));

  assert.deepEqual(reader.listPatients(), {
    limit: 100,
    offset: 0,
  });

  assert.deepEqual(reader.listDoctors({ limit: '20', offset: '10' }), {
    limit: 20,
    offset: 10,
  });

  assert.deepEqual(reader.listAppointments({ limit: '200' }), {
    limit: 200,
    offset: 0,
  });
});

test('Бібліотека відхиляє неправильні параметри', () => {
  const reader = createClinicReader({}, (message) => new Error(message));

  for (const query of [
    { limit: '0' },
    { limit: '201' },
    { limit: '-1' },
    { limit: '1.5' },
    { limit: 'abc' },
    { offset: '-1' },
    { offset: 'abc' },
    { offset: '9007199254740992' },
    { limit: ['10', '20'] },
  ]) {
    assert.throws(() => reader.listPatients(query), /limit|offset/);
  }
});
