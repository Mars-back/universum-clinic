import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, test } from 'node:test';
import { createContainer } from '../src/container.js';
import { createMemoryRepository } from '../src/prototypes/in-memory-clinic.repository.js';
import { createClinicRepository, runWithRetry } from '../src/repositories/clinic.repository.js';

process.env.NODE_ENV = 'test';

const { default: db } = await import('../src/config/database.js');

after(() => {
  db.close();
});

async function withApp(repository, work) {
  const app = createContainer(repository);
  const server = app.listen(0, '127.0.0.1');

  await once(server, 'listening');

  const address = `http://127.0.0.1:${server.address().port}/api`;

  async function post(path, body, key) {
    const headers = { 'Content-Type': 'application/json' };

    if (key !== undefined) {
      headers['Idempotency-Key'] = key;
    }

    return fetch(address + path, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
  }

  try {
    await work(post);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

for (const [name, createRepository] of [
  ['Прототип', createMemoryRepository],
  ['SQLite', () => createClinicRepository(db)],
]) {
  test(`${name}: повторний запит не створює дубліката`, async () => {
    const repository = createRepository();

    await withApp(repository, async (post) => {
      const patient = { name: 'Пацієнт', phone: '0500000000' };
      const doctor = { name: 'Лікар', specialization: 'Терапевт' };

      const patientResponse = await post('/patients', patient, 'patient-1');
      assert.equal(patientResponse.status, 201);
      const savedPatient = await patientResponse.json();

      const doctorResponse = await post('/doctors', doctor, 'doctor-1');
      assert.equal(doctorResponse.status, 201);
      const savedDoctor = await doctorResponse.json();

      const appointment = {
        patientId: savedPatient.id,
        doctorId: savedDoctor.id,
        date: '2026-12-17',
      };

      const first = await post('/appointments', appointment, 'appointment-1');
      assert.equal(first.status, 201);
      const saved = await first.json();

      const count = repository.findAppointments().length;

      const repeat = await post('/appointments', appointment, 'appointment-1');
      assert.equal(repeat.status, 200);
      assert.deepEqual(await repeat.json(), saved);
      assert.equal(repository.findAppointments().length, count);

      const changed = await post(
        '/appointments',
        { ...appointment, date: '2026-12-18' },
        'appointment-1',
      );

      assert.equal(changed.status, 409);
      await changed.json();

      assert.equal(repository.findAppointments().length, count);

      const repeatPatient = await post('/patients', patient, 'patient-1');
      assert.equal(repeatPatient.status, 200);
      assert.deepEqual(await repeatPatient.json(), savedPatient);

      const repeatDoctor = await post('/doctors', doctor, 'doctor-1');
      assert.equal(repeatDoctor.status, 200);
      assert.deepEqual(await repeatDoctor.json(), savedDoctor);

      const invalidKey = await post('/patients', patient, 'wrong key');
      assert.equal(invalidKey.status, 400);
      await invalidKey.json();
    });
  });
}

test('Помилка збереження ключа скасовує створення пацієнта', () => {
  const repository = createClinicRepository(db);
  const count = repository.findPatients().length;

  db.exec(`
    CREATE TEMP TRIGGER fail_request
    BEFORE INSERT ON idempotency_records
    BEGIN
      SELECT RAISE(ABORT, 'Test failure');
    END;
  `);

  try {
    assert.throws(() => repository.insertPatient('Test', '0500000000', 'rollback-test'));

    assert.equal(repository.findPatients().length, count);
  } finally {
    db.exec('DROP TRIGGER fail_request');
  }
});

test('Retry повторює операцію після тимчасової помилки', () => {
  let attempts = 0;

  const result = runWithRetry(() => {
    attempts++;

    if (attempts < 3) {
      throw Object.assign(new Error('Database busy'), {
        code: 'SQLITE_BUSY',
      });
    }

    return 'ok';
  });

  assert.equal(result, 'ok');
  assert.equal(attempts, 3);
});

test('Retry повертає 503 після трьох невдалих спроб', () => {
  let attempts = 0;

  assert.throws(
    () =>
      runWithRetry(() => {
        attempts++;

        throw Object.assign(new Error('Database locked'), {
          code: 'SQLITE_LOCKED',
        });
      }),
    { status: 503 },
  );

  assert.equal(attempts, 3);
});

test('Створення без ключа не повторюється', () => {
  let attempts = 0;

  assert.throws(
    () =>
      runWithRetry(() => {
        attempts++;

        throw Object.assign(new Error('Database busy'), {
          code: 'SQLITE_BUSY',
        });
      }, false),
    { status: 503 },
  );

  assert.equal(attempts, 1);
});
