import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const entry = fileURLToPath(new URL('../../src/server.js', import.meta.url));

async function withServer(directory, work) {
  const child = spawn(process.execPath, [entry], {
    cwd: directory,
    env: { ...process.env, NODE_ENV: 'production', PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const closed = new Promise((resolve) => child.once('close', resolve));
  const lines = createInterface({ input: child.stdout });
  let errors = '';
  let timer;

  child.stderr.on('data', (data) => {
    errors += data.toString();
  });

  try {
    const port = await new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Server startup timeout: ' + errors));
      }, 10000);

      child.once('error', reject);

      child.once('exit', (code) => {
        reject(new Error(`Server exited: ${code} ${errors}`));
      });

      lines.on('line', (line) => {
        const record = JSON.parse(line);

        if (record.layer === 'server' && record.event === 'started') {
          resolve(record.port);
        }
      });
    });

    clearTimeout(timer);

    const address = `http://127.0.0.1:${port}`;

    await work(address);
  } finally {
    clearTimeout(timer);

    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
    }

    await closed;
    lines.close();
  }
}

async function request(address, path, body, key) {
  const options = {
    signal: AbortSignal.timeout(3000),
  };

  if (body !== undefined) {
    options.method = 'POST';
    options.headers = {
      'Content-Type': 'application/json',
    };
    options.body = JSON.stringify(body);

    if (key) {
      options.headers['Idempotency-Key'] = key;
    }
  }

  const response = await fetch(address + path, options);

  return {
    status: response.status,
    data: await response.json(),
  };
}

test('E2E: створення прийому та збереження даних після перезапуску', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'clinic-e2e-'));

  const patient = {
    name: 'Тестовий пацієнт',
    phone: '0500000000',
  };

  let savedPatient;
  let savedDoctor;
  let savedAppointment;

  try {
    await withServer(directory, async (address) => {
      const health = await request(address, '/health');
      assert.equal(health.status, 200);
      assert.equal(health.data.status, 'ok');

      const created = await request(address, '/api/patients', patient, 'e2e-patient');

      assert.equal(created.status, 201);
      savedPatient = created.data;

      const doctor = await request(address, '/api/doctors', {
        name: 'Тестовий лікар',
        specialization: 'Терапевт',
      });

      assert.equal(doctor.status, 201);
      savedDoctor = doctor.data;

      const appointment = await request(address, '/api/appointments', {
        patientId: savedPatient.id,
        doctorId: savedDoctor.id,
        date: '2026-12-17',
      });

      assert.equal(appointment.status, 201);
      savedAppointment = appointment.data;
    });

    await withServer(directory, async (address) => {
      for (const [path, expected] of [
        ['/api/patients', savedPatient],
        ['/api/doctors', savedDoctor],
        ['/api/appointments', savedAppointment],
      ]) {
        const response = await request(address, path);

        assert.equal(response.status, 200);
        assert.deepEqual(response.data, [expected]);
      }

      const repeated = await request(address, '/api/patients', patient, 'e2e-patient');

      assert.equal(repeated.status, 200);
      assert.deepEqual(repeated.data, savedPatient);

      const patients = await request(address, '/api/patients');
      assert.equal(patients.data.length, 1);
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
