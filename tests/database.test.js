import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { after, test } from 'node:test';
import Database from 'better-sqlite3';
import { createContainer } from '../src/container.js';
import { createClinicRepository } from '../src/repositories/clinic.repository.js';
import { migrate } from '../src/config/migrations.js';

process.env.NODE_ENV = 'test';

const { default: db } = await import('../src/config/database.js');

after(() => {
  db.close();
});

test('Кількість SQL-запитів не залежить від кількості прийомів', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'clinic-n1-'));
  const path = join(directory, 'test.db');
  const queries = [];

  await db.backup(path);

  const connection = new Database(path, {
    verbose: (sql) => queries.push(sql),
  });

  try {
    const repository = createClinicRepository(connection);

    const patient = repository.insertPatient('Test', '0500000000').record;

    const doctor = repository.insertDoctor('Test', 'Терапевт').record;

    repository.insertAppointment(patient.id, doctor.id, '2026-12-17');

    queries.length = 0;

    assert.equal(repository.findAppointments().length, 1);
    assert.equal(queries.length, 1);

    for (let i = 0; i < 5; i++) {
      repository.insertAppointment(patient.id, doctor.id, '2026-12-17');
    }

    queries.length = 0;

    assert.equal(repository.findAppointments().length, 6);
    assert.equal(queries.length, 1);
  } finally {
    connection.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('Реальне блокування SQLite повертає 503, після розблокування запис працює', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'clinic-lock-'));
  const path = join(directory, 'test.db');

  await db.backup(path);

  const connection = new Database(path, { timeout: 20 });
  const locker = new Database(path, { timeout: 20 });

  const repository = createClinicRepository(connection);
  const app = createContainer(repository);
  const server = app.listen(0, '127.0.0.1');

  await once(server, 'listening');

  const address = `http://127.0.0.1:${server.address().port}`;

  function post() {
    return fetch(address + '/api/patients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'lock-test',
      },
      body: JSON.stringify({
        name: 'Test',
        phone: '0500000000',
      }),
      signal: AbortSignal.timeout(3000),
    });
  }

  try {
    locker.exec('BEGIN IMMEDIATE');

    const failed = await post();

    assert.equal(failed.status, 503);
    assert.equal(failed.headers.get('Retry-After'), '1');
    assert.ok(failed.headers.get('X-Business-Process-Id'));

    await failed.json();

    locker.exec('ROLLBACK');

    const success = await post();

    assert.equal(success.status, 201);

    const patient = await success.json();

    const repeat = await post();

    assert.equal(repeat.status, 200);
    assert.deepEqual(await repeat.json(), patient);
    assert.equal(repository.findPatients().length, 1);
  } finally {
    if (locker.inTransaction) {
      locker.exec('ROLLBACK');
    }

    await new Promise((resolve) => server.close(resolve));

    locker.close();
    connection.close();

    rmSync(directory, { recursive: true, force: true });
  }
});

test('Повторна міграція не видаляє наявні записи', () => {
  const connection = new Database(':memory:');

  try {
    migrate(connection);

    assert.equal(connection.pragma('user_version', { simple: true }), 1);

    connection
      .prepare('INSERT INTO patients (name, phone) VALUES (?, ?)')
      .run('Test', '0500000000');

    migrate(connection);

    assert.equal(connection.prepare('SELECT COUNT(*) AS total FROM patients').get().total, 1);
  } finally {
    connection.close();
  }
});
