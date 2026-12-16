import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, test } from 'node:test';
import { createContainer } from '../src/container.js';
import { createClinicRepository } from '../src/repositories/clinic.repository.js';

process.env.NODE_ENV = 'test';

const { default: db } = await import('../src/config/database.js');

after(() => {
  db.close();
});

async function withApp(repository, work) {
  const app = createContainer(repository);
  const server = app.listen(0, '127.0.0.1');

  await once(server, 'listening');

  const address = `http://127.0.0.1:${server.address().port}`;

  try {
    await work(address);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Паралельні запити мають різні ID, а їхні логи не змішуються', async () => {
  const logs = [];
  const originalLog = console.log;

  console.log = (line) => {
    logs.push(JSON.parse(line));
  };

  try {
    await withApp(createClinicRepository(db), async (address) => {
      function post(name) {
        return fetch(address + '/api/patients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            phone: '0500000000',
          }),
          signal: AbortSignal.timeout(3000),
        });
      }

      const responses = await Promise.all([post('Test Patient One'), post('Test Patient Two')]);

      const ids = [];

      for (const response of responses) {
        assert.equal(response.status, 201);

        const id = response.headers.get('X-Business-Process-Id');

        assert.ok(id);
        ids.push(id);
        await response.json();
      }

      assert.notEqual(ids[0], ids[1]);

      for (const id of ids) {
        const records = logs.filter((item) => item.businessProcessId === id);

        for (const layer of ['http', 'controller', 'service', 'repository']) {
          assert.ok(records.some((item) => item.layer === layer));
        }

        assert.ok(
          records.some((item) => item.layer === 'repository' && item.event === 'completed'),
        );

        assert.ok(
          records.some((item) => item.event === 'request.completed' && item.status === 201),
        );

        assert.ok(records.every((item) => item.userId === 'anonymous'));
      }

      assert.ok(logs.every((item) => ids.includes(item.businessProcessId)));

      const output = JSON.stringify(logs);

      assert.ok(!output.includes('Test Patient'));
      assert.ok(!output.includes('0500000000'));
    });
  } finally {
    console.log = originalLog;
  }
});

test('Помилка JSON зберігає business-process ID', async () => {
  const logs = [];
  const originalLog = console.log;

  console.log = (line) => {
    logs.push(JSON.parse(line));
  };

  try {
    await withApp(createClinicRepository(db), async (address) => {
      const response = await fetch(address + '/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{',
        signal: AbortSignal.timeout(3000),
      });

      assert.equal(response.status, 400);

      const id = response.headers.get('X-Business-Process-Id');

      assert.ok(id);

      await response.json();

      assert.ok(
        logs.some(
          (item) => item.layer === 'error' && item.status === 400 && item.businessProcessId === id,
        ),
      );

      assert.ok(logs.every((item) => item.businessProcessId === id));
    });
  } finally {
    console.log = originalLog;
  }
});

test('Збій SQLite повертає 500 без внутрішніх деталей', async () => {
  db.exec(`
    CREATE TEMP TRIGGER fail_patient
    BEFORE INSERT ON patients
    BEGIN
      SELECT RAISE(ABORT, 'Internal test error');
    END;
  `);

  try {
    await withApp(createClinicRepository(db), async (address) => {
      const response = await fetch(address + '/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test',
          phone: '0500000000',
        }),
        signal: AbortSignal.timeout(3000),
      });

      assert.equal(response.status, 500);
      assert.ok(response.headers.get('X-Business-Process-Id'));

      assert.deepEqual(await response.json(), {
        error: 'Помилка сервера.',
      });
    });
  } finally {
    db.exec('DROP TRIGGER fail_patient');
  }
});
