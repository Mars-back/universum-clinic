import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { createContainer } from '../src/container.js';
import { createMemoryRepository } from '../src/prototypes/in-memory-clinic.repository.js';

const app = createContainer(createMemoryRepository());

let server;
let address;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  address = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function get(path) {
  return fetch(address + '/api' + path, {
    signal: AbortSignal.timeout(3000),
  });
}

function post(path, body) {
  return fetch(address + '/api' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(3000),
  });
}

test('Прототип повертає початкові дані', async () => {
  for (const path of ['/patients', '/doctors', '/appointments']) {
    const response = await get(path);

    assert.equal(response.status, 200);
    assert.equal((await response.json()).length, 1);
  }
});

test('Прототип створює пацієнта, лікаря та прийом', async () => {
  const patientResponse = await post('/patients', {
    name: 'Тестовий пацієнт',
    phone: '0500000000',
  });

  assert.equal(patientResponse.status, 201);
  const patient = await patientResponse.json();

  const doctorResponse = await post('/doctors', {
    name: 'Тестовий лікар',
    specialization: 'Терапевт',
  });

  assert.equal(doctorResponse.status, 201);
  const doctor = await doctorResponse.json();

  const appointmentResponse = await post('/appointments', {
    patientId: patient.id,
    doctorId: doctor.id,
    date: '2026-12-17',
  });

  assert.equal(appointmentResponse.status, 201);
  const appointment = await appointmentResponse.json();

  for (const [path, expected] of [
    ['/patients', patient],
    ['/doctors', doctor],
    ['/appointments', appointment],
  ]) {
    const response = await get(path);
    assert.equal(response.status, 200);
    const items = await response.json();

    assert.ok(items.some((item) => item.id === expected.id));
  }
});

test('Прототип відхиляє неправильні дані', async () => {
  const patient = await post('/patients', {
    name: '',
    phone: '0500000000',
  });

  assert.equal(patient.status, 400);
  await patient.json();

  const appointment = await post('/appointments', {
    patientId: 999,
    doctorId: 1,
    date: '2026-12-17',
  });

  assert.equal(appointment.status, 400);
  await appointment.json();
});

test('Прототип підтримує пагінацію', async () => {
  for (const path of ['/patients', '/doctors', '/appointments']) {
    const response = await get(path);
    const items = await response.json();

    const page = await get(path + '?limit=1&offset=1');

    assert.equal(page.status, 200);
    assert.deepEqual(await page.json(), items.slice(1, 2));

    const invalid = await get(path + '?limit=0');
    assert.equal(invalid.status, 400);
    await invalid.json();
  }
});
